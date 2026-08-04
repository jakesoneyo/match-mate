/**
 * 팀 관리 페이지(PLAN D-5) — 멤버 레이팅/포지션/권한 편집(ADMIN), 초대코드 복사·재발급,
 * 조끼 색 설정, 정기 일정 설정. 조회는 전원 가능하지만 편집 컨트롤은 ADMIN에게만 보인다.
 */
import { useState } from "react";
import { Copy, RefreshCw } from "lucide-react";
import type { Position, Rating, Role } from "@match-mate/shared";
import { POSITION_LABEL } from "../lib/format";
import { useTeamMembers } from "../hooks/useTeamMembers";
import {
  useDues,
  useRegenerateInviteCode,
  useTeamSettings,
  useToggleDuesPayment,
  useUpdateJerseys,
  useUpdateMember,
  useUpdateTeamSettings,
} from "../hooks/useTeam";
import { useAuthStore } from "../stores/auth.store";

const WEEKDAY_LABEL = ["일", "월", "화", "수", "목", "금", "토"];
const RATINGS: Rating[] = ["S", "A", "B", "C"];
const POSITIONS: Position[] = ["GOLEIRO", "FIXO", "ALA", "PIVO"];

type TeamTab = "settings" | "members" | "dues";

const TEAM_TABS: { key: TeamTab; label: string }[] = [
  { key: "settings", label: "팀 설정" },
  { key: "members", label: "멤버 관리" },
  { key: "dues", label: "회비 관리" },
];

export function TeamSettingsPage() {
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");
  const { data: settings, isLoading } = useTeamSettings();
  const { data: membersData } = useTeamMembers();
  const [tab, setTab] = useState<TeamTab>("settings");

  if (isLoading || !settings) {
    return (
      <p className="py-10 text-center text-sm text-[var(--text-faint)]">
        불러오는 중...
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
        {TEAM_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex-1 rounded-xl py-2 text-sm font-bold transition ${
              tab === t.key
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--text-muted)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "settings" && (
        <>
          <InviteCodeCard inviteCode={settings.inviteCode} isAdmin={isAdmin} />
          <TeamInfoCard settings={settings} isAdmin={isAdmin} />
          <JerseysCard jerseys={settings.jerseys} isAdmin={isAdmin} />
        </>
      )}
      {tab === "members" && (
        <MembersCard members={membersData?.members ?? []} isAdmin={isAdmin} />
      )}
      {tab === "dues" && <DuesCard isAdmin={isAdmin} />}
    </div>
  );
}

function InviteCodeCard({
  inviteCode,
  isAdmin,
}: {
  inviteCode: string | null;
  isAdmin: boolean;
}) {
  const regenerate = useRegenerateInviteCode();
  if (!isAdmin || !inviteCode) return null;

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="mb-3 text-base font-bold">초대코드</h2>
      <div className="flex items-center gap-2">
        <code className="flex-1 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-sm font-bold tracking-widest">
          {inviteCode}
        </code>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(inviteCode)}
          aria-label="초대코드 복사"
          className="rounded-lg bg-[var(--surface-2)] p-2.5"
        >
          <Copy size={16} />
        </button>
        <button
          type="button"
          onClick={() => regenerate.mutate()}
          disabled={regenerate.isPending}
          aria-label="초대코드 재발급"
          className="rounded-lg bg-[var(--surface-2)] p-2.5 disabled:opacity-50"
        >
          <RefreshCw size={16} />
        </button>
      </div>
    </section>
  );
}

function TeamInfoCard({
  settings,
  isAdmin,
}: {
  settings: NonNullable<ReturnType<typeof useTeamSettings>["data"]>;
  isAdmin: boolean;
}) {
  const update = useUpdateTeamSettings();
  const [name, setName] = useState(settings.name);
  const [weekday, setWeekday] = useState(settings.regular?.weekday ?? 6);
  const [time, setTime] = useState(settings.regular?.time ?? "20:00");
  const [venueName, setVenueName] = useState(settings.regular?.venueName ?? "");
  const [venueAddress, setVenueAddress] = useState(
    settings.regular?.venueAddress ?? "",
  );
  const [lateGrace, setLateGrace] = useState(settings.lateGraceMinutes);
  const [monthlyDues, setMonthlyDues] = useState(settings.monthlyDuesAmount);

  function handleSave() {
    update.mutate({
      name,
      lateGraceMinutes: lateGrace,
      monthlyDuesAmount: monthlyDues,
      regular: {
        weekday,
        time,
        venueName: venueName || undefined,
        venueAddress: venueAddress || undefined,
      },
    });
  }

  if (!isAdmin) {
    return (
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-2 text-base font-bold">{settings.name}</h2>
        <p className="text-sm text-[var(--text-muted)]">
          정기 일정: 매주{" "}
          {settings.regular ? WEEKDAY_LABEL[settings.regular.weekday] : "-"}요일{" "}
          {settings.regular?.time} ·{" "}
          {settings.regular?.venueName ?? "장소 미정"}
        </p>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          월 회비 {settings.monthlyDuesAmount.toLocaleString()}원
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="text-base font-bold">팀 설정</h2>
      <LabeledInput label="팀 이름" value={name} onChange={setName} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
            정기 요일
          </label>
          <select
            value={weekday}
            onChange={(e) => setWeekday(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm"
          >
            {WEEKDAY_LABEL.map((label, i) => (
              <option key={i} value={i}>
                {label}요일
              </option>
            ))}
          </select>
        </div>
        <LabeledInput
          label="정기 시간 (HH:mm)"
          value={time}
          onChange={setTime}
        />
      </div>
      <LabeledInput
        label="구장 이름"
        value={venueName}
        onChange={setVenueName}
      />
      <LabeledInput
        label="구장 주소"
        value={venueAddress}
        onChange={setVenueAddress}
      />
      <LabeledInput
        label="지각 유예(분)"
        value={String(lateGrace)}
        onChange={(v) => setLateGrace(Number(v) || 0)}
        type="number"
      />
      <LabeledInput
        label="월 회비 기본액(원)"
        value={String(monthlyDues)}
        onChange={(v) => setMonthlyDues(Number(v) || 0)}
        type="number"
      />
      <button
        type="button"
        onClick={handleSave}
        disabled={update.isPending}
        className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
      >
        저장
      </button>
    </section>
  );
}

function JerseysCard({
  jerseys,
  isAdmin,
}: {
  jerseys: Array<{ squad: string; label: string; colorHex: string }>;
  isAdmin: boolean;
}) {
  const update = useUpdateJerseys();
  const [draft, setDraft] = useState(jerseys);

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="mb-3 text-base font-bold">스쿼드 조끼 색</h2>
      <div className="grid grid-cols-3 gap-3">
        {draft.map((j, i) => (
          <div
            key={j.squad}
            className="rounded-xl border border-[var(--border)] p-3 text-center"
          >
            <p className="mb-2 text-xs font-bold">{j.squad}팀</p>
            <div
              className="mx-auto mb-2 h-8 w-8 rounded-full border border-[var(--border)]"
              style={{ background: j.colorHex }}
            />
            {isAdmin ? (
              <div className="space-y-1.5">
                <input
                  value={j.label}
                  onChange={(e) => {
                    const next = [...draft];
                    next[i] = { ...j, label: e.target.value };
                    setDraft(next);
                  }}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-center text-xs"
                />
                <input
                  type="color"
                  value={j.colorHex}
                  onChange={(e) => {
                    const next = [...draft];
                    next[i] = { ...j, colorHex: e.target.value };
                    setDraft(next);
                  }}
                  className="h-7 w-full cursor-pointer rounded"
                />
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">{j.label}</p>
            )}
          </div>
        ))}
      </div>
      {isAdmin && (
        <button
          type="button"
          onClick={() =>
            update.mutate({
              jerseys: draft as [
                { squad: "A"; label: string; colorHex: string },
                { squad: "B"; label: string; colorHex: string },
                { squad: "C"; label: string; colorHex: string },
              ],
            })
          }
          disabled={update.isPending}
          className="mt-3 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          조끼 색 저장
        </button>
      )}
    </section>
  );
}

function MembersCard({
  members,
  isAdmin,
}: {
  members: Array<{
    id: string;
    name: string;
    role: Role;
    rating: Rating;
    position: Position;
    duesOverrideAmount: number | null;
    recent: { attendanceRate: number; winRate: number; games: number };
    momCount: number;
  }>;
  isAdmin: boolean;
}) {
  const update = useUpdateMember();

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <h2 className="mb-3 text-base font-bold">멤버 ({members.length}명)</h2>
      <ul className="divide-y divide-[var(--border)]">
        {members.map((m) => (
          <li
            key={m.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2.5"
          >
            <div>
              <p className="text-sm font-bold">
                {m.name}{" "}
                <span className="text-xs font-semibold text-[var(--text-faint)]">
                  {m.role === "ADMIN" ? "관리자" : "멤버"}
                </span>
              </p>
              <p className="text-xs text-[var(--text-faint)]">
                출석률 {Math.round(m.recent.attendanceRate * 100)}% · 승률{" "}
                {Math.round(m.recent.winRate * 100)}% · MOM {m.momCount}회
              </p>
            </div>
            {isAdmin ? (
              <div className="flex items-center gap-1.5">
                <select
                  value={m.rating}
                  onChange={(e) =>
                    update.mutate({
                      userId: m.id,
                      input: { rating: e.target.value as Rating },
                    })
                  }
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-1 text-xs font-bold"
                >
                  {RATINGS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={m.position}
                  onChange={(e) =>
                    update.mutate({
                      userId: m.id,
                      input: { position: e.target.value as Position },
                    })
                  }
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-1 text-xs"
                >
                  {POSITIONS.map((p) => (
                    <option key={p} value={p}>
                      {POSITION_LABEL[p]}
                    </option>
                  ))}
                </select>
                <select
                  value={m.role}
                  onChange={(e) =>
                    update.mutate({
                      userId: m.id,
                      input: { role: e.target.value as Role },
                    })
                  }
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-1 text-xs"
                >
                  <option value="MEMBER">멤버</option>
                  <option value="ADMIN">관리자</option>
                </select>
                <DuesOverrideInput
                  userId={m.id}
                  overrideAmount={m.duesOverrideAmount}
                />
              </div>
            ) : (
              <span className="text-xs font-bold text-[var(--text-muted)]">
                {m.rating} · {POSITION_LABEL[m.position]}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 개인별 회비 예외액(F8-2) — 팀 기본액과 다른 경우에만 값을 채운다. 빈 값으로 저장하면
 * `duesOverrideAmount: null`을 보내 예외를 해제한다(팀 기본액 적용으로 복귀).
 */
function DuesOverrideInput({
  userId,
  overrideAmount,
}: {
  userId: string;
  overrideAmount: number | null;
}) {
  const update = useUpdateMember();
  const [value, setValue] = useState(
    overrideAmount != null ? String(overrideAmount) : "",
  );

  function handleBlur() {
    const next = value.trim() === "" ? null : Number(value);
    if (next === overrideAmount) return;
    update.mutate({ userId, input: { duesOverrideAmount: next } });
  }

  return (
    <input
      type="number"
      value={value}
      placeholder="회비 예외액"
      onChange={(e) => setValue(e.target.value)}
      onBlur={handleBlur}
      className="w-24 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-1 text-xs"
    />
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
      />
    </div>
  );
}

/**
 * 회비 장부(F8) — 팀이 실제 쓰던 구글시트(선수×월 "ㅇ" 표시)를 그대로 옮긴 연도 그리드.
 * 열이 12개라 가로 스크롤이 필수다(다른 그리드 뷰와 같은 규칙). 셀 토글은 ADMIN만 가능하고,
 * 나머지는 O/X 읽기 전용으로 본다.
 */
function DuesCard({ isAdmin }: { isAdmin: boolean }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, isLoading } = useDues(year);
  const toggle = useToggleDuesPayment(year);
  const months = Array.from(
    { length: 12 },
    (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`,
  );

  function handleToggle(userId: string, yearMonth: string, paid: boolean) {
    if (!isAdmin || toggle.isPending) return;
    toggle.mutate({ userId, yearMonth, input: { paid: !paid } });
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold">
          회비 장부
          {data ? ` · 월 ${data.monthlyAmount.toLocaleString()}원` : ""}
        </h2>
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
      ) : data.members.length === 0 ? (
        <p className="text-sm text-[var(--text-faint)]">팀원이 없습니다.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead>
              <tr className="text-[var(--text-faint)]">
                <th className="sticky left-0 bg-[var(--surface)] px-2 py-1.5 text-left">
                  이름
                </th>
                {months.map((ym) => (
                  <th
                    key={ym}
                    className="px-1.5 py-1.5 text-center font-semibold"
                  >
                    {Number(ym.slice(5))}월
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
                    {m.overrideAmount != null && (
                      <span className="ml-1 text-[10px] font-normal text-[var(--text-faint)]">
                        ({m.overrideAmount.toLocaleString()}원)
                      </span>
                    )}
                  </td>
                  {months.map((ym) => {
                    const paid = Boolean(m.payments[ym]);
                    return (
                      <td key={ym} className="px-1.5 py-1.5 text-center">
                        <button
                          type="button"
                          disabled={!isAdmin || toggle.isPending}
                          aria-label={`${m.user.name} ${ym} 회비 ${paid ? "납부 취소" : "납부 체크"}`}
                          onClick={() => handleToggle(m.user.id, ym, paid)}
                          className={`h-6 w-6 rounded font-bold disabled:opacity-50 ${
                            paid
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--surface-2)] text-[var(--text-faint)]"
                          } ${isAdmin ? "cursor-pointer" : "cursor-default"}`}
                        >
                          {paid ? "O" : "X"}
                        </button>
                      </td>
                    );
                  })}
                  <td className="px-2 py-1.5 text-right font-bold tabular-nums">
                    {m.totalPaid.toLocaleString()}원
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
