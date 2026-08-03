/** 대시보드 — 다가오는 매치 카드(내 투표 상태·현재 인원) + 이번 달 개인 통계(PLAN D-2) */
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "react-router";
import { CrestSvg } from "../components/CrestSvg";
import { useMe } from "../hooks/useAuth";
import { useMatchList } from "../hooks/useMatches";
import {
  formatKickoff,
  MATCH_STATUS_LABEL,
  VOTE_STATUS_LABEL,
} from "../lib/format";
import { useAuthStore } from "../stores/auth.store";

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { data: me } = useMe();
  const { data: matches, isLoading } = useMatchList();

  const upcoming = (matches ?? []).filter(
    (m) => m.status === "SCHEDULED" || m.status === "LIVE",
  );

  const chartData = me
    ? [
        { name: "출석률", value: Math.round(me.stats.attendanceRate * 100) },
        { name: "이달 MOM", value: me.stats.momCountThisMonth * 20 },
      ]
    : [];

  return (
    <div className="space-y-5">
      <section className="flex items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <CrestSvg size={64} />
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">
            안녕하세요, {user?.name ?? "선수"}님
          </h1>
          <p className="text-xs font-semibold tracking-wide text-[var(--accent)]">
            ONE MORE STEP
          </p>
        </div>
      </section>

      {me && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="mb-3 text-sm font-bold">이번 달 내 활동</h2>
          <div className="mb-3 flex gap-6">
            <Stat
              label="출석률"
              value={`${Math.round(me.stats.attendanceRate * 100)}%`}
            />
            <Stat label="이달 MOM" value={`${me.stats.momCountThisMonth}회`} />
          </div>
          <div className="h-28">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ left: 8, right: 16 }}
              >
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tick={{ fontSize: 12, fill: "var(--text-muted)" }}
                />
                <Bar
                  dataKey="value"
                  fill="var(--accent)"
                  radius={6}
                  barSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-3 text-sm font-bold">다가오는 매치</h2>
        {isLoading && (
          <p className="text-sm text-[var(--text-faint)]">불러오는 중...</p>
        )}
        {!isLoading && upcoming.length === 0 && (
          <p className="text-sm text-[var(--text-faint)]">
            예정된 매치가 없습니다.
          </p>
        )}
        <ul className="space-y-2">
          {upcoming.map((m) => (
            <li key={m.id}>
              <Link
                to={`/matches/${m.id}`}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] px-4 py-3 transition hover:bg-[var(--surface-2)]"
              >
                <div>
                  <p className="text-sm font-bold">
                    {formatKickoff(m.kickoffAt)}
                  </p>
                  <p className="text-xs text-[var(--text-faint)]">
                    {m.venueName ?? "장소 미정"} ·{" "}
                    {MATCH_STATUS_LABEL[m.status]}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold text-[var(--text)]">
                    {m.counts.going + m.counts.guests}명 확정
                  </p>
                  <p className="text-[var(--text-faint)]">
                    내 투표: {m.myVote ? VOTE_STATUS_LABEL[m.myVote] : "미투표"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
    </div>
  );
}
