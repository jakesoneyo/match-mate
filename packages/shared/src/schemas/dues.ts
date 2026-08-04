/** 회비 장부 — 방향 A 요청 스키마 (API.md 4장, F8) */
import { z } from "zod";

export const toggleDuesPaymentSchema = z.object({
  paid: z.boolean(),
  // 생략 시 서비스가 duesOverrideAmount → Team.monthlyDuesAmount 순으로 채운다
  amount: z.number().int().min(0).max(1_000_000).optional(),
});

export type ToggleDuesPaymentInput = z.infer<typeof toggleDuesPaymentSchema>;
