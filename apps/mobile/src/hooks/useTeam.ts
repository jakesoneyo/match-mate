/** 팀 설정 · 조끼 색 · 초대코드 · 멤버 관리(API.md 4장, 웹과 동일 계약) */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  UpdateJerseysInput,
  UpdateMemberInput,
  UpdateTeamInput,
} from "@match-mate/shared";
import { api } from "../lib/api";
import { TEAM_MEMBERS_KEY } from "./useTeamMembers";
import type { TeamSettings } from "../types/api";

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
