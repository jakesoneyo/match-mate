/** 회원가입 — 초대코드 합류 ↔ 새 팀 생성 토글(상호 배타, API.md 3장, 웹 RegisterPage와 동일 필드 구성) */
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
import { useRegister } from "../hooks/useAuth";
import { OAUTH_ERROR_MESSAGES, startOAuthLogin } from "../hooks/useOAuth";
import { extractErrorMessage } from "../lib/api";
import type { AuthStackParamList } from "../navigation/types";

type Mode = "JOIN" | "CREATE";

const PROVIDERS = [
  { id: "google", label: "Google로 계속하기" },
  { id: "kakao", label: "카카오로 계속하기" },
  { id: "naver", label: "네이버로 계속하기" },
] as const;

export function RegisterScreen() {
  const navigation = useNavigation<NavigationProp<AuthStackParamList>>();
  const [mode, setMode] = useState<Mode>("JOIN");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [teamName, setTeamName] = useState("");
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);
  const register = useRegister();

  // 가입 성공 후 화면 전환은 필요 없다 — accessToken이 채워지면 App 루트가 자동으로
  // 인증 스택(탭 네비게이터)으로 스위칭한다.
  function handleSubmit() {
    register.mutate({
      email,
      password,
      name,
      ...(mode === "JOIN" ? { inviteCode } : { teamName }),
    });
  }

  const socialDisabled =
    register.isPending ||
    (mode === "JOIN" ? inviteCode.length !== 8 : teamName.trim().length < 2);

  async function handleOAuth(provider: (typeof PROVIDERS)[number]["id"]) {
    setOauthError(null);
    setOauthLoading(provider);
    try {
      const result = await startOAuthLogin({
        provider,
        intent: mode === "JOIN" ? "join" : "create",
        inviteCode,
        teamName,
      });
      if (result.status === "error") {
        setOauthError(
          OAUTH_ERROR_MESSAGES[result.code] ?? "회원가입에 실패했습니다.",
        );
      }
    } finally {
      setOauthLoading(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>회원가입</Text>

        <View style={styles.toggleRow}>
          <Pressable
            style={[styles.toggleBtn, mode === "JOIN" && styles.toggleActive]}
            onPress={() => setMode("JOIN")}
          >
            <Text style={styles.toggleText}>초대코드로 합류</Text>
          </Pressable>
          <Pressable
            style={[styles.toggleBtn, mode === "CREATE" && styles.toggleActive]}
            onPress={() => setMode("CREATE")}
          >
            <Text style={styles.toggleText}>새 팀 만들기</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>이름</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} />

        <Text style={styles.label}>이메일</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <Text style={styles.label}>비밀번호 (8자 이상)</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        {mode === "JOIN" ? (
          <>
            <Text style={styles.label}>초대코드 (8자)</Text>
            <TextInput
              style={styles.input}
              value={inviteCode}
              onChangeText={(t) => setInviteCode(t.toUpperCase())}
              autoCapitalize="characters"
              maxLength={8}
            />
          </>
        ) : (
          <>
            <Text style={styles.label}>팀 이름</Text>
            <TextInput
              style={styles.input}
              value={teamName}
              onChangeText={setTeamName}
            />
          </>
        )}

        {register.isError && (
          <Text style={styles.error}>
            {extractErrorMessage(register.error, "회원가입에 실패했습니다.")}
          </Text>
        )}

        <Pressable
          style={[styles.button, styles.primaryButton]}
          disabled={register.isPending}
          onPress={handleSubmit}
        >
          {register.isPending ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>가입하기</Text>
          )}
        </Pressable>

        <Text style={styles.divider}>또는</Text>
        {oauthError && <Text style={styles.error}>{oauthError}</Text>}
        {PROVIDERS.map((p) => (
          <Pressable
            key={p.id}
            style={[styles.button, styles.socialButton]}
            disabled={socialDisabled || oauthLoading !== null}
            onPress={() => void handleOAuth(p.id)}
          >
            {oauthLoading === p.id ? (
              <ActivityIndicator />
            ) : (
              <Text style={styles.socialButtonText}>{p.label}</Text>
            )}
          </Pressable>
        ))}

        <Pressable onPress={() => navigation.navigate("Login")}>
          <Text style={styles.linkText}>이미 계정이 있으신가요? 로그인</Text>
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
  toggleRow: {
    flexDirection: "row",
    backgroundColor: "#F0F0EC",
    borderRadius: 999,
    padding: 4,
    marginBottom: 16,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: "center",
  },
  toggleActive: { backgroundColor: "#fff" },
  toggleText: { fontSize: 12, fontWeight: "700" },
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
  primaryButton: { backgroundColor: "#F97316" },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  socialButton: { backgroundColor: "#F0F0EC" },
  socialButtonText: { color: "#111827", fontWeight: "700", fontSize: 14 },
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
    marginTop: 8,
  },
});
