/**
 * 팀내 건의함(API.md 11장) — 조회는 팀원 전체 가능, 상태 변경만 ADMIN.
 * 작성자 본인 글만 보이는 방식이 아니므로 팀 스코프로 전체 목록을 그대로 노출한다.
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
    // 실시간 없음(API.md 11장) — 캐시 무효화로 충분하다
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
