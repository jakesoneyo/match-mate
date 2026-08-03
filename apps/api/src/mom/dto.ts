import { createZodDto } from 'nestjs-zod';
import { momVoteSchema } from '@match-mate/shared';

export class MomVoteDto extends createZodDto(momVoteSchema) {}
