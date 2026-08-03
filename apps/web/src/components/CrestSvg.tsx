/**
 * 팀 크레스트 — mockup(`design/mockup-variant-a.html#crest-svg`)의 플레이스홀더 배지를
 * 그대로 컴포넌트화했다. 실제 로고 파일이 없으므로 DESIGN.md 지침대로 이 임시 배지를 쓴다.
 * 링+방패+"O·M·S" 모노그램 + 아크 텍스트(팀명/슬로건) 구성. 크기만 다르게 재사용한다.
 */
interface CrestSvgProps {
  size?: number;
  className?: string;
}

export function CrestSvg({ size = 84, className }: CrestSvgProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label="한발더FC 팀 배지 (임시)"
      className={className}
    >
      <defs>
        <path id="crestArcTop" d="M38,104 A62,62 0 0 1 162,104" fill="none" />
        <path
          id="crestArcBottom"
          d="M158,124 A62,62 0 0 1 42,124"
          fill="none"
        />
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
          O·M·S
        </tspan>
      </text>
      <text
        fontSize="13"
        fontWeight="700"
        letterSpacing="2"
        fill="var(--accent)"
      >
        <textPath href="#crestArcTop" startOffset="50%" textAnchor="middle">
          한발더FC
        </textPath>
      </text>
      <text
        fontSize="9"
        fontWeight="700"
        letterSpacing="3"
        fill="var(--text-faint)"
      >
        <textPath href="#crestArcBottom" startOffset="50%" textAnchor="middle">
          ONE MORE STEP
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
