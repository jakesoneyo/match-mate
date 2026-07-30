/**
 * Access token payload. `teamId`·`role`을 토큰에 싣는 이유: 거의 모든 가드·서비스가
 * 이 둘만 보고 판단하므로 매 요청 유저 조회 1회를 없앤다(ARCHITECTURE 3-1).
 */
import type { Role } from '@match-mate/shared';

export interface JwtPayload {
  sub: string;
  teamId: string;
  role: Role;
}
