/**
 * ⭐ 매치 룸 소켓 게이트웨이(ARCHITECTURE 5장). 인증은 연결 시 1회(미들웨어),
 * 인가는 `match:join`마다 DB로 팀 소속을 확인한다(SC-16). 쓰기는 전부 REST — 여기는
 * 룸 입/퇴장(2개)과 emit 헬퍼만 가진다.
 *
 * F7(팀 채팅)부터 `team:{teamId}` 룸도 쓴다 — JWT에 이미 teamId가 있어 인증 성공 시
 * 즉시 자동 join한다(매치 룸과 달리 명시적 join 이벤트가 필요 없다, API.md 13-1).
 */
import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import {
  SOCKET_EVENTS,
  type AttendanceUpdatedPayload,
  type BracketUpdatedPayload,
  type ChatMessagePayload,
  type CheckinUpdatedPayload,
  type MatchJoinAck,
  type MomProgressPayload,
  type MomRevealedPayload,
  type TeamsAssignedPayload,
} from '@match-mate/shared';
import type { Role } from '@match-mate/shared';
import { PrismaService } from '../prisma/prisma.service';

interface SocketData {
  userId: string;
  teamId: string;
  role: Role;
}

/**
 * 소켓 CORS는 REST와 같은 화이트리스트 배열을 공유한다(ARCHITECTURE 5-2, `origin: true` 금지).
 * `@WebSocketGateway` 데코레이터 옵션은 클래스 정의 시점(=모듈 임포트 시점)에 평가되어
 * Nest DI(ConfigService)를 아직 쓸 수 없다 — 이 파일 상단의 `dotenv/config`로 `process.env`가
 * 이미 채워져 있음을 보장한 뒤 여기서 직접 읽는다.
 */
function corsWhitelist(): string[] {
  return (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

@WebSocketGateway({
  cors: { origin: corsWhitelist(), credentials: true },
})
export class MatchGateway implements OnGatewayConnection {
  private readonly logger = new Logger(MatchGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  /** 인증 미들웨어(afterInit) 통과 후 호출된다 — socket.data가 이미 채워져 있다 */
  handleConnection(socket: Socket): void {
    const data = socket.data as SocketData | undefined;
    if (!data) return; // 인증 실패 소켓 — team 룸에 넣지 않는다
    void socket.join(`team:${data.teamId}`);
  }

  afterInit(server: Server): void {
    // ⭐ 연결 시 JWT 인증. 실패해도 handleConnection에서 disconnect()하지 않는다 —
    //    그러면 클라이언트가 일시 끊김으로 오해해 무한 재연결 루프를 돈다(SC-19).
    server.use((socket, next) => {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) {
        next(new Error('UNAUTHORIZED'));
        return;
      }
      try {
        const payload = this.jwt.verify<{
          sub: string;
          teamId: string;
          role: Role;
        }>(token);
        (socket.data as SocketData) = {
          userId: payload.sub,
          teamId: payload.teamId,
          role: payload.role,
        };
        next();
      } catch {
        next(new Error('UNAUTHORIZED'));
      }
    });
  }

  @SubscribeMessage(SOCKET_EVENTS.MATCH_JOIN)
  async handleJoin(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<MatchJoinAck> {
    const matchId = (body as { matchId?: unknown })?.matchId;
    if (typeof matchId !== 'string') {
      return { ok: false, error: 'NOT_FOUND' };
    }

    const data = socket.data as SocketData;
    // ⭐ 인가: 이 매치가 내 팀 것인지 DB로 확인한다 — 확인 없이 join하면 남의 팀
    //    matchId만 알아도 그 팀의 실시간 데이터를 엿볼 수 있다(SC-16).
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, teamId: data.teamId },
      select: { id: true },
    });
    if (!match) {
      return { ok: false, error: 'NOT_FOUND' };
    }

    await socket.join(`match:${matchId}`);
    return { ok: true };
  }

  @SubscribeMessage(SOCKET_EVENTS.MATCH_LEAVE)
  async handleLeave(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<{ ok: true }> {
    const matchId = (body as { matchId?: unknown })?.matchId;
    if (typeof matchId === 'string') {
      await socket.leave(`match:${matchId}`);
    }
    return { ok: true };
  }

  // ─────────────────────── emit 헬퍼 (전부 커밋 이후에만 호출) ───────────────────────
  // emit 실패가 HTTP 응답을 실패시키지 않도록, 호출부는 이 메서드들을 await하지 않아도 된다.

  emitAttendanceUpdated(payload: AttendanceUpdatedPayload): void {
    this.safeEmit(payload.matchId, SOCKET_EVENTS.ATTENDANCE_UPDATED, payload);
  }

  emitCheckinUpdated(payload: CheckinUpdatedPayload): void {
    this.safeEmit(payload.matchId, SOCKET_EVENTS.CHECKIN_UPDATED, payload);
  }

  emitTeamsAssigned(payload: TeamsAssignedPayload): void {
    this.safeEmit(payload.matchId, SOCKET_EVENTS.TEAMS_ASSIGNED, payload);
  }

  emitBracketUpdated(payload: BracketUpdatedPayload): void {
    this.safeEmit(payload.matchId, SOCKET_EVENTS.BRACKET_UPDATED, payload);
  }

  emitMomProgress(payload: MomProgressPayload): void {
    this.safeEmit(payload.matchId, SOCKET_EVENTS.MOM_PROGRESS, payload);
  }

  emitMomRevealed(payload: MomRevealedPayload): void {
    this.safeEmit(payload.matchId, SOCKET_EVENTS.MOM_REVEALED, payload);
  }

  /** F7 — `team:{teamId}` 룸(매치 룸과 별개)으로 채팅 저장 커밋 후에만 emit한다 */
  emitChatMessage(teamId: string, payload: ChatMessagePayload): void {
    try {
      this.server
        .to(`team:${teamId}`)
        .emit(SOCKET_EVENTS.CHAT_MESSAGE, payload);
    } catch (err) {
      this.logger.warn(`emit 실패(chat:message): ${(err as Error).message}`);
    }
  }

  private safeEmit(matchId: string, event: string, payload: unknown): void {
    try {
      this.server.to(`match:${matchId}`).emit(event, payload);
    } catch (err) {
      // 소켓은 힌트 채널이다 — emit 실패가 호출부의 HTTP 응답을 실패시키지 않는다(NFR R-3)
      this.logger.warn(`emit 실패(${event}): ${(err as Error).message}`);
    }
  }
}
