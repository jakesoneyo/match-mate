import { createZodDto } from 'nestjs-zod';
import {
  updateJerseysSchema,
  updateMemberSchema,
  updateTeamSchema,
} from '@match-mate/shared';

export class UpdateTeamDto extends createZodDto(updateTeamSchema) {}
export class UpdateJerseysDto extends createZodDto(updateJerseysSchema) {}
export class UpdateMemberDto extends createZodDto(updateMemberSchema) {}
