/**
 * 인증 관련 훅 — 로그인/회원가입/로그아웃 뮤테이션 + 앱 부팅 시 세션 복원.
 * 세션 복원은 `POST /auth/refresh`(HttpOnly 쿠키 `rt`)를 1회 호출해 access token을
 * 재발급받고, 성공하면 `/auth/me`로 사용자·팀 정보를 채운다(새로고침 대응, PLAN D-1).
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { LoginInput, RegisterInput } from "@match-mate/shared";
import { api } from "../lib/api";
import { useAuthStore } from "../stores/auth.store";
import type { AuthPayload, MeResponse } from "../types/api";

/** 대시보드의 개인 통계(출석률·이달 MOM 수) — 로그인 응답에는 없고 /auth/me에만 있다 */
export function useMe() {
  const accessToken = useAuthStore((s) => s.accessToken);
  return useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const { data } = await api.get<MeResponse>("/auth/me");
      return data;
    },
    enabled: Boolean(accessToken),
  });
}

/** 데모 로그인 버튼 전용 — CLAUDE.md 규약 문구 그대로, admin/admin 원클릭 로그인 */
export const DEMO_CREDENTIALS: LoginInput = {
  email: "admin",
  password: "admin",
};

export function useLogin() {
  const setAuth = useAuthStore((s) => s.setAuth);
  return useMutation({
    mutationFn: async (input: LoginInput) => {
      const { data } = await api.post<AuthPayload>("/auth/login", input);
      return data;
    },
    onSuccess: (data) => setAuth(data),
  });
}

export function useRegister() {
  const setAuth = useAuthStore((s) => s.setAuth);
  return useMutation({
    mutationFn: async (input: RegisterInput) => {
      const { data } = await api.post<AuthPayload>("/auth/register", input);
      return data;
    },
    onSuccess: (data) => setAuth(data),
  });
}

export function useLogout() {
  const clear = useAuthStore((s) => s.clear);
  return useMutation({
    mutationFn: async () => {
      await api.post("/auth/logout");
    },
    onSettled: () => clear(),
  });
}

/**
 * 앱 최초 마운트 시 1회만 refresh를 시도한다. 새로고침 직후에도 zustand는 비어 있으므로
 * 쿠키가 유효하면 세션을 복원하고, 아니면 로그아웃 상태로 확정한다.
 */
export function useAuthBootstrap() {
  const setAuth = useAuthStore((s) => s.setAuth);
  const setBootstrapped = useAuthStore((s) => s.setBootstrapped);
  const ranOnce = useRef(false);

  useEffect(() => {
    if (ranOnce.current) return;
    ranOnce.current = true;

    (async () => {
      try {
        const { data: refreshed } = await api.post<{ accessToken: string }>(
          "/auth/refresh",
          {},
          { headers: { "X-Client-Type": "web" } },
        );
        useAuthStore.getState().setAccessToken(refreshed.accessToken);
        const { data: me } = await api.get<MeResponse>("/auth/me");
        setAuth({
          accessToken: refreshed.accessToken,
          user: me.user,
          team: me.team,
        });
      } catch {
        setBootstrapped();
      }
    })();
  }, [setAuth, setBootstrapped]);
}
