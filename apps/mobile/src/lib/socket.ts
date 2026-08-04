/**
 * 소켓 팩토리 — 웹(`apps/web/src/lib/socket.ts`)과 동일 계약(핸드셰이크 인증 = access token).
 * RN에서도 socket.io-client는 표준적으로 쓰인다(새 라이브러리 아님).
 */
import { io, type Socket } from "socket.io-client";
import { API_BASE_URL } from "./env";
import { refreshAccessToken } from "./api";
import { useAuthStore } from "../stores/auth.store";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

export function createAuthenticatedSocket(accessToken: string): Socket {
  return io(API_BASE_URL, {
    auth: { token: accessToken },
    autoConnect: false,
  });
}

/**
 * 소켓 연결 상태 리스너의 공통 배선(SC-19, 웹과 동일 패턴) — 인증 실패로 끊기면
 * 토큰을 재발급해 재연결을 유도하고, 실패하면 로그아웃 처리한다.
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
