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

/**
 * F1-5: 출석 체크 3소스(SELF/ADMIN/GEOFENCE)가 이 discriminatedUnion 하나로 수렴한다.
 * GEOFENCE는 Phase 2 자리 — 스키마는 지금 만들어 두되 서버는 현재 400을 반환한다.
 */
export const checkinSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("SELF") }),
  z.object({ source: z.literal("ADMIN"), userId: z.string().uuid() }),
  z.object({ source: z.literal("GEOFENCE"), lat: z.number(), lng: z.number() }),
]);

export type VoteInput = z.infer<typeof voteSchema>;
export type GuestUpdateInput = z.infer<typeof guestUpdateSchema>;
export type CheckinInput = z.infer<typeof checkinSchema>;
