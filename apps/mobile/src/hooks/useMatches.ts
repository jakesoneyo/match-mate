/**
 * GET·POST /matches — 매치 목록 조회 + ⭐ 관리자 수동 매치 생성(API.md 5장, 웹과 동일 계약)
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateMatchInput } from "@match-mate/shared";
import { api } from "../lib/api";
import type { MatchListItem } from "../types/api";

export function useMatchList(params?: {
  from?: string;
  to?: string;
  status?: string;
}) {
  return useQuery({
    queryKey: ["matches", params ?? {}],
    queryFn: async () => {
      const { data } = await api.get<{ items: MatchListItem[] }>("/matches", {
        params,
      });
      return data.items;
    },
  });
}

/** 관리자용 수동 매치 생성 — 성공 시 목록 캐시를 전부 무효화해 새 매치가 바로 보이게 한다 */
export function useCreateMatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateMatchInput) => {
      const { data } = await api.post<{ id: string }>("/matches", input);
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["matches"] });
    },
  });
}
