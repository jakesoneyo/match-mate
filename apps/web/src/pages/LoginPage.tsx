/** 로그인 화면 — MATCH MATE가 주인공(공유 진입점, DESIGN.md 브랜딩 구조) + 데모 로그인 버튼 */
import { useState } from "react";
import { Link, Navigate } from "react-router";
import { CrestSvg } from "../components/CrestSvg";
import { SocialLoginButtons } from "../components/SocialLoginButtons";
import { DEMO_CREDENTIALS, useLogin } from "../hooks/useAuth";
import { extractErrorMessage } from "../lib/api";
import { useAuthStore } from "../stores/auth.store";

export function LoginPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useLogin();

  if (accessToken) return <Navigate to="/" replace />;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    login.mutate({ email, password });
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <div className="mb-1 flex items-center gap-1.5 text-sm font-bold tracking-wide text-[var(--text)]">
          <img
            src="/logo.svg"
            alt=""
            className="h-5 w-5 rounded-md"
            aria-hidden
          />
          MATCH MATE
        </div>
        <CrestSvg size={56} />
        <p className="text-xs text-[var(--text-faint)]">
          풋살팀 운영을 위한 워크스페이스
        </p>
      </div>

      <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
        <h1 className="mb-4 text-lg font-bold">로그인</h1>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              이메일
            </label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              비밀번호
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
          </div>

          {login.isError && (
            <p className="text-xs text-[var(--rose)]">
              {extractErrorMessage(login.error, "로그인에 실패했습니다.")}
            </p>
          )}

          <button
            type="submit"
            disabled={login.isPending}
            className="w-full rounded-xl bg-[var(--text)] py-2.5 text-sm font-bold text-[var(--bg)] transition disabled:opacity-50"
          >
            {login.isPending ? "로그인 중..." : "로그인"}
          </button>
        </form>

        <div className="my-4 flex items-center gap-2 text-[10px] text-[var(--text-faint)]">
          <div className="h-px flex-1 bg-[var(--border)]" />
          또는
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>

        <SocialLoginButtons intent="login" disabled={login.isPending} />

        <div className="my-4 h-px bg-[var(--border)]" />

        <button
          type="button"
          onClick={() => login.mutate(DEMO_CREDENTIALS)}
          disabled={login.isPending}
          className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-bold text-white transition hover:bg-[var(--accent-strong)] disabled:opacity-50"
        >
          회원가입 없이 둘러보기
        </button>
        <p className="mt-2 text-center text-xs text-[var(--text-faint)]">
          회원가입 없이 체험해 볼 수 있습니다.
        </p>

        <p className="mt-5 text-center text-xs text-[var(--text-muted)]">
          팀이 있으신가요?{" "}
          <Link
            to="/register"
            className="font-semibold text-[var(--accent-strong)]"
          >
            회원가입
          </Link>
        </p>
      </div>
    </div>
  );
}
