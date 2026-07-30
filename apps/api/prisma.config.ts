/**
 * Prisma 7 설정. v7부터 datasource url은 스키마가 아니라 여기서 지정한다(DATA-MODEL 5-2).
 *
 * 주의(DATA-MODEL 원문과 다른 부분): DATA-MODEL 5-2는 `datasource.directUrl`을 이 파일에서
 * 지정하라고 되어 있지만, 실제 설치된 `@prisma/config@7.9.1`의 `Datasource` 타입에는
 * `directUrl` 필드가 없다(빌드 시 확인, PLAN에 없는 판단이라 보고에도 남긴다).
 * 대신 CLI(migrate/studio)가 쓰는 이 설정의 `url`을 direct 엔드포인트로 지정한다 —
 * 앱 런타임은 이 값을 전혀 참조하지 않는다(PrismaService가 DATABASE_URL로 별도 어댑터를
 * 직접 생성한다). 이렇게 해도 "앱은 pooled, 마이그레이션은 direct"라는 원래 의도는 그대로 지켜진다.
 */
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DIRECT_URL'),
  },
});
