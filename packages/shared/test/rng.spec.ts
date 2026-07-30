import { describe, expect, it } from "vitest";
import { mulberry32, seededShuffle } from "../src/rng";

describe("rng: mulberry32", () => {
  it("같은 seed는 항상 같은 수열을 낸다", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it("다른 seed는 다른 수열을 낸다", () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).not.toEqual(seqB);
  });

  it("[0,1) 범위의 수만 낸다", () => {
    const rng = mulberry32(12345);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("rng: seededShuffle", () => {
  it("같은 seed로 셔플하면 항상 같은 순서가 나온다", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const shuffledA = seededShuffle(items, mulberry32(7));
    const shuffledB = seededShuffle(items, mulberry32(7));
    expect(shuffledA).toEqual(shuffledB);
  });

  it("seed가 다르면 순서도 달라진다(대개)", () => {
    const items = Array.from({ length: 12 }, (_, i) => i);
    const shuffledA = seededShuffle(items, mulberry32(1));
    const shuffledB = seededShuffle(items, mulberry32(2));
    expect(shuffledA).not.toEqual(shuffledB);
  });

  it("원본 배열을 변경하지 않는다", () => {
    const items = [1, 2, 3];
    const original = [...items];
    seededShuffle(items, mulberry32(1));
    expect(items).toEqual(original);
  });

  it("원소 구성은 그대로 유지된다(순서만 바뀐다)", () => {
    const items = [1, 2, 3, 4, 5];
    const shuffled = seededShuffle(items, mulberry32(99));
    expect([...shuffled].sort()).toEqual([...items].sort());
  });
});
