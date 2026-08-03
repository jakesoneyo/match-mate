/**
 * 매치 목록 한 줄(대시보드의 "다가오는 매치" 카드와 매치 목록 페이지가 공유하는 행 UI).
 * 클릭 시 매치 상세로 이동한다.
 */
import { Link } from "react-router";
import type { MatchListItem } from "../types/api";
import {
  formatKickoff,
  MATCH_STATUS_LABEL,
  VOTE_STATUS_LABEL,
} from "../lib/format";

export function MatchRow({ match }: { match: MatchListItem }) {
  return (
    <Link
      to={`/matches/${match.id}`}
      className="flex items-center justify-between rounded-xl border border-[var(--border)] px-4 py-3 transition hover:bg-[var(--surface-2)]"
    >
      <div>
        <p className="text-sm font-bold">{formatKickoff(match.kickoffAt)}</p>
        <p className="text-xs text-[var(--text-faint)]">
          {match.venueName ?? "장소 미정"} · {MATCH_STATUS_LABEL[match.status]}
        </p>
      </div>
      <div className="text-right text-xs">
        <p className="font-bold text-[var(--text)]">
          {match.counts.going + match.counts.guests}명 확정
        </p>
        <p className="text-[var(--text-faint)]">
          내 투표: {match.myVote ? VOTE_STATUS_LABEL[match.myVote] : "미투표"}
        </p>
      </div>
    </Link>
  );
}
