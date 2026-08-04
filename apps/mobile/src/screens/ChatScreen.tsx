/**
 * 팀 채팅(웹 `apps/web/src/pages/ChatPage.tsx`와 동일 계약) — 과거 메시지는 "이전 메시지
 * 더보기" 버튼으로 커서 페이지네이션, 새 메시지는 소켓이 캐시에 append한다.
 */
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSendChatMessage, useTeamChat } from "../hooks/useTeamChat";
import { useTeamChatSocket } from "../hooks/useTeamChatSocket";
import { extractErrorMessage } from "../lib/api";
import { useAuthStore } from "../stores/auth.store";
import type { ChatMessage } from "../types/api";

export function ChatScreen() {
  const myUserId = useAuthStore((s) => s.user?.id);
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useTeamChat();
  useTeamChatSocket();
  const send = useSendChatMessage();
  const [content, setContent] = useState("");
  const scrollRef = useRef<ScrollView>(null);

  const messages: ChatMessage[] =
    data?.pages
      .slice()
      .reverse()
      .flatMap((p) => p.items) ?? [];

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages.length]);

  function handleSend() {
    const trimmed = content.trim();
    if (!trimmed) return;
    send.mutate({ content: trimmed }, { onSuccess: () => setContent("") });
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={80}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messagesContent}
      >
        {hasNextPage && (
          <Pressable
            style={styles.loadMore}
            disabled={isFetchingNextPage}
            onPress={() => void fetchNextPage()}
          >
            <Text style={styles.loadMoreText}>
              {isFetchingNextPage ? "불러오는 중..." : "이전 메시지 더보기"}
            </Text>
          </Pressable>
        )}

        {isLoading && <ActivityIndicator />}
        {!isLoading && messages.length === 0 && (
          <Text style={styles.empty}>
            아직 메시지가 없습니다. 첫 메시지를 남겨보세요.
          </Text>
        )}

        {messages.map((m) => {
          const mine = m.author.id === myUserId;
          return (
            <View
              key={m.id}
              style={[styles.bubbleRow, mine && styles.bubbleRowMine]}
            >
              {!mine && <Text style={styles.author}>{m.author.name}</Text>}
              <View style={[styles.bubble, mine && styles.bubbleMine]}>
                <Text
                  style={[styles.bubbleText, mine && styles.bubbleTextMine]}
                >
                  {m.content}
                </Text>
              </View>
              <Text style={styles.time}>
                {new Date(m.createdAt).toLocaleTimeString("ko-KR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      {send.isError && (
        <Text style={styles.error}>
          {extractErrorMessage(send.error, "전송에 실패했습니다.")}
        </Text>
      )}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={content}
          onChangeText={setContent}
          maxLength={2000}
          editable={!send.isPending}
          placeholder="메시지를 입력하세요"
        />
        <Pressable
          style={styles.sendButton}
          disabled={send.isPending || !content.trim()}
          onPress={handleSend}
        >
          <Text style={styles.sendButtonText}>전송</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F7F5" },
  messages: { flex: 1, padding: 16 },
  messagesContent: { gap: 8, paddingBottom: 8 },
  loadMore: { alignSelf: "center", marginBottom: 8 },
  loadMoreText: { fontSize: 11, color: "#8A8A8A", fontWeight: "600" },
  empty: { fontSize: 12, color: "#B5B5AE", textAlign: "center", marginTop: 24 },
  bubbleRow: { alignItems: "flex-start" },
  bubbleRowMine: { alignItems: "flex-end" },
  author: {
    fontSize: 10,
    fontWeight: "700",
    color: "#8A8A8A",
    marginBottom: 2,
  },
  bubble: {
    maxWidth: "75%",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#F0F0EC",
  },
  bubbleMine: { backgroundColor: "#F97316" },
  bubbleText: { fontSize: 13, color: "#111827" },
  bubbleTextMine: { color: "#fff" },
  time: { fontSize: 9, color: "#B5B5AE", marginTop: 2 },
  error: { color: "#DC2626", fontSize: 11, paddingHorizontal: 16 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#E5E5E0",
    padding: 12,
    backgroundColor: "#fff",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  sendButton: {
    backgroundColor: "#F97316",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendButtonText: { color: "#fff", fontWeight: "700", fontSize: 13 },
});
