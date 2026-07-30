/**
 * ADMIN 전용(🛡) 엔드포인트 가드. JwtAuthGuard 다음 순서로 붙어야 request.user가 채워져 있다.
 * 주의: 이 가드는 "역할"만 본다 — "그 리소스가 내 팀 것인가"는 서비스 레이어의 팀 격리
 * 규약(findFirst + teamId)이 책임진다(ARCHITECTURE 3-4).
 */
import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@match-mate/shared';
import type { AuthUser } from '../decorators/current-user.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const { user } = context.switchToHttp().getRequest<{ user: AuthUser }>();
    return required.includes(user.role);
  }
}
