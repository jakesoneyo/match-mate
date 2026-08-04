/** 랭킹(웹 `apps/web/src/pages/RankingsPage.tsx`와 동일 계약) — 월간 MOM 랭킹 · 기간별 출석률 랭킹 */
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useAttendanceRanking, useMomRanking } from "../hooks/useRankings";

export function RankingsScreen() {
  const mom = useMomRanking();
  const attendance = useAttendanceRanking();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>
          월간 MOM 랭킹 {mom.data ? `(${mom.data.month})` : ""}
        </Text>
        {mom.data?.items.length === 0 && (
          <Text style={styles.empty}>이번 달 기록이 없습니다.</Text>
        )}
        {mom.data?.items.map((item) => (
          <View key={item.user.id} style={styles.row}>
            <Text style={styles.rowLabel}>
              <Text style={styles.rank}>{item.rank}</Text> {item.user.name}
            </Text>
            <Text style={styles.rowValue}>{item.momCount}회</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>출석률 랭킹 (최근 90일)</Text>
        {attendance.data?.length === 0 && (
          <Text style={styles.empty}>기록이 없습니다.</Text>
        )}
        {attendance.data?.map((item) => (
          <View key={item.user.id} style={styles.row}>
            <Text style={styles.rowLabel}>
              <Text style={styles.rank}>{item.rank}</Text> {item.user.name}
            </Text>
            <Text style={styles.rowSub}>
              {item.attended}/{item.opportunities} · 지각 {item.lateCount}
            </Text>
            <Text style={styles.rowValue}>{Math.round(item.rate * 100)}%</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F7F5" },
  container: { padding: 16, gap: 12 },
  card: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 16,
  },
  title: { fontSize: 14, fontWeight: "700", marginBottom: 8 },
  empty: { fontSize: 12, color: "#B5B5AE" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  rowLabel: { fontSize: 13 },
  rank: { fontWeight: "800", color: "#8A8A8A" },
  rowSub: { fontSize: 11, color: "#8A8A8A" },
  rowValue: { fontSize: 13, fontWeight: "700" },
});
