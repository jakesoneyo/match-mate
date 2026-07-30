/**
 * 앱 진입점 — CORS 화이트리스트, ZodValidationPipe, Swagger, cookie-parser, 전역 예외 필터를
 * 여기서 한 번에 배선한다(B-1).
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

function parseCorsOrigins(): string[] {
  return (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // origin: true(전체 허용) 금지 — 화이트리스트만 허용한다(NFR S-4)
  app.enableCors({ origin: parseCorsOrigins(), credentials: true });
  app.use(cookieParser());
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MATCH MATE API')
    .setDescription(
      '풋살팀 매니저 — 참석·출석·밸런스 팀 분할·로테이션 대진·MOM 익명 투표',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
}
void bootstrap();
