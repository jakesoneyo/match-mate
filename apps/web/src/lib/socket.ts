/**
 * 소켓 팩토리 — REST와 동일 오리진(API.md 13장), 핸드셰이크 인증은 REST와 같은 access token.
 * autoConnect: false로 만들어 로그인 후에만 수동 connect한다.
 */
import { io, type Socket } from "socket.io-client";

export function createMatchSocket(accessToken: string): Socket {
  return io(import.meta.env.VITE_API_URL, {
    auth: { token: accessToken },
    autoConnect: false,
  });
}
