/**
 * 팀 분할 섹션(PLAN D-4 ⭐). 밸런스 지표(powerStd·개선율·converged)를 숨기지 않고 그대로
 * 노출한다(API.md 7장) — converged: false여도 에러가 아니라 안내 문구만 띄운다.
 */
import { useState } from "react";
import { Shuffle } from "lucide-react";
import { useTeamSplit, useTeamSplitSwap } from "../../hooks/useTeamSplit";
import { extractErrorMessage } from "../../lib/api";
import { POSITION_LABEL } from "../../lib/format";
import type {
  MatchBoard,
  SquadMember,
  TeamSplitMetrics,
} from "../../types/api";

type SwapSlot = { kind: "USER" | "GUEST"; id: string; label: string } | null;

export function TeamSplitPanel({
  matchId,
  board,
  isAdmin,
}: {
  matchId: string;
  board: MatchBoard;
  isAdmin: boolean;
}) {
  const split = useTeamSplit(matchId);
  const swap = useTeamSplitSwap(matchId);
  const [slotA, setSlotA] = useState<SwapSlot>(null);
  const [slotB, setSlotB] = useState<SwapSlot>(null);

  const teamSplit = board.teamSplit;

  function pickMember(member: SquadMember) {
    if (!isAdmin) return;
    const slot: SwapSlot = {
      kind: member.kind,
      id: member.id,
      label: member.name,
    };
    if (!slotA || (slotA.kind === member.kind && slotA.id === member.id)) {
      setSlotA(slotA && slotA.id === member.id ? null : slot);
      return;
    }
    if (!slotB || (slotB.kind === member.kind && slotB.id === member.id)) {
      setSlotB(slotB && slotB.id === member.id ? null : slot);
      return;
    }
    // 이미 둘 다 찼으면 첫 번째 슬롯을 새로 고른 선수로 교체한다
    setSlotA(slot);
    setSlotB(null);
  }

  function runSwap() {
    if (!slotA || !slotB) return;
    swap.mutate(
      {
        a: { kind: slotA.kind, id: slotA.id },
        b: { kind: slotB.kind, id: slotB.id },
      },
      {
        onSuccess: () => {
          setSlotA(null);
          setSlotB(null);
        },
      },
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-base font-bold">팀 나누기 결과</h2>
        <span className="text-xs text-[var(--text-faint)]">
          파워 밸런스 자동 배정
        </span>
      </div>

      {isAdmin && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => split.mutate({})}
            disabled={split.isPending}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            <Shuffle size={14} /> {teamSplit ? "다시 나누기" : "팀 나누기"}
          </button>
          {slotA && slotB && (
            <button
              type="button"
              onClick={runSwap}
              disabled={swap.isPending}
              className="rounded-lg bg-[var(--text)] px-3.5 py-2 text-xs font-bold text-[var(--bg)] disabled:opacity-50"
            >
              {slotA.label} ↔ {slotB.label} 스왑 확정
            </button>
          )}
          {(split.isError || swap.isError) && (
            <span className="text-xs text-[var(--rose)]">
              {extractErrorMessage(
                split.error ?? swap.error,
                "처리에 실패했습니다.",
              )}
            </span>
          )}
        </div>
      )}

      {!teamSplit && (
        <p className="text-sm text-[var(--text-faint)]">
          아직 팀이 나뉘지 않았습니다.
        </p>
      )}

      {teamSplit && (
        <>
          <MetricsBar metrics={teamSplit.metrics} />
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {teamSplit.squads.map((squad) => (
              <div
                key={squad.squad}
                className="overflow-hidden rounded-xl border border-[var(--border)]"
              >
                <div
                  className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2"
                  style={{ background: `${squad.jersey.colorHex}1a` }}
                >
                  <span className="flex items-center gap-1.5 text-sm font-bold">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: squad.jersey.colorHex }}
                    />
                    {squad.squad}팀 · {squad.jersey.label}
                    {squad.needsTemporaryKeeper && (
                      <span className="ml-1 rounded-full bg-[var(--amber-tint)] px-1.5 py-0.5 text-[0.6rem] font-bold text-[var(--amber)]">
                        임시 GK 필요
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-bold tabular-nums text-[var(--text-faint)]">
                    평균 {squad.meanPower}
                  </span>
                </div>
                <ul className="p-1">
                  {squad.members.map((m) => {
                    const selected =
                      (slotA?.id === m.id && slotA.kind === m.kind) ||
                      (slotB?.id === m.id && slotB.kind === m.kind);
                    return (
                      <li key={`${m.kind}-${m.id}`}>
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() => pickMember(m)}
                          className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition ${
                            selected
                              ? "bg-[var(--accent-tint)]"
                              : "hover:bg-[var(--surface-2)]"
                          } disabled:cursor-default`}
                        >
                          <span className="flex-1 truncate font-semibold">
                            {m.name}
                            {m.kind === "GUEST" && (
                              <span className="ml-1 text-[0.65rem] font-bold text-[var(--text-faint)]">
                                게스트
                              </span>
                            )}
                          </span>
                          <span className="text-[0.65rem] font-bold text-[var(--text-faint)]">
                            {POSITION_LABEL[m.position]}
                          </span>
                          <span className="text-xs font-bold tabular-nums text-[var(--text-muted)]">
                            {m.power}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function MetricsBar({ metrics }: { metrics: TeamSplitMetrics }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-[var(--surface-2)] px-3.5 py-2.5 text-xs">
      <span>
        <strong className="tabular-nums">{metrics.powerStd}</strong> 전력
        표준편차
      </span>
      {metrics.improvementPct !== undefined && (
        <span>
          스네이크 대비{" "}
          <strong className="tabular-nums text-[var(--accent-strong)]">
            {metrics.improvementPct}%
          </strong>{" "}
          개선
        </span>
      )}
      <span className="text-[var(--text-faint)]">
        {metrics.iterations}회 반복
      </span>
      {!metrics.converged && (
        <span className="font-bold text-[var(--amber)]">
          인원 구성상 완전한 균형이 어렵습니다
        </span>
      )}
    </div>
  );
}
