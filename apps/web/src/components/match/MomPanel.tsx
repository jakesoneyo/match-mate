/**
 * MOM(Man of the Match) 익명 투표 섹션(PLAN D-5). 투표 후에는 "완료" 상태만 보여주고
 * 누굴 찍었는지는 절대 되돌려주지 않는다(API.md 9장). 개봉 결과는 공동 수상을 배열로 표시한다.
 */
import { useState } from "react";
import { Trophy, X } from "lucide-react";
import { useMomVote } from "../../hooks/useMom";
import { useTeamMembers } from "../../hooks/useTeamMembers";
import { extractErrorMessage } from "../../lib/api";
import { useAuthStore } from "../../stores/auth.store";
import type { MatchBoard } from "../../types/api";

export function MomPanel({
  matchId,
  board,
}: {
  matchId: string;
  board: MatchBoard;
}) {
  const { mom, checkin, attendance } = board;
  const myUserId = useAuthStore((s) => s.user?.id);
  const [modalOpen, setModalOpen] = useState(false);

  if (mom.status === "NOT_OPEN") return null;

  const canVote =
    mom.status === "OPEN" &&
    !mom.iVoted &&
    checkin.myCheckedIn &&
    Boolean(myUserId);

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="flex items-center gap-1.5 text-base font-bold">
          <Trophy size={16} className="text-[var(--accent)]" /> MOM (Man of the
          Match)
        </h2>
      </div>

      {mom.status === "OPEN" && (
        <>
          <div className="mb-3">
            <div className="mb-1 flex justify-between text-xs text-[var(--text-muted)]">
              <span>투표 진행률</span>
              <span className="tabular-nums">
                {mom.votedCount} / {mom.eligibleCount}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{
                  width: `${mom.eligibleCount > 0 ? (mom.votedCount / mom.eligibleCount) * 100 : 0}%`,
                }}
              />
            </div>
          </div>

          {mom.iVoted ? (
            <p className="rounded-lg bg-[var(--accent-tint)] px-3 py-2 text-center text-sm font-bold text-[var(--accent-strong)]">
              투표 완료
            </p>
          ) : (
            <button
              type="button"
              disabled={!canVote}
              onClick={() => setModalOpen(true)}
              className="w-full rounded-lg bg-[var(--accent)] py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {checkin.myCheckedIn
                ? "MOM 투표하기"
                : "출석 체크 후 투표할 수 있습니다"}
            </button>
          )}
        </>
      )}

      {mom.status === "REVEALED" && mom.result && (
        <div className="space-y-3">
          <div className="rounded-xl bg-[var(--accent-tint)] p-4 text-center">
            <p className="mb-1 text-xs font-bold text-[var(--accent-strong)]">
              {mom.result.winners.length > 1 ? "공동 수상" : "수상"}
            </p>
            <p className="text-lg font-extrabold">
              {mom.result.winners.map((w) => w.user.name).join(" · ")}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              총 {mom.result.totalVotes}표 중{" "}
              {mom.result.winners[0]?.voteCount ?? 0}표
            </p>
          </div>
          {mom.result.distribution && (
            <ul className="space-y-1 text-sm">
              {mom.result.distribution.map((d) => (
                <li key={d.user.id} className="flex justify-between">
                  <span>{d.user.name}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">
                    {d.voteCount}표
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {mom.status === "SKIPPED" && (
        <p className="text-sm text-[var(--text-faint)]">
          투표가 없어 이번 매치는 MOM이 없습니다.
        </p>
      )}

      {modalOpen && (
        <MomVoteModal
          matchId={matchId}
          checkedInUserIds={checkin.items.map((i) => i.userId)}
          votes={attendance.votes}
          myUserId={myUserId}
          onClose={() => setModalOpen(false)}
        />
      )}
    </section>
  );
}

function MomVoteModal({
  matchId,
  checkedInUserIds,
  votes,
  myUserId,
  onClose,
}: {
  matchId: string;
  checkedInUserIds: string[];
  votes: MatchBoard["attendance"]["votes"];
  myUserId: string | undefined;
  onClose: () => void;
}) {
  const momVote = useMomVote(matchId);
  const { data: teamMembers } = useTeamMembers();
  const nameById = new Map<string, string>();
  for (const m of teamMembers?.members ?? []) nameById.set(m.id, m.name);
  for (const v of votes) nameById.set(v.user.id, v.user.name);

  const candidates = checkedInUserIds
    .filter((id) => id !== myUserId)
    .map((id) => ({ id, name: nameById.get(id) ?? "이름 미상" }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[var(--surface)] p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">누구에게 투표할까요?</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-1 text-[var(--text-faint)] hover:bg-[var(--surface-2)]"
          >
            <X size={18} />
          </button>
        </div>
        {momVote.isError && (
          <p className="mb-2 text-xs text-[var(--rose)]">
            {extractErrorMessage(momVote.error, "투표에 실패했습니다.")}
          </p>
        )}
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {candidates.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={momVote.isPending}
                onClick={() =>
                  momVote.mutate(c.id, { onSuccess: () => onClose() })
                }
                className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--surface-2)] disabled:opacity-50"
              >
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
