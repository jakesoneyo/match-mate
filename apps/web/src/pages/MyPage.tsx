/**
 * 마이페이지(PLAN D-2) — `GET /auth/me`로 내 프로필(이름·이메일·레이팅·포지션·역할·소속팀)을 보여준다.
 * 개인 출석률·MOM 통계는 이미 대시보드에 있으므로 여기서 중복하지 않는다.
 */
import { LogOut } from "lucide-react";
import { CrestSvg } from "../components/CrestSvg";
import { useLogout, useMe } from "../hooks/useAuth";
import { POSITION_LABEL } from "../lib/format";

export function MyPage() {
  const { data: me, isLoading, isError } = useMe();
  const logout = useLogout();

  if (isLoading) {
    return (
      <p className="py-10 text-center text-sm text-[var(--text-faint)]">
        불러오는 중...
      </p>
    );
  }
  if (isError || !me) {
    return (
      <p className="py-10 text-center text-sm text-[var(--rose)]">
        내 정보를 불러오지 못했습니다.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <section className="flex items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <CrestSvg size={64} />
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">
            {me.user.name}
          </h1>
          <p className="text-xs text-[var(--text-faint)]">{me.user.email}</p>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-3 text-sm font-bold">내 정보</h2>
        <dl className="space-y-2 text-sm">
          <ProfileRow label="레이팅" value={me.user.rating} />
          <ProfileRow label="포지션" value={POSITION_LABEL[me.user.position]} />
          <ProfileRow
            label="역할"
            value={me.user.role === "ADMIN" ? "관리자" : "멤버"}
          />
          <ProfileRow label="소속 팀" value={me.team.name} />
        </dl>
      </section>

      <button
        type="button"
        onClick={() => logout.mutate()}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-3 text-sm font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-2)]"
      >
        <LogOut size={16} /> 로그아웃
      </button>
    </div>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-[var(--border)] pb-2 last:border-0 last:pb-0">
      <dt className="text-[var(--text-muted)]">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
