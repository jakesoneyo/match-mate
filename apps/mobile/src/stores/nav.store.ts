/**
 * 이번 라운드 화면은 4개뿐이라 react-navigation 같은 새 의존성 없이 zustand 하나로
 * 화면 전환을 표현한다(ponytail — 화면이 늘어나면 그때 정식 네비게이션 라이브러리를 들인다).
 */
import { create } from "zustand";

export type Screen =
  | { name: "login" }
  | { name: "register" }
  | { name: "dashboard" }
  | { name: "matchDetail"; matchId: string };

interface NavState {
  screen: Screen;
  go: (screen: Screen) => void;
}

export const useNavStore = create<NavState>((set) => ({
  screen: { name: "login" },
  go: (screen) => set({ screen }),
}));
