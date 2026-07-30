/** JWT 검증 후 request.user에 실린 인증 컨텍스트를 컨트롤러에서 바로 꺼내기 위한 데코레이터. */
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Role } from '@match-mate/shared';

/** JwtStrategy.validate()가 반환하는 형태. JWT payload { sub, teamId, role }를 그대로 옮긴다 */
export interface AuthUser {
  userId: string;
  teamId: string;
  role: Role;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthUser }>();
    return request.user;
  },
);
