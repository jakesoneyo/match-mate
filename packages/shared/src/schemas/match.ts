/** 매치 CRUD 요청 스키마 (API.md 5장) */
import { z } from "zod";

export const createMatchSchema = z.object({
  kickoffAt: z.string().datetime(),
  venueName: z.string().min(1).max(60).optional(),
  venueAddress: z.string().min(1).max(160).optional(),
});

export const updateMatchSchema = z.object({
  kickoffAt: z.string().datetime().optional(),
  venueName: z.string().min(1).max(60).optional(),
  venueAddress: z.string().min(1).max(160).optional(),
});

export const matchStatusSchema = z.object({
  status: z.enum(["SCHEDULED", "LIVE", "FINISHED", "CANCELED"]),
});

export type CreateMatchInput = z.infer<typeof createMatchSchema>;
export type UpdateMatchInput = z.infer<typeof updateMatchSchema>;
export type MatchStatusInput = z.infer<typeof matchStatusSchema>;
