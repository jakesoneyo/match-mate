import { createZodDto } from 'nestjs-zod';
import {
  checkinSchema,
  guestUpdateSchema,
  voteSchema,
} from '@match-mate/shared';

export class VoteDto extends createZodDto(voteSchema) {}
export class GuestUpdateDto extends createZodDto(guestUpdateSchema) {}

// discriminatedUnion 스키마는 `class X extends createZodDto(schema) {}` 패턴을 쓸 수 없다
// (유니언 반환 타입은 base class로 확장 불가) — 값과 타입을 각각 export한다.
export const CheckinDto = createZodDto(checkinSchema);
export type CheckinDto = InstanceType<typeof CheckinDto>;
