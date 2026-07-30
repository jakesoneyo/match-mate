/**
 * MOM 투표 비식별화 해시(SPEC F4-2·P-4). `MOM_VOTE_SECRET`은 항상 ConfigService에서만
 * 읽는다 — DB·로그·응답 어디에도 저장하지 않는다. matchId를 해시 입력에 섞어
 * 매치마다 다른 해시가 나오게 해 매치 간 투표 패턴 연결을 차단한다(P-5).
 */
import { createHmac } from 'node:crypto';

export function computeMomVoterHash(
  secret: string,
  matchId: string,
  userId: string,
): string {
  return createHmac('sha256', secret)
    .update(`${matchId}:${userId}`)
    .digest('hex');
}
