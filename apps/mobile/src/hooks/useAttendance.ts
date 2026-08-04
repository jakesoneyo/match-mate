/**
 * 참석 투표 · 출석 체크(API.md 6장, 웹과 동일 계약). 낙관적 업데이트 없이 서버 응답으로만
 * 캐시를 patch한다.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CheckinInput, VoteInput } from "@match-mate/shared";
import { api } from "../lib/api";
import { matchBoardKey } from "./useMatchBoard";
import type { MatchBoard, MatchCounts } from "../types/api";

export function useVote(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: VoteInput) => {
      const { data } = await api.put<{
        myVote: { status: VoteInput["status"]; guestCount: number };
        counts: MatchCounts;
      }>(`/matches/${matchId}/vote`, input);
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<MatchBoard>(matchBoardKey(matchId), (old) =>
        old
          ? {
              ...old,
              attendance: {
                ...old.attendance,
                myVote: data.myVote,
                counts: data.counts,
              },
            }
          : old,
      );
    },
  });
}

export function useCheckin(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CheckinInput) => {
      const { data } = await api.post<{
        userId: string;
        checkedAt: string;
        isLate: boolean;
        source: CheckinInput["source"];
        checkedInCount: number;
        lateCount: number;
      }>(`/matches/${matchId}/checkin`, input);
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<MatchBoard>(matchBoardKey(matchId), (old) => {
        if (!old) return old;
        const row = {
          userId: data.userId,
          checkedAt: data.checkedAt,
          isLate: data.isLate,
          source: data.source,
        };
        const idx = old.checkin.items.findIndex(
          (i) => i.userId === data.userId,
        );
        const items =
          idx >= 0
            ? old.checkin.items.map((i, j) => (j === idx ? row : i))
            : [...old.checkin.items, row];
        return {
          ...old,
          checkin: {
            checkedInCount: data.checkedInCount,
            lateCount: data.lateCount,
            myCheckedIn: true,
            items,
          },
        };
      });
    },
  });
}
