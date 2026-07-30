import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  createMatchSchema,
  matchStatusSchema,
  updateMatchSchema,
} from '@match-mate/shared';

export class CreateMatchDto extends createZodDto(createMatchSchema) {}
export class UpdateMatchDto extends createZodDto(updateMatchSchema) {}
export class MatchStatusDto extends createZodDto(matchStatusSchema) {}

// GET /matches 쿼리 — API.md 5장. shared에 아직 목록 조회 스키마가 없어 여기 로컬로 둔다
// (요청 바디 스키마와 달리 프론트가 아직 이 형태를 그대로 재사용하지 않기 때문).
export const listMatchesQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  status: z.enum(['SCHEDULED', 'LIVE', 'FINISHED', 'CANCELED']).optional(),
});
export class ListMatchesQueryDto extends createZodDto(listMatchesQuerySchema) {}
