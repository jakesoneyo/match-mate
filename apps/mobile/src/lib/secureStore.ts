/**
 * refresh token 저장소 — RN에는 HttpOnly 쿠키가 없으므로, 웹의 쿠키 역할을
 * `expo-secure-store`(iOS Keychain/Android Keystore 기반)가 대신한다. accessToken은
 * 여기 두지 않는다(메모리에만 — auth.store.ts 참고, 웹과 동일 원칙).
 *
 * `expo-secure-store`는 웹 플랫폼을 지원하지 않는다(공식 문서 명시) — 이 앱의 배포
 * 대상은 iOS/Android뿐이지만, 이번 라운드 검증에 Expo 웹 타겟(Playwright)을 쓰므로
 * 웹에서만 비영구 메모리로 대체한다(탭 새로고침 시 사라짐 — 네이티브 경로는 전혀 안 건드림).
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const REFRESH_TOKEN_KEY = "mm_refresh_token";

// 웹 전용 비영구 폴백(검증 편의) — 네이티브에서는 절대 쓰이지 않는다
let webOnlyMemoryFallback: string | null = null;

export async function getStoredRefreshToken(): Promise<string | null> {
  if (Platform.OS === "web") return webOnlyMemoryFallback;
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function setStoredRefreshToken(token: string): Promise<void> {
  if (Platform.OS === "web") {
    webOnlyMemoryFallback = token;
    return;
  }
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

export async function clearStoredRefreshToken(): Promise<void> {
  if (Platform.OS === "web") {
    webOnlyMemoryFallback = null;
    return;
  }
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}
