import { describe, expect, it } from "vitest";
import { SOCKET_EVENTS } from "../src/socket-events";

describe("SOCKET_EVENTS", () => {
  it("클라이언트→서버 이벤트는 룸 입/퇴장 2개뿐이다(NFR R-4)", () => {
    expect(SOCKET_EVENTS.MATCH_JOIN).toBe("match:join");
    expect(SOCKET_EVENTS.MATCH_LEAVE).toBe("match:leave");
  });

  it("서버→클라이언트 이벤트명이 API.md 13-3과 일치한다", () => {
    expect(SOCKET_EVENTS.ATTENDANCE_UPDATED).toBe("attendance:updated");
    expect(SOCKET_EVENTS.CHECKIN_UPDATED).toBe("checkin:updated");
    expect(SOCKET_EVENTS.TEAMS_ASSIGNED).toBe("teams:assigned");
    expect(SOCKET_EVENTS.BRACKET_UPDATED).toBe("bracket:updated");
    expect(SOCKET_EVENTS.MOM_PROGRESS).toBe("mom:progress");
    expect(SOCKET_EVENTS.MOM_REVEALED).toBe("mom:revealed");
  });
});
