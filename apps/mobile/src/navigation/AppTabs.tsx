/**
 * 인증된 상태의 하단 탭 6개(대시보드·매치·랭킹·채팅·건의함·팀관리+마이페이지). 아이콘은 새
 * 아이콘 라이브러리를 추가하지 않고 텍스트 이모지로 충분히 구분한다(ponytail).
 */
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Text } from "react-native";
import { ChatScreen } from "../screens/ChatScreen";
import { DashboardScreen } from "../screens/DashboardScreen";
import { FeedbackScreen } from "../screens/FeedbackScreen";
import { MatchesScreen } from "../screens/MatchesScreen";
import { RankingsScreen } from "../screens/RankingsScreen";
import { TeamScreen } from "../screens/TeamScreen";
import type { AppTabParamList } from "./types";

const Tab = createBottomTabNavigator<AppTabParamList>();

const TAB_ICON: Record<keyof AppTabParamList, string> = {
  Dashboard: "🏠",
  Matches: "⚽",
  Rankings: "🏆",
  Chat: "💬",
  Feedback: "📝",
  Team: "👥",
};

const TAB_LABEL: Record<keyof AppTabParamList, string> = {
  Dashboard: "대시보드",
  Matches: "매치",
  Rankings: "랭킹",
  Chat: "채팅",
  Feedback: "건의함",
  Team: "팀관리",
};

export function AppTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerTitle: TAB_LABEL[route.name as keyof AppTabParamList],
        tabBarLabel: TAB_LABEL[route.name as keyof AppTabParamList],
        tabBarIcon: () => (
          <Text style={{ fontSize: 18 }}>
            {TAB_ICON[route.name as keyof AppTabParamList]}
          </Text>
        ),
        tabBarActiveTintColor: "#F97316",
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Matches" component={MatchesScreen} />
      <Tab.Screen name="Rankings" component={RankingsScreen} />
      <Tab.Screen name="Chat" component={ChatScreen} />
      <Tab.Screen name="Feedback" component={FeedbackScreen} />
      <Tab.Screen name="Team" component={TeamScreen} />
    </Tab.Navigator>
  );
}
