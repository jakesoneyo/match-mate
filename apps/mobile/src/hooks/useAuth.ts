/**
 * 인증 훅 — 로그인/회원가입/로그아웃 + 부팅 시 세션 복원. 웹은 쿠키 왕복 1회로 복원하지만,
 * RN은 SecureStore의 refreshToken을 바디에 실어 `/auth/refresh`를 호출한다(Part 1 모바일 분기).
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { LoginInput, RegisterInput } from "@match-mate/shared";
import { api } from "../lib/api";
import {
  clearStoredRefreshToken,
  getStoredRefreshToken,
  setStoredRefreshToken,
} from "../lib/secureStore";
import { useAuthStore } from "../stores/auth.store";
import type { AuthPayload, MeResponse } from "../types/api";

/** 대시보드 카드 밖에서도 재사용 가능하도록 노출(이번 라운드엔 대시보드가 직접 안 쓰지만 계약 유지) */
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

/** 로그인/회원가입 응답의 refreshToken을 SecureStore에 심고 스토어를 확정한다 */
async function commitAuthPayload(data: AuthPayload): Promise<void> {
  if (data.refreshToken) {
    await setStoredRefreshToken(data.refreshToken);
  }
  useAuthStore.getState().setAuth(data);
}

export function useLogin() {
  return useMutation({
    mutationFn: async (input: LoginInput) => {
      const { data } = await api.post<AuthPayload>("/auth/login", input);
      return data;
    },
    onSuccess: commitAuthPayload,
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: async (input: RegisterInput) => {
      const { data } = await api.post<AuthPayload>("/auth/register", input);
      return data;
    },
    onSuccess: commitAuthPayload,
  });
}

export function useLogout() {
  const clear = useAuthStore((s) => s.clear);
  return useMutation({
    mutationFn: async () => {
      const refreshToken = await getStoredRefreshToken();
      if (refreshToken) {
        await api.post("/auth/logout", { refreshToken });
      }
    },
    onSettled: async () => {
      await clearStoredRefreshToken();
      clear();
    },
  });
}

/**
 * 앱 최초 마운트 시 1회만 refresh를 시도한다. SecureStore에 refreshToken이 없거나
 * 만료/재사용 탐지로 거부되면 로그인 화면으로 확정한다.
 */
export function useAuthBootstrap() {
  const setBootstrapped = useAuthStore((s) => s.setBootstrapped);
  const ranOnce = useRef(false);

  useEffect(() => {
    if (ranOnce.current) return;
    ranOnce.current = true;

    (async () => {
      const storedRefreshToken = await getStoredRefreshToken();
      if (!storedRefreshToken) {
        setBootstrapped();
        return;
      }
      try {
        const { data: refreshed } = await api.post<{
          accessToken: string;
          refreshToken: string;
        }>("/auth/refresh", { refreshToken: storedRefreshToken });
        await setStoredRefreshToken(refreshed.refreshToken);
        useAuthStore.getState().setAccessToken(refreshed.accessToken);
        const { data: me } = await api.get<MeResponse>("/auth/me");
        useAuthStore.getState().setAuth({
          accessToken: refreshed.accessToken,
          user: me.user,
          team: me.team,
        });
      } catch {
        await clearStoredRefreshToken();
        setBootstrapped();
      }
    })();
  }, [setBootstrapped]);
}
