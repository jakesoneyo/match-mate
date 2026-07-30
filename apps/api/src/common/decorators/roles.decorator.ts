/** 컨트롤러 핸들러에 필요한 역할을 붙인다. RolesGuard가 이 메타데이터를 읽는다. */
import { SetMetadata } from '@nestjs/common';
import type { Role } from '@match-mate/shared';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
