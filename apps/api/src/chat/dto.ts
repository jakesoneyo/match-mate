import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { sendChatMessageSchema } from '@match-mate/shared';

export class SendChatMessageDto extends createZodDto(sendChatMessageSchema) {}

// GET /teams/me/chat 쿼리 — feedback/dto.ts의 ListFeedbackQueryDto와 같은 이유로 로컬에 둔다.
export const listChatQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export class ListChatQueryDto extends createZodDto(listChatQuerySchema) {}
