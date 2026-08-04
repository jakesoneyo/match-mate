import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { toggleDuesPaymentSchema } from '@match-mate/shared';

export class ToggleDuesPaymentDto extends createZodDto(
  toggleDuesPaymentSchema,
) {}

// GET /teams/me/dues 쿼리 — rankings/dto.ts의 AttendanceGridQueryDto와 같은 이유로 로컬에 둔다
export const duesQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export class DuesQueryDto extends createZodDto(duesQuerySchema) {}
