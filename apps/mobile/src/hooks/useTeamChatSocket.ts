/**
 * 팀 채팅 실시간 수신(F7 · API.md 13-1, 웹의 `useTeamChatSocket.ts`와 동일 계약). 서버가
 * 연결 시점에 이미 `team:{teamId}` 룸에 자동 join시키므로 클라이언트는 join emit 없이
 * `chat:message`만 구독해 `useTeamChat`의 무한 쿼리 캐시에 append한다. 재연결/인증실패
 * 배선(SC-19)은 `useMatchSocket`과 `bindConnectionLifecycle`을 공유한다.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { SOCKET_EVENTS, type ChatMessagePayload } from "@match-mate/shared";
import {
  bindConnectionLifecycle,
  createAuthenticatedSocket,
  type ConnectionStatus,
} from "../lib/socket";
import { useAuthStore } from "../stores/auth.store";
import { TEAM_CHAT_KEY } from "./useTeamChat";
import type { ChatMessagePage } from "../types/api";

interface ChatQueryData {
  pages: ChatMessagePage[];
  pageParams: unknown[];
}

export function useTeamChatSocket() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const refreshingRef = useRef(false);
  const socketRef = useRef<ReturnType<typeof createAuthenticatedSocket> | null>(
    null,
  );

  useEffect(() => {
    if (!accessToken) return;

    const socket = createAuthenticatedSocket(accessToken);
    socketRef.current = socket;
    const disposedRef = { current: false };

    bindConnectionLifecycle(socket, setStatus, refreshingRef, disposedRef);
    socket.on("connect", () => setStatus("connected"));

    socket.on(SOCKET_EVENTS.CHAT_MESSAGE, (payload: ChatMessagePayload) => {
      queryClient.setQueryData<ChatQueryData>(TEAM_CHAT_KEY, (old) => {
        if (!old || old.pages.length === 0) return old;
        const [latest, ...rest] = old.pages;
        // 내가 보낸 메시지는 REST 응답과 이 소켓 echo가 겹칠 수 있다 — id로 중복을 막는다
        if (latest.items.some((m) => m.id === payload.id)) return old;
        return {
          ...old,
          pages: [{ ...latest, items: [...latest.items, payload] }, ...rest],
        };
      });
    });

    socket.connect();

    return () => {
      disposedRef.current = true;
      socketRef.current = null;
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [accessToken, queryClient]);

  // 백그라운드→포그라운드 복귀 시 소켓이 끊겨 있으면 재연결한다(useMatchSocket과 동일 취지)
  useEffect(() => {
    function handleAppStateChange(next: AppStateStatus) {
      if (next !== "active") return;
      const socket = socketRef.current;
      if (socket && !socket.connected) socket.connect();
    }
    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );
    return () => subscription.remove();
  }, []);

  return status;
}
