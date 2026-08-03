import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  createFeedbackSchema,
  updateFeedbackStatusSchema,
} from '@match-mate/shared';

export class CreateFeedbackDto extends createZodDto(createFeedbackSchema) {}
export class UpdateFeedbackStatusDto extends createZodDto(
  updateFeedbackStatusSchema,
) {}

// GET /feedback 쿼리 — matches/dto.ts의 ListMatchesQueryDto와 같은 이유로 로컬에 둔다.
export const listFeedbackQuerySchema = z.object({
  status: z.enum(['NEW', 'IN_PROGRESS', 'DONE']).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export class ListFeedbackQueryDto extends createZodDto(
  listFeedbackQuerySchema,
) {}
