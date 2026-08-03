/** 팀 초대코드 생성. 혼동되는 문자(0/O, 1/I/L)를 제외해 사람이 손으로 옮겨 적어도 안전하다. */
import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}
