/**
 * F5-4 — 팀내 건의함과 별개인, 개발자에게 보내는 앱 자체 피드백. 쓰기 전용(목록 화면 없음).
 * 네비게이션 하단의 작은 링크에서 열리는 모달 하나가 전부다.
 */
import { useState } from "react";
import { X } from "lucide-react";
import { useCreateAppFeedback } from "../hooks/useAppFeedback";
import { useModalDismiss } from "../hooks/useModalDismiss";
import { extractErrorMessage } from "../lib/api";

export function AppFeedbackModal({ onClose }: { onClose: () => void }) {
  const [content, setContent] = useState("");
  const [done, setDone] = useState(false);
  const { mutate, isPending, error } = useCreateAppFeedback();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (content.trim().length === 0) return;
    mutate({ content: content.trim() }, { onSuccess: () => setDone(true) });
  }

  const dismiss = useModalDismiss(onClose);

  return (
    <div
      {...dismiss}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[var(--surface)] p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">앱에 대한 의견 보내기</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full p-1 text-[var(--text-faint)] hover:bg-[var(--surface-2)]"
          >
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div className="py-6 text-center text-sm text-[var(--text-muted)]">
            소중한 의견 감사합니다. 제출이 완료됐어요.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={2000}
              rows={5}
              placeholder="MATCH MATE 앱 자체에 대한 의견을 자유롭게 남겨주세요."
              className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            />
            {error && (
              <p className="text-xs text-[var(--rose)]">
                {extractErrorMessage(error, "제출에 실패했습니다.")}
              </p>
            )}
            <button
              type="submit"
              disabled={isPending || content.trim().length === 0}
              className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-bold text-white transition disabled:opacity-50"
            >
              {isPending ? "보내는 중..." : "보내기"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
