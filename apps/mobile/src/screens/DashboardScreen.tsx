/**
 * 대시보드 — 이번 라운드 스코프: 팀 이름 표시 + "다가오는 매치" 카드만(PLAN 덩어리 H Part 2-3).
 * 개인 통계·랭킹 등은 다음 라운드에서 이어붙인다(사용자가 이번 라운드에서 명시적으로 제외).
 */
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLogout, useMe } from "../hooks/useAuth";
import { useMatchList } from "../hooks/useMatches";
import {
  formatKickoff,
  MATCH_STATUS_LABEL,
  VOTE_STATUS_LABEL,
} from "../lib/format";
import { useNavStore } from "../stores/nav.store";
import type { MatchListItem } from "../types/api";

export function DashboardScreen() {
  const { data: me } = useMe();
  const { data: matches, isLoading } = useMatchList();
  const go = useNavStore((s) => s.go);
  const logout = useLogout();

  const upcoming = (matches ?? []).filter(
    (m) => m.status === "SCHEDULED" || m.status === "LIVE",
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.teamName}>{me?.team.name ?? "MATCH MATE"}</Text>
            <Text style={styles.headerSub}>다가오는 매치</Text>
          </View>
          <Pressable
            onPress={() => {
              logout.mutate();
              go({ name: "login" });
            }}
          >
            <Text style={styles.logoutText}>로그아웃</Text>
          </Pressable>
        </View>
      </View>

      {isLoading && <ActivityIndicator style={{ marginTop: 24 }} />}
      {!isLoading && upcoming.length === 0 && (
        <Text style={styles.empty}>예정된 매치가 없습니다.</Text>
      )}

      <FlatList
        data={upcoming}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <MatchCard
            match={item}
            onPress={() => go({ name: "matchDetail", matchId: item.id })}
          />
        )}
      />
    </View>
  );
}

function MatchCard({
  match,
  onPress,
}: {
  match: MatchListItem;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <View>
        <Text style={styles.cardTitle}>
          {formatKickoff(match.kickoffAt)} 킥오프
        </Text>
        <Text style={styles.cardSub}>
          {match.venueName ?? "장소 미정"} · {MATCH_STATUS_LABEL[match.status]}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={styles.cardCount}>
          {match.counts.going + match.counts.guests}명 확정
        </Text>
        <Text style={styles.cardVote}>
          내 투표: {match.myVote ? VOTE_STATUS_LABEL[match.myVote] : "미투표"}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F7F7F5", padding: 16 },
  header: { marginBottom: 16 },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  logoutText: { fontSize: 12, color: "#DC2626", fontWeight: "700" },
  teamName: { fontSize: 20, fontWeight: "800" },
  headerSub: { fontSize: 13, color: "#8A8A8A", marginTop: 4 },
  empty: { fontSize: 13, color: "#B5B5AE", marginTop: 24, textAlign: "center" },
  list: { gap: 8 },
  card: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 14,
    padding: 14,
    backgroundColor: "#fff",
  },
  cardTitle: { fontSize: 14, fontWeight: "700" },
  cardSub: { fontSize: 11, color: "#B5B5AE", marginTop: 2 },
  cardCount: { fontSize: 12, fontWeight: "700" },
  cardVote: { fontSize: 11, color: "#B5B5AE", marginTop: 2 },
});
