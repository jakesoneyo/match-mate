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
  useRegenerateInviteCode,
  useTeamSettings,
  useUpdateJerseys,
  useUpdateMember,
  useUpdateTeamSettings,
} from "../hooks/useTeam";
import { useAuthStore } from "../stores/auth.store";

const WEEKDAY_LABEL = ["일", "월", "화", "수", "목", "금", "토"];
const RATINGS: Rating[] = ["S", "A", "B", "C"];
const POSITIONS: Position[] = ["GOLEIRO", "FIXO", "ALA", "PIVO"];

export function TeamSettingsPage() {
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");
  const { data: settings, isLoading } = useTeamSettings();
  const { data: membersData } = useTeamMembers();

  if (isLoading || !settings) {
    return (
      <p className="py-10 text-center text-sm text-[var(--text-faint)]">
        불러오는 중...
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <InviteCodeCard inviteCode={settings.inviteCode} isAdmin={isAdmin} />
      <TeamInfoCard settings={settings} isAdmin={isAdmin} />
      <JerseysCard jerseys={settings.jerseys} isAdmin={isAdmin} />
      <MembersCard members={membersData?.members ?? []} isAdmin={isAdmin} />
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

  function handleSave() {
    update.mutate({
      name,
      lateGraceMinutes: lateGrace,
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
