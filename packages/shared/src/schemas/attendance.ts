/** 참석 투표 · 출석 체크 요청 스키마 (API.md 6장) */
import { z } from "zod";

export const voteSchema = z.object({
  status: z.enum(["GOING", "NOT_GOING", "UNDECIDED"]),
  guestCount: z.number().int().min(0).max(3).default(0),
});

export const guestUpdateSchema = z.object({
  name: z.string().min(1).max(30).optional(),
  rating: z.enum(["S", "A", "B", "C"]).optional(),
  position: z.enum(["PIVO", "ALA", "FIXO", "GOLEIRO"]).optional(),
});

/** F1-5: 출석 체크 2소스(SELF/ADMIN)가 이 discriminatedUnion 하나로 수렴한다. */
export const checkinSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("SELF") }),
  z.object({ source: z.literal("ADMIN"), userId: z.string().uuid() }),
]);

export type VoteInput = z.infer<typeof voteSchema>;
export type GuestUpdateInput = z.infer<typeof guestUpdateSchema>;
export type CheckinInput = z.infer<typeof checkinSchema>;
