/** PrismaService를 전역에서 재사용하기 위한 모듈. 각 feature 모듈이 다시 등록하지 않는다. */
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
