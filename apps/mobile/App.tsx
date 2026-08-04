/**
 * 앱 루트 — QueryClientProvider + 부팅 시 세션 복원(useAuthBootstrap) + 인증 여부에 따른
 * 네비게이터 스위칭(웹의 `ProtectedRoute`와 동일 개념). 화면이 6개 탭 + 매치 상세로 늘어나
 * 임시 zustand 라우팅(nav.store)을 정식 네비게이션(@react-navigation)으로 교체했다.
 */
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./src/lib/queryClient";
import { useAuthBootstrap } from "./src/hooks/useAuth";
import { useAuthStore } from "./src/stores/auth.store";
import { AuthNavigator } from "./src/navigation/AuthNavigator";
import { RootNavigator } from "./src/navigation/RootNavigator";

function AppSwitcher() {
  useAuthBootstrap();
  const accessToken = useAuthStore((s) => s.accessToken);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);

  if (isBootstrapping) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  // 인증 여부에 따라 네비게이터 자체를 스위칭한다 — accessToken이 채워지면(로그인/가입/
  // OAuth/부팅 복원 어느 경로든) 자동으로 탭 네비게이터로 전환된다.
  return accessToken ? <RootNavigator /> : <AuthNavigator />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <NavigationContainer>
          <StatusBar style="auto" />
          <AppSwitcher />
        </NavigationContainer>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F7F5",
  },
});
