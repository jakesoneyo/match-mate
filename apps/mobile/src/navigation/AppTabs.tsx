/**
 * 인증된 상태의 하단 탭 6개(대시보드·매치·랭킹·채팅·건의함·팀관리). 아이콘은 line-style SVG
 * (`components/icons.tsx`)로 그리고, 활성 탭은 알약 배경(웹 랭킹 페이지 토글 버튼과 같은
 * 액센트 톤)으로 강조한다. 라이트/다크는 `useColorScheme()`으로 감지해 액센트 두 값만
 * 하드코딩해서 전환한다(새 테마 시스템은 만들지 않는다 — ponytail). `tabBarIcon`만 쓰면
 * react-navigation이 아이콘 전용으로 좁게 잡은 슬롯 안에서 라벨이 잘리므로, 탭 버튼 전체를
 * `tabBarButton`으로 직접 그려 아이콘+라벨이 한 알약 안에 온전히 들어가게 한다.
 */
import {
  createBottomTabNavigator,
  type BottomTabBarButtonProps,
} from "@react-navigation/bottom-tabs";
import type { ReactElement } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import {
  BallIcon,
  ChatIcon,
  HomeIcon,
  NoteIcon,
  PeopleIcon,
  TrophyIcon,
  type IconProps,
} from "../components/icons";
import { ChatScreen } from "../screens/ChatScreen";
import { DashboardScreen } from "../screens/DashboardScreen";
import { FeedbackScreen } from "../screens/FeedbackScreen";
import { MatchesScreen } from "../screens/MatchesScreen";
import { RankingsScreen } from "../screens/RankingsScreen";
import { TeamScreen } from "../screens/TeamScreen";
import type { AppTabParamList } from "./types";

const Tab = createBottomTabNavigator<AppTabParamList>();

const TAB_ICON: Record<
  keyof AppTabParamList,
  (props: IconProps) => ReactElement
> = {
  Dashboard: HomeIcon,
  Matches: BallIcon,
  Rankings: TrophyIcon,
  Chat: ChatIcon,
  Feedback: NoteIcon,
  Team: PeopleIcon,
};

const TAB_LABEL: Record<keyof AppTabParamList, string> = {
  Dashboard: "대시보드",
  Matches: "매치",
  Rankings: "랭킹",
  Chat: "채팅",
  Feedback: "건의함",
  Team: "팀관리",
};

// 앱의 실제 액센트 컬러(웹 `--accent` 토큰과 동일 값) — 라이트/다크 두 값만 하드코딩.
const ACCENT = { light: "#2f7a4f", dark: "#4f9a71" };
const ACCENT_TINT = { light: "#e3efe6", dark: "rgba(79, 154, 113, 0.16)" };
const INACTIVE = "#8A8A8A";

/**
 * 탭 버튼 전체를 직접 렌더링 — 아이콘+라벨을 하나의 알약 View로 감싸 활성 탭에 배경을 준다
 * (B안). react-navigation이 자동으로 채우는 `style`(flex 배분)은 그대로 이어받는다.
 */
function TabButton({
  name,
  accent,
  accentTint,
  style,
  onPress,
  onLongPress,
  testID,
  "aria-selected": ariaSelected,
}: BottomTabBarButtonProps & {
  name: keyof AppTabParamList;
  accent: string;
  accentTint: string;
}) {
  // BottomTabItem은 `accessibilityState`가 아니라 `aria-selected`로 포커스 여부를 넘겨준다
  // (react-navigation v7 내부 구현 — types.d.ts와 달리 실제 런타임 prop은 이 값 하나뿐). ref는
  // PlatformPressable 전용 타입이라 그대로 스프레드하면 RN Pressable과 타입이 안 맞아 필요한
  // prop만 골라 받는다.
  const focused = ariaSelected ?? false;
  const Icon = TAB_ICON[name];
  const color = focused ? accent : INACTIVE;

  return (
    <Pressable
      style={[style, styles.tabButton]}
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      accessibilityRole="button"
    >
      <View style={[styles.pill, focused && { backgroundColor: accentTint }]}>
        <Icon color={color} size={20} />
        <Text style={[styles.label, { color }]} numberOfLines={1}>
          {TAB_LABEL[name]}
        </Text>
      </View>
    </Pressable>
  );
}

export function AppTabs() {
  const scheme = useColorScheme();
  const accent = scheme === "dark" ? ACCENT.dark : ACCENT.light;
  const accentTint = scheme === "dark" ? ACCENT_TINT.dark : ACCENT_TINT.light;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => {
        const name = route.name as keyof AppTabParamList;
        return {
          headerTitle: TAB_LABEL[name],
          tabBarButton: (props) => (
            <TabButton
              {...props}
              name={name}
              accent={accent}
              accentTint={accentTint}
            />
          ),
        };
      }}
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

const styles = StyleSheet.create({
  tabButton: {
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    flexDirection: "column",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 12,
    width: "100%",
  },
  label: { fontSize: 10, fontWeight: "700" },
});
