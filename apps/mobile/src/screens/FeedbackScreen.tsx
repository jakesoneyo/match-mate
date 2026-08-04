/**
 * 팀내 건의함(웹 `apps/web/src/pages/FeedbackPage.tsx`와 동일 계약) — 팀원 전체 조회 가능,
 * 상태 변경(NEW/IN_PROGRESS/DONE)은 ADMIN만.
 */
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
import type { FeedbackStatus } from "@match-mate/shared";
import {
  useCreateFeedback,
  useFeedbackList,
  useUpdateFeedbackStatus,
} from "../hooks/useFeedback";
import { extractErrorMessage } from "../lib/api";
import { useAuthStore } from "../stores/auth.store";

const STATUS_LABEL: Record<FeedbackStatus, string> = {
  NEW: "신규",
  IN_PROGRESS: "진행중",
  DONE: "완료",
};
const STATUSES: FeedbackStatus[] = ["NEW", "IN_PROGRESS", "DONE"];

export function FeedbackScreen() {
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | undefined>(
    undefined,
  );
  const { data, isLoading } = useFeedbackList(statusFilter);
  const updateStatus = useUpdateFeedbackStatus();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <NewFeedbackForm />

      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>팀 건의함</Text>
        </View>
        <View style={styles.filterRow}>
          <FilterChip
            label="전체"
            active={statusFilter === undefined}
            onPress={() => setStatusFilter(undefined)}
          />
          {STATUSES.map((s) => (
            <FilterChip
              key={s}
              label={STATUS_LABEL[s]}
              active={statusFilter === s}
              onPress={() => setStatusFilter(s)}
            />
          ))}
        </View>

        {isLoading && <ActivityIndicator />}
        {data?.items.length === 0 && (
          <Text style={styles.empty}>등록된 건의가 없습니다.</Text>
        )}

        {data?.items.map((f) => (
          <View key={f.id} style={styles.feedbackItem}>
            <View style={styles.itemHeader}>
              <Text style={styles.itemTitle}>{f.title}</Text>
              {isAdmin ? (
                <View style={styles.statusChips}>
                  {STATUSES.map((s) => (
                    <Pressable
                      key={s}
                      style={[
                        styles.statusChip,
                        f.status === s && styles.statusChipActive,
                      ]}
                      onPress={() =>
                        updateStatus.mutate({ id: f.id, input: { status: s } })
                      }
                    >
                      <Text
                        style={[
                          styles.statusChipText,
                          f.status === s && styles.statusChipTextActive,
                        ]}
                      >
                        {STATUS_LABEL[s]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeText}>
                    {STATUS_LABEL[f.status]}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.itemContent}>{f.content}</Text>
            <Text style={styles.itemMeta}>
              {f.author.name} ·{" "}
              {new Date(f.createdAt).toLocaleDateString("ko-KR")}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function FilterChip({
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
      style={[styles.filterChip, active && styles.filterChipActive]}
      onPress={onPress}
    >
      <Text
        style={[styles.filterChipText, active && styles.filterChipTextActive]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function NewFeedbackForm() {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const create = useCreateFeedback();

  function handleSubmit() {
    if (!title.trim() || !content.trim()) return;
    create.mutate(
      { title, content },
      {
        onSuccess: () => {
          setTitle("");
          setContent("");
        },
      },
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>건의하기</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        maxLength={120}
        placeholder="제목"
      />
      <TextInput
        style={[styles.input, styles.textarea]}
        value={content}
        onChangeText={setContent}
        maxLength={2000}
        multiline
        numberOfLines={3}
        placeholder="내용"
      />
      {create.isError && (
        <Text style={styles.error}>
          {extractErrorMessage(create.error, "등록에 실패했습니다.")}
        </Text>
      )}
      <Pressable
        style={styles.submitButton}
        disabled={create.isPending}
        onPress={handleSubmit}
      >
        <Text style={styles.submitButtonText}>등록</Text>
      </Pressable>
    </View>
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
    gap: 8,
  },
  headerRow: { flexDirection: "row", justifyContent: "space-between" },
  sectionTitle: { fontSize: 14, fontWeight: "700" },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 4,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#F0F0EC",
  },
  filterChipActive: { backgroundColor: "#FFEDD5" },
  filterChipText: { fontSize: 11, fontWeight: "600", color: "#4B5563" },
  filterChipTextActive: { color: "#C2410C" },
  empty: { fontSize: 12, color: "#B5B5AE" },
  feedbackItem: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 12,
    padding: 12,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 4,
  },
  itemTitle: { fontSize: 13, fontWeight: "700", flex: 1, marginRight: 8 },
  itemContent: { fontSize: 12, color: "#4B5563" },
  itemMeta: { fontSize: 10, color: "#B5B5AE", marginTop: 6 },
  statusChips: { flexDirection: "row", gap: 4 },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#F0F0EC",
  },
  statusChipActive: { backgroundColor: "#111827" },
  statusChipText: { fontSize: 10, fontWeight: "700", color: "#4B5563" },
  statusChipTextActive: { color: "#fff" },
  statusBadge: {
    backgroundColor: "#F0F0EC",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeText: { fontSize: 10, fontWeight: "700", color: "#4B5563" },
  input: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  textarea: { height: 72, textAlignVertical: "top" },
  error: { color: "#DC2626", fontSize: 11 },
  submitButton: {
    backgroundColor: "#F97316",
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 16,
  },
  submitButtonText: { color: "#fff", fontWeight: "700", fontSize: 12 },
});
