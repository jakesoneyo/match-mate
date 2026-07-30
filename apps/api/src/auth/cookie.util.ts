/**
 * refresh 쿠키 설정/해제. `Path=/auth`로 스코프를 좁혀 다른 경로 요청에 쿠키가 실리지 않게 한다.
 * `SameSite=None`은 웹(Vercel)·API(Render)가 다른 사이트라 불가피하다 — 대신 `/auth/refresh`가
 * 커스텀 헤더(X-Client-Type)를 강제해 CSRF를 막는다(ARCHITECTURE 3-2).
 */
import type { Response } from 'express';

export const REFRESH_COOKIE_NAME = 'rt';

export function setRefreshCookie(
  res: Response,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/auth',
    expires: expiresAt,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/auth',
  });
}
