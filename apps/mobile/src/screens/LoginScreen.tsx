/** 로그인 화면 — 이메일/비밀번호 + 데모 로그인(CLAUDE.md 규약 문구 고정) + 소셜 로그인 3종 */
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { DEMO_CREDENTIALS, useLogin } from "../hooks/useAuth";
import { OAUTH_ERROR_MESSAGES, startOAuthLogin } from "../hooks/useOAuth";
import { extractErrorMessage } from "../lib/api";
import type { AuthStackParamList } from "../navigation/types";

const PROVIDERS = [
  { id: "google", label: "Google로 계속하기" },
  { id: "kakao", label: "카카오로 계속하기" },
  { id: "naver", label: "네이버로 계속하기" },
] as const;

export function LoginScreen() {
  const navigation = useNavigation<NavigationProp<AuthStackParamList>>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);
  const login = useLogin();

  // 로그인 성공 후 화면 전환은 필요 없다 — accessToken이 채워지면 App 루트가
  // 자동으로 인증 스택(탭 네비게이터)으로 스위칭한다(웹의 ProtectedRoute와 동일 취지).
  function handleSubmit() {
    login.mutate({ email, password });
  }

  function handleDemoLogin() {
    login.mutate(DEMO_CREDENTIALS);
  }

  async function handleOAuth(provider: (typeof PROVIDERS)[number]["id"]) {
    setOauthError(null);
    setOauthLoading(provider);
    try {
      const result = await startOAuthLogin({ provider, intent: "login" });
      if (result.status === "error") {
        setOauthError(
          OAUTH_ERROR_MESSAGES[result.code] ?? "로그인에 실패했습니다.",
        );
      }
    } finally {
      setOauthLoading(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>MATCH MATE</Text>
      <Text style={styles.subtitle}>풋살팀 운영을 위한 워크스페이스</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>로그인</Text>

        <Text style={styles.label}>이메일</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <Text style={styles.label}>비밀번호</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        {login.isError && (
          <Text style={styles.error}>
            {extractErrorMessage(login.error, "로그인에 실패했습니다.")}
          </Text>
        )}

        <Pressable
          style={[styles.button, styles.primaryButton]}
          disabled={login.isPending}
          onPress={handleSubmit}
        >
          {login.isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>로그인</Text>
          )}
        </Pressable>

        <Text style={styles.divider}>또는</Text>

        {oauthError && <Text style={styles.error}>{oauthError}</Text>}
        {PROVIDERS.map((p) => (
          <Pressable
            key={p.id}
            style={[styles.button, styles.socialButton]}
            disabled={oauthLoading !== null || login.isPending}
            onPress={() => void handleOAuth(p.id)}
          >
            {oauthLoading === p.id ? (
              <ActivityIndicator />
            ) : (
              <Text style={styles.socialButtonText}>{p.label}</Text>
            )}
          </Pressable>
        ))}

        <View style={styles.divider} />

        <Pressable
          style={[styles.button, styles.demoButton]}
          disabled={login.isPending}
          onPress={handleDemoLogin}
        >
          <Text style={styles.primaryButtonText}>회원가입 없이 둘러보기</Text>
        </Pressable>
        <Text style={styles.demoHint}>
          회원가입 없이 체험해 볼 수 있습니다.
        </Text>

        <Pressable onPress={() => navigation.navigate("Register")}>
          <Text style={styles.linkText}>팀이 있으신가요? 회원가입</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: "#F7F7F5",
  },
  title: { fontSize: 16, fontWeight: "800", marginBottom: 4 },
  subtitle: { fontSize: 12, color: "#8A8A8A", marginBottom: 20 },
  card: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E5E0",
    backgroundColor: "#fff",
    padding: 20,
  },
  cardTitle: { fontSize: 18, fontWeight: "700", marginBottom: 16 },
  label: { fontSize: 12, fontWeight: "600", color: "#666", marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    fontSize: 14,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    marginBottom: 8,
  },
  primaryButton: { backgroundColor: "#111827" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  socialButton: { backgroundColor: "#F0F0EC" },
  socialButtonText: { color: "#111827", fontWeight: "700", fontSize: 14 },
  demoButton: { backgroundColor: "#2563EB" },
  demoHint: {
    fontSize: 11,
    color: "#8A8A8A",
    textAlign: "center",
    marginBottom: 16,
  },
  divider: {
    textAlign: "center",
    fontSize: 10,
    color: "#B5B5AE",
    marginVertical: 12,
  },
  error: { color: "#DC2626", fontSize: 12, marginBottom: 8 },
  linkText: {
    textAlign: "center",
    fontSize: 12,
    color: "#2563EB",
    fontWeight: "600",
  },
});
