/** 대진 오프닝 추첨 · 결과 입력/정정(API.md 8장) — 응답이 board.bracket과 같은 형태다 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { BracketDrawInput, GameResultInput } from "@match-mate/shared";
import { api } from "../lib/api";
import { matchBoardKey } from "./useMatchBoard";
import type { BracketSection, MatchBoard } from "../types/api";

function applyBracketResponse(
  queryClient: ReturnType<typeof useQueryClient>,
  matchId: string,
  data: BracketSection,
) {
  queryClient.setQueryData<MatchBoard>(matchBoardKey(matchId), (old) =>
    old ? { ...old, bracket: data } : old,
  );
}

export function useBracketDraw(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<BracketDrawInput> = {}) => {
      const { data } = await api.post<BracketSection & { bracketSeed: number }>(
        `/matches/${matchId}/bracket/draw`,
        input,
      );
      return data;
    },
    onSuccess: (data) => applyBracketResponse(queryClient, matchId, data),
  });
}

export function useSubmitGameResult(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { gameNo: number; input: GameResultInput }) => {
      const { data } = await api.put<BracketSection>(
        `/matches/${matchId}/bracket/games/${vars.gameNo}/result`,
        vars.input,
      );
      return data;
    },
    onSuccess: (data) => applyBracketResponse(queryClient, matchId, data),
  });
}
