/**
 * 대시보드(웹 `apps/web/src/pages/DashboardPage.tsx`와 기능 패리티) — 팀 이름 + 이번 달
 * 개인 통계(출석률·MOM 수) + 다가오는 매치 카드. 웹의 막대 차트(recharts)는 RN에 상응하는
 * 차트 라이브러리를 새로 들이지 않고 진행률 바(View 너비)로 대체한다(ponytail — 수치 패리티가
 * 목적이지 픽셀 단위 차트 재현이 목적이 아니다).
 */
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMe } from "../hooks/useAuth";
import { useMatchList } from "../hooks/useMatches";
import { MatchRow } from "../components/MatchRow";

export function DashboardScreen() {
  const { data: me } = useMe();
  const { data: matches, isLoading } = useMatchList();

  const upcoming = (matches ?? []).filter(
    (m) => m.status === "SCHEDULED" || m.status === "LIVE",
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.teamName}>{me?.team.name ?? "MATCH MATE"}</Text>
        <Text style={styles.headerSub}>ONE MORE STEP</Text>
      </View>

      {me && (
        <View style={styles.statsCard}>
          <Text style={styles.sectionTitle}>이번 달 내 활동</Text>
          <View style={styles.statsRow}>
            <View style={styles.statBlock}>
              <Text style={styles.statValue}>
                {Math.round(me.stats.attendanceRate * 100)}%
              </Text>
              <Text style={styles.statLabel}>출석률</Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${Math.round(me.stats.attendanceRate * 100)}%` },
                  ]}
                />
              </View>
            </View>
            <View style={styles.statBlock}>
              <Text style={styles.statValue}>
                {me.stats.momCountThisMonth}회
              </Text>
              <Text style={styles.statLabel}>이달 MOM</Text>
            </View>
          </View>
        </View>
      )}

      <Text style={[styles.sectionTitle, { marginTop: 16 }]}>
        다가오는 매치
      </Text>
      {isLoading && <ActivityIndicator style={{ marginTop: 24 }} />}
      {!isLoading && upcoming.length === 0 && (
        <Text style={styles.empty}>예정된 매치가 없습니다.</Text>
      )}

      <FlatList
        data={upcoming}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <MatchRow match={item} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F7F7F5", padding: 16 },
  header: { marginBottom: 16 },
  teamName: { fontSize: 20, fontWeight: "800" },
  headerSub: {
    fontSize: 11,
    color: "#F97316",
    fontWeight: "700",
    marginTop: 4,
  },
  statsCard: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 16,
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 13, fontWeight: "700", marginBottom: 10 },
  statsRow: { flexDirection: "row", gap: 24 },
  statBlock: { minWidth: 90 },
  statValue: { fontSize: 22, fontWeight: "800" },
  statLabel: { fontSize: 11, color: "#8A8A8A", marginTop: 2 },
  barTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: "#F0F0EC",
    marginTop: 6,
    overflow: "hidden",
  },
  barFill: { height: "100%", backgroundColor: "#F97316" },
  empty: { fontSize: 13, color: "#B5B5AE", marginTop: 12, textAlign: "center" },
  list: { gap: 8, marginTop: 8 },
});
