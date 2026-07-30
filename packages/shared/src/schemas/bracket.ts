/** 대진 추첨 · 결과 입력 요청 스키마 (API.md 8장) */
import { z } from "zod";

export const bracketDrawSchema = z.object({
  seed: z.number().int().nullable().default(null),
});

export const gameResultSchema = z.object({
  homeScore: z.number().int().min(0).max(30),
  awayScore: z.number().int().min(0).max(30),
});

export type BracketDrawInput = z.infer<typeof bracketDrawSchema>;
export type GameResultInput = z.infer<typeof gameResultSchema>;
