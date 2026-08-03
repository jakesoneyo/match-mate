/** 라우팅 + 전역 프로바이더(TanStack Query) 배선. 인증 부팅은 여기서 한 번만 트리거한다. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import { AppShell } from "./components/AppShell";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { useAuthBootstrap } from "./hooks/useAuth";
import { ChatPage } from "./pages/ChatPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FeedbackPage } from "./pages/FeedbackPage";
import { LoginPage } from "./pages/LoginPage";
import { MatchDetailPage } from "./pages/MatchDetailPage";
import { MatchesPage } from "./pages/MatchesPage";
import { MyPage } from "./pages/MyPage";
import { OAuthCallbackPage } from "./pages/OAuthCallbackPage";
import { RankingsPage } from "./pages/RankingsPage";
import { RegisterPage } from "./pages/RegisterPage";
import { TeamSettingsPage } from "./pages/TeamSettingsPage";

function AuthBoot() {
  useAuthBootstrap();
  return null;
}

export default function App() {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthBoot />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/auth/callback" element={<OAuthCallbackPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/matches" element={<MatchesPage />} />
              <Route path="/matches/:id" element={<MatchDetailPage />} />
              <Route path="/rankings" element={<RankingsPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/feedback" element={<FeedbackPage />} />
              <Route path="/team" element={<TeamSettingsPage />} />
              <Route path="/mypage" element={<MyPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
