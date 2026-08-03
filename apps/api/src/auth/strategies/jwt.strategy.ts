/** REST 요청의 `Authorization: Bearer` access token을 검증하는 Passport 전략. */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../jwt-payload.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  validate(payload: JwtPayload): AuthUser {
    // ⭐ F6 OAuth `state`도 같은 JWT_SECRET으로 서명한다(oauth-state.service.ts) — 그
    // 토큰엔 sub/teamId/role이 없으므로 여기서 걸러 access token 대용으로 쓰이지 못하게 한다.
    if (!payload.sub || !payload.teamId || !payload.role) {
      throw new UnauthorizedException();
    }
    return { userId: payload.sub, teamId: payload.teamId, role: payload.role };
  }
}
