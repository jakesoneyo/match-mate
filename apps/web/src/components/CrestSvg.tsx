/**
 * 팀 크레스트 — mockup(`design/mockup-variant-a.html#crest-svg`)의 방패 구조는 그대로 두되,
 * 팀 이름은 로고 파일 없이 실제 소속 팀(useAuthStore)에서 읽어 매 팀마다 다르게 렌더한다.
 * 링+방패+이니셜 모노그램 + 아크 텍스트(팀명) 구성. 크기만 다르게 재사용한다.
 */
import { useAuthStore } from "../stores/auth.store";

interface CrestSvgProps {
  size?: number;
  className?: string;
}

/** 팀명에서 모노그램 이니셜 3글자를 뽑는다 — "한발더FC" → "한·발·더" */
function initialsOf(teamName: string) {
  return teamName.slice(0, 3).split("").join("·");
}

export function CrestSvg({ size = 84, className }: CrestSvgProps) {
  const teamName = useAuthStore((s) => s.team?.name) ?? "MATCH MATE";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label={`${teamName} 팀 배지`}
      className={className}
    >
      <defs>
        <path id="crestArcTop" d="M38,104 A62,62 0 0 1 162,104" fill="none" />
      </defs>
      <circle
        cx="100"
        cy="100"
        r="94"
        fill="var(--surface-2)"
        stroke="var(--accent)"
        strokeWidth="3"
      />
      <circle
        cx="100"
        cy="100"
        r="82"
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth="1"
      />
      <path
        d="M100,58 L134,70 L134,108 Q134,140 100,154 Q66,140 66,108 L66,70 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
        opacity="0.85"
      />
      <text
        fontSize="15"
        fontWeight="800"
        letterSpacing="2"
        fill="currentColor"
        textAnchor="middle"
      >
        <tspan x="100" y="107">
          {initialsOf(teamName)}
        </tspan>
      </text>
      <text
        fontSize="13"
        fontWeight="700"
        letterSpacing="2"
        fill="var(--accent)"
      >
        <textPath href="#crestArcTop" startOffset="50%" textAnchor="middle">
          {teamName}
        </textPath>
      </text>
    </svg>
  );
}

/** 상단 플랫폼 스트립의 미니 크레스트 — 같은 방패 실루엣을 단순화한 버전(mockup과 동일 구조) */
export function MiniCrestSvg({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle
        cx="20"
        cy="20"
        r="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        opacity="0.35"
      />
      <path
        d="M20 10 L28 13.5 L28 21 Q28 28 20 31 Q12 28 12 21 L12 13.5 Z"
        fill="var(--accent)"
        opacity="0.9"
      />
    </svg>
  );
}
