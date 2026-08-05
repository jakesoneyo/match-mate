/**
 * 매치 목록(웹 `apps/web/src/pages/MatchesPage.tsx`와 동일 계약) — 대시보드의
 * "다가오는 매치"와 별개로, 상태 필터와 함께 지난 매치까지 전부 보여준다.
 * ⭐ ADMIN은 "새 매치 만들기"로 수동 매치를 생성할 수 있다(PLAN D-2).
 */
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Pressable } from "react-native";
import type { CreateMatchInput, MatchStatus } from "@match-mate/shared";
import { MatchRow } from "../components/MatchRow";
import { useCreateMatch, useMatchList } from "../hooks/useMatches";
import { useTeamSettings } from "../hooks/useTeam";
import { extractErrorMessage } from "../lib/api";
import { MATCH_STATUS_LABEL } from "../lib/format";
import { useAuthStore } from "../stores/auth.store";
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
  const [createOpen, setCreateOpen] = useState(false);
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");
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
      <View style={styles.titleRow}>
        <Text style={styles.title}>매치</Text>
        {isAdmin && (
          <Pressable
            style={styles.createButton}
            onPress={() => setCreateOpen(true)}
          >
            <Text style={styles.createButtonText}>+ 새 매치 만들기</Text>
          </Pressable>
        )}
      </View>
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

      <CreateMatchModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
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

/** `YYYY-MM-DD` 형태의 내일 날짜 기본값 — 팀 정기 매치와 같은 관례(20:00)를 따른다 */
function defaultDate(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * 관리자용 수동 매치 생성 모달(PLAN D-2). 날짜·시간은 네이티브 피커 없이 텍스트
 * 입력(YYYY-MM-DD · HH:mm)으로 받는다 — 팀 설정 화면의 "정기 시간(HH:mm)" 입력과 같은
 * 관례라 새 라이브러리가 필요 없다. 장소는 선택값이고 팀의 정기 장소를 placeholder로 보여준다.
 */
function CreateMatchModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { data: team } = useTeamSettings();
  const create = useCreateMatch();

  const [date, setDate] = useState(defaultDate());
  const [time, setTime] = useState("20:00");
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");

  function handleClose() {
    onClose();
  }

  function handleSubmit() {
    const kickoffAt = new Date(`${date}T${time}:00`);
    if (Number.isNaN(kickoffAt.getTime())) return;
    const input: CreateMatchInput = {
      kickoffAt: kickoffAt.toISOString(),
      venueName: venueName.trim() || undefined,
      venueAddress: venueAddress.trim() || undefined,
    };
    create.mutate(input, { onSuccess: handleClose });
  }

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeaderRow}>
            <Text style={styles.sectionTitle}>새 매치 만들기</Text>
            <Pressable onPress={handleClose}>
              <Text style={styles.modalCloseText}>닫기</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>날짜 (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.textInput}
            value={date}
            onChangeText={setDate}
            placeholder="2026-08-10"
          />
          <Text style={styles.label}>킥오프 시간 (HH:mm)</Text>
          <TextInput
            style={styles.textInput}
            value={time}
            onChangeText={setTime}
            placeholder="20:00"
          />
          <Text style={styles.label}>장소명 (선택)</Text>
          <TextInput
            style={styles.textInput}
            value={venueName}
            onChangeText={setVenueName}
            maxLength={60}
            placeholder={team?.regular?.venueName ?? "예: OO풋살파크"}
          />
          <Text style={styles.label}>장소 주소 (선택)</Text>
          <TextInput
            style={styles.textInput}
            value={venueAddress}
            onChangeText={setVenueAddress}
            maxLength={160}
            placeholder={team?.regular?.venueAddress ?? "예: 서울시 ..."}
          />

          {create.isError && (
            <Text style={styles.errorText}>
              {extractErrorMessage(create.error, "매치 생성에 실패했습니다.")}
            </Text>
          )}

          <Pressable
            style={[styles.saveButton, create.isPending && { opacity: 0.5 }]}
            disabled={create.isPending}
            onPress={handleSubmit}
          >
            <Text style={styles.saveButtonText}>
              {create.isPending ? "만드는 중..." : "매치 만들기"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F7F5" },
  container: { padding: 16, gap: 12 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  createButton: {
    backgroundColor: "#2f7a4f",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  createButtonText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  title: { fontSize: 18, fontWeight: "800" },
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
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 20,
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  modalCloseText: { fontSize: 12, color: "#8A8A8A", fontWeight: "700" },
  label: { fontSize: 11, fontWeight: "600", color: "#666", marginBottom: 4 },
  textInput: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    marginBottom: 10,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 12,
    marginBottom: 8,
  },
  saveButton: {
    backgroundColor: "#F97316",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 4,
  },
  saveButtonText: { color: "#fff", fontWeight: "700", fontSize: 12 },
});
