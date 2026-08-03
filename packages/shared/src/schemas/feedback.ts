/** 피드백 게시판 요청 스키마 (API.md 11장) */
import { z } from "zod";

export const createFeedbackSchema = z.object({
  title: z.string().min(1).max(120),
  content: z.string().min(1).max(2000),
});

export const updateFeedbackStatusSchema = z.object({
  status: z.enum(["NEW", "IN_PROGRESS", "DONE"]),
});

/**
 * 앱 자체 피드백(F5-4) — 팀내 건의함(FeedbackPost)과는 별개의, 개발자에게 보내는
 * 쓰기 전용 채널. 조회 API가 없으므로 응답 스키마도 없다(id만 돌려준다).
 */
export const createAppFeedbackSchema = z.object({
  content: z.string().min(1).max(2000),
});

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;
export type UpdateFeedbackStatusInput = z.infer<
  typeof updateFeedbackStatusSchema
>;
export type CreateAppFeedbackInput = z.infer<typeof createAppFeedbackSchema>;
