/**
 * GET/POST /teams/me/chat — 팀당 채팅방 1개(API.md 11b장, 웹과 동일 계약). 커서 페이지네이션을
 * `useInfiniteQuery`로 감싈다. 서버는 각 페이지를 오래된→최신 순으로 주고, `nextCursor`는
 * "그보다 더 과거" 페이지를 가리킨다 — `pages` 배열은 [최신 페이지, 그 이전, ...] 순으로
 * 쌓이므로 화면에 그릴 때는 배열을 뒤집어 과거→최신으로 펼친다(ChatScreen 참고).
 */
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { SendChatMessageInput } from "@match-mate/shared";
import { api } from "../lib/api";
import type { ChatMessagePage } from "../types/api";

export const TEAM_CHAT_KEY = ["team", "chat"] as const;

export function useTeamChat() {
  return useInfiniteQuery({
    queryKey: TEAM_CHAT_KEY,
    queryFn: async ({ pageParam }: { pageParam: string | undefined }) => {
      const { data } = await api.get<ChatMessagePage>("/teams/me/chat", {
        params: pageParam ? { cursor: pageParam } : undefined,
      });
      return data;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function useSendChatMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SendChatMessageInput) => {
      const { data } = await api.post<{ id: string }>("/teams/me/chat", input);
      return data;
    },
    // 실시간 반영은 소켓의 chat:message 이벤트(useTeamChatSocket)가 담당한다 —
    // 여기서 낙관적 갱신을 하면 소켓 echo와 중복 표시될 수 있어 하지 않는다.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: TEAM_CHAT_KEY });
    },
  });
}
