/**
 * 팀내 건의함(API.md 11장 · SPEC F5-1~3). 조회는 팀원 전체(ADMIN/MEMBER 무관) 허용 —
 * 작성자 본인 글만 보이는 방식이 아니다. 상태 변경만 해당 팀 `Role=ADMIN`으로 제한한다
 * (컨트롤러의 `@Roles('ADMIN')`이 처리 — JWT의 role이 곧 "이 팀에서의 역할"이다).
 * 소켓 이벤트 없음(F5-3) — TanStack Query 캐시 무효화로 충분하다.
 */
import { Injectable } from '@nestjs/common';
import type {
  CreateFeedbackInput,
  UpdateFeedbackStatusInput,
} from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  /** `include: { author }` 하나로 끝나는 1쿼리 목록(DATA-MODEL 4-3) — 별도 count 쿼리를 두지 않는다 */
  async list(
    teamId: string,
    status: string | undefined,
    page: number,
    limit: number,
  ) {
    const items = await this.prisma.feedbackPost.findMany({
      where: { teamId, ...(status ? { status: status as never } : {}) },
      include: { author: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      items: items.map((f) => ({
        id: f.id,
        title: f.title,
        content: f.content,
        status: f.status,
        author: f.author,
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      })),
    };
  }

  async create(teamId: string, authorId: string, input: CreateFeedbackInput) {
    const created = await this.prisma.feedbackPost.create({
      data: {
        teamId,
        authorId,
        title: input.title,
        content: input.content,
      },
    });
    return { id: created.id };
  }

  async updateStatus(
    teamId: string,
    feedbackId: string,
    input: UpdateFeedbackStatusInput,
  ) {
    const result = await this.prisma.feedbackPost.updateMany({
      where: { id: feedbackId, teamId },
      data: { status: input.status },
    });
    if (result.count === 0) {
      throw new AppException(404, 'NOT_FOUND', '피드백을 찾을 수 없습니다.');
    }
    const updated = await this.prisma.feedbackPost.findFirstOrThrow({
      where: { id: feedbackId, teamId },
    });
    return { id: updated.id, status: updated.status };
  }
}
