/** 월간 MOM 랭킹 · 기간별 출석률 랭킹 · 출석 현황 그리드(API.md 10장, 웹과 동일 계약) */
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type {
  AttendanceGrid,
  AttendanceRankingItem,
  GoalRankingItem,
  MomRankingItem,
} from "../types/api";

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

/** F8-e — 출석 현황 그리드(구글시트의 이름×날짜 1/0 표 대체). 조회 전용 */
export function useAttendanceGrid(year: number) {
  return useQuery({
    queryKey: ["rankings", "attendance-grid", year],
    queryFn: async () => {
      const { data } = await api.get<AttendanceGrid>(
        "/rankings/attendance-grid",
        { params: { year } },
      );
      return data;
    },
  });
}

/** F3-7 — 시즌 득점왕 랭킹(득점 + 도움). from/to 생략 시 팀 전체 기간을 본다 */
export function useGoalRanking(from?: string, to?: string) {
  return useQuery({
    queryKey: ["rankings", "goals", from ?? "all", to ?? "all"],
    queryFn: async () => {
      const { data } = await api.get<{ items: GoalRankingItem[] }>(
        "/rankings/goals",
        { params: { from, to } },
      );
      return data.items;
    },
  });
}
