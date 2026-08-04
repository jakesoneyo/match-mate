/** 월간 MOM 랭킹 · 기간별 출석률 랭킹(API.md 10장, 웹과 동일 계약) */
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { AttendanceRankingItem, MomRankingItem } from "../types/api";

export function useMomRanking(month?: string) {
  return useQuery({
    queryKey: ["rankings", "mom", month ?? "current"],
    queryFn: async () => {
      const { data } = await api.get<{
        month: string;
        items: MomRankingItem[];
      }>("/rankings/mom", { params: month ? { month } : undefined });
      return data;
    },
  });
}

export function useAttendanceRanking(from?: string, to?: string) {
  return useQuery({
    queryKey: ["rankings", "attendance", from ?? "default", to ?? "default"],
    queryFn: async () => {
      const { data } = await api.get<{ items: AttendanceRankingItem[] }>(
        "/rankings/attendance",
        { params: { from, to } },
      );
      return data.items;
    },
  });
}
