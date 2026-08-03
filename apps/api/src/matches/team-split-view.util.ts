/**
 * `TeamAssignment` 행들로부터 board/team-split 응답 공통 형태(스쿼드별 카드 + 밸런스 지표)를
 * 조립하는 순수 함수. `BoardService`(GET, 조회 전용)와 `TeamSplitService`(수동 스왑 응답)가
 * 동일한 조립 로직을 공유한다 — 저장된 배정에서 지표(powerStd 등)를 결정론적으로 재계산할
 * 수 있으므로 캐시 없이 매번 다시 만들어도 안전하다(순수 함수).
 */
import { TARGET_POWER_STD, calcCost } from '@match-mate/shared';
import type { Position, Rating, Squad } from '@match-mate/shared';

export interface AssignmentRow {
  userId: string | null;
  guestId: string | null;
  squad: string;
  jerseyColorHex: string;
  powerSnapshot: unknown;
}

export interface PersonBrief {
  id: string;
  name: string;
  position: string;
  rating: string;
}

export interface JerseyBrief {
  squad: string;
  label: string;
  colorHex: string;
}

const SQUADS: Squad[] = ['A', 'B', 'C'];

/**
 * @param assignments 매치의 전체 `TeamAssignment` 행
 * @param userBrief userId → 이름/포지션/레이팅 룩업(투표자 목록 등 이미 로드된 데이터에서 구성)
 * @param guestBrief guestId → 이름/포지션/레이팅 룩업
 * @param jerseys 팀의 스쿼드별 조끼 색 설정
 * @param teamsVersion 응답에 그대로 실어 클라이언트가 늦은 이벤트를 버릴 수 있게 한다
 */
export function buildTeamSplitSnapshot(
  assignments: readonly AssignmentRow[],
  userBrief: Map<string, PersonBrief>,
  guestBrief: Map<string, PersonBrief>,
  jerseys: readonly JerseyBrief[],
  teamsVersion: number,
) {
  if (assignments.length === 0) return null;

  const jerseyLabel = new Map(jerseys.map((j) => [j.squad, j]));
  const bySquad = new Map<Squad, AssignmentRow[]>();
  for (const squad of SQUADS) bySquad.set(squad, []);
  for (const a of assignments) {
    const bucket = bySquad.get(a.squad as Squad);
    if (bucket) bucket.push(a);
  }

  const squadResults = SQUADS.filter(
    (squad) => (bySquad.get(squad)?.length ?? 0) > 0,
  ).map((squad) => {
    const members = (bySquad.get(squad) ?? []).map((a) => {
      const power = Number(a.powerSnapshot);
      if (a.userId) {
        const brief = userBrief.get(a.userId);
        return {
          kind: 'USER' as const,
          id: a.userId,
          name: brief?.name ?? '',
          position: (brief?.position ?? 'ALA') as Position,
          rating: (brief?.rating ?? 'B') as Rating,
          power,
        };
      }
      const brief = guestBrief.get(a.guestId as string);
      return {
        kind: 'GUEST' as const,
        id: a.guestId as string,
        name: brief?.name ?? '',
        position: (brief?.position ?? 'ALA') as Position,
        rating: (brief?.rating ?? 'B') as Rating,
        power,
      };
    });
    const meanPower =
      members.length > 0
        ? Math.round(
            (members.reduce((sum, m) => sum + m.power, 0) / members.length) *
              100,
          ) / 100
        : 0;
    return {
      squad,
      jersey: {
        label: jerseyLabel.get(squad)?.label ?? squad,
        colorHex: jerseyLabel.get(squad)?.colorHex ?? '',
      },
      meanPower,
      needsTemporaryKeeper: !members.some((m) => m.position === 'GOLEIRO'),
      members,
    };
  });

  // powerStd·cost는 저장된 최종 배정에서 결정론적으로 재계산 가능하다(순수 함수).
  // iterations는 계산 "과정"의 속성이라 영속화 대상이 아니다 — team-split 응답/소켓
  // 이벤트가 그 값의 유일한 전달 경로이며, 저장된 배정을 다시 조립할 때는 0으로 표기한다.
  const costBreakdown = calcCost(
    squadResults.map((s) => ({ squad: s.squad, members: s.members })),
  );

  return {
    teamsVersion,
    metrics: {
      powerStd: Math.round(costBreakdown.powerStd * 100) / 100,
      cost: Math.round(costBreakdown.cost * 100) / 100,
      iterations: 0,
      converged: costBreakdown.powerStd <= TARGET_POWER_STD,
    },
    squads: squadResults,
  };
}
