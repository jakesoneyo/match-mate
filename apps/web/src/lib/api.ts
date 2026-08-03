/**
 * axios 인스턴스 — access 토큰은 메모리(zustand)에서 매 요청 주입한다.
 * 401 응답은 `/auth/refresh`(쿠키 `rt` 왕복)로 1회 재시도하고, 동시에 터진 401들은
 * 단일 프라미스로 합쳐서 refresh 폭주를 막는다(PLAN D-1).
 */
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { useAuthStore } from "../stores/auth.store";
import type { ApiErrorBody } from "../types/api";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

// refresh 진행 중 401이 동시에 여러 개 터져도 실제 요청은 한 번만 나가게 공유한다
let refreshPromise: Promise<string> | null = null;

/** 소켓 훅(`useMatchSocket`)도 재사용 — 미들웨어 인증 실패 시 같은 단일 프라미스로 합류시킨다 */
export async function refreshAccessToken(): Promise<string> {
  refreshPromise ??= axios
    .post<{ accessToken: string }>(
      `${import.meta.env.VITE_API_URL}/auth/refresh`,
      {},
      { withCredentials: true, headers: { "X-Client-Type": "web" } },
    )
    .then((res) => res.data.accessToken)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<ApiErrorBody>) => {
    const original = error.config as RetriableConfig | undefined;
    const isAuthEndpoint = original?.url?.includes("/auth/");

    if (
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !isAuthEndpoint
    ) {
      original._retried = true;
      try {
        const accessToken = await refreshAccessToken();
        useAuthStore.getState().setAccessToken(accessToken);
        original.headers.set("Authorization", `Bearer ${accessToken}`);
        return api(original);
      } catch {
        useAuthStore.getState().clear();
      }
    }
    return Promise.reject(error);
  },
);

/** 서버 표준 에러 바디에서 사람이 읽을 메시지를 뽑아낸다(API.md 2-1) */
export function extractErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiErrorBody | undefined;
    if (body?.message) return body.message;
  }
  return fallback;
}
