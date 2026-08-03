/**
 * 앱 자체 피드백(API.md 11장 · SPEC F5-4) — 개발자에게 보내는 쓰기 전용 채널.
 * `FeedbackPost`(팀내 건의함)와 의도적으로 분리된 테이블이며, teamId는 접근 제어가 아니라
 * 개발자가 보는 맥락 정보일 뿐이다(NFR-P 팀 격리 대상 아님). 조회 API는 만들지 않는다.
 */
import { Injectable } from '@nestjs/common';
import type { CreateAppFeedbackInput } from '@match-mate/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AppFeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    teamId: string,
    input: CreateAppFeedbackInput,
  ): Promise<{ id: string }> {
    const created = await this.prisma.appFeedback.create({
      data: { userId, teamId, content: input.content },
    });
    return { id: created.id };
  }
}
