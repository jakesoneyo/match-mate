/**
 * 팀내 건의함(API.md 11장, 웹과 동일 계약) — 조회는 팀원 전체 가능, 상태 변경만 ADMIN.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateFeedbackInput,
  FeedbackStatus,
  UpdateFeedbackStatusInput,
} from "@match-mate/shared";
import { api } from "../lib/api";
import type { FeedbackListResponse } from "../types/api";

function feedbackKey(status?: FeedbackStatus, page = 1) {
  return ["feedback", status ?? "ALL", page] as const;
}

export function useFeedbackList(status?: FeedbackStatus, page = 1) {
  return useQuery({
    queryKey: feedbackKey(status, page),
    queryFn: async () => {
      const { data } = await api.get<FeedbackListResponse>("/feedback", {
        params: { status, page, limit: 20 },
      });
      return data;
    },
  });
}

export function useCreateFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateFeedbackInput) => {
      const { data } = await api.post<{ id: string }>("/feedback", input);
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["feedback"] });
    },
  });
}

export function useUpdateFeedbackStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      id: string;
      input: UpdateFeedbackStatusInput;
    }) => {
      const { data } = await api.patch<{ id: string; status: FeedbackStatus }>(
        `/feedback/${vars.id}/status`,
        vars.input,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["feedback"] });
    },
  });
}
