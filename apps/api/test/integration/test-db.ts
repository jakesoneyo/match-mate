/**
 * Testcontainers Postgres 헬퍼 — 통합 테스트 파일마다 독립된 컨테이너를 띄우고 커밋된
 * 마이그레이션 폴더(`prisma/migrations/`) 그대로 `prisma migrate deploy`를 실행해 부분
 * 인덱스·CHECK 제약까지 포함된 완성 스키마를 만든다. 이후 어댑터 기반 PrismaClient를
 * 돌려준다 — 앱 런타임과 동일하게 `@prisma/adapter-pg`를 쓴다(Prisma 7 필수).
 */
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';

const API_ROOT = path.join(__dirname, '..', '..');

export interface TestDb {
  prisma: PrismaClient;
  connectionString: string;
  teardown: () => Promise<void>;
}

/** @param image 로컬 개발·Neon과 메이저 버전을 맞춘 Postgres 이미지 */
export async function startTestDb(
  image = 'postgres:16-alpine',
): Promise<TestDb> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer(
    image,
  ).start();
  const connectionString = container.getConnectionUri();

  // 마이그레이션은 direct 연결로 실행한다(로컬 컨테이너라 pooled/direct 구분이 없다) —
  // prisma.config.ts가 DIRECT_URL을 읽으므로 여기서 덮어써 컨테이너를 가리키게 한다.
  execFileSync(
    path.join(API_ROOT, 'node_modules', '.bin', 'prisma'),
    ['migrate', 'deploy'],
    {
      cwd: API_ROOT,
      env: {
        ...process.env,
        DATABASE_URL: connectionString,
        DIRECT_URL: connectionString,
      },
      stdio: 'inherit',
    },
  );

  const adapter = new PrismaPg({ connectionString, max: 5 });
  const prisma = new PrismaClient({ adapter });

  return {
    prisma,
    connectionString,
    teardown: async () => {
      await prisma.$disconnect();
      await container.stop();
    },
  };
}
