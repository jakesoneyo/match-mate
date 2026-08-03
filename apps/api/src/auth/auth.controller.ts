/** POST /auth/register · login · refresh · logout, GET /auth/me (API.md 3장) */
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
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
import { LoginDto, RegisterDto } from './dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
}
