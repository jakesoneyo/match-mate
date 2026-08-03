/**
 * 통합 테스트용 Nest 앱 부트스트랩 — `main.ts`의 전역 배선(Zod 파이프·예외 필터·쿠키 파서)을
 * Swagger·CORS 없이 재현한다(둘 다 supertest에는 의미가 없다).
 *
 * ⚠️ `PrismaService`는 `ConfigModule.forRoot()`가 구운(baked) `DATABASE_URL`을 읽는다 —
 * 그 스냅샷은 `AppModule`이 **정적 import되는 시점**(테스트 파일 로드 시, `beforeAll`보다도
 * 먼저)에 이미 고정되므로, `beforeAll`에서 `process.env.DATABASE_URL`을 나중에 바꿔도
 * 반영되지 않는다(실제로 겪은 버그 — 컨테이너 대신 `.env`의 실서비스 DB로 연결되어 버렸다).
 * 그래서 환경변수 대신 `overrideProvider`로 컨테이너에 연결된 `PrismaClient`를 직접 주입한다.
 */
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import cookieParser from 'cookie-parser';
import { AppModule } from '../../src/app.module';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { PrismaService } from '../../src/prisma/prisma.service';
import type { PrismaClient } from '../../src/generated/prisma/client.js';

export async function createTestApp(
  testPrisma: PrismaClient,
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(PrismaService)
    .useValue(testPrisma)
    .compile();

  const app = moduleRef.createNestApplication();
  app.use(cookieParser());
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();
  return app;
}

export interface RegisteredUser {
  accessToken: string;
  userId: string;
  teamId: string;
}

/** 팀 이름은 매 호출 무작위 접미사를 붙여 여러 테스트가 병렬로 돌아도 충돌하지 않게 한다 */
export function uniqueTeamName(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}
