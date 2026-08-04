/** 앱 자체 피드백(F5-4) — 쓰기 전용, 목록 화면 없음(API.md 11장, 웹과 동일 계약) */
import { useMutation } from "@tanstack/react-query";
import type { CreateAppFeedbackInput } from "@match-mate/shared";
import { api } from "../lib/api";

export function useCreateAppFeedback() {
  return useMutation({
    mutationFn: async (input: CreateAppFeedbackInput) => {
      const { data } = await api.post<{ id: string }>("/app-feedback", input);
      return data;
    },
  });
}
