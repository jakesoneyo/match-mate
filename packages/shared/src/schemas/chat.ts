/** 팀 채팅 요청 스키마(F7 · API.md 11b장) */
import { z } from "zod";

export const sendChatMessageSchema = z.object({
  content: z.string().min(1).max(2000),
});

export type SendChatMessageInput = z.infer<typeof sendChatMessageSchema>;
