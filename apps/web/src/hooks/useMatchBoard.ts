/** GET /matches/:id/board — 매치 화면 전체 스냅샷(API.md 5장). 캐시 키는 소켓 훅과 공유한다. */
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { MatchBoard } from "../types/api";

export function matchBoardKey(matchId: string) {
  return ["match", matchId, "board"] as const;
}

export function useMatchBoard(matchId: string | undefined) {
  return useQuery({
    queryKey: matchBoardKey(matchId ?? ""),
    queryFn: async () => {
      const { data } = await api.get<MatchBoard>(`/matches/${matchId}/board`);
      return data;
    },
    enabled: Boolean(matchId),
  });
}
