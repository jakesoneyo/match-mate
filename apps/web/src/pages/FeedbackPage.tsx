/**
 * 팀내 건의함(PLAN D-5 · API.md 11장) — 팀원 전체 조회 가능, 상태 변경만 ADMIN.
 * 작성자 본인 글만 보이는 방식이 아니다(F5-1).
 */
import { useState } from "react";
import type { FeedbackStatus } from "@match-mate/shared";
import {
  useCreateFeedback,
  useFeedbackList,
  useUpdateFeedbackStatus,
} from "../hooks/useFeedback";
import { extractErrorMessage } from "../lib/api";
import { useAuthStore } from "../stores/auth.store";

const STATUS_LABEL: Record<FeedbackStatus, string> = {
  NEW: "신규",
  IN_PROGRESS: "진행중",
  DONE: "완료",
};

export function FeedbackPage() {
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | undefined>(
    undefined,
  );
  const { data, isLoading } = useFeedbackList(statusFilter);
  const updateStatus = useUpdateFeedbackStatus();

  return (
    <div className="space-y-5">
      <NewFeedbackForm />

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">팀 건의함</h2>
          <select
            value={statusFilter ?? ""}
            onChange={(e) =>
              setStatusFilter(
                (e.target.value || undefined) as FeedbackStatus | undefined,
              )
            }
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs"
          >
            <option value="">전체</option>
            {(["NEW", "IN_PROGRESS", "DONE"] as FeedbackStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>

        {isLoading && (
          <p className="text-sm text-[var(--text-faint)]">불러오는 중...</p>
        )}
        {data?.items.length === 0 && (
          <p className="text-sm text-[var(--text-faint)]">
            등록된 건의가 없습니다.
          </p>
        )}

        <ul className="space-y-3">
          {data?.items.map((f) => (
            <li
              key={f.id}
              className="rounded-xl border border-[var(--border)] p-3.5"
            >
              <div className="mb-1 flex items-center justify-between">
                <h3 className="text-sm font-bold">{f.title}</h3>
                {isAdmin ? (
                  <select
                    value={f.status}
                    onChange={(e) =>
                      updateStatus.mutate({
                        id: f.id,
                        input: { status: e.target.value as FeedbackStatus },
                      })
                    }
                    className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[0.7rem] font-bold"
                  >
                    {(["NEW", "IN_PROGRESS", "DONE"] as FeedbackStatus[]).map(
                      (s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ),
                    )}
                  </select>
                ) : (
                  <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[0.7rem] font-bold text-[var(--text-muted)]">
                    {STATUS_LABEL[f.status]}
                  </span>
                )}
              </div>
              <p className="whitespace-pre-wrap text-sm text-[var(--text-muted)]">
                {f.content}
              </p>
              <p className="mt-1.5 text-[0.7rem] text-[var(--text-faint)]">
                {f.author.name} ·{" "}
                {new Date(f.createdAt).toLocaleDateString("ko-KR")}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function NewFeedbackForm() {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const create = useCreateFeedback();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    create.mutate(
      { title, content },
      {
        onSuccess: () => {
          setTitle("");
          setContent("");
        },
      },
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h2 className="text-base font-bold">건의하기</h2>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={120}
        required
        placeholder="제목"
        className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
      />
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        maxLength={2000}
        rows={3}
        required
        placeholder="내용"
        className="w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
      />
      {create.isError && (
        <p className="text-xs text-[var(--rose)]">
          {extractErrorMessage(create.error, "등록에 실패했습니다.")}
        </p>
      )}
      <button
        type="submit"
        disabled={create.isPending}
        className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
      >
        등록
      </button>
    </form>
  );
}
