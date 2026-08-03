/** 밸런스 팀 자동 분할 · 수동 스왑(API.md 7장) — 응답이 board.teamSplit과 같은 형태라 그대로 patch한다 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  TeamSplitRequestInput,
  TeamSplitSwapInput,
} from "@match-mate/shared";
import { api } from "../lib/api";
import { matchBoardKey } from "./useMatchBoard";
import type { MatchBoard, TeamSplitSection } from "../types/api";

function applySplitResponse(
  queryClient: ReturnType<typeof useQueryClient>,
  matchId: string,
  data: TeamSplitSection,
) {
  queryClient.setQueryData<MatchBoard>(matchBoardKey(matchId), (old) =>
    old
      ? {
          ...old,
          match: {
            ...old.match,
            teamsVersion: data.teamsVersion,
            squadCount: data.squads.length,
          },
          teamSplit: data,
        }
      : old,
  );
}

export function useTeamSplit(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<TeamSplitRequestInput>) => {
      const { data } = await api.post<TeamSplitSection>(
        `/matches/${matchId}/team-split`,
        input,
      );
      return data;
    },
    onSuccess: (data) => applySplitResponse(queryClient, matchId, data),
  });
}

export function useTeamSplitSwap(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: TeamSplitSwapInput) => {
      const { data } = await api.patch<TeamSplitSection>(
        `/matches/${matchId}/team-split/swap`,
        input,
      );
      return data;
    },
    onSuccess: (data) => applySplitResponse(queryClient, matchId, data),
  });
}
