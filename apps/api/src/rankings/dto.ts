import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

// 쿼리 스키마 — API.md 10장. 프론트가 아직 이 형태를 그대로 재사용하지 않아 로컬로 둔다
// (matches/dto.ts의 ListMatchesQueryDto와 같은 이유).
export const momRankingQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'month는 YYYY-MM 형식이어야 합니다.')
    .optional(),
});
export class MomRankingQueryDto extends createZodDto(momRankingQuerySchema) {}

export const attendanceRankingQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
export class AttendanceRankingQueryDto extends createZodDto(
  attendanceRankingQuerySchema,
) {}

// F8-e — 출석 현황 그리드(연도×멤버). year 생략 시 이번 해(UTC 기준)를 쓴다
export const attendanceGridQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export class AttendanceGridQueryDto extends createZodDto(
  attendanceGridQuerySchema,
) {}

// F3-7 — 시즌 득점왕 랭킹. from/to 생략 시 팀 전체 기간(시즌 전체)을 집계한다
export const goalRankingQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
export class GoalRankingQueryDto extends createZodDto(goalRankingQuerySchema) {}
