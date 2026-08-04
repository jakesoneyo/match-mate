/** 팀 설정 · 조끼 색 · 초대코드 · 멤버 관리 · 회비 장부(API.md 4장, 웹과 동일 계약) */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ToggleDuesPaymentInput,
  UpdateJerseysInput,
  UpdateMemberInput,
  UpdateTeamInput,
} from "@match-mate/shared";
import { api } from "../lib/api";
import { TEAM_MEMBERS_KEY } from "./useTeamMembers";
import type { DuesGrid, TeamSettings } from "../types/api";

const TEAM_SETTINGS_KEY = ["team", "settings"] as const;

export function useTeamSettings() {
  return useQuery({
    queryKey: TEAM_SETTINGS_KEY,
    queryFn: async () => {
      const { data } = await api.get<TeamSettings>("/teams/me");
      return data;
    },
  });
}

export function useUpdateTeamSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateTeamInput) => {
      const { data } = await api.patch<TeamSettings>("/teams/me", input);
      return data;
    },
    onSuccess: (data) => queryClient.setQueryData(TEAM_SETTINGS_KEY, data),
  });
}

export function useRegenerateInviteCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post<{ inviteCode: string }>(
        "/teams/me/invite-code",
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<TeamSettings | undefined>(
        TEAM_SETTINGS_KEY,
        (old) => (old ? { ...old, inviteCode: data.inviteCode } : old),
      );
    },
  });
}

export function useUpdateJerseys() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateJerseysInput) => {
      const { data } = await api.put<{ jerseys: TeamSettings["jerseys"] }>(
        "/teams/me/jerseys",
        input,
      );
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<TeamSettings | undefined>(
        TEAM_SETTINGS_KEY,
        (old) => (old ? { ...old, jerseys: data.jerseys } : old),
      );
    },
  });
}

export function useUpdateMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { userId: string; input: UpdateMemberInput }) => {
      const { data } = await api.patch(
        `/teams/me/members/${vars.userId}`,
        vars.input,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: TEAM_MEMBERS_KEY });
    },
  });
}

const duesKey = (year: number) => ["team", "dues", year] as const;

/** 회비 장부 연도 그리드(F8, API.md 4장) — 팀원 전체가 조회 가능하다 */
export function useDues(year: number) {
  return useQuery({
    queryKey: duesKey(year),
    queryFn: async () => {
      const { data } = await api.get<DuesGrid>("/teams/me/dues", {
        params: { year },
      });
      return data;
    },
  });
}

/**
 * 회비 납부 토글(ADMIN 전용). year는 캐시 무효화 대상을 좁히는 용도 —
 * 셀 하나를 바꿔도 그 연도 그리드 전체를 다시 받아야 totalPaid까지 정확하다.
 */
export function useToggleDuesPayment(year: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      userId: string;
      yearMonth: string;
      input: ToggleDuesPaymentInput;
    }) => {
      const { data } = await api.put(
        `/teams/me/dues/${vars.userId}/${vars.yearMonth}`,
        vars.input,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: duesKey(year) });
    },
  });
}
