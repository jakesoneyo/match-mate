/** 날짜/라벨 포맷 유틸(웹 `apps/web/src/lib/format.ts`와 동일) — 서버는 항상 UTC ISO 문자열을 주고, 표시만 로컬 타임존으로 한다 */

const KICKOFF_FORMATTER = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatKickoff(iso: string): string {
  return KICKOFF_FORMATTER.format(new Date(iso));
}

export const VOTE_STATUS_LABEL: Record<string, string> = {
  GOING: "참석",
  NOT_GOING: "불참",
  UNDECIDED: "미정",
};

export const MATCH_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "예정",
  LIVE: "진행중",
  FINISHED: "종료",
  CANCELED: "취소",
};

export const POSITION_LABEL: Record<string, string> = {
  GOLEIRO: "골키퍼",
  FIXO: "픽소",
  ALA: "알라",
  PIVO: "피보",
};
