/** 랭킹 페이지(PLAN D-5) — 월간 MOM 랭킹 · 기간별 출석률 랭킹 */
import { useMomRanking, useAttendanceRanking } from "../hooks/useRankings";

export function RankingsPage() {
  const mom = useMomRanking();
  const attendance = useAttendanceRanking();

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-3 text-base font-bold">
          월간 MOM 랭킹 {mom.data ? `(${mom.data.month})` : ""}
        </h2>
        {mom.data?.items.length === 0 && (
          <p className="text-sm text-[var(--text-faint)]">
            이번 달 기록이 없습니다.
          </p>
        )}
        <ol className="space-y-1">
          {mom.data?.items.map((item) => (
            <li
              key={item.user.id}
              className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm"
            >
              <span className="flex items-center gap-2">
                <span className="w-5 text-center font-extrabold text-[var(--text-faint)]">
                  {item.rank}
                </span>
                {item.user.name}
              </span>
              <span className="font-bold tabular-nums">{item.momCount}회</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-3 text-base font-bold">출석률 랭킹 (최근 90일)</h2>
        {attendance.data?.length === 0 && (
          <p className="text-sm text-[var(--text-faint)]">기록이 없습니다.</p>
        )}
        <ul className="space-y-1">
          {attendance.data?.map((item) => (
            <li
              key={item.user.id}
              className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm"
            >
              <span className="flex items-center gap-2">
                <span className="w-5 text-center font-extrabold text-[var(--text-faint)]">
                  {item.rank}
                </span>
                {item.user.name}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                {item.attended}/{item.opportunities} · 지각 {item.lateCount}
              </span>
              <span className="font-bold tabular-nums">
                {Math.round(item.rate * 100)}%
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
