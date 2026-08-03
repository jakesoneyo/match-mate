import { createZodDto } from 'nestjs-zod';
import { createAppFeedbackSchema } from '@match-mate/shared';

export class CreateAppFeedbackDto extends createZodDto(
  createAppFeedbackSchema,
) {}
