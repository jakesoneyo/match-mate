/**
 * 참석 투표 · 출석 체크(API.md 6장). PLAN D-3 규약: 낙관적 업데이트 없이 서버 응답/소켓
 * 이벤트로만 갱신한다 — 여기서는 확정된 서버 응답으로만 캐시를 patch한다(추측 반영 없음).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

export function useNonVoters(matchId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["match", matchId, "non-voters"],
    queryFn: async () => {
      const { data } = await api.get<{
        items: Array<{ id: string; name: string }>;
        count: number;
      }>(`/matches/${matchId}/non-voters`);
      return data;
    },
    enabled,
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
            myCheckedIn: old.checkin.myCheckedIn || true,
            items,
          },
        };
      });
    },
  });
}

/** ADMIN 오체크 정정 — 캐시 갱신은 `checkin:updated` 브로드캐스트(같은 매치 룸)에 맡긴다 */
export function useDeleteCheckin(matchId: string) {
  return useMutation({
    mutationFn: async (userId: string) => {
      const { data } = await api.delete<{ warning?: "MOM_VOTE_EXISTS" }>(
        `/matches/${matchId}/checkin/${userId}`,
      );
      return data;
    },
  });
}
