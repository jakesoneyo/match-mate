/**
 * 매치 목록(웹 `apps/web/src/pages/MatchesPage.tsx`와 동일 계약) — 대시보드의
 * "다가오는 매치"와 별개로, 상태 필터와 함께 지난 매치까지 전부 보여준다.
 */
import { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Pressable } from "react-native";
import type { MatchStatus } from "@match-mate/shared";
import { MatchRow } from "../components/MatchRow";
import { useMatchList } from "../hooks/useMatches";
import { MATCH_STATUS_LABEL } from "../lib/format";
import type { MatchListItem } from "../types/api";

const STATUS_FILTERS: Array<{ value: MatchStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "전체" },
  { value: "SCHEDULED", label: MATCH_STATUS_LABEL.SCHEDULED },
  { value: "LIVE", label: MATCH_STATUS_LABEL.LIVE },
  { value: "FINISHED", label: MATCH_STATUS_LABEL.FINISHED },
  { value: "CANCELED", label: MATCH_STATUS_LABEL.CANCELED },
];

export function MatchesScreen() {
  const [status, setStatus] = useState<MatchStatus | "ALL">("ALL");
  const { data: matches, isLoading } = useMatchList(
    status === "ALL" ? undefined : { status },
  );

  const now = Date.now();
  const upcoming = (matches ?? [])
    .filter((m) => new Date(m.kickoffAt).getTime() >= now)
    .sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt));
  const past = (matches ?? [])
    .filter((m) => new Date(m.kickoffAt).getTime() < now)
    .sort((a, b) => b.kickoffAt.localeCompare(a.kickoffAt));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>매치</Text>
      <View style={styles.filterRow}>
        {STATUS_FILTERS.map((f) => (
          <Pressable
            key={f.value}
            style={[styles.chip, status === f.value && styles.chipActive]}
            onPress={() => setStatus(f.value)}
          >
            <Text
              style={[
                styles.chipText,
                status === f.value && styles.chipTextActive,
              ]}
            >
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <MatchListSection
        title="다가오는 매치"
        matches={upcoming}
        isLoading={isLoading}
        emptyText="예정된 매치가 없습니다."
      />
      <MatchListSection
        title="지난 매치"
        matches={past}
        isLoading={isLoading}
        emptyText="지난 매치가 없습니다."
      />
    </ScrollView>
  );
}

function MatchListSection({
  title,
  matches,
  isLoading,
  emptyText,
}: {
  title: string;
  matches: MatchListItem[];
  isLoading: boolean;
  emptyText: string;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {isLoading && <ActivityIndicator />}
      {!isLoading && matches.length === 0 && (
        <Text style={styles.empty}>{emptyText}</Text>
      )}
      <View style={{ gap: 8 }}>
        {matches.map((m) => (
          <MatchRow key={m.id} match={m} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F7F5" },
  container: { padding: 16, gap: 12 },
  title: { fontSize: 18, fontWeight: "800", marginBottom: 8 },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F0F0EC",
  },
  chipActive: { backgroundColor: "#FFEDD5" },
  chipText: { fontSize: 12, fontWeight: "600", color: "#4B5563" },
  chipTextActive: { color: "#C2410C" },
  card: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 16,
  },
  sectionTitle: { fontSize: 13, fontWeight: "700", marginBottom: 8 },
  empty: { fontSize: 12, color: "#B5B5AE" },
});
