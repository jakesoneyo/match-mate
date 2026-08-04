/**
 * 매치 보드 실시간 갱신(웹의 `apps/web/src/hooks/useMatchSocket.ts`와 동일 계약, PLAN 덩어리 H
 * Part 2-4). 매치 룸에 조인하고 6개 이벤트로 `['match', id, 'board']` 캐시를 갱신한다.
 *
 * RN 전용 추가: OS가 백그라운드에서 소켓을 강제로 끊는 일이 흔해서, `AppState`가 background→
 * active 전환을 감지하면 끊긴 소켓을 재연결하고 board 쿼리를 무효화한다(웹의 SC-18 재연결
 * 스냅샷 복구와 같은 취지 — `connect` 핸들러의 룸 재조인 + invalidate가 이미 그 역할이므로,
 * 여기서는 "끊겨 있으면 다시 connect()를 부른다"만 추가하면 된다).
 */
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import {
  SOCKET_EVENTS,
  type AttendanceUpdatedPayload,
  type BracketUpdatedPayload,
  type CheckinUpdatedPayload,
  type MomProgressPayload,
  type MomRevealedPayload,
  type TeamsAssignedPayload,
} from "@match-mate/shared";
import {
  bindConnectionLifecycle,
  createAuthenticatedSocket,
  type ConnectionStatus,
} from "../lib/socket";
import { useAuthStore } from "../stores/auth.store";
import { matchBoardKey } from "./useMatchBoard";
import type { AttendanceVoteRow, MatchBoard } from "../types/api";

export type { ConnectionStatus };

/**
 * `changed`(userId·status·guestCount)만으로 투표 행을 패치한다. 이번 라운드엔 팀 관리
 * 화면(`useTeamMembers`)이 없어 신규 투표자 이름 보완은 생략한다 — 다음 재연결 스냅샷이
 * 채운다(웹의 "멤버를 못 찾으면 건너뛴다" 분기와 같은 성격의 축소).
 */
export function applyAttendanceChanged(
  votes: AttendanceVoteRow[],
  changed: AttendanceUpdatedPayload["changed"],
): AttendanceVoteRow[] {
  if (!changed) return votes;
  const idx = votes.findIndex((v) => v.user.id === changed.userId);
  if (idx < 0) return votes;
  const next = [...votes];
  next[idx] = {
    ...next[idx],
    status: changed.status,
    guestCount: changed.guestCount,
    updatedAt: new Date().toISOString(),
  };
  return next;
}

export function useMatchSocket(matchId: string | undefined) {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const myUserId = useAuthStore((s) => s.user?.id);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const refreshingRef = useRef(false);
  const socketRef = useRef<ReturnType<typeof createAuthenticatedSocket> | null>(
    null,
  );

  useEffect(() => {
    if (!matchId || !accessToken) return;

    const queryKey = matchBoardKey(matchId);
    const socket = createAuthenticatedSocket(accessToken);
    socketRef.current = socket;
    const disposedRef = { current: false };

    bindConnectionLifecycle(socket, setStatus, refreshingRef, disposedRef);

    socket.on("connect", () => {
      setStatus("connected");
      socket.emit(SOCKET_EVENTS.MATCH_JOIN, { matchId });
      // ⭐ SC-18: 재연결 시 DB 스냅샷으로 유실된 이벤트를 덮어쓴다
      void queryClient.invalidateQueries({ queryKey });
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
      disposedRef.current = true;
      socketRef.current = null;
      socket.emit(SOCKET_EVENTS.MATCH_LEAVE, { matchId });
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [matchId, accessToken, queryClient, myUserId]);

  // 백그라운드→포그라운드 복귀 시 소켓이 끊겨 있으면 재연결 + board 재조회(SC-18과 동일 취지)
  useEffect(() => {
    if (!matchId) return;
    const currentMatchId = matchId;
    function handleAppStateChange(next: AppStateStatus) {
      if (next !== "active") return;
      const socket = socketRef.current;
      if (socket && !socket.connected) {
        socket.connect();
      }
      void queryClient.invalidateQueries({
        queryKey: matchBoardKey(currentMatchId),
      });
    }
    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );
    return () => subscription.remove();
  }, [matchId, queryClient]);

  return status;
}
