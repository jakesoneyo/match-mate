/**
 * 랭킹 페이지(PLAN D-5) — 월간 MOM 랭킹 · 기간별 출석률 랭킹 · 출석 현황 그리드(F8-e) ·
 * ⭐ 시즌 득점왕(F3-7) 3-way 토글
 */
import { useState } from "react";
import {
  useAttendanceGrid,
  useAttendanceRanking,
  useGoalRanking,
  useMomRanking,
} from "../hooks/useRankings";

type View = "ranking" | "grid" | "goals";

export function RankingsPage() {
  const [view, setView] = useState<View>("ranking");

  return (
    <div className="space-y-5">
      <div className="flex gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
        <ViewToggleButton
          label="랭킹"
          active={view === "ranking"}
          onClick={() => setView("ranking")}
        />
        <ViewToggleButton
          label="출석표"
          active={view === "grid"}
          onClick={() => setView("grid")}
        />
        <ViewToggleButton
          label="득점왕"
          active={view === "goals"}
          onClick={() => setView("goals")}
        />
      </div>
      {view === "ranking" && <RankingLists />}
      {view === "grid" && <AttendanceGridView />}
      {view === "goals" && <GoalRankingView />}
    </div>
  );
}

function ViewToggleButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-xl py-2 text-sm font-bold transition ${
        active ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)]"
      }`}
    >
      {label}
    </button>
  );
}

function RankingLists() {
  const mom = useMomRanking();
  const attendance = useAttendanceRanking();

  return (
    <>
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
    </>
  );
}

/**
 * 출석 현황 그리드(F8-e) — 팀이 실제 쓰던 구글시트(이름×날짜 1/0 표)를 그대로 옮긴다.
 * 조회 전용이라 셀 클릭이 없다 — 체크인 자체는 매치 상세 화면에서 이미 한다(F1-5).
 */
function AttendanceGridView() {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, isLoading } = useAttendanceGrid(year);

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold">출석 현황표</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="이전 연도"
            onClick={() => setYear((y) => y - 1)}
            className="rounded-lg bg-[var(--surface-2)] px-2 py-1 text-xs font-bold"
          >
            ◀
          </button>
          <span className="text-sm font-bold tabular-nums">{year}</span>
          <button
            type="button"
            aria-label="다음 연도"
            onClick={() => setYear((y) => y + 1)}
            className="rounded-lg bg-[var(--surface-2)] px-2 py-1 text-xs font-bold"
          >
            ▶
          </button>
        </div>
      </div>

      {isLoading || !data ? (
        <p className="text-sm text-[var(--text-faint)]">불러오는 중...</p>
      ) : data.matches.length === 0 ? (
        <p className="text-sm text-[var(--text-faint)]">
          이 해에는 매치 기록이 없습니다.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="text-[var(--text-faint)]">
                <th className="sticky left-0 bg-[var(--surface)] px-2 py-1.5 text-left">
                  이름
                </th>
                {data.matches.map((m) => (
                  <th
                    key={m.id}
                    className="px-1.5 py-1.5 text-center font-semibold whitespace-nowrap"
                  >
                    {new Date(m.kickoffAt).getMonth() + 1}/
                    {new Date(m.kickoffAt).getDate()}
                  </th>
                ))}
                <th className="px-2 py-1.5 text-right font-semibold">합계</th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.user.id} className="border-t border-[var(--border)]">
                  <td className="sticky left-0 bg-[var(--surface)] px-2 py-1.5 font-bold whitespace-nowrap">
                    {m.user.name}
                  </td>
                  {data.matches.map((match) => {
                    const checked = m.checkedMatchIds.includes(match.id);
                    return (
                      <td key={match.id} className="px-1.5 py-1.5 text-center">
                        <span
                          className={
                            checked
                              ? "font-bold text-[var(--accent)]"
                              : "text-[var(--text-faint)]"
                          }
                        >
                          {checked ? "O" : "X"}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-2 py-1.5 text-right font-bold tabular-nums">
                    {m.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** F3-7 — 시즌 득점왕 랭킹(득점 + 도움). 게스트는 그 매치 스코어엔 들어가지만 순위 대상은 아니다 */
function GoalRankingView() {
  const { data, isLoading } = useGoalRanking();

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="mb-3 text-base font-bold">시즌 득점왕</h2>
      {isLoading && (
        <p className="text-sm text-[var(--text-faint)]">불러오는 중...</p>
      )}
      {!isLoading && data?.length === 0 && (
        <p className="text-sm text-[var(--text-faint)]">기록이 없습니다.</p>
      )}
      <ol className="space-y-1">
        {data?.map((item) => (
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
              도움 {item.assists}
            </span>
            <span className="font-bold tabular-nums">{item.goals}골</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
