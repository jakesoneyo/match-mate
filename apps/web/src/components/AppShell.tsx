/**
 * 브랜딩 구조 방안 1(DESIGN.md) — 상단 슬림 플랫폼 스트립(MATCH MATE, 항상 표시) +
 * 하단 탭 네비게이션. 매치 히어로(팀 크레스트, 크게)는 각 화면 내부에서 그린다.
 */
import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { LogOut, MessageSquarePlus } from "lucide-react";
import { MiniCrestSvg } from "./CrestSvg";
import { AppFeedbackModal } from "./AppFeedbackModal";
import { useAuthStore } from "../stores/auth.store";
import { useLogout } from "../hooks/useAuth";

const NAV_ITEMS = [
  { to: "/", label: "대시보드" },
  { to: "/matches", label: "매치" },
  { to: "/rankings", label: "랭킹" },
  { to: "/chat", label: "채팅" },
  { to: "/feedback", label: "건의함" },
  { to: "/team", label: "팀 관리" },
  { to: "/mypage", label: "마이페이지" },
];

export function AppShell() {
  const team = useAuthStore((s) => s.team);
  const logout = useLogout();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <div className="sticky top-0 z-40 flex h-[52px] items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4">
        <div className="flex items-center gap-1.5 text-sm font-bold tracking-wide whitespace-nowrap">
          <img
            src="/logo.svg"
            alt=""
            className="h-5 w-5 rounded-md"
            aria-hidden
          />
          MATCH MATE{" "}
          <small className="text-[0.68rem] font-medium text-[var(--text-faint)]">
            워크스페이스
          </small>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] py-1 pr-2.5 pl-1.5 text-sm font-semibold">
          <MiniCrestSvg />
          {team?.name ?? "팀"}
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              `rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition ${
                isActive
                  ? "bg-[var(--accent-tint)] text-[var(--accent-strong)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <main className="mx-auto max-w-3xl px-4 pt-5 pb-16">
        <Outlet />
      </main>

      <footer className="mx-auto flex max-w-3xl items-center justify-between px-4 pb-8 text-xs text-[var(--text-faint)]">
        <button
          type="button"
          onClick={() => setFeedbackOpen(true)}
          className="flex items-center gap-1 hover:text-[var(--text-muted)]"
        >
          <MessageSquarePlus size={14} /> 앱에 대한 의견 보내기
        </button>
        <button
          type="button"
          onClick={() => logout.mutate()}
          className="flex items-center gap-1 hover:text-[var(--text-muted)]"
        >
          <LogOut size={14} /> 로그아웃
        </button>
      </footer>

      {feedbackOpen && (
        <AppFeedbackModal onClose={() => setFeedbackOpen(false)} />
      )}
    </div>
  );
}
