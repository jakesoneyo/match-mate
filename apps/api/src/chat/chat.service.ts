/**
 * 팀 채팅(F7 · API.md 11b장). 팀당 채팅방 1개 — 수정·삭제 없음(YAGNI, F7-5).
 * 저장 커밋 후에만 소켓 emit한다(pingboard 원칙, mom.service.ts/bracket.service.ts와 동일 패턴).
 */
import { Injectable } from '@nestjs/common';
import type { SendChatMessageInput } from '@match-mate/shared';
import { PrismaService } from '../prisma/prisma.service';
import { MatchGateway } from '../realtime/match.gateway';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: MatchGateway,
  ) {}

  /**
   * 커서 페이지네이션(F7-3) — cursor 없으면 최신 메시지부터, 있으면 그 이전(더 과거) 페이지.
   * DB는 최신순으로 읽고 응답 직전에 뒤집어 화면에 그대로 append할 수 있는 오래된→최신 순으로 준다.
   */
  async listMessages(
    teamId: string,
    cursor: string | undefined,
    limit: number,
  ) {
    const rows = await this.prisma.chatMessage.findMany({
      where: { teamId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { author: { select: { id: true, name: true } } },
    });

    // 다음 페이지(더 과거)의 시작점 — 이번 배치를 전부 채웠을 때만 더 있을 가능성이 있다
    const nextCursor = rows.length === limit ? rows[rows.length - 1].id : null;

    return {
      items: rows.reverse().map((m) => ({
        id: m.id,
        author: m.author,
        content: m.content,
        createdAt: m.createdAt.toISOString(),
      })),
      nextCursor,
    };
  }

  async send(teamId: string, authorId: string, input: SendChatMessageInput) {
    const created = await this.prisma.chatMessage.create({
      data: { teamId, authorId, content: input.content },
      include: { author: { select: { id: true, name: true } } },
    });

    // ⭐ pingboard 원칙 — DB 커밋이 끝난 지금 시점에만 emit한다(롤백된 상태를 보여주지 않는다)
    this.gateway.emitChatMessage(teamId, {
      id: created.id,
      author: created.author,
      content: created.content,
      createdAt: created.createdAt.toISOString(),
    });

    return { id: created.id };
  }
}
