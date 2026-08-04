/**
 * 매치 상세(board) — 이번 라운드의 핵심 화면(PLAN 덩어리 H Part 2-4). `GET /matches/:id/board`
 * 하나로 전체를 그리고, `useMatchSocket`이 6개 이벤트로 실시간 갱신한다(웹의
 * `MatchDetailPage`/`AttendancePanel`/`TeamSplitPanel`/`BracketPanel`/`MomPanel`과 동일 계약).
 * 쓰기 액션은 이번 스코프에 명시된 3개(투표하기·체크인하기·MOM 투표하기)만 붙인다 —
 * 팀분할·대진표는 읽기 전용 표시(관리자 재배정 액션은 다음 라운드).
 */
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { VoteStatus } from "@match-mate/shared";
import { useCheckin, useVote } from "../hooks/useAttendance";
import { useMatchBoard } from "../hooks/useMatchBoard";
import { useMatchSocket, type ConnectionStatus } from "../hooks/useMatchSocket";
import { useMomVote } from "../hooks/useMom";
import { extractErrorMessage } from "../lib/api";
import {
  formatKickoff,
  MATCH_STATUS_LABEL,
  VOTE_STATUS_LABEL,
} from "../lib/format";
import { useNavStore } from "../stores/nav.store";
import type { MatchBoard } from "../types/api";

const VOTE_OPTIONS: VoteStatus[] = ["GOING", "UNDECIDED", "NOT_GOING"];

export function MatchDetailScreen({ matchId }: { matchId: string }) {
  const { data: board, isLoading, isError } = useMatchBoard(matchId);
  const status = useMatchSocket(matchId);
  const go = useNavStore((s) => s.go);

  if (isLoading) {
    return (
      <View style={styles.centerScreen}>
        <ActivityIndicator />
      </View>
    );
  }
  if (isError || !board) {
    return (
      <View style={styles.centerScreen}>
        <Text style={styles.errorText}>매치를 찾을 수 없습니다.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Pressable onPress={() => go({ name: "dashboard" })}>
        <Text style={styles.backLink}>← 대시보드</Text>
      </Pressable>

      <View style={styles.headerCard}>
        <Text style={styles.headerTitle}>
          {formatKickoff(board.match.kickoffAt)} 킥오프
        </Text>
        <Text style={styles.headerSub}>
          {board.match.venueName ?? "장소 미정"}
        </Text>
        <View style={styles.headerBadges}>
          <Badge label={MATCH_STATUS_LABEL[board.match.status]} />
          <ConnectionBadge status={status} />
        </View>
      </View>

      <AttendanceSection matchId={matchId} board={board} />
      <CheckinSectionView matchId={matchId} board={board} />
      <TeamSplitSectionView board={board} />
      <BracketSectionView board={board} />
      <MomSectionView matchId={matchId} board={board} />
    </ScrollView>
  );
}

function Badge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const label =
    status === "connected"
      ? "실시간 연결됨"
      : status === "connecting"
        ? "연결 중"
        : "연결 끊김";
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

/** 참석 투표(GOING/NOT_GOING/UNDECIDED + 게스트 수) — 서버 응답으로만 카운트를 갱신한다 */
function AttendanceSection({
  matchId,
  board,
}: {
  matchId: string;
  board: MatchBoard;
}) {
  const vote = useVote(matchId);
  const [draftStatus, setDraftStatus] = useState<VoteStatus>(
    board.attendance.myVote?.status ?? "UNDECIDED",
  );
  const [draftGuests, setDraftGuests] = useState(
    board.attendance.myVote?.guestCount ?? 0,
  );
  const { counts } = board.attendance;

  return (
    <SectionCard title="출석 투표">
      <Text style={styles.bigNumber}>
        {counts.going + counts.guests}명 확정{" "}
        <Text style={styles.smallMuted}>(게스트 {counts.guests}명 포함)</Text>
      </Text>

      <View style={styles.row}>
        {VOTE_OPTIONS.map((opt) => (
          <Pressable
            key={opt}
            style={[styles.chip, draftStatus === opt && styles.chipActive]}
            onPress={() => setDraftStatus(opt)}
          >
            <Text
              style={[
                styles.chipText,
                draftStatus === opt && styles.chipTextActive,
              ]}
            >
              {VOTE_STATUS_LABEL[opt]}
            </Text>
          </Pressable>
        ))}
      </View>

      {draftStatus === "GOING" && (
        <View style={styles.guestRow}>
          <Text style={styles.smallMuted}>동반 게스트 수</Text>
          <View style={styles.row}>
            <Pressable
              style={styles.guestBtn}
              onPress={() => setDraftGuests((n) => Math.max(0, n - 1))}
            >
              <Text style={styles.guestBtnText}>-</Text>
            </Pressable>
            <Text style={styles.guestCount}>{draftGuests}</Text>
            <Pressable
              style={styles.guestBtn}
              onPress={() => setDraftGuests((n) => Math.min(3, n + 1))}
            >
              <Text style={styles.guestBtnText}>+</Text>
            </Pressable>
          </View>
        </View>
      )}

      {vote.isError && (
        <Text style={styles.errorText}>
          {extractErrorMessage(vote.error, "투표 반영에 실패했습니다.")}
        </Text>
      )}

      <Pressable
        style={styles.primaryButton}
        disabled={vote.isPending}
        onPress={() =>
          vote.mutate({ status: draftStatus, guestCount: draftGuests })
        }
      >
        {vote.isPending ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.primaryButtonText}>투표하기</Text>
        )}
      </Pressable>
    </SectionCard>
  );
}

/** 출석 체크 — 본인 체크만(관리자 대리 체크는 다음 라운드) */
function CheckinSectionView({
  matchId,
  board,
}: {
  matchId: string;
  board: MatchBoard;
}) {
  const checkin = useCheckin(matchId);
  return (
    <SectionCard title="출석 체크">
      <Text style={styles.smallMuted}>
        {board.checkin.checkedInCount}명 체크 · 지각 {board.checkin.lateCount}명
      </Text>
      {checkin.isError && (
        <Text style={styles.errorText}>
          {extractErrorMessage(checkin.error, "체크에 실패했습니다.")}
        </Text>
      )}
      <Pressable
        style={styles.primaryButton}
        disabled={board.checkin.myCheckedIn || checkin.isPending}
        onPress={() => checkin.mutate({ source: "SELF" })}
      >
        {checkin.isPending ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.primaryButtonText}>
            {board.checkin.myCheckedIn ? "체크 완료" : "체크인하기"}
          </Text>
        )}
      </Pressable>
    </SectionCard>
  );
}

/** 팀분할 결과 — 읽기 전용 표시(스왑 등 관리자 액션은 다음 라운드) */
function TeamSplitSectionView({ board }: { board: MatchBoard }) {
  const { teamSplit } = board;
  return (
    <SectionCard title="팀 나누기 결과">
      {!teamSplit ? (
        <Text style={styles.smallMuted}>아직 팀이 나뉘지 않았습니다.</Text>
      ) : (
        teamSplit.squads.map((squad) => (
          <View key={squad.squad} style={styles.squadBlock}>
            <Text style={styles.squadHeader}>
              {squad.squad}팀 · {squad.jersey.label} (평균 {squad.meanPower})
              {squad.needsTemporaryKeeper ? " · 임시 GK 필요" : ""}
            </Text>
            {squad.members.map((m) => (
              <Text key={`${m.kind}-${m.id}`} style={styles.squadMember}>
                {m.name} {m.kind === "GUEST" ? "(게스트)" : ""} · {m.power}
              </Text>
            ))}
          </View>
        ))
      )}
    </SectionCard>
  );
}

/** 대진표 — 읽기 전용 표시(점수 정정 등 관리자 액션은 다음 라운드) */
function BracketSectionView({ board }: { board: MatchBoard }) {
  const { bracket } = board;
  return (
    <SectionCard title="대진표">
      {bracket.games.length === 0 ? (
        <Text style={styles.smallMuted}>아직 대진이 없습니다.</Text>
      ) : (
        bracket.games.map((game) => {
          const isNext = bracket.nextGame?.gameNo === game.gameNo;
          const hasScore = game.homeScore !== null && game.awayScore !== null;
          return (
            <View
              key={game.gameNo}
              style={[styles.gameRow, isNext && styles.gameRowNext]}
            >
              <Text style={styles.gameNo}>{game.gameNo}경기</Text>
              <Text style={styles.gameScore}>
                {game.home}팀 {hasScore ? game.homeScore : "-"} :{" "}
                {hasScore ? game.awayScore : "-"} {game.away}팀
              </Text>
              <Text style={styles.smallMuted}>
                {isNext ? "다음 경기" : hasScore ? "종료" : "예정"}
                {game.needsReview ? " · 재확인 필요" : ""}
              </Text>
            </View>
          );
        })
      )}
    </SectionCard>
  );
}

/** MOM 투표/결과 — 투표 UI + 개봉 결과 */
function MomSectionView({
  matchId,
  board,
}: {
  matchId: string;
  board: MatchBoard;
}) {
  const { mom, checkin } = board;
  const [modalOpen, setModalOpen] = useState(false);
  const momVote = useMomVote(matchId);

  if (mom.status === "NOT_OPEN") return null;

  const canVote = mom.status === "OPEN" && !mom.iVoted && checkin.myCheckedIn;
  const candidates = checkin.items
    .map(
      (i) => board.attendance.votes.find((v) => v.user.id === i.userId)?.user,
    )
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  return (
    <SectionCard title="MOM (Man of the Match)">
      {mom.status === "OPEN" && (
        <>
          <Text style={styles.smallMuted}>
            투표 진행률 {mom.votedCount} / {mom.eligibleCount}
          </Text>
          {mom.iVoted ? (
            <Text style={styles.completeBanner}>투표 완료</Text>
          ) : (
            <Pressable
              style={styles.primaryButton}
              disabled={!canVote}
              onPress={() => setModalOpen(true)}
            >
              <Text style={styles.primaryButtonText}>
                {checkin.myCheckedIn
                  ? "MOM 투표하기"
                  : "출석 체크 후 투표할 수 있습니다"}
              </Text>
            </Pressable>
          )}
        </>
      )}

      {mom.status === "REVEALED" && mom.result && (
        <View>
          <Text style={styles.completeBanner}>
            {mom.result.winners.length > 1 ? "공동 수상: " : "수상: "}
            {mom.result.winners.map((w) => w.user.name).join(" · ")}
          </Text>
          <Text style={styles.smallMuted}>
            총 {mom.result.totalVotes}표 중{" "}
            {mom.result.winners[0]?.voteCount ?? 0}표
          </Text>
          {mom.result.distribution?.map((d) => (
            <Text key={d.user.id} style={styles.squadMember}>
              {d.user.name} — {d.voteCount}표
            </Text>
          ))}
        </View>
      )}

      {mom.status === "SKIPPED" && (
        <Text style={styles.smallMuted}>
          투표가 없어 이번 매치는 MOM이 없습니다.
        </Text>
      )}

      <Modal visible={modalOpen} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>누구에게 투표할까요?</Text>
            {momVote.isError && (
              <Text style={styles.errorText}>
                {extractErrorMessage(momVote.error, "투표에 실패했습니다.")}
              </Text>
            )}
            {candidates.map((c) => (
              <Pressable
                key={c.id}
                style={styles.candidateRow}
                disabled={momVote.isPending}
                onPress={() =>
                  momVote.mutate(c.id, { onSuccess: () => setModalOpen(false) })
                }
              >
                <Text>{c.name}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setModalOpen(false)}>
              <Text style={styles.linkText}>닫기</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F7F5" },
  container: { padding: 16, gap: 12 },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F7F5",
  },
  backLink: {
    fontSize: 12,
    color: "#2563EB",
    fontWeight: "600",
    marginBottom: 8,
  },
  headerCard: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 16,
  },
  headerTitle: { fontSize: 16, fontWeight: "800" },
  headerSub: {
    fontSize: 12,
    color: "#F97316",
    fontWeight: "700",
    marginTop: 2,
  },
  headerBadges: { flexDirection: "row", gap: 8, marginTop: 8 },
  badge: {
    backgroundColor: "#F0F0EC",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: "700", color: "#4B5563" },
  card: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 16,
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: "700", marginBottom: 4 },
  bigNumber: { fontSize: 20, fontWeight: "800" },
  smallMuted: { fontSize: 12, color: "#8A8A8A" },
  row: { flexDirection: "row", gap: 8, alignItems: "center" },
  chip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#F0F0EC",
    alignItems: "center",
  },
  chipActive: { backgroundColor: "#111827" },
  chipText: { fontSize: 12, fontWeight: "700", color: "#4B5563" },
  chipTextActive: { color: "#fff" },
  guestRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  guestBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F0F0EC",
    alignItems: "center",
    justifyContent: "center",
  },
  guestBtnText: { fontSize: 16, fontWeight: "700" },
  guestCount: {
    fontSize: 14,
    fontWeight: "700",
    width: 20,
    textAlign: "center",
  },
  primaryButton: {
    backgroundColor: "#111827",
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 4,
  },
  primaryButtonText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  errorText: { color: "#DC2626", fontSize: 12 },
  completeBanner: {
    backgroundColor: "#FFEDD5",
    color: "#C2410C",
    fontWeight: "700",
    textAlign: "center",
    padding: 10,
    borderRadius: 10,
    fontSize: 13,
  },
  squadBlock: { marginBottom: 8 },
  squadHeader: { fontSize: 12, fontWeight: "700", marginBottom: 4 },
  squadMember: { fontSize: 12, color: "#4B5563", marginLeft: 8 },
  gameRow: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  gameRowNext: { borderColor: "#F97316", backgroundColor: "#FFF7ED" },
  gameNo: { fontSize: 11, fontWeight: "700", color: "#8A8A8A" },
  gameScore: { fontSize: 14, fontWeight: "700", marginVertical: 2 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  candidateRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0EC",
  },
  linkText: {
    textAlign: "center",
    fontSize: 12,
    color: "#2563EB",
    fontWeight: "600",
    marginTop: 8,
  },
});
