/**
 * 팀 채팅(F7 · API.md 11b장) — 팀당 채팅방 1개, 팀원 전체가 실시간으로 공유한다.
 * 과거 메시지는 "이전 메시지 더보기" 버튼으로 커서 페이지네이션(무한스크롤 라이브러리
 * 없이 YAGNI), 새 메시지는 소켓(`useTeamChatSocket`)이 캐시에 append한다.
 */
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useSendChatMessage, useTeamChat } from "../hooks/useTeamChat";
import { useTeamChatSocket } from "../hooks/useTeamChatSocket";
import { extractErrorMessage } from "../lib/api";
import { useAuthStore } from "../stores/auth.store";
import type { ChatMessage } from "../types/api";

export function ChatPage() {
  const myUserId = useAuthStore((s) => s.user?.id);
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useTeamChat();
  useTeamChatSocket();
  const send = useSendChatMessage();
  const [content, setContent] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const loadingOlderRef = useRef(false);

  // pages는 [최신 페이지, 그 이전, ...] 순 — 뒤집어서 과거→최신으로 펼친다(useTeamChat.ts 참고)
  const messages: ChatMessage[] =
    data?.pages
      .slice()
      .reverse()
      .flatMap((p) => p.items) ?? [];

  useEffect(() => {
    if (loadingOlderRef.current) {
      // "이전 메시지 더보기"로 위쪽에 과거 메시지가 붙은 경우엔 스크롤을 유지한다
      loadingOlderRef.current = false;
      return;
    }
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  function handleLoadMore() {
    loadingOlderRef.current = true;
    void fetchNextPage();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    send.mutate({ content: trimmed }, { onSuccess: () => setContent("") });
  }

  return (
    <div className="flex h-[calc(100dvh-52px-40px-64px)] flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-4 py-3">
        <h1 className="text-base font-bold">팀 채팅</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {hasNextPage && (
          <div className="mb-3 text-center">
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={isFetchingNextPage}
              className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--surface-2)] disabled:opacity-50"
            >
              {isFetchingNextPage ? "불러오는 중..." : "이전 메시지 더보기"}
            </button>
          </div>
        )}

        {isLoading && (
          <p className="text-sm text-[var(--text-faint)]">불러오는 중...</p>
        )}
        {!isLoading && messages.length === 0 && (
          <p className="text-sm text-[var(--text-faint)]">
            아직 메시지가 없습니다. 첫 메시지를 남겨보세요.
          </p>
        )}

        <ul className="space-y-2.5">
          {messages.map((m) => {
            const mine = m.author.id === myUserId;
            return (
              <li
                key={m.id}
                className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
              >
                {!mine && (
                  <span className="mb-0.5 text-[0.7rem] font-semibold text-[var(--text-muted)]">
                    {m.author.name}
                  </span>
                )}
                <div
                  className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                    mine
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--surface-2)] text-[var(--text)]"
                  }`}
                >
                  {m.content}
                </div>
                <span className="mt-0.5 text-[0.65rem] text-[var(--text-faint)]">
                  {new Date(m.createdAt).toLocaleTimeString("ko-KR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            );
          })}
        </ul>
        <div ref={bottomRef} />
      </div>

      {send.isError && (
        <p className="px-4 pb-1 text-xs text-[var(--rose)]">
          {extractErrorMessage(send.error, "전송에 실패했습니다.")}
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[var(--border)] p-3"
      >
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={2000}
          disabled={send.isPending}
          placeholder="메시지를 입력하세요"
          className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent-ring)] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={send.isPending || !content.trim()}
          className="flex items-center justify-center rounded-xl bg-[var(--accent)] p-2.5 text-white transition disabled:opacity-50"
          aria-label="전송"
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
