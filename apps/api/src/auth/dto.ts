/**
 * Auth 요청 DTO — `@match-mate/shared`의 Zod 스키마를 그대로 Nest DTO로 감싼다.
 * 스키마 자체는 여기서 다시 정의하지 않는다(프론트·서버 공유가 이 파일의 존재 이유).
 */
import { createZodDto } from 'nestjs-zod';
import {
  loginSchema,
  oauthInitiateQuerySchema,
  refreshBodySchema,
  registerSchema,
} from '@match-mate/shared';

export class RegisterDto extends createZodDto(registerSchema) {}
export class LoginDto extends createZodDto(loginSchema) {}
export class OAuthInitiateQueryDto extends createZodDto(
  oauthInitiateQuerySchema,
) {}
/** 모바일 분기(X-Client-Type: mobile)의 /auth/refresh·/auth/logout 바디 */
export class RefreshBodyDto extends createZodDto(refreshBodySchema) {}
