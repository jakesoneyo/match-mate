/**
 * 관리자용 수동 매치 생성 모달(PLAN D-2). 킥오프 일시는 필수, 장소는 선택 —
 * 팀의 정기 장소 설정값을 placeholder로 채워 매번 타이핑하지 않아도 되게 한다.
 */
import { useState } from "react";
import { X } from "lucide-react";
import { useCreateMatch } from "../../hooks/useMatches";
import { useModalDismiss } from "../../hooks/useModalDismiss";
import { useTeamSettings } from "../../hooks/useTeam";
import { extractErrorMessage } from "../../lib/api";

/** `<input type="datetime-local">`이 받는 로컬 시각 문자열(초 단위 없음)을 기본값으로 만든다 */
function defaultLocalDateTime(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CreateMatchModal({ onClose }: { onClose: () => void }) {
  const { data: team } = useTeamSettings();
  const create = useCreateMatch();

  const [kickoffAt, setKickoffAt] = useState(defaultLocalDateTime());
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    create.mutate(
      {
        kickoffAt: new Date(kickoffAt).toISOString(),
        venueName: venueName.trim() || undefined,
        venueAddress: venueAddress.trim() || undefined,
      },
      { onSuccess: () => onClose() },
    );
  }

  const dismiss = useModalDismiss(onClose);

  return (
    <div
      {...dismiss}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[var(--surface)] p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">새 매치 만들기</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-1 text-[var(--text-faint)] hover:bg-[var(--surface-2)]"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            킥오프 일시
            <input
              type="datetime-local"
              required
              value={kickoffAt}
              onChange={(e) => setKickoffAt(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
          </label>

          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            장소명 (선택)
            <input
              type="text"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              maxLength={60}
              placeholder={team?.regular?.venueName ?? "예: OO풋살파크"}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
          </label>

          <label className="block text-xs font-semibold text-[var(--text-muted)]">
            장소 주소 (선택)
            <input
              type="text"
              value={venueAddress}
              onChange={(e) => setVenueAddress(e.target.value)}
              maxLength={160}
              placeholder={team?.regular?.venueAddress ?? "예: 서울시 ..."}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
          </label>

          {create.isError && (
            <p className="text-xs text-[var(--rose)]">
              {extractErrorMessage(create.error, "매치 생성에 실패했습니다.")}
            </p>
          )}

          <button
            type="submit"
            disabled={create.isPending}
            className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-bold text-white transition disabled:opacity-50"
          >
            {create.isPending ? "만드는 중..." : "매치 만들기"}
          </button>
        </form>
      </div>
    </div>
  );
}
