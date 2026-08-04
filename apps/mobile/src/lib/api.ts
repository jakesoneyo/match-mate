/**
 * axios 인스턴스 — 웹(`apps/web/src/lib/api.ts`)과 같은 401 재시도 계약이지만, 쿠키가
 * 없는 RN에서는 SecureStore의 refreshToken을 바디로 실어 `/auth/refresh`를 호출한다
 * (백엔드의 X-Client-Type: mobile 분기, PLAN 덩어리 H Part 1).
 */
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { API_BASE_URL } from "./env";
import {
  clearStoredRefreshToken,
  getStoredRefreshToken,
  setStoredRefreshToken,
} from "./secureStore";
import { useAuthStore } from "../stores/auth.store";
import type { ApiErrorBody } from "../types/api";

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "X-Client-Type": "mobile" },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

// refresh 진행 중 401이 동시에 여러 개 터져도 실제 요청은 한 번만 나가게 공유한다(웹과 동일 패턴)
let refreshPromise: Promise<string> | null = null;

/** 소켓 훅(`useMatchSocket`)도 재사용 — 실패하면 저장된 refreshToken도 지운다(재사용 불가 토큰) */
export async function refreshAccessToken(): Promise<string> {
  refreshPromise ??= (async () => {
    const storedRefreshToken = await getStoredRefreshToken();
    if (!storedRefreshToken) throw new Error("NO_REFRESH_TOKEN");
    try {
      const res = await axios.post<{
        accessToken: string;
        refreshToken: string;
      }>(
        `${API_BASE_URL}/auth/refresh`,
        { refreshToken: storedRefreshToken },
        { headers: { "X-Client-Type": "mobile" } },
      );
      await setStoredRefreshToken(res.data.refreshToken);
      return res.data.accessToken;
    } catch (e) {
      await clearStoredRefreshToken();
      throw e;
    }
  })().finally(() => {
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

/** 서버 표준 에러 바디에서 사람이 읽을 메시지를 뽑아낸다(API.md 2-1, 웹과 동일) */
export function extractErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiErrorBody | undefined;
    if (body?.message) return body.message;
  }
  return fallback;
}
