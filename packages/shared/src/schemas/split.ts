/** 밸런스 팀 분할 요청 스키마 (API.md 7장) */
import { z } from "zod";

export const teamSplitRequestSchema = z.object({
  teamCount: z
    .union([z.literal(2), z.literal(3), z.literal("auto")])
    .default("auto"),
  // 노쇼 등 현장 사정으로 제외할 인원 — 최대 10명
  excludeUserIds: z.array(z.string().uuid()).max(10).default([]),
  excludeGuestIds: z.array(z.string().uuid()).max(10).default([]),
  // null이면 서버가 새로 생성해 저장한다 — "다시 나누기"는 이 필드를 비워 재요청하는 것
  seed: z.number().int().nullable().default(null),
});

export const teamSplitSwapTargetSchema = z.object({
  kind: z.enum(["USER", "GUEST"]),
  id: z.string().uuid(),
});

export const teamSplitSwapSchema = z.object({
  a: teamSplitSwapTargetSchema,
  b: teamSplitSwapTargetSchema,
});

export type TeamSplitRequestInput = z.infer<typeof teamSplitRequestSchema>;
export type TeamSplitSwapInput = z.infer<typeof teamSplitSwapSchema>;
