/**
 * 대진표 섹션(PLAN D-4 ⭐). 득점/도움은 숫자를 직접 입력하지 않고 "+1 골" 태리로 기록한다 —
 * 0:0에서 시작해 득점자 옆 [+1골]을 누르면 그 선수의 득점이 쌓이며 스쿼드 스코어가 자동으로
 * 오른다(F3-7). 점수 정정(재투영)은 지난 경기도 그대로 골을 추가/취소할 수 있지만, 그 순간
 * 이후 대진이 재계산된다는 점을 명확히 알린다(F3-6). `needsReview`는 정정으로 조합이
 * 어긋났지만 스코어는 보존된 경기 — 서버가 임의로 재배정하지 않으므로 관리자 확인이 필요하다.
 */
import { useState } from "react";
import { AlertTriangle, Dices, Trash2 } from "lucide-react";
import type { Squad } from "@match-mate/shared";
import {
  useAddGoal,
  useBracketDraw,
  useDeleteGoal,
  useGameGoals,
} from "../../hooks/useBracket";
import { extractErrorMessage } from "../../lib/api";
import type {
  BracketGame,
  GoalPerson,
  MatchBoard,
  SquadMember,
} from "../../types/api";

export function BracketPanel({
  matchId,
  board,
  isAdmin,
}: {
  matchId: string;
  board: MatchBoard;
  isAdmin: boolean;
}) {
  const draw = useBracketDraw(matchId);
  const { bracket, teamSplit } = board;

  const jerseyBySquad = new Map(
    (teamSplit?.squads ?? []).map((s) => [s.squad, s.jersey]),
  );
  const rosterBySquad = new Map(
    (teamSplit?.squads ?? []).map((s) => [s.squad, s.members]),
  );

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-base font-bold">대진표</h2>
        <span className="text-xs text-[var(--text-faint)]">
          승자 진출 방식 ·{" "}
          {board.match.squadCount ?? teamSplit?.squads.length ?? 3}팀 로테이션
        </span>
      </div>

      {isAdmin && bracket.games.length === 0 && (
        <button
          type="button"
          onClick={() => draw.mutate({})}
          disabled={draw.isPending || !teamSplit}
          className="mb-4 flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          <Dices size={14} /> 오프닝 추첨
        </button>
      )}
      {isAdmin && !teamSplit && bracket.games.length === 0 && (
        <p className="mb-3 text-xs text-[var(--text-faint)]">
          팀 분할을 먼저 실행해야 추첨할 수 있습니다.
        </p>
      )}
      {draw.isError && (
        <p className="mb-3 text-xs text-[var(--rose)]">
          {extractErrorMessage(draw.error, "추첨에 실패했습니다.")}
        </p>
      )}

      {bracket.games.length === 0 ? (
        <p className="text-sm text-[var(--text-faint)]">
          아직 대진이 없습니다.
        </p>
      ) : (
        <div className="space-y-2">
          {bracket.games.map((game) => (
            <GameRow
              key={game.gameNo}
              matchId={matchId}
              game={game}
              isNext={bracket.nextGame?.gameNo === game.gameNo}
              isAdmin={isAdmin}
              jerseyBySquad={jerseyBySquad}
              rosterBySquad={rosterBySquad}
            />
          ))}
        </div>
      )}

      {bracket.standings.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <p className="mb-1.5 text-xs font-bold text-[var(--text-muted)]">
            순위표
          </p>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[var(--text-faint)]">
                <th className="py-1">팀</th>
                <th className="py-1 text-right">경기</th>
                <th className="py-1 text-right">승</th>
                <th className="py-1 text-right">무</th>
                <th className="py-1 text-right">패</th>
                <th className="py-1 text-right">득실</th>
                <th className="py-1 text-right">승점</th>
              </tr>
            </thead>
            <tbody>
              {bracket.standings.map((s) => (
                <tr key={s.squad} className="border-t border-[var(--border)]">
                  <td className="py-1.5 font-bold">{s.squad}팀</td>
                  <td className="py-1.5 text-right tabular-nums">{s.played}</td>
                  <td className="py-1.5 text-right tabular-nums">{s.win}</td>
                  <td className="py-1.5 text-right tabular-nums">{s.draw}</td>
                  <td className="py-1.5 text-right tabular-nums">{s.loss}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {s.gf - s.ga >= 0 ? `+${s.gf - s.ga}` : s.gf - s.ga}
                  </td>
                  <td className="py-1.5 text-right font-bold tabular-nums">
                    {s.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** 도움 후보 — [+1도움]으로 지정해 두면 같은 스쿼드에서 다음 [+1골] 클릭에 함께 실린다 */
type AssistCandidate = { kind: "USER" | "GUEST"; id: string; name: string };

function GameRow({
  matchId,
  game,
  isNext,
  isAdmin,
  jerseyBySquad,
  rosterBySquad,
}: {
  matchId: string;
  game: BracketGame;
  isNext: boolean;
  isAdmin: boolean;
  jerseyBySquad: Map<string, { label: string; colorHex: string }>;
  rosterBySquad: Map<Squad, SquadMember[]>;
}) {
  const hasScore = game.homeScore !== null && game.awayScore !== null;
  const [expanded, setExpanded] = useState(false);
  const [assistBySquad, setAssistBySquad] = useState<
    Partial<Record<Squad, AssistCandidate>>
  >({});

  const addGoal = useAddGoal(matchId);
  const deleteGoal = useDeleteGoal(matchId);
  const goals = useGameGoals(matchId, game.gameNo);

  const homeJersey = jerseyBySquad.get(game.home);
  const awayJersey = jerseyBySquad.get(game.away);

  function toggleAssist(squad: Squad, member: SquadMember) {
    setAssistBySquad((prev) => {
      const current = prev[squad];
      const next = { ...prev };
      if (current?.id === member.id) {
        delete next[squad];
      } else {
        next[squad] = { kind: member.kind, id: member.id, name: member.name };
      }
      return next;
    });
  }

  function scoreGoal(squad: Squad, member: SquadMember) {
    const assist = assistBySquad[squad];
    addGoal.mutate(
      {
        gameNo: game.gameNo,
        input: {
          squad,
          scorerType: member.kind,
          scorerId: member.id,
          ...(assist ? { assistType: assist.kind, assistId: assist.id } : {}),
        },
      },
      {
        onSuccess: () =>
          setAssistBySquad((prev) => {
            const next = { ...prev };
            delete next[squad];
            return next;
          }),
      },
    );
  }

  return (
    <div
      className={`rounded-xl border p-3 ${
        isNext
          ? "border-[var(--accent)] bg-[var(--accent-tint)]"
          : "border-[var(--border)]"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className={`text-xs font-extrabold ${isNext ? "text-[var(--accent-strong)]" : "text-[var(--text-faint)]"}`}
        >
          {game.gameNo}경기
        </span>
        <div className="flex flex-1 items-center justify-center gap-2 text-sm font-bold">
          <SquadLabel squad={game.home} jersey={homeJersey} />
          <span className="tabular-nums">
            {hasScore ? game.homeScore : "-"} :{" "}
            {hasScore ? game.awayScore : "-"}
          </span>
          <SquadLabel squad={game.away} jersey={awayJersey} />
        </div>
        <div className="flex items-center gap-1.5 text-[0.65rem] font-bold">
          {game.needsReview && (
            <span className="flex items-center gap-1 rounded-full bg-[var(--amber-tint)] px-2 py-0.5 text-[var(--amber)]">
              <AlertTriangle size={11} /> 재확인 필요
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 ${
              isNext
                ? "bg-[var(--accent)] text-white"
                : "bg-[var(--surface-2)] text-[var(--text-muted)]"
            }`}
          >
            {isNext ? "다음 경기" : hasScore ? "종료" : "예정"}
          </span>
        </div>
      </div>

      {isAdmin && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-bold text-[var(--accent-strong)]"
          >
            {expanded ? "득점 기록 접기" : "득점 기록하기"}
          </button>

          {expanded && (
            <div className="mt-2 space-y-3 rounded-lg bg-[var(--surface-2)] p-2.5">
              {hasScore &&
                (game.homeScore ?? 0) + (game.awayScore ?? 0) > 0 && (
                  <p className="flex items-center gap-1 text-[0.7rem] text-[var(--amber)]">
                    <AlertTriangle size={12} /> 지난 경기의 골을 추가/취소하면
                    이후 경기가 자동으로 재계산됩니다.
                  </p>
                )}
              {(addGoal.isError || deleteGoal.isError) && (
                <p className="text-[0.7rem] text-[var(--rose)]">
                  {extractErrorMessage(
                    addGoal.error ?? deleteGoal.error,
                    "처리에 실패했습니다.",
                  )}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <SquadRoster
                  squad={game.home}
                  jersey={homeJersey}
                  roster={rosterBySquad.get(game.home) ?? []}
                  assistCandidateId={assistBySquad[game.home]?.id}
                  disabled={addGoal.isPending || deleteGoal.isPending}
                  onScore={(m) => scoreGoal(game.home, m)}
                  onToggleAssist={(m) => toggleAssist(game.home, m)}
                />
                <SquadRoster
                  squad={game.away}
                  jersey={awayJersey}
                  roster={rosterBySquad.get(game.away) ?? []}
                  assistCandidateId={assistBySquad[game.away]?.id}
                  disabled={addGoal.isPending || deleteGoal.isPending}
                  onScore={(m) => scoreGoal(game.away, m)}
                  onToggleAssist={(m) => toggleAssist(game.away, m)}
                />
              </div>

              <GoalList
                items={goals.data ?? []}
                isLoading={goals.isLoading}
                onDelete={(goalId) =>
                  deleteGoal.mutate({ gameNo: game.gameNo, goalId })
                }
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 한 스쿼드의 선수 명단 — 각 선수 옆에 [+1골]과 [+1도움] 버튼을 둔다. [+1도움]은 즉시
 * 기록하지 않고 "다음 골의 도움자"로 지정만 해 둔다(하이라이트로 표시) — 도움 없는 골이
 * 훨씬 흔하므로 스코어러를 먼저 고르고 필요할 때만 도움을 얹는 순서를 강제하지 않는다.
 */
function SquadRoster({
  squad,
  jersey,
  roster,
  assistCandidateId,
  disabled,
  onScore,
  onToggleAssist,
}: {
  squad: Squad;
  jersey?: { label: string; colorHex: string };
  roster: SquadMember[];
  assistCandidateId?: string;
  disabled: boolean;
  onScore: (member: SquadMember) => void;
  onToggleAssist: (member: SquadMember) => void;
}) {
  return (
    <div>
      <p className="mb-1.5">
        <SquadLabel squad={squad} jersey={jersey} />
      </p>
      {roster.length === 0 ? (
        <p className="text-[0.7rem] text-[var(--text-faint)]">
          팀 분할 결과가 없습니다.
        </p>
      ) : (
        <ul className="space-y-1">
          {roster.map((m) => {
            const isAssistCandidate = assistCandidateId === m.id;
            return (
              <li
                key={m.id}
                className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-1 text-[0.7rem] ${
                  isAssistCandidate
                    ? "bg-[var(--accent-tint)]"
                    : "bg-[var(--surface)]"
                }`}
              >
                <span className="truncate font-semibold">
                  {m.name}
                  {m.kind === "GUEST" && (
                    <span className="ml-1 text-[var(--text-faint)]">
                      (게스트)
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggleAssist(m)}
                    className={`rounded-md px-1.5 py-0.5 font-bold disabled:opacity-50 ${
                      isAssistCandidate
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--surface-2)] text-[var(--text-muted)]"
                    }`}
                  >
                    +1도움
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onScore(m)}
                    className="rounded-md bg-[var(--accent)] px-1.5 py-0.5 font-bold text-white disabled:opacity-50"
                  >
                    +1골
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** 진행 중인 골 목록 — 잘못 누른 골은 취소(삭제)할 수 있다 */
function GoalList({
  items,
  isLoading,
  onDelete,
}: {
  items: Array<{
    id: string;
    squad: Squad;
    scorer: GoalPerson;
    assist: GoalPerson | null;
  }>;
  isLoading: boolean;
  onDelete: (goalId: string) => void;
}) {
  if (isLoading) {
    return (
      <p className="text-[0.7rem] text-[var(--text-faint)]">
        골 기록을 불러오는 중...
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <p className="text-[0.7rem] text-[var(--text-faint)]">
        아직 기록된 골이 없습니다.
      </p>
    );
  }
  return (
    <ul className="space-y-1">
      {items.map((g) => (
        <li
          key={g.id}
          className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface)] px-2 py-1 text-[0.7rem]"
        >
          <span>
            <span className="font-bold">{g.squad}팀</span> · {g.scorer.name}
            {g.assist && (
              <span className="text-[var(--text-faint)]">
                {" "}
                (도움 {g.assist.name})
              </span>
            )}
          </span>
          <button
            type="button"
            aria-label="이 골 취소"
            onClick={() => onDelete(g.id)}
            className="rounded-md p-1 text-[var(--rose)] hover:bg-[var(--rose-tint)]"
          >
            <Trash2 size={12} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function SquadLabel({
  squad,
  jersey,
}: {
  squad: string;
  jersey?: { label: string; colorHex: string };
}) {
  return (
    <span className="flex items-center gap-1">
      <span
        className="h-2 w-2 rounded-full"
        style={{ background: jersey?.colorHex ?? "var(--text-faint)" }}
      />
      {squad}팀
    </span>
  );
}
