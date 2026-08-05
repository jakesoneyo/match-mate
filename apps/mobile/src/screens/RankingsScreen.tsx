/**
 * 랭킹(웹 `apps/web/src/pages/RankingsPage.tsx`와 동일 계약) — 월간 MOM 랭킹 · 기간별
 * 출석률 랭킹 · 출석 현황 그리드(F8-e) 토글. 그리드는 이름 열을 고정하고 매치 날짜 열만
 * 가로 스크롤한다(회비 그리드 `TeamScreen`의 `DuesView`와 같은 두 열 분리 패턴).
 */
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  useAttendanceGrid,
  useAttendanceRanking,
  useGoalRanking,
  useMomRanking,
} from "../hooks/useRankings";

type ViewMode = "ranking" | "grid" | "goals";

export function RankingsScreen() {
  const [view, setView] = useState<ViewMode>("ranking");

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.toggleRow}>
        <ViewToggleButton
          label="랭킹"
          active={view === "ranking"}
          onPress={() => setView("ranking")}
        />
        <ViewToggleButton
          label="출석표"
          active={view === "grid"}
          onPress={() => setView("grid")}
        />
        <ViewToggleButton
          label="득점왕"
          active={view === "goals"}
          onPress={() => setView("goals")}
        />
      </View>

      {view === "ranking" && <RankingLists />}
      {view === "grid" && <AttendanceGridView />}
      {view === "goals" && <GoalRankingView />}
    </ScrollView>
  );
}

function ViewToggleButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.toggleButton, active && styles.toggleButtonActive]}
      onPress={onPress}
    >
      <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function RankingLists() {
  const mom = useMomRanking();
  const attendance = useAttendanceRanking();

  return (
    <>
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
    </>
  );
}

/**
 * 출석 현황 그리드(F8-e) — 팀이 실제 쓰던 구글시트(이름×날짜 1/0 표)를 그대로 옮긴다.
 * 조회 전용이라 셀 클릭이 없다 — 체크인 자체는 매치 상세 화면에서 이미 한다(F1-5).
 */
function AttendanceGridView() {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, isLoading } = useAttendanceGrid(year);

  return (
    <View style={styles.card}>
      <View style={styles.gridHeaderRow}>
        <Text style={styles.title}>출석 현황표</Text>
        <View style={styles.yearNavRow}>
          <Pressable
            style={styles.yearNavButton}
            onPress={() => setYear((y) => y - 1)}
          >
            <Text style={styles.yearNavButtonText}>◀</Text>
          </Pressable>
          <Text style={styles.yearNavText}>{year}</Text>
          <Pressable
            style={styles.yearNavButton}
            onPress={() => setYear((y) => y + 1)}
          >
            <Text style={styles.yearNavButtonText}>▶</Text>
          </Pressable>
        </View>
      </View>

      {isLoading || !data ? (
        <ActivityIndicator style={{ marginTop: 16 }} />
      ) : data.matches.length === 0 ? (
        <Text style={styles.empty}>이 해에는 매치 기록이 없습니다.</Text>
      ) : (
        <View style={{ flexDirection: "row" }}>
          <View>
            <View style={styles.gridNameHeaderCell} />
            {data.members.map((m) => (
              <View key={m.user.id} style={styles.gridNameCell}>
                <Text style={styles.gridNameText} numberOfLines={1}>
                  {m.user.name}
                </Text>
              </View>
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View>
              <View style={{ flexDirection: "row" }}>
                {data.matches.map((match) => {
                  const d = new Date(match.kickoffAt);
                  return (
                    <Text key={match.id} style={styles.gridDateHeader}>
                      {d.getMonth() + 1}/{d.getDate()}
                    </Text>
                  );
                })}
                <Text style={styles.gridTotalHeader}>합계</Text>
              </View>
              {data.members.map((m) => (
                <View key={m.user.id} style={{ flexDirection: "row" }}>
                  {data.matches.map((match) => {
                    const checked = m.checkedMatchIds.includes(match.id);
                    return (
                      <View key={match.id} style={styles.gridCell}>
                        <Text
                          style={[
                            styles.gridCellText,
                            checked && styles.gridCellTextChecked,
                          ]}
                        >
                          {checked ? "O" : "X"}
                        </Text>
                      </View>
                    );
                  })}
                  <View style={styles.gridTotalCell}>
                    <Text style={styles.gridTotalText}>{m.total}</Text>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/** F3-7 — 시즌 득점왕 랭킹(득점 + 도움). 게스트는 그 매치 스코어엔 들어가지만 순위 대상은 아니다 */
function GoalRankingView() {
  const { data, isLoading } = useGoalRanking();

  return (
    <View style={styles.card}>
      <Text style={styles.title}>시즌 득점왕</Text>
      {isLoading && <ActivityIndicator />}
      {!isLoading && data?.length === 0 && (
        <Text style={styles.empty}>기록이 없습니다.</Text>
      )}
      {data?.map((item) => (
        <View key={item.user.id} style={styles.row}>
          <Text style={styles.rowLabel}>
            <Text style={styles.rank}>{item.rank}</Text> {item.user.name}
          </Text>
          <Text style={styles.rowSub}>도움 {item.assists}</Text>
          <Text style={styles.rowValue}>{item.goals}골</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F7F5" },
  container: { padding: 16, gap: 12 },
  toggleRow: {
    flexDirection: "row",
    gap: 8,
    borderWidth: 1,
    borderColor: "#E5E5E0",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 6,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
  },
  toggleButtonActive: { backgroundColor: "#2f7a4f" },
  toggleText: { fontSize: 13, fontWeight: "700", color: "#4B5563" },
  toggleTextActive: { color: "#fff" },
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
  gridHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
    gap: 8,
  },
  yearNavRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  yearNavButton: {
    backgroundColor: "#F0F0EC",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  yearNavButtonText: { fontSize: 11, fontWeight: "700" },
  yearNavText: { fontSize: 13, fontWeight: "800" },
  gridNameHeaderCell: { height: 30 },
  gridNameCell: {
    height: 32,
    justifyContent: "center",
    paddingRight: 8,
    maxWidth: 96,
  },
  gridNameText: { fontSize: 11, fontWeight: "700" },
  gridDateHeader: {
    width: 40,
    height: 30,
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 10,
    fontWeight: "700",
    color: "#8A8A8A",
  },
  gridTotalHeader: {
    width: 48,
    height: 30,
    textAlign: "right",
    textAlignVertical: "center",
    fontSize: 10,
    fontWeight: "700",
    color: "#8A8A8A",
  },
  gridCell: {
    width: 40,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  gridCellText: { fontSize: 11, fontWeight: "700", color: "#B5B5AE" },
  gridCellTextChecked: { color: "#2f7a4f" },
  gridTotalCell: {
    width: 48,
    height: 32,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  gridTotalText: { fontSize: 11, fontWeight: "800" },
});
