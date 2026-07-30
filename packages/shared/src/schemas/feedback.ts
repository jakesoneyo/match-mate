/** 피드백 게시판 요청 스키마 (API.md 11장) */
import { z } from "zod";

export const createFeedbackSchema = z.object({
  title: z.string().min(1).max(120),
  content: z.string().min(1).max(2000),
});

export const updateFeedbackStatusSchema = z.object({
  status: z.enum(["NEW", "IN_PROGRESS", "DONE"]),
});

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;
export type UpdateFeedbackStatusInput = z.infer<
  typeof updateFeedbackStatusSchema
>;
