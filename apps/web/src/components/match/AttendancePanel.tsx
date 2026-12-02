/**
 * 참석 투표 + 출석 체크 섹션(PLAN D-3). 낙관적 업데이트 없이 서버 응답/소켓 이벤트로만
 * 갱신한다 — 버튼 클릭 즉시 화면을 바꾸지 않고 뮤테이션 완료를 기다린다(카운트 어긋남 방지).
 */
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { VoteStatus } from "@match-mate/shared";
import { useCheckin, useNonVoters, useVote } from "../../hooks/useAttendance";
import { extractErrorMessage } from "../../lib/api";
import { POSITION_LABEL, VOTE_STATUS_LABEL } from "../../lib/format";
import type { MatchBoard } from "../../types/api";

const VOTE_OPTIONS: VoteStatus[] = ["GOING", "UNDECIDED", "NOT_GOING"];

export function AttendancePanel({
  matchId,
  board,
  isAdmin,
}: {
  matchId: string;
  board: MatchBoard;
  isAdmin: boolean;
}) {
  const vote = useVote(matchId);
  const checkin = useCheckin(matchId);
  const nonVoters = useNonVoters(matchId, isAdmin);
  const [draftStatus, setDraftStatus] = useState<VoteStatus>(
    board.attendance.myVote?.status ?? "UNDECIDED",
  );
  const [draftGuests, setDraftGuests] = useState(
    board.attendance.myVote?.guestCount ?? 0,
  );

  const { counts } = board.attendance;
  // 서버도 종료된 매치의 투표를 거부한다 — 버튼을 미리 막아 에러 왕복을 없앤다
  const voteClosed =
    board.match.status === "FINISHED" || board.match.status === "CANCELED";

  function submitVote() {
    vote.mutate({ status: draftStatus, guestCount: draftGuests });
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-base font-bold">이번 주 매치 출석</h2>
        <span className="rounded-full bg-[var(--accent-tint)] px-2.5 py-1 text-xs font-bold text-[var(--accent-strong)]">
          실시간 집계
        </span>
      </div>

      <div className="mb-3 flex items-baseline gap-2">
        <span className="text-3xl font-extrabold tabular-nums">
          {counts.going + counts.guests}
        </span>
        <span className="text-sm text-[var(--text-muted)]">
          명 확정 (게스트 {counts.guests}명 포함)
        </span>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <VoteStat label="GOING" value={counts.going} tone="accent" />
        <VoteStat label="UNDECIDED" value={counts.undecided} tone="amber" />
        <VoteStat label="NOT GOING" value={counts.notGoing} tone="rose" />
        <VoteStat label="미투표" value={counts.notVoted} tone="muted" />
      </div>

      <div className="rounded-xl border border-[var(--border)] p-3.5">
        <p className="mb-2 text-xs font-bold text-[var(--text-muted)]">
          내 투표
        </p>
        <div className="mb-3 flex gap-2">
          {VOTE_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setDraftStatus(opt)}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                draftStatus === opt
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--surface-2)] text-[var(--text-muted)]"
              }`}
            >
              {VOTE_STATUS_LABEL[opt]}
            </button>
          ))}
        </div>

        {draftStatus === "GOING" && (
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-[var(--text-muted)]">동반 게스트 수</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="게스트 수 감소"
                onClick={() => setDraftGuests((n) => Math.max(0, n - 1))}
                className="rounded-full bg-[var(--surface-2)] p-1.5"
              >
                <Minus size={14} />
              </button>
              <span className="w-4 text-center font-bold tabular-nums">
                {draftGuests}
              </span>
              <button
                type="button"
                aria-label="게스트 수 증가"
                onClick={() => setDraftGuests((n) => Math.min(3, n + 1))}
                className="rounded-full bg-[var(--surface-2)] p-1.5"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        )}

        {vote.isError && (
          <p className="mb-2 text-xs text-[var(--rose)]">
            {extractErrorMessage(vote.error, "투표 반영에 실패했습니다.")}
          </p>
        )}

        <button
          type="button"
          onClick={submitVote}
          disabled={vote.isPending || voteClosed}
          className="w-full rounded-lg bg-[var(--text)] py-2 text-xs font-bold text-[var(--bg)] disabled:opacity-50"
        >
          {voteClosed
            ? "투표 마감"
            : vote.isPending
              ? "반영 중..."
              : "투표 반영"}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--border)] p-3.5">
        <div>
          <p className="text-xs font-bold text-[var(--text-muted)]">
            출석 체크
          </p>
          <p className="text-xs text-[var(--text-faint)]">
            {board.checkin.checkedInCount}명 체크 · 지각{" "}
            {board.checkin.lateCount}명
          </p>
        </div>
        <button
          type="button"
          onClick={() => checkin.mutate({ source: "SELF" })}
          disabled={board.checkin.myCheckedIn || checkin.isPending}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          {board.checkin.myCheckedIn ? "체크 완료" : "본인 출석 체크"}
        </button>
      </div>

      {isAdmin && (
        <AdminRoster
          matchId={matchId}
          board={board}
          nonVoterNames={nonVoters.data?.items ?? []}
        />
      )}
    </section>
  );
}

function VoteStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "accent" | "amber" | "rose" | "muted";
}) {
  const toneClass = {
    accent: "text-[var(--accent-strong)]",
    amber: "text-[var(--amber)]",
    rose: "text-[var(--rose)]",
    muted: "text-[var(--text-muted)]",
  }[tone];
  return (
    <div className="rounded-xl border border-[var(--border)] py-2.5 text-center">
      <p className={`text-xl font-extrabold tabular-nums ${toneClass}`}>
        {value}
      </p>
      <p className="mt-0.5 text-[0.65rem] font-bold tracking-wide text-[var(--text-faint)]">
        {label}
      </p>
    </div>
  );
}

/** ADMIN 전용 — 미투표자 확인 + 참석 확정자 대리 출석 체크(API.md 6장) */
function AdminRoster({
  matchId,
  board,
  nonVoterNames,
}: {
  matchId: string;
  board: MatchBoard;
  nonVoterNames: Array<{ id: string; name: string }>;
}) {
  const checkin = useCheckin(matchId);
  const checkedIds = new Set(board.checkin.items.map((i) => i.userId));
  const goingVoters = board.attendance.votes.filter(
    (v) => v.status === "GOING",
  );

  return (
    <div className="mt-4 space-y-3">
      {nonVoterNames.length > 0 && (
        <div className="rounded-xl bg-[var(--surface-2)] p-3">
          <p className="mb-1.5 text-xs font-bold text-[var(--text-muted)]">
            미투표자 ({nonVoterNames.length}명)
          </p>
          <p className="text-xs text-[var(--text-faint)]">
            {nonVoterNames.map((u) => u.name).join(", ")}
          </p>
        </div>
      )}

      <div>
        <p className="mb-1.5 text-xs font-bold text-[var(--text-muted)]">
          참석 확정자 대리 출석 체크
        </p>
        <ul className="space-y-1">
          {goingVoters.map((v) => {
            const checked = checkedIds.has(v.user.id);
            return (
              <li
                key={v.user.id}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--surface-2)]"
              >
                <span>
                  {v.user.name}{" "}
                  <span className="text-xs text-[var(--text-faint)]">
                    {POSITION_LABEL[v.user.position]}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={checked || checkin.isPending}
                  onClick={() =>
                    checkin.mutate({ source: "ADMIN", userId: v.user.id })
                  }
                  className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs font-bold disabled:opacity-40"
                >
                  {checked ? "체크됨" : "체크"}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
