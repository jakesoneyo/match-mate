/**
 * 팀관리 화면 — 상단 서브탭 C안(아이콘 카드형)으로 마이페이지/팀 설정/멤버 관리/회비 4개
 * 뷰를 전환한다(로컬 `useState`, 화면 내부 전환이라 별도 네비게이터는 불필요). 로그아웃과
 * 앱 피드백 진입점은 마이페이지 서브탭에만 노출한다 — 팀 설정·멤버 관리·회비에는 보이지
 * 않는다(코디네이터 지시). 조회는 전원 가능, 편집 컨트롤은 ADMIN만. 색상 입력·select
 * 드롭다운은 새 라이브러리 없이 텍스트 입력/칩으로 대체한다(ponytail).
 */
import { useState, type ReactElement } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import type { Position, Rating, Role } from "@match-mate/shared";
import {
  GearIcon,
  PeopleIcon,
  WalletIcon,
  type IconProps,
} from "../components/icons";
import { useCreateAppFeedback } from "../hooks/useAppFeedback";
import { useLogout, useMe } from "../hooks/useAuth";
import {
  useDues,
  useRegenerateInviteCode,
  useTeamSettings,
  useToggleDuesPayment,
  useUpdateJerseys,
  useUpdateMember,
  useUpdateTeamSettings,
} from "../hooks/useTeam";
import { useTeamMembers } from "../hooks/useTeamMembers";
import { POSITION_LABEL } from "../lib/format";
import { useAuthStore } from "../stores/auth.store";
import type { TeamMember, TeamSettings } from "../types/api";

const WEEKDAY_LABEL = ["일", "월", "화", "수", "목", "금", "토"];
const RATINGS: Rating[] = ["S", "A", "B", "C"];
const POSITIONS: Position[] = ["GOLEIRO", "FIXO", "ALA", "PIVO"];

type SubTab = "MY" | "SETTINGS" | "MEMBERS" | "DUES";

const SUB_TABS: {
  key: SubTab;
  label: string;
  icon: (p: IconProps) => ReactElement;
}[] = [
  { key: "MY", label: "마이페이지", icon: PeopleIcon },
  { key: "SETTINGS", label: "팀 설정", icon: GearIcon },
  { key: "MEMBERS", label: "멤버 관리", icon: PeopleIcon },
  { key: "DUES", label: "회비", icon: WalletIcon },
];

export function TeamScreen() {
  const [tab, setTab] = useState<SubTab>("MY");
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");
  const { data: me } = useMe();
  const { data: settings, isLoading } = useTeamSettings();
  const { data: membersData } = useTeamMembers();

  return (
    <View style={styles.screen}>
      <View style={styles.subTabRow}>
        {SUB_TABS.map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              style={[styles.subTabCard, active && styles.subTabCardActive]}
              onPress={() => setTab(key)}
            >
              <Icon color={active ? "#2f7a4f" : "#8A8A8A"} size={20} />
              <Text
                style={[styles.subTabLabel, active && styles.subTabLabelActive]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.container}
      >
        {tab === "MY" && me && <MyPageView me={me} />}

        {tab === "SETTINGS" &&
          (isLoading || !settings ? (
            <ActivityIndicator style={{ marginTop: 16 }} />
          ) : (
            <>
              <InviteCodeCard
                inviteCode={settings.inviteCode}
                isAdmin={isAdmin}
              />
              <TeamInfoCard settings={settings} isAdmin={isAdmin} />
              <JerseysCard jerseys={settings.jerseys} isAdmin={isAdmin} />
            </>
          ))}

        {tab === "MEMBERS" && (
          <MembersCard members={membersData?.members ?? []} isAdmin={isAdmin} />
        )}

        {tab === "DUES" && <DuesView isAdmin={isAdmin} />}
      </ScrollView>
    </View>
  );
}

function MyPageView({
  me,
}: {
  me: NonNullable<ReturnType<typeof useMe>["data"]>;
}) {
  const logout = useLogout();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <View style={styles.card}>
      <Text style={styles.profileName}>{me.user.name}</Text>
      <Text style={styles.profileEmail}>{me.user.email}</Text>
      <View style={{ marginTop: 10 }}>
        <ProfileRow label="레이팅" value={me.user.rating} />
        <ProfileRow label="포지션" value={POSITION_LABEL[me.user.position]} />
        <ProfileRow
          label="역할"
          value={me.user.role === "ADMIN" ? "관리자" : "멤버"}
        />
        <ProfileRow label="소속 팀" value={me.team.name} last />
      </View>
      <Pressable
        style={styles.feedbackLinkButton}
        onPress={() => setFeedbackOpen(true)}
      >
        <Text style={styles.feedbackLinkText}>앱에 대한 의견 보내기</Text>
      </Pressable>
      <Pressable style={styles.logoutButton} onPress={() => logout.mutate()}>
        <Text style={styles.logoutButtonText}>로그아웃</Text>
      </Pressable>
      <AppFeedbackModal
        visible={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
      />
    </View>
  );
}

/**
 * F5-4 — 팀내 건의함(FeedbackScreen)과 별개인, 개발자에게 보내는 앱 자체 피드백.
 * 쓰기 전용(목록 화면 없음) — 모바일엔 웹처럼 모든 화면 공통 푸터가 없어 마이페이지에서만 연다.
 */
function AppFeedbackModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [content, setContent] = useState("");
  const [done, setDone] = useState(false);
  const { mutate, isPending } = useCreateAppFeedback();

  function handleClose() {
    setContent("");
    setDone(false);
    onClose();
  }

  function handleSubmit() {
    if (content.trim().length === 0) return;
    mutate({ content: content.trim() }, { onSuccess: () => setDone(true) });
  }

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeaderRow}>
            <Text style={styles.sectionTitle}>앱에 대한 의견 보내기</Text>
            <Pressable onPress={handleClose}>
              <Text style={styles.modalCloseText}>닫기</Text>
            </Pressable>
          </View>

          {done ? (
            <Text style={styles.modalDoneText}>
              소중한 의견 감사합니다. 제출이 완료됐어요.
            </Text>
          ) : (
            <>
              <TextInput
                style={styles.feedbackTextArea}
                value={content}
                onChangeText={setContent}
                maxLength={2000}
                multiline
                numberOfLines={5}
                placeholder="MATCH MATE 앱 자체에 대한 의견을 자유롭게 남겨주세요."
              />
              <Pressable
                style={[
                  styles.saveButton,
                  (isPending || content.trim().length === 0) && {
                    opacity: 0.5,
                  },
                ]}
                disabled={isPending || content.trim().length === 0}
                onPress={handleSubmit}
              >
                <Text style={styles.saveButtonText}>
                  {isPending ? "보내는 중..." : "보내기"}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

function ProfileRow({
  label,
  value,
  last,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.profileRow, !last && styles.profileRowBorder]}>
      <Text style={styles.profileRowLabel}>{label}</Text>
      <Text style={styles.profileRowValue}>{value}</Text>
    </View>
  );
}

function InviteCodeCard({
  inviteCode,
  isAdmin,
}: {
  inviteCode: string | null;
  isAdmin: boolean;
}) {
  const regenerate = useRegenerateInviteCode();
  const [copied, setCopied] = useState(false);
  if (!isAdmin || !inviteCode) return null;

  async function handleCopy() {
    await Clipboard.setStringAsync(inviteCode as string);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>초대코드</Text>
      <View style={styles.inviteRow}>
        <Text style={styles.inviteCode}>{inviteCode}</Text>
        <Pressable style={styles.iconButton} onPress={() => void handleCopy()}>
          <Text style={styles.iconButtonText}>
            {copied ? "복사됨" : "복사"}
          </Text>
        </Pressable>
        <Pressable
          style={styles.iconButton}
          disabled={regenerate.isPending}
          onPress={() => regenerate.mutate()}
        >
          <Text style={styles.iconButtonText}>재발급</Text>
        </Pressable>
      </View>
    </View>
  );
}

function TeamInfoCard({
  settings,
  isAdmin,
}: {
  settings: TeamSettings;
  isAdmin: boolean;
}) {
  const update = useUpdateTeamSettings();
  const [name, setName] = useState(settings.name);
  const [weekday, setWeekday] = useState(settings.regular?.weekday ?? 6);
  const [time, setTime] = useState(settings.regular?.time ?? "20:00");
  const [venueName, setVenueName] = useState(settings.regular?.venueName ?? "");
  const [venueAddress, setVenueAddress] = useState(
    settings.regular?.venueAddress ?? "",
  );
  const [lateGrace, setLateGrace] = useState(String(settings.lateGraceMinutes));
  const [monthlyDues, setMonthlyDues] = useState(
    String(settings.monthlyDuesAmount),
  );

  function handleSave() {
    update.mutate({
      name,
      lateGraceMinutes: Number(lateGrace) || 0,
      monthlyDuesAmount: Number(monthlyDues) || 0,
      regular: {
        weekday,
        time,
        venueName: venueName || undefined,
        venueAddress: venueAddress || undefined,
      },
    });
  }

  if (!isAdmin) {
    return (
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{settings.name}</Text>
        <Text style={styles.readonlyText}>
          정기 일정: 매주{" "}
          {settings.regular ? WEEKDAY_LABEL[settings.regular.weekday] : "-"}요일{" "}
          {settings.regular?.time} ·{" "}
          {settings.regular?.venueName ?? "장소 미정"}
        </Text>
        <Text style={[styles.readonlyText, { marginTop: 4 }]}>
          월 회비 {settings.monthlyDuesAmount.toLocaleString()}원
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>팀 설정</Text>
      <LabeledInput label="팀 이름" value={name} onChange={setName} />
      <Text style={styles.label}>정기 요일</Text>
      <View style={styles.weekdayRow}>
        {WEEKDAY_LABEL.map((label, i) => (
          <Pressable
            key={i}
            style={[
              styles.weekdayChip,
              weekday === i && styles.weekdayChipActive,
            ]}
            onPress={() => setWeekday(i)}
          >
            <Text
              style={[
                styles.weekdayChipText,
                weekday === i && styles.weekdayChipTextActive,
              ]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <LabeledInput label="정기 시간 (HH:mm)" value={time} onChange={setTime} />
      <LabeledInput
        label="구장 이름"
        value={venueName}
        onChange={setVenueName}
      />
      <LabeledInput
        label="구장 주소"
        value={venueAddress}
        onChange={setVenueAddress}
      />
      <LabeledInput
        label="지각 유예(분)"
        value={lateGrace}
        onChange={setLateGrace}
        keyboardType="numeric"
      />
      <LabeledInput
        label="월 회비 기본액(원)"
        value={monthlyDues}
        onChange={setMonthlyDues}
        keyboardType="numeric"
      />
      <Pressable
        style={styles.saveButton}
        disabled={update.isPending}
        onPress={handleSave}
      >
        <Text style={styles.saveButtonText}>저장</Text>
      </Pressable>
    </View>
  );
}

function JerseysCard({
  jerseys,
  isAdmin,
}: {
  jerseys: TeamSettings["jerseys"];
  isAdmin: boolean;
}) {
  const update = useUpdateJerseys();
  const [draft, setDraft] = useState(jerseys);

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>스쿼드 조끼 색</Text>
      <View style={styles.jerseyRow}>
        {draft.map((j, i) => (
          <View key={j.squad} style={styles.jerseyBlock}>
            <Text style={styles.jerseySquad}>{j.squad}팀</Text>
            <View
              style={[styles.jerseySwatch, { backgroundColor: j.colorHex }]}
            />
            {isAdmin ? (
              <>
                <TextInput
                  style={styles.jerseyInput}
                  value={j.label}
                  onChangeText={(t) => {
                    const next = [...draft];
                    next[i] = { ...j, label: t };
                    setDraft(next);
                  }}
                />
                <TextInput
                  style={styles.jerseyInput}
                  value={j.colorHex}
                  onChangeText={(t) => {
                    const next = [...draft];
                    next[i] = { ...j, colorHex: t };
                    setDraft(next);
                  }}
                  autoCapitalize="none"
                  placeholder="#RRGGBB"
                />
              </>
            ) : (
              <Text style={styles.jerseyLabel}>{j.label}</Text>
            )}
          </View>
        ))}
      </View>
      {isAdmin && (
        <Pressable
          style={styles.saveButton}
          disabled={update.isPending}
          onPress={() =>
            update.mutate({
              jerseys: draft as [
                { squad: "A"; label: string; colorHex: string },
                { squad: "B"; label: string; colorHex: string },
                { squad: "C"; label: string; colorHex: string },
              ],
            })
          }
        >
          <Text style={styles.saveButtonText}>조끼 색 저장</Text>
        </Pressable>
      )}
    </View>
  );
}

function MembersCard({
  members,
  isAdmin,
}: {
  members: TeamMember[];
  isAdmin: boolean;
}) {
  const update = useUpdateMember();

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>멤버 ({members.length}명)</Text>
      {members.map((m) => (
        <View key={m.id} style={styles.memberRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.memberName}>
              {m.name}{" "}
              <Text style={styles.memberRole}>
                {m.role === "ADMIN" ? "관리자" : "멤버"}
              </Text>
            </Text>
            <Text style={styles.memberStats}>
              출석률 {Math.round(m.recent.attendanceRate * 100)}% · 승률{" "}
              {Math.round(m.recent.winRate * 100)}% · MOM {m.momCount}회
            </Text>
          </View>
          {isAdmin ? (
            <View style={styles.memberEditCol}>
              <ChipRow
                options={RATINGS}
                value={m.rating}
                onSelect={(rating) =>
                  update.mutate({ userId: m.id, input: { rating } })
                }
              />
              <ChipRow
                options={POSITIONS}
                value={m.position}
                labelOf={(p) => POSITION_LABEL[p]}
                onSelect={(position) =>
                  update.mutate({ userId: m.id, input: { position } })
                }
              />
              <ChipRow
                options={["MEMBER", "ADMIN"] as Role[]}
                value={m.role}
                labelOf={(r) => (r === "ADMIN" ? "관리자" : "멤버")}
                onSelect={(role) =>
                  update.mutate({ userId: m.id, input: { role } })
                }
              />
              <DuesOverrideInput
                userId={m.id}
                overrideAmount={m.duesOverrideAmount}
              />
            </View>
          ) : (
            <Text style={styles.memberBadge}>
              {m.rating} · {POSITION_LABEL[m.position]}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

/**
 * 개인별 회비 예외액(F8-2) — 팀 기본액과 다른 경우에만 값을 채운다. 빈 값으로 blur하면
 * `duesOverrideAmount: null`을 보내 예외를 해제한다(팀 기본액 적용으로 복귀).
 */
function DuesOverrideInput({
  userId,
  overrideAmount,
}: {
  userId: string;
  overrideAmount: number | null;
}) {
  const update = useUpdateMember();
  const [value, setValue] = useState(
    overrideAmount != null ? String(overrideAmount) : "",
  );

  function handleBlur() {
    const next = value.trim() === "" ? null : Number(value);
    if (next === overrideAmount) return;
    update.mutate({ userId, input: { duesOverrideAmount: next } });
  }

  return (
    <TextInput
      style={styles.duesOverrideInput}
      value={value}
      placeholder="회비 예외액"
      onChangeText={setValue}
      onBlur={handleBlur}
      keyboardType="numeric"
    />
  );
}

function ChipRow<T extends string>({
  options,
  value,
  labelOf,
  onSelect,
}: {
  options: T[];
  value: T;
  labelOf?: (v: T) => string;
  onSelect: (v: T) => void;
}) {
  return (
    <View style={styles.memberChipRow}>
      {options.map((opt) => (
        <Pressable
          key={opt}
          style={[styles.memberChip, value === opt && styles.memberChipActive]}
          onPress={() => onSelect(opt)}
        >
          <Text
            style={[
              styles.memberChipText,
              value === opt && styles.memberChipTextActive,
            ]}
          >
            {labelOf ? labelOf(opt) : opt}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  keyboardType,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: "default" | "numeric";
}) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.textInput}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
      />
    </View>
  );
}

/**
 * 회비 장부(F8) — 팀이 실제 쓰던 구글시트(선수×월 "ㅇ" 표시)를 그대로 옮긴 연도 그리드.
 * 이름 열은 고정하고 12개월 열만 가로 스크롤한다(웹의 `sticky left-0`을 RN에선 두 열로
 * 나눠 흉내낸다). 셀 토글은 ADMIN만 가능하고, 나머지는 O/X 읽기 전용으로 본다.
 */
function DuesView({ isAdmin }: { isAdmin: boolean }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, isLoading } = useDues(year);
  const toggle = useToggleDuesPayment(year);
  const months = Array.from(
    { length: 12 },
    (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`,
  );

  function handleToggle(userId: string, yearMonth: string, paid: boolean) {
    if (!isAdmin || toggle.isPending) return;
    toggle.mutate({ userId, yearMonth, input: { paid: !paid } });
  }

  return (
    <View style={styles.card}>
      <View style={styles.gridHeaderRow}>
        <Text style={styles.sectionTitle}>
          회비 장부
          {data ? ` · 월 ${data.monthlyAmount.toLocaleString()}원` : ""}
        </Text>
        <YearNav year={year} onChange={setYear} />
      </View>

      {isLoading || !data ? (
        <ActivityIndicator style={{ marginTop: 16 }} />
      ) : data.members.length === 0 ? (
        <Text style={styles.empty}>팀원이 없습니다.</Text>
      ) : (
        <View style={styles.gridRow}>
          <View>
            <View style={styles.gridNameHeaderCell} />
            {data.members.map((m) => (
              <View key={m.user.id} style={styles.gridNameCell}>
                <Text style={styles.gridNameText} numberOfLines={1}>
                  {m.user.name}
                </Text>
                {m.overrideAmount != null && (
                  <Text style={styles.gridNameSub}>
                    ({m.overrideAmount.toLocaleString()}원)
                  </Text>
                )}
              </View>
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View>
              <View style={{ flexDirection: "row" }}>
                {months.map((ym) => (
                  <Text key={ym} style={styles.gridMonthHeader}>
                    {Number(ym.slice(5))}월
                  </Text>
                ))}
                <Text style={styles.gridTotalHeader}>합계</Text>
              </View>
              {data.members.map((m) => (
                <View key={m.user.id} style={{ flexDirection: "row" }}>
                  {months.map((ym) => {
                    const paid = Boolean(m.payments[ym]);
                    return (
                      <Pressable
                        key={ym}
                        disabled={!isAdmin || toggle.isPending}
                        onPress={() => handleToggle(m.user.id, ym, paid)}
                        style={styles.gridCell}
                      >
                        <Text
                          style={[
                            styles.gridCellText,
                            paid && styles.gridCellTextPaid,
                          ]}
                        >
                          {paid ? "O" : "X"}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <View style={styles.gridTotalCell}>
                    <Text style={styles.gridTotalText}>
                      {m.totalPaid.toLocaleString()}
                    </Text>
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

function YearNav({
  year,
  onChange,
}: {
  year: number;
  onChange: (updater: (y: number) => number) => void;
}) {
  return (
    <View style={styles.yearNavRow}>
      <Pressable
        style={styles.iconButton}
        onPress={() => onChange((y) => y - 1)}
      >
        <Text style={styles.iconButtonText}>◀</Text>
      </Pressable>
      <Text style={styles.yearNavText}>{year}</Text>
      <Pressable
        style={styles.iconButton}
        onPress={() => onChange((y) => y + 1)}
      >
        <Text style={styles.iconButtonText}>▶</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F7F5" },
  container: { padding: 16, gap: 12 },
  subTabRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    backgroundColor: "#F7F7F5",
  },
  subTabCard: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E5E0",
    backgroundColor: "#fff",
  },
  subTabCardActive: {
    borderColor: "#2f7a4f",
    backgroundColor: "#e3efe6",
  },
  subTabLabel: { fontSize: 11, fontWeight: "700", color: "#8A8A8A" },
  subTabLabelActive: { color: "#2f7a4f" },
  card: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 16,
    backgroundColor: "#fff",
    padding: 16,
  },
  profileName: { fontSize: 18, fontWeight: "800" },
  profileEmail: { fontSize: 12, color: "#8A8A8A", marginTop: 2 },
  profileRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  profileRowBorder: { borderBottomWidth: 1, borderBottomColor: "#F0F0EC" },
  profileRowLabel: { fontSize: 12, color: "#8A8A8A" },
  profileRowValue: { fontSize: 12, fontWeight: "700" },
  logoutButton: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  logoutButtonText: { fontSize: 12, fontWeight: "700", color: "#4B5563" },
  sectionTitle: { fontSize: 14, fontWeight: "700", marginBottom: 10 },
  readonlyText: { fontSize: 12, color: "#4B5563" },
  inviteRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  inviteCode: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 2,
    backgroundColor: "#F0F0EC",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  iconButton: {
    backgroundColor: "#F0F0EC",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  iconButtonText: { fontSize: 11, fontWeight: "700" },
  label: { fontSize: 11, fontWeight: "600", color: "#666", marginBottom: 4 },
  textInput: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  weekdayRow: { flexDirection: "row", gap: 4, marginBottom: 10 },
  weekdayChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#F0F0EC",
    alignItems: "center",
  },
  weekdayChipActive: { backgroundColor: "#111827" },
  weekdayChipText: { fontSize: 11, fontWeight: "700" },
  weekdayChipTextActive: { color: "#fff" },
  saveButton: {
    backgroundColor: "#F97316",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 4,
  },
  saveButtonText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  jerseyRow: { flexDirection: "row", gap: 8 },
  jerseyBlock: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 12,
    padding: 8,
    alignItems: "center",
    gap: 6,
  },
  jerseySquad: { fontSize: 11, fontWeight: "700" },
  jerseySwatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E5E0",
  },
  jerseyLabel: { fontSize: 11, color: "#4B5563" },
  jerseyInput: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 4,
    fontSize: 10,
    textAlign: "center",
  },
  memberRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0EC",
    gap: 8,
  },
  memberName: { fontSize: 13, fontWeight: "700" },
  memberRole: { fontSize: 10, color: "#8A8A8A", fontWeight: "600" },
  memberStats: { fontSize: 10, color: "#8A8A8A", marginTop: 2 },
  memberBadge: { fontSize: 11, fontWeight: "700", color: "#4B5563" },
  memberEditCol: { gap: 4, alignItems: "flex-end" },
  memberChipRow: { flexDirection: "row", gap: 4 },
  memberChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#F0F0EC",
  },
  memberChipActive: { backgroundColor: "#111827" },
  memberChipText: { fontSize: 10, fontWeight: "700", color: "#4B5563" },
  memberChipTextActive: { color: "#fff" },
  duesOverrideInput: {
    width: 84,
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 4,
    fontSize: 10,
    textAlign: "center",
  },
  feedbackLinkButton: { marginTop: 12, alignItems: "center" },
  feedbackLinkText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2f7a4f",
    textDecorationLine: "underline",
  },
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
  modalDoneText: {
    fontSize: 13,
    color: "#4B5563",
    textAlign: "center",
    paddingVertical: 24,
  },
  feedbackTextArea: {
    borderWidth: 1,
    borderColor: "#E5E5E0",
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    minHeight: 100,
    textAlignVertical: "top",
    marginBottom: 10,
  },
  empty: { fontSize: 12, color: "#B5B5AE" },
  gridHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
    gap: 8,
  },
  yearNavRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  yearNavText: { fontSize: 13, fontWeight: "800" },
  gridRow: { flexDirection: "row" },
  gridNameHeaderCell: { height: 30 },
  gridNameCell: {
    height: 32,
    justifyContent: "center",
    paddingRight: 8,
    maxWidth: 96,
  },
  gridNameText: { fontSize: 11, fontWeight: "700" },
  gridNameSub: { fontSize: 9, color: "#8A8A8A" },
  gridMonthHeader: {
    width: 34,
    height: 30,
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 10,
    fontWeight: "700",
    color: "#8A8A8A",
  },
  gridTotalHeader: {
    width: 64,
    height: 30,
    textAlign: "right",
    textAlignVertical: "center",
    fontSize: 10,
    fontWeight: "700",
    color: "#8A8A8A",
  },
  gridCell: {
    width: 34,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  gridCellText: { fontSize: 11, fontWeight: "700", color: "#B5B5AE" },
  gridCellTextPaid: { color: "#2f7a4f" },
  gridTotalCell: {
    width: 64,
    height: 32,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  gridTotalText: { fontSize: 11, fontWeight: "800" },
});
