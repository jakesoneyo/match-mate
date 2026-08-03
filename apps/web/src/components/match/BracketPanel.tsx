/**
 * 대진표 섹션(PLAN D-4 ⭐). 점수 정정은 지난 경기도 그대로 입력 가능하지만, 그 순간
 * 이후 대진이 재계산된다는 점을 명확히 알린다(F3-6). `needsReview`는 정정으로 조합이
 * 어긋났지만 스코어는 보존된 경기 — 서버가 임의로 재배정하지 않으므로 관리자 확인이 필요하다.
 */
import { useState } from "react";
import { AlertTriangle, Dices } from "lucide-react";
import { useBracketDraw, useSubmitGameResult } from "../../hooks/useBracket";
import { extractErrorMessage } from "../../lib/api";
import type { BracketGame, MatchBoard } from "../../types/api";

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

function GameRow({
  matchId,
  game,
  isNext,
  isAdmin,
  jerseyBySquad,
}: {
  matchId: string;
  game: BracketGame;
  isNext: boolean;
  isAdmin: boolean;
  jerseyBySquad: Map<string, { label: string; colorHex: string }>;
}) {
  const submit = useSubmitGameResult(matchId);
  const hasScore = game.homeScore !== null && game.awayScore !== null;
  const [editing, setEditing] = useState(false);
  const [home, setHome] = useState(game.homeScore ?? 0);
  const [away, setAway] = useState(game.awayScore ?? 0);

  const homeJersey = jerseyBySquad.get(game.home);
  const awayJersey = jerseyBySquad.get(game.away);

  function handleSubmit() {
    submit.mutate(
      { gameNo: game.gameNo, input: { homeScore: home, awayScore: away } },
      { onSuccess: () => setEditing(false) },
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
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-xs font-bold text-[var(--accent-strong)]"
            >
              {hasScore ? "점수 정정" : "점수 입력"}
            </button>
          ) : (
            <div className="mt-2 space-y-2 rounded-lg bg-[var(--surface-2)] p-2.5">
              {hasScore && (
                <p className="flex items-center gap-1 text-[0.7rem] text-[var(--amber)]">
                  <AlertTriangle size={12} /> 지난 경기 점수를 고치면 이후
                  경기가 자동으로 재계산됩니다.
                </p>
              )}
              <div className="flex items-center justify-center gap-2">
                <ScoreInput value={home} onChange={setHome} />
                <span className="text-xs font-bold">:</span>
                <ScoreInput value={away} onChange={setAway} />
              </div>
              {submit.isError && (
                <p className="text-[0.7rem] text-[var(--rose)]">
                  {extractErrorMessage(submit.error, "저장에 실패했습니다.")}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submit.isPending}
                  className="flex-1 rounded-lg bg-[var(--text)] py-1.5 text-xs font-bold text-[var(--bg)] disabled:opacity-50"
                >
                  저장
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold text-[var(--text-muted)]"
                >
                  취소
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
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

function ScoreInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <input
      type="number"
      min={0}
      max={30}
      value={value}
      onChange={(e) =>
        onChange(Math.max(0, Math.min(30, Number(e.target.value))))
      }
      className="w-14 rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1 text-center text-sm font-bold tabular-nums"
    />
  );
}
