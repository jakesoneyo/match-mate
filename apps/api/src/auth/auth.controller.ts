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
import { parseClientType } from './client-type.util';
import { LoginDto, RefreshBodyDto, RegisterDto } from './dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(201)
  async register(
    @Body() dto: RegisterDto,
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clientType = parseClientType(clientTypeHeader, { required: false });
    const { payload, issued } = await this.auth.register(dto, clientType);
    if (clientType === 'web')
      setRefreshCookie(res, issued.raw, issued.expiresAt);
    return payload;
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clientType = parseClientType(clientTypeHeader, { required: false });
    const { payload, issued } = await this.auth.login(dto, clientType);
    if (clientType === 'web')
      setRefreshCookie(res, issued.raw, issued.expiresAt);
    return payload;
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body() body: RefreshBodyDto,
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // X-Client-Type 헤더는 여기서만 엄격히 강제한다 — 없으면 400(S-2, API.md 3장)
    const clientType = parseClientType(clientTypeHeader, { required: true });
    const presented =
      clientType === 'web'
        ? (req.cookies as Record<string, string> | undefined)?.[
            REFRESH_COOKIE_NAME
          ]
        : body.refreshToken;

    if (!presented) {
      throw new AppException(401, 'UNAUTHORIZED', 'refresh 토큰이 없습니다.');
    }

    const result = await this.auth.refresh(presented, clientType);
    if (clientType === 'web') {
      setRefreshCookie(res, result.rawToken, result.expiresAt);
      return { accessToken: result.accessToken };
    }
    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    };
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async logout(
    @Headers('x-client-type') clientTypeHeader: string | undefined,
    @Body() body: RefreshBodyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const clientType = parseClientType(clientTypeHeader, { required: false });
    const presented =
      clientType === 'web'
        ? (req.cookies as Record<string, string> | undefined)?.[
            REFRESH_COOKIE_NAME
          ]
        : body.refreshToken;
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
