/** GET /matches — 대시보드의 다가오는 매치 + 매치 목록 화면의 상태 필터(API.md 5장, 웹과 동일 계약) */
import { useQuery } from "@tanstack/react-query";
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
