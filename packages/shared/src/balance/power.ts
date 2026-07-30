/**
 * 선수 전력 점수 산출. 레이팅(관리자 부여) 70% + 최근 승률 20% + 출석률 10%.
 */
import {
  ATT_PRIOR_MATCHES,
  RATING_POINT,
  W_ATTENDANCE,
  W_RATING,
  W_WIN,
  WIN_PRIOR_GAMES,
} from "../constants";
import type { Rating } from "../types";

export interface CalcPlayerPowerInput {
  rating: Rating;
  /** 최근 윈도우(STATS_WINDOW_MATCHES) 내 소속 스쿼드 승수 */
  wins: number;
  /** 같은 윈도우 내 실제로 뛴 경기 수 */
  games: number;
  /** 같은 윈도우 내 출석 체크 수 */
  attended: number;
  /** 같은 윈도우 내 매치 개최 수(출석 기회) */
  opportunities: number;
}

/**
 * 선수 1명의 전력 점수를 계산한다.
 *
 * 왜 축소추정(shrinkage)을 쓰는가: 표본이 적은 신입이 1승 0패면 승률 100%로 계산되어
 * 전력이 +20점 가까이 부풀려진다. 가상의 무승부 경기를 사전에 섞어두면(`(wins+1.5)/(games+3)`)
 * 표본이 0에 가까울 때는 중앙값(0.5)에 머물고, 표본이 쌓일수록 실제 승률로 수렴한다 —
 * 베이지안 사전분포의 가장 단순한 형태다.
 *
 * @returns 소수점 2자리로 반올림된 전력 점수
 */
export function calcPlayerPower(input: CalcPlayerPowerInput): number {
  const { rating, wins, games, attended, opportunities } = input;

  const winRate = (wins + WIN_PRIOR_GAMES * 0.5) / (games + WIN_PRIOR_GAMES);
  const attRate =
    (attended + ATT_PRIOR_MATCHES * 0.5) / (opportunities + ATT_PRIOR_MATCHES);

  const power =
    W_RATING * RATING_POINT[rating] +
    W_WIN * (100 * winRate) +
    W_ATTENDANCE * (100 * attRate);

  return Math.round(power * 100) / 100;
}
