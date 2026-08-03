/**
 * 포지션 픽토그램(mockup의 4개 심볼 그대로) — 팀 분할 로스터에서 이름 옆에 붙는 작은 아이콘.
 * 올림픽 픽토그램풍 스틱 피겨, currentColor 단색.
 */
import type { Position } from "@match-mate/shared";

const PATHS: Record<Position, string> = {
  GOLEIRO: "M12 7v8M12 9L4 6.5M12 9l8-2.5M12 15l-4.5 6.5M12 15l4.5 6.5",
  PIVO: "M12 7v8.5M12 9.5L8 13M12 9.5l4 3.5M12 15.5L9 21.5M12 15.5l3 6",
  ALA: "M7.6 7.4l5.9 5.1M9 8.6L4 11.5M11.5 10.8l5-2.3M13.5 12.5l-3 6.5M13.5 12.5l6 3",
  FIXO: "M12 8.8v5.2M12 10l-6 2M12 10l6 2M12 14l-5.5 5.5M12 14l5.5 5.5",
};

const HEAD_CENTER: Record<Position, { cx: number; cy: number }> = {
  GOLEIRO: { cx: 12, cy: 4.4 },
  PIVO: { cx: 12, cy: 4.4 },
  ALA: { cx: 7.6, cy: 4.8 },
  FIXO: { cx: 12, cy: 6.2 },
};

export function PositionIcon({
  position,
  className,
}: {
  position: Position;
  className?: string;
}) {
  const head = HEAD_CENTER[position];
  return (
    <svg
      viewBox="0 0 24 24"
      className={className ?? "h-4 w-4"}
      aria-hidden="true"
    >
      <circle cx={head.cx} cy={head.cy} r="2.1" fill="currentColor" />
      <path
        d={PATHS[position]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {position === "PIVO" && (
        <circle
          cx="17.5"
          cy="20.5"
          r="1.6"
          stroke="currentColor"
          strokeWidth="2"
          fill="none"
        />
      )}
    </svg>
  );
}
