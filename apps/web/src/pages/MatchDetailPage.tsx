/**
 * 매치 상세 — 헤더(킥오프·구장·상태·연결 배지) + 5개 섹션(PLAN D-2~D-5).
 * `useMatchBoard`(초기 스냅샷)와 `useMatchSocket`(실시간 부분 갱신)이 같은 캐시 키를 공유한다.
 */
import { useParams } from "react-router";
import { CrestSvg } from "../components/CrestSvg";
import { AttendancePanel } from "../components/match/AttendancePanel";
import { TeamSplitPanel } from "../components/match/TeamSplitPanel";
import { BracketPanel } from "../components/match/BracketPanel";
import { MomPanel } from "../components/match/MomPanel";
import { useMatchBoard } from "../hooks/useMatchBoard";
import { useMatchSocket } from "../hooks/useMatchSocket";
import { formatKickoff, MATCH_STATUS_LABEL } from "../lib/format";
import { useAuthStore } from "../stores/auth.store";

export function MatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: board, isLoading, isError } = useMatchBoard(id);
  const status = useMatchSocket(id);
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");

  if (isLoading) {
    return (
      <p className="py-10 text-center text-sm text-[var(--text-faint)]">
        불러오는 중...
      </p>
    );
  }
  if (isError || !board) {
    return (
      <p className="py-10 text-center text-sm text-[var(--rose)]">
        매치를 찾을 수 없습니다.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center sm:flex-row sm:text-left">
        <CrestSvg size={72} />
        <div className="flex-1">
          <h1 className="text-lg font-extrabold tracking-tight">
            {formatKickoff(board.match.kickoffAt)} 킥오프
          </h1>
          <p className="mt-0.5 text-xs font-semibold tracking-wide text-[var(--accent)]">
            {board.match.venueName ?? "장소 미정"}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--text-muted)] sm:justify-start">
            <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 font-semibold">
              {MATCH_STATUS_LABEL[board.match.status]}
            </span>
            <ConnectionBadge status={status} />
          </div>
        </div>
      </section>

      <AttendancePanel
        matchId={board.match.id}
        board={board}
        isAdmin={isAdmin}
      />
      <TeamSplitPanel
        matchId={board.match.id}
        board={board}
        isAdmin={isAdmin && board.match.status !== "FINISHED"}
      />
      <BracketPanel matchId={board.match.id} board={board} isAdmin={isAdmin} />
      <MomPanel matchId={board.match.id} board={board} />
    </div>
  );
}

function ConnectionBadge({
  status,
}: {
  status: "connecting" | "connected" | "disconnected";
}) {
  const label =
    status === "connected"
      ? "실시간 연결됨"
      : status === "connecting"
        ? "연결 중"
        : "연결 끊김";
  const dotClass =
    status === "connected"
      ? "bg-[var(--accent)] animate-pulse-live"
      : status === "connecting"
        ? "bg-[var(--amber)]"
        : "bg-[var(--rose)]";
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-[var(--accent-tint)] px-2.5 py-1 font-bold text-[var(--accent-strong)]">
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden />
      {label}
    </span>
  );
}
