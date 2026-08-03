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
import { LoginDto, OAuthInitiateQueryDto, RegisterDto } from './dto';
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

  @Post('register')
  @HttpCode(201)
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { payload, issued } = await this.auth.register(dto);
    setRefreshCookie(res, issued.raw, issued.expiresAt);
    return payload;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { payload, issued } = await this.auth.login(dto);
    setRefreshCookie(res, issued.raw, issued.expiresAt);
    return payload;
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // X-Client-Type: web 헤더를 여기서만 엄격히 강제한다 — 커스텀 헤더가 preflight를
    // 강제해 CORS 화이트리스트 밖의 CSRF 트리거를 막는다(S-2, API.md 3장)
    if (clientTypeHeader !== 'web') {
      throw new AppException(
        400,
        'MISSING_CLIENT_TYPE',
        'X-Client-Type 헤더(web)가 필요합니다.',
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
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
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
   * 프로바이더 콘센트 화면으로 리다이렉트한다(F6-1). 가입 의도(초대코드/새팀이름)를
   * 서명된 `state`에 실어 콜백까지 위조 없이 들고 간다(F6-3).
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
    });
    await redirectToProvider(provider, req, res, {
      state,
      scope: OAUTH_SCOPES[provider],
    });
  }

  /**
   * 프로바이더가 code를 실어 리다이렉트하는 콜백(F6-1). 성공하면 `/auth/login`과 동일한
   * `AuthPayload`(쿠키 세팅 포함)를 프론트 콜백 라우트로 리다이렉트하며 전달한다.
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
      return this.redirectWithError(res, 'OAUTH_FAILED');
    }

    try {
      const { payload, issued } = await this.auth.oauthLogin(profile, state);
      setRefreshCookie(res, issued.raw, issued.expiresAt);
      const redirectUrl = new URL(
        '/auth/callback',
        this.config.get<string>('WEB_APP_URL'),
      );
      redirectUrl.searchParams.set('accessToken', payload.accessToken);
      res.redirect(redirectUrl.toString());
    } catch (e) {
      if (e instanceof AppException) {
        return this.redirectWithError(res, e.code);
      }
      throw e;
    }
  }

  /** 프론트 콜백 라우트로 에러 코드만 실어 리다이렉트한다 — 화면에 안내 문구를 띄우는 건 프론트 몫(덩어리 G) */
  private redirectWithError(res: Response, code: string): void {
    const redirectUrl = new URL(
      '/auth/callback',
      this.config.get<string>('WEB_APP_URL'),
    );
    redirectUrl.searchParams.set('error', code);
    res.redirect(redirectUrl.toString());
  }
}
