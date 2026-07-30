/**
 * Prisma 7 클라이언트 래퍼. `@prisma/adapter-pg` 드라이버 어댑터가 필수다(v7부터).
 * Neon은 TCP 드라이버를 쓰므로 서버리스 HTTP 드라이버의 인터랙티브 트랜잭션 끊김 문제는
 * 해당 없다 — `$transaction`을 일반적인 방식 그대로 쓴다(ARCHITECTURE 7장).
 */
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(config: ConfigService) {
    // 커넥션 풀 max: 5 — Neon 무료 티어 + 단일 인스턴스 기준(DATA-MODEL 5-2)
    const adapter = new PrismaPg({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
      max: 5,
    });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Prisma connected');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
