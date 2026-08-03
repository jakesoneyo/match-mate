/** 인증 관련 요청 스키마 (API.md 3장) */
import { z } from "zod";

export const registerSchema = z
  .object({
    // ⛔ 회원가입은 언제나 진짜 이메일이어야 한다 — admin 리터럴 예외는 절대 넣지 않는다
    email: z.string().email(),
    password: z.string().min(8).max(64),
    name: z.string().min(2).max(30),
    inviteCode: z.string().length(8).optional(),
    teamName: z.string().min(2).max(40).optional(),
  })
  // 초대코드 합류와 새 팀 생성은 상호 배타 — 둘 중 정확히 하나만 채워야 한다
  .refine((v) => Boolean(v.inviteCode) !== Boolean(v.teamName), {
    message: "초대코드 또는 팀 이름 중 하나만 입력하세요.",
  });

/**
 * ⭐ 데모 계정 이메일 형식 예외는 이 스키마 한 곳, `'admin'` 리터럴 한 값에만 존재한다
 * (CLAUDE.md 규약). 비밀번호 검증은 예외 없이 정상 bcrypt 비교 경로를 탄다.
 */
export const loginSchema = z.object({
  email: z.union([z.literal("admin"), z.string().email()]),
  password: z.string().min(1),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/**
 * `GET /auth/oauth/:provider` 쿼리(F6-1). intent별로 필요한 필드가 갈린다 —
 * join은 inviteCode, create는 teamName, login은 둘 다 필요 없다(이미 연동된 재로그인).
 */
export const oauthInitiateQuerySchema = z
  .object({
    intent: z.enum(["join", "create", "login"]),
    inviteCode: z.string().length(8).optional(),
    teamName: z.string().min(2).max(40).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.intent === "join" && !v.inviteCode) {
      ctx.addIssue({
        code: "custom",
        message: "초대코드가 필요합니다.",
        path: ["inviteCode"],
      });
    }
    if (v.intent === "create" && !v.teamName) {
      ctx.addIssue({
        code: "custom",
        message: "팀 이름이 필요합니다.",
        path: ["teamName"],
      });
    }
  });

export type OAuthInitiateQuery = z.infer<typeof oauthInitiateQuerySchema>;
