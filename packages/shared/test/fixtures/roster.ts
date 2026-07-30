/**
 * 분할 알고리즘 프로퍼티 테스트용 무작위 인원 구성 생성기.
 * `Math.random()`을 쓰지 않는다 — 패키지 본체와 같은 mulberry32로 "시드 고정 100케이스"를
 * 재현 가능하게 만든다(SPEC SC-1: "무작위 생성한 100개 인원 구성...시드 고정").
 */
import { calcPlayerPower } from "../../src/balance/power";
import { mulberry32 } from "../../src/rng";
import { STATS_WINDOW_MATCHES } from "../../src/constants";
import type { Position, Rating, SplitPlayer } from "../../src/types";

const RATINGS: Rating[] = ["S", "A", "B", "C"];
// GOLEIRO 비중을 낮게 잡아 "GK가 부족한 케이스"도 자연스럽게 섞이게 한다(SC-3 커버리지)
const POSITIONS: Position[] = ["PIVO", "ALA", "ALA", "FIXO", "GOLEIRO"];

export function generateRandomRoster(
  seed: number,
  count: number,
): SplitPlayer[] {
  const rng = mulberry32(seed);
  const players: SplitPlayer[] = [];

  for (let i = 0; i < count; i++) {
    const rating = RATINGS[Math.floor(rng() * RATINGS.length)];
    const position = POSITIONS[Math.floor(rng() * POSITIONS.length)];
    const games = Math.floor(rng() * (STATS_WINDOW_MATCHES + 1));
    const wins = Math.floor(rng() * (games + 1));
    const opportunities = Math.floor(rng() * (STATS_WINDOW_MATCHES + 1));
    const attended = Math.floor(rng() * (opportunities + 1));

    const power = calcPlayerPower({
      rating,
      wins,
      games,
      attended,
      opportunities,
    });

    players.push({
      id: `p${seed}-${i}`,
      kind: i % 11 === 0 ? "GUEST" : "USER", // 용병도 섞어 넣는다(F2-6)
      name: `선수${i}`,
      rating,
      position,
      power,
    });
  }

  return players;
}
