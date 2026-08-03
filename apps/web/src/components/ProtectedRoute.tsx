/** 보호 라우트 — 부팅 중엔 아무것도 렌더하지 않고, 세션이 없으면 로그인으로 보낸다 */
import { Navigate, Outlet } from "react-router";
import { useAuthStore } from "../stores/auth.store";

export function ProtectedRoute() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);

  if (isBootstrapping) {
    return (
      <div className="flex h-dvh items-center justify-center text-sm text-[var(--text-faint)]">
        불러오는 중...
      </div>
    );
  }
  if (!accessToken) return <Navigate to="/login" replace />;
  return <Outlet />;
}
