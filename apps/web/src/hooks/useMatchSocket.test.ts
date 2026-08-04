/**
 * `applyAttendanceChanged` 단위 테스트 — attendance:updated 소켓 페이로드로 캐시의
 * 투표 목록을 부분 패치하는 핵심 병합 로직(useMatchSocket.ts, PLAN D-2).
 */
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { applyAttendanceChanged } from "./useMatchSocket";
import { TEAM_MEMBERS_KEY } from "./useTeamMembers";
import type { AttendanceVoteRow, TeamMember } from "../types/api";

function makeQueryClient(members: TeamMember[] = []) {
  const qc = new QueryClient();
  qc.setQueryData(TEAM_MEMBERS_KEY, { members });
  return qc;
}

describe("applyAttendanceChanged", () => {
  it("changed가 null이면 원본을 그대로 반환한다", () => {
    const votes: AttendanceVoteRow[] = [];
    expect(applyAttendanceChanged(votes, null, makeQueryClient())).toBe(votes);
  });

  it("기존 투표자의 행을 status/guestCount로 갱신한다", () => {
    const votes: AttendanceVoteRow[] = [
      {
        user: { id: "u1", name: "민준", position: "ALA", rating: "A" },
        status: "UNDECIDED",
        guestCount: 0,
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ];
    const result = applyAttendanceChanged(
      votes,
      { userId: "u1", status: "GOING", guestCount: 2 },
      makeQueryClient(),
    );
    expect(result[0].status).toBe("GOING");
    expect(result[0].guestCount).toBe(2);
    expect(result[0].user.name).toBe("민준"); // 기존 이름 정보는 보존
  });

  it("첫 투표자는 teamMembers 캐시에서 이름을 보완해 새 행을 추가한다", () => {
    const members: TeamMember[] = [
      {
        id: "u2",
        name: "서준",
        role: "MEMBER",
        rating: "B",
        position: "PIVO",
        duesOverrideAmount: null,
        recent: { attendanceRate: 0.5, winRate: 0.5, games: 4 },
        momCount: 0,
      },
    ];
    const result = applyAttendanceChanged(
      [],
      { userId: "u2", status: "GOING", guestCount: 0 },
      makeQueryClient(members),
    );
    expect(result).toHaveLength(1);
    expect(result[0].user.name).toBe("서준");
    expect(result[0].user.position).toBe("PIVO");
  });

  it("teamMembers 캐시에도 없는 첫 투표자는 정보 부족으로 건너뛴다(다음 스냅샷이 채운다)", () => {
    const result = applyAttendanceChanged(
      [],
      { userId: "unknown", status: "GOING", guestCount: 0 },
      makeQueryClient([]),
    );
    expect(result).toHaveLength(0);
  });
});
