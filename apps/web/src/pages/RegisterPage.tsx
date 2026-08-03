/** 회원가입 — 초대코드 합류 ↔ 새 팀 생성 토글(상호 배타, API.md 3장) */
import { useState } from "react";
import { Link, Navigate } from "react-router";
import { SocialLoginButtons } from "../components/SocialLoginButtons";
import { useRegister } from "../hooks/useAuth";
import { extractErrorMessage } from "../lib/api";
import { useAuthStore } from "../stores/auth.store";

type Mode = "JOIN" | "CREATE";

export function RegisterPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [mode, setMode] = useState<Mode>("JOIN");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [teamName, setTeamName] = useState("");
  const register = useRegister();

  if (accessToken) return <Navigate to="/" replace />;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    register.mutate({
      email,
      password,
      name,
      ...(mode === "JOIN" ? { inviteCode } : { teamName }),
    });
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        <h1 className="mb-4 text-lg font-bold">회원가입</h1>

        <div className="mb-4 flex rounded-full bg-[var(--surface-2)] p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setMode("JOIN")}
            className={`flex-1 rounded-full py-1.5 transition ${mode === "JOIN" ? "bg-[var(--surface)] shadow-sm" : "text-[var(--text-muted)]"}`}
          >
            초대코드로 합류
          </button>
          <button
            type="button"
            onClick={() => setMode("CREATE")}
            className={`flex-1 rounded-full py-1.5 transition ${mode === "CREATE" ? "bg-[var(--surface)] shadow-sm" : "text-[var(--text-muted)]"}`}
          >
            새 팀 만들기
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="이름">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={30}
              className={inputCls}
            />
          </Field>
          <Field label="이메일">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={inputCls}
            />
          </Field>
          <Field label="비밀번호 (8자 이상)">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              maxLength={64}
              className={inputCls}
            />
          </Field>

          {mode === "JOIN" ? (
            <Field label="초대코드 (8자)">
              <input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                required
                minLength={8}
                maxLength={8}
                className={inputCls}
              />
            </Field>
          ) : (
            <Field label="팀 이름">
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                required
                minLength={2}
                maxLength={40}
                className={inputCls}
              />
            </Field>
          )}

          {register.isError && (
            <p className="text-xs text-[var(--rose)]">
              {extractErrorMessage(register.error, "회원가입에 실패했습니다.")}
            </p>
          )}

          <button
            type="submit"
            disabled={register.isPending}
            className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-bold text-white transition disabled:opacity-50"
          >
            {register.isPending ? "가입 중..." : "가입하기"}
          </button>
        </form>

        <div className="my-4 flex items-center gap-2 text-[10px] text-[var(--text-faint)]">
          <div className="h-px flex-1 bg-[var(--border)]" />
          또는
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>

        {/* 입력된 초대코드/팀 이름을 그대로 쿼리로 실어 보낸다 — 값이 없으면 버튼 비활성화 */}
        <SocialLoginButtons
          intent={mode === "JOIN" ? "join" : "create"}
          inviteCode={inviteCode}
          teamName={teamName}
          disabled={
            register.isPending ||
            (mode === "JOIN"
              ? inviteCode.length !== 8
              : teamName.trim().length < 2)
          }
        />

        <p className="mt-5 text-center text-xs text-[var(--text-muted)]">
          이미 계정이 있으신가요?{" "}
          <Link
            to="/login"
            className="font-semibold text-[var(--accent-strong)]"
          >
            로그인
          </Link>
        </p>
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
        {label}
      </label>
      {children}
    </div>
  );
}
