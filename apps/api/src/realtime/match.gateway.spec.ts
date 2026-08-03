/**
 * SC-16 — 남의 팀 matchId로 match:join을 보내면 룸에 못 들어간다(에러 ack, 룸 미가입).
 * afterInit의 JWT 미들웨어는 socket.io 서버 결선이 필요해 여기서는 단위 검증 대상에서
 * 제외하고, "DB로 팀 소속을 확인한다"는 인가 로직 자체만 순수하게 검증한다.
 */
import type { JwtService } from '@nestjs/jwt';
import type { Socket } from 'socket.io';
import { MatchGateway } from './match.gateway';

function buildFakeSocket(data: {
  userId: string;
  teamId: string;
  role: string;
}) {
  const join = jest.fn().mockResolvedValue(undefined);
  const leave = jest.fn().mockResolvedValue(undefined);
  return { data, join, leave } as unknown as Socket;
}

describe('MatchGateway.handleJoin — 매치 룸 인가(SC-16)', () => {
  function build() {
    const prisma = { match: { findFirst: jest.fn() } };
    const gateway = new MatchGateway({} as JwtService, prisma as never);
    return { gateway, prisma };
  }

  it('내 팀 매치면 룸에 들어가고 {ok:true}를 반환한다', async () => {
    const { gateway, prisma } = build();
    prisma.match.findFirst.mockResolvedValue({ id: 'match-1' });
    const socket = buildFakeSocket({
      userId: 'u1',
      teamId: 'team-1',
      role: 'MEMBER',
    });

    const ack = await gateway.handleJoin(socket, { matchId: 'match-1' });

    expect(ack).toEqual({ ok: true });
    expect(socket.join).toHaveBeenCalledWith('match:match-1');
    expect(prisma.match.findFirst).toHaveBeenCalledWith({
      where: { id: 'match-1', teamId: 'team-1' },
      select: { id: true },
    });
  });

  it('남의 팀 matchId면 {ok:false}만 반환하고 룸에 넣지 않는다', async () => {
    const { gateway, prisma } = build();
    prisma.match.findFirst.mockResolvedValue(null); // teamId가 안 맞아 못 찾음

    const socket = buildFakeSocket({
      userId: 'u1',
      teamId: 'team-1',
      role: 'MEMBER',
    });
    const ack = await gateway.handleJoin(socket, {
      matchId: 'other-team-match',
    });

    expect(ack).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(socket.join).not.toHaveBeenCalled();
  });

  it('matchId가 문자열이 아니면 DB 조회 없이 즉시 {ok:false}', async () => {
    const { gateway, prisma } = build();
    const socket = buildFakeSocket({
      userId: 'u1',
      teamId: 'team-1',
      role: 'MEMBER',
    });

    const ack = await gateway.handleJoin(socket, { matchId: 123 });

    expect(ack).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(prisma.match.findFirst).not.toHaveBeenCalled();
  });
});

describe('MatchGateway.handleConnection — F7 team:{teamId} 자동 join', () => {
  function build() {
    const prisma = { match: { findFirst: jest.fn() } };
    const gateway = new MatchGateway({} as JwtService, prisma as never);
    return { gateway };
  }

  it('인증 성공한 소켓(socket.data 있음)은 team 룸에 자동으로 들어간다', () => {
    const { gateway } = build();
    const socket = buildFakeSocket({
      userId: 'u1',
      teamId: 'team-1',
      role: 'MEMBER',
    });

    gateway.handleConnection(socket);

    expect(socket.join).toHaveBeenCalledWith('team:team-1');
  });

  it('인증 미들웨어를 통과 못 한 소켓(socket.data 없음)은 아무 룸에도 넣지 않는다', () => {
    const { gateway } = build();
    const join = jest.fn();
    const socket = { data: undefined, join } as unknown as Socket;

    gateway.handleConnection(socket);

    expect(join).not.toHaveBeenCalled();
  });
});
