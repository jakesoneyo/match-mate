/**
 * OAuthCallbackPage 테스트(덩어리 G) — accessToken 쿼리로 세션 확정 흐름을 타는지,
 * error 쿼리로 매핑된/폴백 에러 문구를 보여주는지 확인한다.
 */
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "../stores/auth.store";
import { OAuthCallbackPage } from "./OAuthCallbackPage";

vi.mock("../lib/api", () => ({
  api: { get: vi.fn() },
}));

import { api } from "../lib/api";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/" element={<div>DASHBOARD</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("OAuthCallbackPage", () => {
  beforeEach(() => {
    useAuthStore.setState({
      accessToken: null,
      user: null,
      team: null,
      isBootstrapping: true,
    });
    vi.mocked(api.get).mockReset();
  });

  it("accessToken 쿼리가 있으면 /auth/me로 세션을 확정하고 대시보드로 이동한다", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        user: {
          id: "u1",
          email: "a@a.com",
          name: "홍길동",
          role: "MEMBER",
          rating: "B",
          position: "ALA",
        },
        team: { id: "t1", name: "우리팀", isDemo: false, inviteCode: null },
        stats: { attendanceRate: 0, momCountThisMonth: 0 },
      },
    });

    renderAt("/auth/callback?accessToken=token123");

    await waitFor(() =>
      expect(screen.getByText("DASHBOARD")).toBeInTheDocument(),
    );
    expect(useAuthStore.getState().accessToken).toBe("token123");
    expect(api.get).toHaveBeenCalledWith("/auth/me");
  });

  it("알려진 error 코드는 매핑된 문구를 보여준다", async () => {
    renderAt("/auth/callback?error=OAUTH_FAILED");
    expect(
      await screen.findByText("소셜 로그인 인증에 실패했습니다."),
    ).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("모르는 error 코드는 폴백 문구를 보여준다", async () => {
    renderAt("/auth/callback?error=SOME_UNKNOWN_CODE");
    expect(
      await screen.findByText("로그인에 실패했습니다."),
    ).toBeInTheDocument();
  });
});
