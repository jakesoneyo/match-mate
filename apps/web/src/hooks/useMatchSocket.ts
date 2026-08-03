/**
 * ⭐ 이 프로젝트 프론트의 핵심 훅(PLAN D-2). 매치 룸에 조인하고, 서버가 보내는 6개
 * 이벤트로 `['match', id, 'board']` 캐시를 부분/전체 갱신한다. 쓰기는 전부 REST이고
 * 이 훅은 오직 캐시 동기화만 한다(API.md 13장).
 *
 * 재연결 계약(SC-18): `connect` 핸들러가 최초 연결과 재연결 모두를 타므로, 룸 재가입 +
 * board 스냅샷 재조회 두 줄이 "끊긴 동안 유실된 이벤트"를 DB 진실로 덮어쓴다.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  SOCKET_EVENTS,
  type AttendanceUpdatedPayload,
  type BracketUpdatedPayload,
  type CheckinUpdatedPayload,
  type MomProgressPayload,
  type MomRevealedPayload,
  type TeamsAssignedPayload,
} from "@match-mate/shared";
import type { QueryClient } from "@tanstack/react-query";
import { refreshAccessToken } from "../lib/api";
import { createMatchSocket } from "../lib/socket";
import { useAuthStore } from "../stores/auth.store";
import { matchBoardKey } from "./useMatchBoard";
import { TEAM_MEMBERS_KEY } from "./useTeamMembers";
import type { AttendanceVoteRow, MatchBoard, TeamMember } from "../types/api";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

/**
 * `changed`(userId·status·guestCount)만으로 투표 행을 패치한다. 처음 투표하는 사람은
 * payload에 이름이 없으므로 `useTeamMembers` 캐시(팀 관리 화면이 이미 warm-up)에서
 * 보완하고, 그마저 없으면 이번 이벤트는 건너뛴다 — 다음 재연결 스냅샷(SC-18)이 채운다.
 */
export function applyAttendanceChanged(
  votes: AttendanceVoteRow[],
  changed: AttendanceUpdatedPayload["changed"],
  queryClient: QueryClient,
): AttendanceVoteRow[] {
  if (!changed) return votes;
  const nowIso = new Date().toISOString();
  const idx = votes.findIndex((v) => v.user.id === changed.userId);
  if (idx >= 0) {
    const next = [...votes];
    next[idx] = {
      ...next[idx],
      status: changed.status,
      guestCount: changed.guestCount,
      updatedAt: nowIso,
    };
    return next;
  }
  const members =
    queryClient.getQueryData<{ members: TeamMember[] }>(TEAM_MEMBERS_KEY)
      ?.members ?? [];
  const member = members.find((m) => m.id === changed.userId);
  if (!member) return votes;
  return [
    ...votes,
    {
      user: {
        id: member.id,
        name: member.name,
        position: member.position,
        rating: member.rating,
      },
      status: changed.status,
      guestCount: changed.guestCount,
      updatedAt: nowIso,
    },
  ];
}

export function useMatchSocket(matchId: string | undefined) {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const myUserId = useAuthStore((s) => s.user?.id);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (!matchId || !accessToken) return;

    const queryKey = matchBoardKey(matchId);
    const socket = createMatchSocket(accessToken);
    let disposed = false;

    async function handleAuthFailure() {
      if (refreshingRef.current || disposed) return;
      refreshingRef.current = true;
      try {
        const newToken = await refreshAccessToken();
        // 토큰이 바뀌면 이 effect가 재실행되어 새 소켓으로 교체된다(무한 재시도 없음, SC-19)
        useAuthStore.getState().setAccessToken(newToken);
      } catch {
        useAuthStore.getState().clear();
      } finally {
        refreshingRef.current = false;
      }
    }

    socket.on("connect", () => {
      setStatus("connected");
      socket.emit(SOCKET_EVENTS.MATCH_JOIN, { matchId });
      // ⭐ SC-18의 전부: 재연결 시 DB 스냅샷으로 유실된 이벤트를 덮어쓴다
      void queryClient.invalidateQueries({ queryKey });
    });

    socket.on("disconnect", () => setStatus("disconnected"));

    socket.on("connect_error", () => {
      setStatus("disconnected");
      // 미들웨어 인증 거부 시 socket.active === false — 무한 자동 재연결을 하지 않는다(SC-19)
      if (socket.active === false) void handleAuthFailure();
    });

    socket.on(
      SOCKET_EVENTS.ATTENDANCE_UPDATED,
      (payload: AttendanceUpdatedPayload) => {
        if (payload.matchId !== matchId) return;
        queryClient.setQueryData<MatchBoard>(queryKey, (old) => {
          if (!old) return old;
          const votes = applyAttendanceChanged(
            old.attendance.votes,
            payload.changed,
            queryClient,
          );
          const myVote =
            payload.changed && payload.changed.userId === myUserId
              ? {
                  status: payload.changed.status,
                  guestCount: payload.changed.guestCount,
                }
              : old.attendance.myVote;
          return {
            ...old,
            attendance: {
              counts: payload.counts,
              guests: payload.guests.map((g) => {
                const prev = old.attendance.guests.find((p) => p.id === g.id);
                return {
                  ...g,
                  invitedBy: prev?.invitedBy ?? { id: "", name: "" },
                };
              }),
              votes,
              myVote,
            },
          };
        });
      },
    );

    socket.on(
      SOCKET_EVENTS.CHECKIN_UPDATED,
      (payload: CheckinUpdatedPayload) => {
        if (payload.matchId !== matchId) return;
        queryClient.setQueryData<MatchBoard>(queryKey, (old) => {
          if (!old) return old;
          const { changed } = payload;
          let items = old.checkin.items;
          if (changed.removed) {
            items = items.filter((i) => i.userId !== changed.userId);
          } else {
            const row = {
              userId: changed.userId,
              checkedAt: changed.checkedAt,
              isLate: changed.isLate,
              source: changed.source,
            };
            const idx = items.findIndex((i) => i.userId === changed.userId);
            items =
              idx >= 0
                ? items.map((i, j) => (j === idx ? row : i))
                : [...items, row];
          }
          return {
            ...old,
            checkin: {
              checkedInCount: payload.checkedInCount,
              lateCount: payload.lateCount,
              myCheckedIn:
                changed.userId === myUserId
                  ? !changed.removed
                  : old.checkin.myCheckedIn,
              items,
            },
          };
        });
      },
    );

    socket.on(SOCKET_EVENTS.TEAMS_ASSIGNED, (payload: TeamsAssignedPayload) => {
      if (payload.matchId !== matchId) return;
      queryClient.setQueryData<MatchBoard>(queryKey, (old) => {
        if (!old) return old;
        // 늦게 도착한 오래된 이벤트는 버린다(버전 필드로 순서 역전 방어, API.md 13장 규칙4)
        if (payload.teamsVersion <= old.match.teamsVersion) return old;
        return {
          ...old,
          match: {
            ...old.match,
            teamsVersion: payload.teamsVersion,
            squadCount: payload.squads.length,
          },
          teamSplit: {
            teamsVersion: payload.teamsVersion,
            metrics: payload.metrics,
            squads: payload.squads,
          },
        };
      });
    });

    socket.on(
      SOCKET_EVENTS.BRACKET_UPDATED,
      (payload: BracketUpdatedPayload) => {
        if (payload.matchId !== matchId) return;
        queryClient.setQueryData<MatchBoard>(queryKey, (old) =>
          old
            ? {
                ...old,
                bracket: {
                  games: payload.games,
                  nextGame: payload.nextGame,
                  standings: payload.standings,
                },
              }
            : old,
        );
      },
    );

    socket.on(SOCKET_EVENTS.MOM_PROGRESS, (payload: MomProgressPayload) => {
      if (payload.matchId !== matchId) return;
      queryClient.setQueryData<MatchBoard>(queryKey, (old) =>
        old
          ? {
              ...old,
              mom: {
                ...old.mom,
                status: old.mom.status === "NOT_OPEN" ? "OPEN" : old.mom.status,
                votedCount: payload.votedCount,
                eligibleCount: payload.eligibleCount,
              },
            }
          : old,
      );
    });

    socket.on(SOCKET_EVENTS.MOM_REVEALED, (payload: MomRevealedPayload) => {
      if (payload.matchId !== matchId) return;
      queryClient.setQueryData<MatchBoard>(queryKey, (old) =>
        old
          ? {
              ...old,
              mom: {
                ...old.mom,
                status: "REVEALED",
                result: {
                  revealedAt: payload.revealedAt,
                  totalVotes: payload.totalVotes,
                  winners: payload.winners,
                  distribution: payload.distribution,
                },
              },
            }
          : old,
      );
    });

    socket.connect();

    return () => {
      disposed = true;
      socket.emit(SOCKET_EVENTS.MATCH_LEAVE, { matchId });
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [matchId, accessToken, queryClient, myUserId]);

  return status;
}
