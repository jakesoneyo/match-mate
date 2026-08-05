/**
 * 매치 목록 페이지(PLAN D-2, 대시보드에는 "다가오는 매치"만 있어 지난 매치를 볼 방법이 없었다).
 * `GET /matches`(기본 범위 오늘 −30일~+30일)를 상태 필터와 함께 불러와 지난 매치·다가오는 매치로 나눠 보여준다.
 */
import { useState } from "react";
import { Plus } from "lucide-react";
import type { MatchStatus } from "@match-mate/shared";
import { MatchRow } from "../components/MatchRow";
import { CreateMatchModal } from "../components/match/CreateMatchModal";
import { useMatchList } from "../hooks/useMatches";
import { MATCH_STATUS_LABEL } from "../lib/format";
import { useAuthStore } from "../stores/auth.store";
import type { MatchListItem } from "../types/api";

const STATUS_FILTERS: Array<{ value: MatchStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "전체" },
  { value: "SCHEDULED", label: MATCH_STATUS_LABEL.SCHEDULED },
  { value: "LIVE", label: MATCH_STATUS_LABEL.LIVE },
  { value: "FINISHED", label: MATCH_STATUS_LABEL.FINISHED },
  { value: "CANCELED", label: MATCH_STATUS_LABEL.CANCELED },
];

export function MatchesPage() {
  const [status, setStatus] = useState<MatchStatus | "ALL">("ALL");
  const [showCreate, setShowCreate] = useState(false);
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");
  const { data: matches, isLoading } = useMatchList(
    status === "ALL" ? undefined : { status },
  );

  const now = Date.now();
  const upcoming = (matches ?? [])
    .filter((m) => new Date(m.kickoffAt).getTime() >= now)
    .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt));
  const past = (matches ?? [])
    .filter((m) => new Date(m.kickoffAt).getTime() < now)
    .sort((a, b) => b.kickoffAt.localeCompare(a.kickoffAt));

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-lg font-extrabold tracking-tight">매치</h1>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-white"
            >
              <Plus size={14} /> 새 매치 만들기
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatus(f.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                status === f.value
                  ? "bg-[var(--accent-tint)] text-[var(--accent-strong)]"
                  : "bg-[var(--surface-2)] text-[var(--text-muted)] hover:opacity-80"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </section>

      <MatchListSection
        title="다가오는 매치"
        matches={upcoming}
        isLoading={isLoading}
        emptyText="예정된 매치가 없습니다."
      />
      <MatchListSection
        title="지난 매치"
        matches={past}
        isLoading={isLoading}
        emptyText="지난 매치가 없습니다."
      />

      {showCreate && <CreateMatchModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}

function MatchListSection({
  title,
  matches,
  isLoading,
  emptyText,
}: {
  title: string;
  matches: MatchListItem[];
  isLoading: boolean;
  emptyText: string;
}) {
  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="mb-3 text-sm font-bold">{title}</h2>
      {isLoading && (
        <p className="text-sm text-[var(--text-faint)]">불러오는 중...</p>
      )}
      {!isLoading && matches.length === 0 && (
        <p className="text-sm text-[var(--text-faint)]">{emptyText}</p>
      )}
      <ul className="space-y-2">
        {matches.map((m) => (
          <li key={m.id}>
            <MatchRow match={m} />
          </li>
        ))}
      </ul>
    </section>
  );
}
