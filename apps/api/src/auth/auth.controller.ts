/** POST /auth/register · login · refresh · logout, GET /auth/me · oauth/:provider(+callback)(API.md 3장) */
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { AppException } from '../common/exceptions/app.exception';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthService } from './auth.service';
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from './cookie.util';
import {
  LoginDto,
  OAuthInitiateQueryDto,
  RefreshBodyDto,
  RegisterDto,
} from './dto';
import type { NormalizedOAuthProfile } from './oauth/oauth-profile.interface';
import {
  exchangeCodeForProfile,
  redirectToProvider,
} from './oauth/oauth-passport.util';
import {
  isOAuthProviderEnabled,
  isOAuthProviderName,
  type OAuthProviderName,
} from './oauth/oauth-provider.util';
import { OAuthStateService } from './oauth/oauth-state.service';

/** register/login/refresh/logout이 웹 쿠키 경로와 모바일 바디 경로를 가르는 기준 */
type ClientType = 'web' | 'mobile';

/** 프로바이더별 동의 요청 스코프 — 이메일 제공 방식이 프로바이더마다 다르다(각 전략 참고) */
const OAUTH_SCOPES: Record<OAuthProviderName, string[]> = {
  google: ['profile', 'email'],
  kakao: ['account_email'],
  naver: [],
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly oauthState: OAuthStateService,
    private readonly config: ConfigService,
  ) {}

  /** `provider`가 3종 중 하나이고 키가 설정돼 실제 전략이 등록됐는지 확인한다 */
  private assertProviderReady(provider: string): OAuthProviderName {
    if (!isOAuthProviderName(provider)) {
      throw new AppException(
        400,
        'INVALID_PROVIDER',
        '지원하지 않는 프로바이더입니다.',
      );
    }
    if (!isOAuthProviderEnabled(provider)) {
      throw new AppException(
        503,
        'OAUTH_PROVIDER_DISABLED',
        '이 소셜 로그인은 현재 설정되어 있지 않습니다.',
      );
    }
    return provider;
  }

  /** 헤더가 없거나 'web'이면 웹으로 취급한다 — 하위호환(웹은 지금 이 헤더를 register/login에 안 보낸다) */
  private resolveClientType(clientTypeHeader: string | undefined): ClientType {
    return clientTypeHeader === 'mobile' ? 'mobile' : 'web';
  }

  /** 모바일 분기(X-Client-Type: mobile)의 refresh/logout 바디를 검증한다 — 쿠키를 못 쓰는 RN이 토큰을 직접 들고 있다 */
  private parseRefreshBody(body: unknown): { refreshToken: string } {
    const result = RefreshBodyDto.schema.safeParse(body);
    if (!result.success) {
      throw new ZodValidationException(result.error);
    }
    return result.data;
  }

  @Post('register')
  @HttpCode(201)
  async register(
    @Body() dto: RegisterDto,
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clientType = this.resolveClientType(clientTypeHeader);
    const { payload, issued } = await this.auth.register(dto, clientType);
    setRefreshCookie(res, issued.raw, issued.expiresAt);
    // 모바일만 바디로 refreshToken을 추가로 받는다 — 웹 응답 바디는 지금과 완전히 동일해야 한다(회귀 금지)
    return clientType === 'mobile'
      ? { ...payload, refreshToken: issued.raw }
      : payload;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clientType = this.resolveClientType(clientTypeHeader);
    const { payload, issued } = await this.auth.login(dto, clientType);
    setRefreshCookie(res, issued.raw, issued.expiresAt);
    return clientType === 'mobile'
      ? { ...payload, refreshToken: issued.raw }
      : payload;
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (clientTypeHeader === 'mobile') {
      // 쿠키 대신 바디의 refreshToken을 회전시키고, 새 페어를 둘 다 바디로 돌려준다(쿠키는 세팅 안 함)
      const { refreshToken } = this.parseRefreshBody(body);
      const result = await this.auth.refresh(refreshToken);
      return { accessToken: result.accessToken, refreshToken: result.rawToken };
    }

    // X-Client-Type: web 헤더를 여기서만 엄격히 강제한다 — 커스텀 헤더가 preflight를
    // 강제해 CORS 화이트리스트 밖의 CSRF 트리거를 막는다(S-2, API.md 3장)
    if (clientTypeHeader !== 'web') {
      throw new AppException(
        400,
        'MISSING_CLIENT_TYPE',
        'X-Client-Type 헤더(web 또는 mobile)가 필요합니다.',
      );
    }
    const presented = (req.cookies as Record<string, string> | undefined)?.[
      REFRESH_COOKIE_NAME
    ];

    if (!presented) {
      throw new AppException(401, 'UNAUTHORIZED', 'refresh 토큰이 없습니다.');
    }

    const result = await this.auth.refresh(presented);
    setRefreshCookie(res, result.rawToken, result.expiresAt);
    return { accessToken: result.accessToken };
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async logout(
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (clientTypeHeader === 'mobile') {
      // 모바일은 쿠키가 없다 — 바디로 들고 온 토큰이 없으면 조용히 아무것도 revoke 안 하는
      // 버그가 되므로, 여기서 반드시 바디를 읽어 그걸로 revoke한다
      const { refreshToken } = this.parseRefreshBody(body);
      return await this.auth.logout(refreshToken);
    }
    const presented = (req.cookies as Record<string, string> | undefined)?.[
      REFRESH_COOKIE_NAME
    ];
    const result = await this.auth.logout(presented);
    clearRefreshCookie(res);
    return result;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.userId);
  }

  /**
   * 프로바이더 콘센트 화면으로 리다이렉트한다(F6-1). 가입 의도(초대코드/새팀이름)와
   * 콜백 대상(client: web|mobile)을 서명된 `state`에 실어 콜백까지 위조 없이 들고 간다(F6-3).
   */
  @Get('oauth/:provider')
  async oauthRedirect(
    @Param('provider') providerParam: string,
    @Query() query: OAuthInitiateQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const provider = this.assertProviderReady(providerParam);
    const state = this.oauthState.sign({
      intent: query.intent,
      inviteCode: query.inviteCode,
      teamName: query.teamName,
      client: query.client,
    });
    await redirectToProvider(provider, req, res, {
      state,
      scope: OAUTH_SCOPES[provider],
    });
  }

  /**
   * 프로바이더가 code를 실어 리다이렉트하는 콜백(F6-1). 성공하면 `/auth/login`과 동일한
   * `AuthPayload`(쿠키 세팅 포함)를 프론트 콜백 라우트(웹) 또는 앱 딥링크(모바일)로
   * 리다이렉트하며 전달한다 — 대상은 위조 불가능한 state.client가 정한다.
   *
   * 알려진 한계: 모바일 경로는 PKCE 코드교환 대신 accessToken/refreshToken을 딥링크 쿼리에
   * 직접 실어 보낸다(단순화 트레이드오프, README "known limitations" 참고) — 커스텀 URL
   * 스킴은 OS가 가로채 앱으로만 전달하므로 일반 네이티브 OAuth 리다이렉트와 동급 리스크다.
   */
  @Get('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') providerParam: string,
    @Query('state') stateRaw: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const provider = this.assertProviderReady(providerParam);
    const state = this.oauthState.verify(stateRaw);

    let profile: NormalizedOAuthProfile;
    try {
      profile = await exchangeCodeForProfile(provider, req, res);
    } catch {
      return this.redirectWithError(res, 'OAUTH_FAILED', state.client);
    }

    try {
      const { payload, issued } = await this.auth.oauthLogin(profile, state);
      setRefreshCookie(res, issued.raw, issued.expiresAt);
      const redirectUrl = this.buildCallbackUrl(state.client);
      redirectUrl.searchParams.set('accessToken', payload.accessToken);
      // 모바일은 쿠키를 못 쓴다 — 딥링크 쿼리가 유일한 전달 경로다
      if (state.client === 'mobile') {
        redirectUrl.searchParams.set('refreshToken', issued.raw);
      }
      res.redirect(redirectUrl.toString());
    } catch (e) {
      if (e instanceof AppException) {
        return this.redirectWithError(res, e.code, state.client);
      }
      throw e;
    }
  }

  /** 콜백 리다이렉트 대상 — 웹은 프론트 페이지, 모바일은 앱 커스텀 URL 스킴(딥링크) */
  private buildCallbackUrl(client: ClientType | undefined): URL {
    if (client === 'mobile') {
      const scheme = this.config.get<string>('MOBILE_APP_SCHEME', 'matchmate');
      return new URL(`${scheme}://auth/callback`);
    }
    return new URL('/auth/callback', this.config.get<string>('WEB_APP_URL'));
  }

  /** 콜백 라우트(웹 페이지·모바일 딥링크)로 에러 코드만 실어 리다이렉트한다 — 안내 문구 표시는 클라이언트 몫(덩어리 G) */
  private redirectWithError(
    res: Response,
    code: string,
    client?: ClientType,
  ): void {
    const redirectUrl = this.buildCallbackUrl(client);
    redirectUrl.searchParams.set('error', code);
    res.redirect(redirectUrl.toString());
  }
}
