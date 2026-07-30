/**
 * 시드 기반 PRNG. 이 패키지(그리고 apps/api·apps/web)의 무작위는 전부 이 파일을 거친다.
 * `Math.random()`은 재현이 불가능해 테스트도, 추첨 시비가 붙었을 때의 사후 검증도 못 한다
 * (NFR A-2). mulberry32는 32비트 상태만으로 충분히 좋은 분포를 주는 가장 단순한 시드 PRNG다.
 */

/** seed로부터 [0,1) 균등분포 난수를 뽑는 제너레이터를 만든다. 같은 seed는 항상 같은 수열을 낸다 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fisher-Yates 셔플. 동점 항목의 배정 순서를 정할 때 쓴다(예: 같은 전력 점수 선수,
 * 오프닝 추첨). 원본 배열은 변경하지 않는다.
 */
export function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
