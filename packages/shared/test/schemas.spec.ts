/**
 * PLAN A-5 대응: Zod 스키마 — 특히 admin 로그인 예외의 좁은 범위를 고정한다.
 */
import { describe, expect, it } from "vitest";
import {
  checkinSchema,
  createAppFeedbackSchema,
  createFeedbackSchema,
  loginSchema,
  registerSchema,
  teamSplitRequestSchema,
  voteSchema,
} from "../src/schemas";

describe("loginSchema", () => {
  it("email이 정확히 'admin' 리터럴이면 이메일 형식 검증을 우회한다", () => {
    const result = loginSchema.safeParse({ email: "admin", password: "admin" });
    expect(result.success).toBe(true);
  });

  it("일반 이메일도 정상 통과한다", () => {
    const result = loginSchema.safeParse({
      email: "son@example.com",
      password: "password123",
    });
    expect(result.success).toBe(true);
  });

  it("'admin'이 아닌 비-이메일 문자열은 거부한다", () => {
    const result = loginSchema.safeParse({
      email: "not-an-email",
      password: "x",
    });
    expect(result.success).toBe(false);
  });
});

describe("registerSchema — admin 예외가 절대 존재하지 않는다", () => {
  it("email='admin'은 회원가입에서 거부된다(이메일 형식이 아니므로)", () => {
    const result = registerSchema.safeParse({
      email: "admin",
      password: "password123",
      name: "관리자",
      teamName: "테스트팀",
    });
    expect(result.success).toBe(false);
  });

  it("초대코드와 팀 이름을 동시에 주면 거부된다(상호 배타)", () => {
    const result = registerSchema.safeParse({
      email: "son@example.com",
      password: "password123",
      name: "영선",
      inviteCode: "A7K2QP9X",
      teamName: "수요풋살",
    });
    expect(result.success).toBe(false);
  });

  it("초대코드나 팀 이름이 둘 다 없어도 거부된다", () => {
    const result = registerSchema.safeParse({
      email: "son@example.com",
      password: "password123",
      name: "영선",
    });
    expect(result.success).toBe(false);
  });

  it("정상 입력(초대코드 합류)은 통과한다", () => {
    const result = registerSchema.safeParse({
      email: "son@example.com",
      password: "password123",
      name: "영선",
      inviteCode: "A7K2QP9X",
    });
    expect(result.success).toBe(true);
  });
});

describe("checkinSchema — discriminatedUnion(SELF/ADMIN)", () => {
  it("SELF는 추가 필드 없이 통과한다", () => {
    expect(checkinSchema.safeParse({ source: "SELF" }).success).toBe(true);
  });

  it("ADMIN은 userId(uuid)가 필요하다", () => {
    expect(checkinSchema.safeParse({ source: "ADMIN" }).success).toBe(false);
    expect(
      checkinSchema.safeParse({
        source: "ADMIN",
        userId: "11111111-1111-1111-1111-111111111111",
      }).success,
    ).toBe(true);
  });

  it("알 수 없는 source는 거부된다", () => {
    expect(checkinSchema.safeParse({ source: "UNKNOWN" }).success).toBe(false);
  });
});

describe("voteSchema", () => {
  it("guestCount는 0~3 범위만 허용한다", () => {
    expect(
      voteSchema.safeParse({ status: "GOING", guestCount: 0 }).success,
    ).toBe(true);
    expect(
      voteSchema.safeParse({ status: "GOING", guestCount: 3 }).success,
    ).toBe(true);
    expect(
      voteSchema.safeParse({ status: "GOING", guestCount: 4 }).success,
    ).toBe(false);
    expect(
      voteSchema.safeParse({ status: "GOING", guestCount: -1 }).success,
    ).toBe(false);
  });

  it("guestCount 생략 시 기본값 0이 채워진다", () => {
    const result = voteSchema.parse({ status: "UNDECIDED" });
    expect(result.guestCount).toBe(0);
  });
});

describe("teamSplitRequestSchema", () => {
  it("teamCount 생략 시 기본값 'auto'가 채워진다", () => {
    const result = teamSplitRequestSchema.parse({});
    expect(result.teamCount).toBe("auto");
    expect(result.seed).toBeNull();
    expect(result.excludeUserIds).toEqual([]);
  });

  it("teamCount는 2·3·'auto'만 허용한다", () => {
    expect(teamSplitRequestSchema.safeParse({ teamCount: 4 }).success).toBe(
      false,
    );
  });
});

describe("createFeedbackSchema", () => {
  it("title·content 길이 제한을 지킨다", () => {
    expect(
      createFeedbackSchema.safeParse({ title: "", content: "내용" }).success,
    ).toBe(false);
    expect(
      createFeedbackSchema.safeParse({
        title: "제목",
        content: "a".repeat(2001),
      }).success,
    ).toBe(false);
    expect(
      createFeedbackSchema.safeParse({ title: "제목", content: "내용" })
        .success,
    ).toBe(true);
  });
});

describe("createAppFeedbackSchema — F5-4 앱 자체 피드백(개발자 전용, 쓰기 전용)", () => {
  it("content 1~2000자만 허용한다", () => {
    expect(createAppFeedbackSchema.safeParse({ content: "" }).success).toBe(
      false,
    );
    expect(
      createAppFeedbackSchema.safeParse({ content: "a".repeat(2001) }).success,
    ).toBe(false);
    expect(
      createAppFeedbackSchema.safeParse({ content: "좋아요" }).success,
    ).toBe(true);
  });
});
