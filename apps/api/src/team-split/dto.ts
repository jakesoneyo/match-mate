import { createZodDto } from 'nestjs-zod';
import {
  teamSplitRequestSchema,
  teamSplitSwapSchema,
} from '@match-mate/shared';

export class TeamSplitRequestDto extends createZodDto(teamSplitRequestSchema) {}
export class TeamSplitSwapDto extends createZodDto(teamSplitSwapSchema) {}
