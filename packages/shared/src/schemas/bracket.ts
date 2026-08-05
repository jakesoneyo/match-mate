/** 대진 추첨 · 결과 입력 · 득점/도움 태리 요청 스키마 (API.md 8장) */
import { z } from "zod";

export const bracketDrawSchema = z.object({
  seed: z.number().int().nullable().default(null),
});

export const gameResultSchema = z.object({
  homeScore: z.number().int().min(0).max(30),
  awayScore: z.number().int().min(0).max(30),
});

/** 득점자/도움자 종류 — team-split의 PlayerKind와 같은 USER|GUEST 구분 */
export const goalPersonKindSchema = z.enum(["USER", "GUEST"]);

/**
 * "+1 골" 태리 입력. assistType/assistId는 함께 있거나 함께 없어야 한다(무도움 vs 도움 1명) —
 * 도움 없는 골이 훨씬 흔하므로 둘 다 옵셔널로 두고 짝이 맞는지만 refine으로 검증한다.
 */
export const createGameGoalSchema = z
  .object({
    squad: z.enum(["A", "B", "C"]),
    scorerType: goalPersonKindSchema,
    scorerId: z.string().uuid(),
    assistType: goalPersonKindSchema.optional(),
    assistId: z.string().uuid().optional(),
  })
  .refine((v) => (v.assistType == null) === (v.assistId == null), {
    message: "assistType과 assistId는 함께 있거나 함께 없어야 합니다.",
    path: ["assistId"],
  })
  .refine(
    (v) =>
      !(
        v.assistType != null &&
        v.assistType === v.scorerType &&
        v.assistId === v.scorerId
      ),
    {
      message: "득점자 본인은 도움으로 기록할 수 없습니다.",
      path: ["assistId"],
    },
  );

export type BracketDrawInput = z.infer<typeof bracketDrawSchema>;
export type GameResultInput = z.infer<typeof gameResultSchema>;
export type CreateGameGoalInput = z.infer<typeof createGameGoalSchema>;
