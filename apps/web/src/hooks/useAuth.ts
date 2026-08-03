/**
 * 인증 관련 훅 — 로그인/회원가입/로그아웃 뮤테이션 + 앱 부팅 시 세션 복원.
 * 세션 복원은 `POST /auth/refresh`(HttpOnly 쿠키 `rt`)를 1회 호출해 access token을
 * 재발급받고, 성공하면 `/auth/me`로 사용자·팀 정보를 채운다(새로고침 대응, PLAN D-1).
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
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
 * accessToken 하나로 세션을 확정한다 — 토큰을 스토어에 먼저 반영해야 뒤이은 `/auth/me`
 * 요청의 Authorization 헤더가 채워진다(axios 인터셉터가 스토어를 읽는다). 새로고침
 * 복원(`useAuthBootstrap`)과 OAuth 콜백(`useOAuthCallback`)이 이 3줄을 공유한다.
 */
async function establishSession(accessToken: string): Promise<void> {
  useAuthStore.getState().setAccessToken(accessToken);
  const { data: me } = await api.get<MeResponse>("/auth/me");
  useAuthStore
    .getState()
    .setAuth({ accessToken, user: me.user, team: me.team });
}

/**
 * 앱 최초 마운트 시 1회만 refresh를 시도한다. 새로고침 직후에도 zustand는 비어 있으므로
 * 쿠키가 유효하면 세션을 복원하고, 아니면 로그아웃 상태로 확정한다.
 */
export function useAuthBootstrap() {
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
        await establishSession(refreshed.accessToken);
      } catch {
        setBootstrapped();
      }
    })();
  }, [setBootstrapped]);
}

export type OAuthCallbackStatus = "pending" | "success" | "error";

/**
 * `/auth/callback?accessToken=...` 또는 `?error=CODE` 를 처리한다(F6-1, 덩어리 G).
 * accessToken이 있으면 `establishSession`으로 로그인 성공 처리와 동일 경로를 태우고,
 * error면 코드만 그대로 반환해 페이지가 문구 매핑을 담당하게 한다.
 */
export function useOAuthCallback(): {
  status: OAuthCallbackStatus;
  errorCode: string | null;
} {
  const [params] = useSearchParams();
  const accessToken = params.get("accessToken");
  const errorCode = params.get("error");
  const [status, setStatus] = useState<OAuthCallbackStatus>("pending");
  const ranOnce = useRef(false);

  useEffect(() => {
    if (ranOnce.current) return;
    ranOnce.current = true;

    if (errorCode) {
      setStatus("error");
      return;
    }
    if (!accessToken) {
      setStatus("error");
      return;
    }
    (async () => {
      try {
        await establishSession(accessToken);
        setStatus("success");
      } catch {
        setStatus("error");
      }
    })();
  }, [accessToken, errorCode]);

  return { status, errorCode };
}
