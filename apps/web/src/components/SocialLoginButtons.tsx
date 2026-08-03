/**
 * 소셜 로그인 3종 버튼(구글/카카오/네이버, F6-1 · 덩어리 G). 클릭 시 axios가 아니라
 * 실제 브라우저 이동(`window.location.href`)으로 백엔드 리다이렉트 엔드포인트로
 * 넘어가야 프로바이더 콘센트 화면까지 리다이렉트가 이어진다. 로컬 환경엔 프로바이더
 * 키가 없어 503(OAUTH_PROVIDER_DISABLED)이 뜨는 것이 정상 동작이다.
 */
type Intent = "login" | "join" | "create";

interface SocialLoginButtonsProps {
  intent: Intent;
  inviteCode?: string;
  teamName?: string;
  disabled?: boolean;
}

/** 새 아이콘 라이브러리 없이 배경색만으로 프로바이더를 구분한다(ponytail — 커스텀 로고 SVG 불필요) */
const PROVIDERS = [
  {
    id: "google",
    label: "Google로 계속하기",
    className:
      "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]",
  },
  {
    id: "kakao",
    label: "카카오로 계속하기",
    className: "bg-[#FEE500] text-[#191600] hover:brightness-95",
  },
  {
    id: "naver",
    label: "네이버로 계속하기",
    className: "bg-[#03C75A] text-white hover:brightness-95",
  },
] as const;

export function SocialLoginButtons({
  intent,
  inviteCode,
  teamName,
  disabled,
}: SocialLoginButtonsProps) {
  function handleClick(provider: string) {
    const params = new URLSearchParams({ intent });
    if (intent === "join" && inviteCode) params.set("inviteCode", inviteCode);
    if (intent === "create" && teamName) params.set("teamName", teamName);
    window.location.href = `${import.meta.env.VITE_API_URL}/auth/oauth/${provider}?${params.toString()}`;
  }

  return (
    <div className="space-y-2">
      {PROVIDERS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => handleClick(p.id)}
          disabled={disabled}
          className={`w-full rounded-xl py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${p.className}`}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
