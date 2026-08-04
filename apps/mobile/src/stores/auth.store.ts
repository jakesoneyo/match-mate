/**
 * 인증 상태 — accessToken은 웹과 동일하게 메모리(zustand)에만 둔다. refreshToken은
 * SecureStore에 있으므로 여기 들고 있지 않는다(useAuthBootstrap이 부팅 시 1회 읽는다).
 */
import { create } from "zustand";
import type { TeamBrief, UserBrief } from "../types/api";

interface AuthState {
  accessToken: string | null;
  user: UserBrief | null;
  team: TeamBrief | null;
  /** 부팅 시 refresh 시도가 끝나지 않은 동안 true — 이 사이엔 로그인 화면을 깜빡이지 않는다 */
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
