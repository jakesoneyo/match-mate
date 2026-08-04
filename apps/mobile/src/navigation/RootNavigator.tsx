/**
 * 인증된 상태의 루트 스택 — 탭 네비게이터 위에 매치 상세를 푸시 화면으로 얹는다
 * (웹의 `/matches/:id`와 동일 역할, 탭이 아니라 대시보드/매치 목록에서 진입).
 */
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { MatchDetailScreen } from "../screens/MatchDetailScreen";
import { AppTabs } from "./AppTabs";
import type { RootStackParamList } from "./types";

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Tabs"
        component={AppTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="MatchDetail"
        component={MatchDetailScreen}
        options={{ title: "매치 상세" }}
      />
    </Stack.Navigator>
  );
}
