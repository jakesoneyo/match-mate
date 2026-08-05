/**
 * 대진 오프닝 추첨 · 결과 입력/정정 · ⭐ 득점/도움 태리(API.md 8장, 웹 `useBracket.ts`와
 * 동일 계약) — draw/submitResult/addGoal/deleteGoal 응답은 전부 board.bracket과 같은
 * 형태(BracketSection)라 캐시 반영 로직을 `applyBracketResponse()` 하나로 공유한다.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BracketDrawInput,
  CreateGameGoalInput,
  GameResultInput,
} from "@match-mate/shared";
import { api } from "../lib/api";
import { matchBoardKey } from "./useMatchBoard";
import type { BracketSection, GameGoalItem, MatchBoard } from "../types/api";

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

const goalsKey = (matchId: string, gameNo: number) =>
  ["bracket", "goals", matchId, gameNo] as const;

/** 이 게임의 골 목록 — 새로고침 후에도 태리 UI(진행 중인 골 목록)를 복원한다 */
export function useGameGoals(matchId: string, gameNo: number) {
  return useQuery({
    queryKey: goalsKey(matchId, gameNo),
    queryFn: async () => {
      const { data } = await api.get<{ items: GameGoalItem[] }>(
        `/matches/${matchId}/bracket/games/${gameNo}/goals`,
      );
      return data.items;
    },
  });
}

/** F3-7 — "+1 골" 태리. 스코어 숫자가 아니라 득점자(+도움자)만 넘긴다 */
export function useAddGoal(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      gameNo: number;
      input: CreateGameGoalInput;
    }) => {
      const { data } = await api.post<BracketSection>(
        `/matches/${matchId}/bracket/games/${vars.gameNo}/goals`,
        vars.input,
      );
      return { data, gameNo: vars.gameNo };
    },
    onSuccess: ({ data, gameNo }) => {
      applyBracketResponse(queryClient, matchId, data);
      void queryClient.invalidateQueries({
        queryKey: goalsKey(matchId, gameNo),
      });
    },
  });
}

/** F3-7 되돌리기 — 잘못 누른 골(대개 마지막 골) 취소 */
export function useDeleteGoal(matchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { gameNo: number; goalId: string }) => {
      const { data } = await api.delete<BracketSection>(
        `/matches/${matchId}/bracket/games/${vars.gameNo}/goals/${vars.goalId}`,
      );
      return { data, gameNo: vars.gameNo };
    },
    onSuccess: ({ data, gameNo }) => {
      applyBracketResponse(queryClient, matchId, data);
      void queryClient.invalidateQueries({
        queryKey: goalsKey(matchId, gameNo),
      });
    },
  });
}
