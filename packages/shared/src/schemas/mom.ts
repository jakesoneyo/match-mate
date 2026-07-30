/** MOM 익명 투표 요청 스키마 (API.md 9장) */
import { z } from "zod";

export const momVoteSchema = z.object({
  targetId: z.string().uuid(),
});

export type MomVoteInput = z.infer<typeof momVoteSchema>;
