/**
 * 매치 목록 한 줄 — 대시보드의 "다가오는 매치" 카드와 매치 목록 화면이 공유한다
 * (웹의 `apps/web/src/components/MatchRow.tsx`와 동일 역할). 탭으로 매치 상세로 이동.
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import {
  formatKickoff,
  MATCH_STATUS_LABEL,
  VOTE_STATUS_LABEL,
} from "../lib/format";
import type { RootStackParamList } from "../navigation/types";
import type { MatchListItem } from "../types/api";

export function MatchRow({ match }: { match: MatchListItem }) {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  return (
    <Pressable
      style={styles.row}
      onPress={() => navigation.navigate("MatchDetail", { matchId: match.id })}
    >
      <View>
        <Text style={styles.title}>
          {formatKickoff(match.kickoffAt)} 킥오프
        </Text>
        <Text style={styles.sub}>
          {match.venueName ?? "장소 미정"} · {MATCH_STATUS_LABEL[match.status]}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={styles.count}>
          {match.counts.going + match.counts.guests}명 확정
        </Text>
        <Text style={styles.vote}>
          내 투표: {match.myVote ? VOTE_STATUS_LABEL[match.myVote] : "미투표"}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 14,
    padding: 14,
    backgroundColor: "#fff",
  },
  title: { fontSize: 14, fontWeight: "700" },
  sub: { fontSize: 11, color: "#B5B5AE", marginTop: 2 },
  count: { fontSize: 12, fontWeight: "700" },
  vote: { fontSize: 11, color: "#B5B5AE", marginTop: 2 },
});
