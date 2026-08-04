/**
 * 소셜 로그인 3종(F6-1) — 시스템 브라우저(`expo-web-browser`)로 백엔드 리다이렉트
 * 엔드포인트를 열고, 앱 커스텀 URL 스킴(`matchmate://auth/callback`, app.json의
 * `scheme`이자 백엔드 `MOBILE_APP_SCHEME` 기본값)으로 콜백을 받는다(웹의
 * `OAuthCallbackPage`/`useOAuthCallback`과 동등한 처리, Part 1의 F6 모바일 분기 참고).
 *
 * 알려진 한계: Expo Go에서는 커스텀 스킴 대신 `exp://` 프록시 URL이 쓰여 백엔드가
 * 고정 리다이렉트하는 `matchmate://`와 어긋난다 — 이 플로우는 standalone/dev client
 * 빌드를 전제로 한다(README "known limitations" 참고).
 */
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { api } from "../lib/api";
import { API_BASE_URL } from "../lib/env";
import { setStoredRefreshToken } from "../lib/secureStore";
import { useAuthStore } from "../stores/auth.store";
import type { MeResponse } from "../types/api";

// 웹 표시용과 동일 에러 코드 매핑(auth.controller.ts redirectWithError 참고)
export const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  OAUTH_PROVIDER_DISABLED: "이 소셜 로그인은 현재 설정되어 있지 않습니다.",
  INVALID_PROVIDER: "지원하지 않는 소셜 로그인입니다.",
  OAUTH_FAILED: "소셜 로그인 인증에 실패했습니다.",
  EMAIL_LINKED_TO_PASSWORD_ACCOUNT:
    "이미 이메일/비밀번호로 가입된 계정입니다. 이메일로 로그인해주세요.",
  OAUTH_ACCOUNT_NOT_FOUND:
    "연동된 계정을 찾을 수 없습니다. 회원가입을 먼저 진행해주세요.",
  INVALID_INVITE_CODE: "초대코드가 유효하지 않습니다.",
  EMAIL_TAKEN: "이미 사용 중인 이메일입니다.",
  INVALID_OAUTH_STATE: "요청이 만료되었거나 위조되었습니다. 다시 시도해주세요.",
};

export type OAuthProvider = "google" | "kakao" | "naver";
export type OAuthIntent = "login" | "join" | "create";

export type OAuthLoginResult =
  | { status: "success" }
  | { status: "error"; code: string }
  | { status: "cancel" };

const REDIRECT_URI = Linking.createURL("auth/callback");

export async function startOAuthLogin(params: {
  provider: OAuthProvider;
  intent: OAuthIntent;
  inviteCode?: string;
  teamName?: string;
}): Promise<OAuthLoginResult> {
  const query = new URLSearchParams({
    intent: params.intent,
    client: "mobile",
  });
  if (params.intent === "join" && params.inviteCode) {
    query.set("inviteCode", params.inviteCode);
  }
  if (params.intent === "create" && params.teamName) {
    query.set("teamName", params.teamName);
  }
  const authUrl = `${API_BASE_URL}/auth/oauth/${params.provider}?${query.toString()}`;

  const result = await WebBrowser.openAuthSessionAsync(authUrl, REDIRECT_URI);
  if (result.type !== "success" || !result.url) {
    return { status: "cancel" };
  }

  const { queryParams } = Linking.parse(result.url);
  const error = queryParams?.error;
  const accessToken = queryParams?.accessToken;
  const refreshToken = queryParams?.refreshToken;

  if (typeof error === "string") {
    return { status: "error", code: error };
  }
  if (typeof accessToken !== "string" || typeof refreshToken !== "string") {
    return { status: "error", code: "OAUTH_FAILED" };
  }

  await setStoredRefreshToken(refreshToken);
  useAuthStore.getState().setAccessToken(accessToken);
  const { data: me } = await api.get<MeResponse>("/auth/me");
  useAuthStore
    .getState()
    .setAuth({ accessToken, user: me.user, team: me.team });
  return { status: "success" };
}
