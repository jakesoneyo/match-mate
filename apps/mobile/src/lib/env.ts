/** 환경변수 — Expo는 `EXPO_PUBLIC_` 접두사가 붙은 변수만 클라이언트 번들에 인라인한다. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";
