/** 팀 설정 · 멤버 관리 요청 스키마 (API.md 4장) */
import { z } from "zod";

export const regularScheduleSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:mm 형식이어야 합니다."),
  venueName: z.string().min(1).max(60).optional(),
  venueAddress: z.string().min(1).max(160).optional(),
});

export const updateTeamSchema = z.object({
  name: z.string().min(2).max(40).optional(),
  regular: regularScheduleSchema.optional(),
  lateGraceMinutes: z.number().int().min(0).max(60).optional(),
  // F8 — 월 회비 기본액(원). 개인 예외는 updateMemberSchema.duesOverrideAmount로 별도 설정
  monthlyDuesAmount: z.number().int().min(0).max(1_000_000).optional(),
});

export const jerseySchema = z.object({
  squad: z.enum(["A", "B", "C"]),
  label: z.string().min(1).max(20),
  colorHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "HEX 색상 형식이어야 합니다."),
});

export const updateJerseysSchema = z.object({
  jerseys: z.array(jerseySchema).length(3),
});

export const updateMemberSchema = z.object({
  rating: z.enum(["S", "A", "B", "C"]).optional(),
  position: z.enum(["PIVO", "ALA", "FIXO", "GOLEIRO"]).optional(),
  role: z.enum(["ADMIN", "MEMBER"]).optional(),
  // F8 — 개인별 회비 예외액(원). null이면 예외 해제(팀 기본액 적용으로 복귀)
  duesOverrideAmount: z
    .number()
    .int()
    .min(0)
    .max(1_000_000)
    .nullable()
    .optional(),
});

export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;
export type UpdateJerseysInput = z.infer<typeof updateJerseysSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
