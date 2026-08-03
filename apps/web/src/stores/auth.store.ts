/**
 * 인증 상태 — accessToken은 절대 localStorage에 두지 않고 메모리(zustand)에만 둔다.
 * 새로고침 시 복원은 `useAuthBootstrap`이 `/auth/refresh` 쿠키 왕복 1회로 처리한다.
 */
import { create } from "zustand";
import type { TeamBrief, UserBrief } from "../types/api";

interface AuthState {
  accessToken: string | null;
  user: UserBrief | null;
  team: TeamBrief | null;
  /** 앱 부팅 시 refresh 시도가 아직 끝나지 않은 동안 true — 이 사이엔 보호 라우트를 렌더하지 않는다 */
  isBootstrapping: boolean;
  setAuth: (auth: {
    accessToken: string;
    user: UserBrief;
    team: TeamBrief;
  }) => void;
  setAccessToken: (token: string) => void;
  setBootstrapped: () => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  team: null,
  isBootstrapping: true,
  setAuth: ({ accessToken, user, team }) =>
    set({ accessToken, user, team, isBootstrapping: false }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setBootstrapped: () => set({ isBootstrapping: false }),
  clear: () =>
    set({ accessToken: null, user: null, team: null, isBootstrapping: false }),
}));
