/** 네비게이션 파라미터 타입 — 화면이 6개 탭 + 매치 상세로 늘어나 zustand 임시 라우팅을 정식 교체(웹의 라우트 구조와 동일 계층). */
import type { NavigatorScreenParams } from "@react-navigation/native";

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type AppTabParamList = {
  Dashboard: undefined;
  Matches: undefined;
  Rankings: undefined;
  Chat: undefined;
  Feedback: undefined;
  Team: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<AppTabParamList>;
  MatchDetail: { matchId: string };
};
