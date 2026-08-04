/**
 * 앱 루트 — QueryClientProvider + 부팅 시 세션 복원(useAuthBootstrap) + 화면 전환(nav.store).
 * 이번 라운드 스코프: 로그인/회원가입 ↔ 대시보드 ↔ 매치 상세 4개 화면만(PLAN 덩어리 H Part 2).
 */
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import {
  ActivityIndicator,
  SafeAreaView,
  StyleSheet,
  View,
} from "react-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./src/lib/queryClient";
import { useAuthBootstrap } from "./src/hooks/useAuth";
import { useAuthStore } from "./src/stores/auth.store";
import { useNavStore } from "./src/stores/nav.store";
import { LoginScreen } from "./src/screens/LoginScreen";
import { RegisterScreen } from "./src/screens/RegisterScreen";
import { DashboardScreen } from "./src/screens/DashboardScreen";
import { MatchDetailScreen } from "./src/screens/MatchDetailScreen";

function RootNavigator() {
  useAuthBootstrap();
  const accessToken = useAuthStore((s) => s.accessToken);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  const screen = useNavStore((s) => s.screen);
  const go = useNavStore((s) => s.go);

  // 로그인 화면 상태가 남아 있는 채로 accessToken이 확정되면(부팅 복원·소셜 로그인 등) 대시보드로
  // 되돌린다 — 렌더 도중 다른 스토어를 갱신하면 안 되므로(React 경고) 이펙트에서 처리한다.
  useEffect(() => {
    if (
      accessToken &&
      (screen.name === "login" || screen.name === "register")
    ) {
      go({ name: "dashboard" });
    }
  }, [accessToken, screen.name, go]);

  if (isBootstrapping) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  // 세션이 없으면 로그인/회원가입만 보여준다 — 대시보드/매치 상세로 남아 있던 화면 상태는 무시
  if (!accessToken) {
    return screen.name === "register" ? <RegisterScreen /> : <LoginScreen />;
  }

  if (screen.name === "matchDetail") {
    return <MatchDetailScreen matchId={screen.matchId} />;
  }
  if (screen.name !== "dashboard") {
    // 위 이펙트가 다음 커밋에서 'dashboard'로 되돌릴 때까지의 과도 상태 — 아무것도 그리지 않는다
    return null;
  }
  return <DashboardScreen />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="auto" />
        <RootNavigator />
      </SafeAreaView>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F7F7F5" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
