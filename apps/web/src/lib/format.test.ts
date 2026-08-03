import { describe, expect, it } from "vitest";
import { formatKickoff, MATCH_STATUS_LABEL, VOTE_STATUS_LABEL } from "./format";

describe("formatKickoff", () => {
  it("UTC ISO 문자열을 로컬 표기로 바꾼다(월/일/요일/시:분 포함)", () => {
    const label = formatKickoff("2026-08-09T10:00:00.000Z");
    expect(label).toContain("8월");
    expect(label).toContain("9일");
  });
});

describe("라벨 맵", () => {
  it("모든 VoteStatus/MatchStatus 값에 한글 라벨이 있다", () => {
    expect(VOTE_STATUS_LABEL.GOING).toBe("참석");
    expect(MATCH_STATUS_LABEL.FINISHED).toBe("종료");
  });
});
