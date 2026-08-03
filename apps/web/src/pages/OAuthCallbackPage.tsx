/**
 * OAuth 콜백 착지 페이지(F6-1, 덩어리 G) — 백엔드 `GET /auth/oauth/:provider/callback`이
 * `${WEB_APP_URL}/auth/callback?accessToken=...` 또는 `?error=CODE`로 리다이렉트한다.
 * 실제 세션 확정 로직은 `useOAuthCallback`(useAuth.ts)이 새로고침 복원과 공유한다.
 */
import { useEffect } from "react";
import { Navigate, Link } from "react-router";
import { useOAuthCallback } from "../hooks/useAuth";

/** 백엔드 auth.controller.ts의 redirectWithError 코드 7종 — 모르는 코드는 폴백 문구로 처리 */
const ERROR_MESSAGES: Record<string, string> = {
  OAUTH_PROVIDER_DISABLED: "이 소셜 로그인은 현재 설정되어 있지 않습니다.",
  INVALID_PROVIDER: "지원하지 않는 소셜 로그인입니다.",
  OAUTH_FAILED: "소셜 로그인 인증에 실패했습니다.",
  EMAIL_LINKED_TO_PASSWORD_ACCOUNT:
    "이미 이메일/비밀번호로 가입된 계정입니다. 이메일로 로그인해주세요.",
  OAUTH_ACCOUNT_NOT_FOUND:
    "연동된 계정을 찾을 수 없습니다. 회원가입을 먼저 진행해주세요.",
  INVALID_INVITE_CODE: "초대코드가 유효하지 않습니다.",
  EMAIL_TAKEN: "이미 사용 중인 이메일입니다.",
  INVALID_OAUTH_STATE: "요청이 만료되었거나 위조되었습니다. 다시 시도해주세요.",
};

export function OAuthCallbackPage() {
  const { status, errorCode } = useOAuthCallback();

  useEffect(() => {
    document.title = "로그인 처리 중 — MATCH MATE";
  }, []);

  if (status === "success") return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center shadow-sm">
        {status === "pending" && (
          <>
            <p className="text-sm font-semibold text-[var(--text)]">
              로그인 처리 중입니다...
            </p>
            <p className="mt-1 text-xs text-[var(--text-faint)]">
              잠시만 기다려주세요.
            </p>
          </>
        )}

        {status === "error" && (
          <>
            <p className="text-sm font-semibold text-[var(--rose)]">
              {(errorCode && ERROR_MESSAGES[errorCode]) ??
                "로그인에 실패했습니다."}
            </p>
            <Link
              to="/login"
              className="mt-4 inline-block text-xs font-semibold text-[var(--accent-strong)]"
            >
              로그인 화면으로 돌아가기
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
