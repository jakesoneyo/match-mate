import { createZodDto } from 'nestjs-zod';
import {
  bracketDrawSchema,
  createGameGoalSchema,
  gameResultSchema,
} from '@match-mate/shared';

export class BracketDrawDto extends createZodDto(bracketDrawSchema) {}
export class GameResultDto extends createZodDto(gameResultSchema) {}
export class CreateGameGoalDto extends createZodDto(createGameGoalSchema) {}
