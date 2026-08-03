/**
 * 소켓 팩토리 — REST와 동일 오리진(API.md 13장), 핸드셰이크 인증은 REST와 같은 access token.
 * autoConnect: false로 만들어 로그인 후에만 수동 connect한다. 매치 보드(`useMatchSocket`)와
 * 팀 채팅(`useTeamChatSocket`) 둘 다 이 팩토리로 만든 소켓을 쓴다 — 이름과 달리 매치 전용이
 * 아니라 인증된 범용 연결이다(서버가 연결 시점에 `team:{teamId}` 룸에 자동 join시킨다).
 */
import { io, type Socket } from "socket.io-client";
import { refreshAccessToken } from "./api";
import { useAuthStore } from "../stores/auth.store";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

export function createAuthenticatedSocket(accessToken: string): Socket {
  return io(import.meta.env.VITE_API_URL, {
    auth: { token: accessToken },
    autoConnect: false,
  });
}

/**
 * 소켓 연결 상태 리스너(disconnect/connect_error)의 공통 배선. SC-19 계약: 미들웨어가
 * 인증을 거부하면 `connect_error` 시 `socket.active === false`가 되므로, 그때만 토큰
 * 재발급을 시도해 재연결을 유도하고 실패하면 로그아웃 처리한다(그 외의 일시적 끊김은
 * socket.io가 알아서 무한 재시도하므로 우리가 개입하지 않는다). `connect` 이벤트는
 * 도메인별로 하는 일(룸 조인·캐시 무효화 등)이 다르므로 호출부가 각자 등록한다.
 */
export function bindConnectionLifecycle(
  socket: Socket,
  setStatus: (status: ConnectionStatus) => void,
  refreshingRef: { current: boolean },
  disposedRef: { current: boolean },
): void {
  async function handleAuthFailure() {
    if (refreshingRef.current || disposedRef.current) return;
    refreshingRef.current = true;
    try {
      const newToken = await refreshAccessToken();
      // 토큰이 바뀌면 이 소켓을 만든 effect가 재실행되어 새 소켓으로 교체된다(무한 재시도 없음, SC-19)
      useAuthStore.getState().setAccessToken(newToken);
    } catch {
      useAuthStore.getState().clear();
    } finally {
      refreshingRef.current = false;
    }
  }

  socket.on("disconnect", () => setStatus("disconnected"));
  socket.on("connect_error", () => {
    setStatus("disconnected");
    if (socket.active === false) void handleAuthFailure();
  });
}
