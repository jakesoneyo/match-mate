/**
 * MOM 익명 투표(API.md 9장). 응답은 "내가 누굴 찍었는지"를 절대 되돌려주지 않으므로
 * 화면은 진행률과 "투표 완료" 상태만 갱신한다 — 개봉 결과는 `mom:revealed` 소켓이 채운다.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { matchBoardKey } from "./useMatchBoard";
import type { MatchBoard } from "../types/api";

export function useMomVote(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (targetId: string) => {
      const { data } = await api.post<{
        votedCount: number;
        eligibleCount: number;
        iVoted: boolean;
      }>(`/matches/${matchId}/mom/vote`, { targetId });
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<MatchBoard>(matchBoardKey(matchId), (old) =>
        old
          ? {
              ...old,
              mom: {
                ...old.mom,
                votedCount: data.votedCount,
                eligibleCount: data.eligibleCount,
                iVoted: data.iVoted,
              },
            }
          : old,
      );
    },
  });
}
