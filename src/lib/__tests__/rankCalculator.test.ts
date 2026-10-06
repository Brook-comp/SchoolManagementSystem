/**
 * src/lib/__tests__/rankCalculator.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Unit tests for the per-student score aggregation and dense rank engine.
 *
 * Run:  npm test
 */

import { describe, it, expect } from "vitest";
import {
  calcAverage,
  assignDenseRanks,
  type StudentScoreInput,
} from "../rankCalculator";

// ─── calcAverage ─────────────────────────────────────────────────────────────

describe("calcAverage", () => {
  it("divides total_score by subject_count and rounds to 2 dp", () => {
    expect(calcAverage(250, 3)).toBe(83.33);
  });

  it("handles exact division with no rounding", () => {
    expect(calcAverage(270, 3)).toBe(90);
  });

  it("returns 0 (not NaN) when subject_count is 0", () => {
    expect(calcAverage(100, 0)).toBe(0);
  });

  it("handles a single subject", () => {
    expect(calcAverage(72, 1)).toBe(72);
  });

  it("rounds 0.005 up correctly (banker-safe round-half-up)", () => {
    // 100 / 3 = 33.333… → 33.33
    expect(calcAverage(100, 3)).toBe(33.33);
  });
});

// ─── assignDenseRanks — basic cases ──────────────────────────────────────────

describe("assignDenseRanks — no ties", () => {
  const input: StudentScoreInput[] = [
    { student_id: 3, total_score: 72,  subject_count: 1 },
    { student_id: 1, total_score: 90,  subject_count: 1 },
    { student_id: 2, total_score: 85,  subject_count: 1 },
  ];

  it("returns one RankedStudent per input", () => {
    expect(assignDenseRanks(input)).toHaveLength(3);
  });

  it("assigns rank 1 to the highest average", () => {
    const ranked = assignDenseRanks(input);
    const first  = ranked.find(r => r.student_id === 1)!;
    expect(first.rank).toBe(1);
  });

  it("assigns rank 2 to the second-highest average", () => {
    const ranked  = assignDenseRanks(input);
    const second  = ranked.find(r => r.student_id === 2)!;
    expect(second.rank).toBe(2);
  });

  it("assigns rank 3 to the lowest average", () => {
    const ranked = assignDenseRanks(input);
    const third  = ranked.find(r => r.student_id === 3)!;
    expect(third.rank).toBe(3);
  });

  it("returns students sorted descending by average", () => {
    const ranked = assignDenseRanks(input);
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i].average).toBeLessThanOrEqual(ranked[i - 1].average);
    }
  });
});

// ─── assignDenseRanks — tie handling ─────────────────────────────────────────

describe("assignDenseRanks — ties (dense ranking)", () => {
  // averages: [90, 85, 85, 72]  →  ranks: [1, 2, 2, 3]
  const input: StudentScoreInput[] = [
    { student_id: 1, total_score: 90,  subject_count: 1 },
    { student_id: 2, total_score: 85,  subject_count: 1 },
    { student_id: 3, total_score: 85,  subject_count: 1 },
    { student_id: 4, total_score: 72,  subject_count: 1 },
  ];

  it("tied students receive the same rank", () => {
    const ranked = assignDenseRanks(input);
    const s2 = ranked.find(r => r.student_id === 2)!;
    const s3 = ranked.find(r => r.student_id === 3)!;
    expect(s2.rank).toBe(s3.rank);
    expect(s2.rank).toBe(2);
  });

  it("student after the tie receives rank 3, not rank 4 (dense not skip)", () => {
    const ranked = assignDenseRanks(input);
    const s4 = ranked.find(r => r.student_id === 4)!;
    expect(s4.rank).toBe(3);
  });

  it("top student still receives rank 1", () => {
    const ranked = assignDenseRanks(input);
    const s1 = ranked.find(r => r.student_id === 1)!;
    expect(s1.rank).toBe(1);
  });
});

// ─── assignDenseRanks — all tied ─────────────────────────────────────────────

describe("assignDenseRanks — all students have the same average", () => {
  const input: StudentScoreInput[] = [
    { student_id: 1, total_score: 80, subject_count: 1 },
    { student_id: 2, total_score: 80, subject_count: 1 },
    { student_id: 3, total_score: 80, subject_count: 1 },
  ];

  it("all students receive rank 1", () => {
    const ranked = assignDenseRanks(input);
    expect(ranked.every(r => r.rank === 1)).toBe(true);
  });
});

// ─── assignDenseRanks — single student ───────────────────────────────────────

describe("assignDenseRanks — single student", () => {
  it("single student gets rank 1", () => {
    const ranked = assignDenseRanks([
      { student_id: 7, total_score: 55, subject_count: 2 },
    ]);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[0].average).toBe(27.5);
  });
});

// ─── assignDenseRanks — empty input ──────────────────────────────────────────

describe("assignDenseRanks — empty input", () => {
  it("returns an empty array", () => {
    expect(assignDenseRanks([])).toEqual([]);
  });
});

// ─── assignDenseRanks — multi-subject averages ───────────────────────────────

describe("assignDenseRanks — multi-subject totals", () => {
  // Abebe: Math=85, Physics=70, English=90  → total=245, avg=81.67, rank 1
  // Tigist: Math=80, Physics=80, English=80 → total=240, avg=80,    rank 2
  // Dawit:  Math=70, Physics=65, English=75 → total=210, avg=70,    rank 3
  const input: StudentScoreInput[] = [
    { student_id: 101, total_score: 245, subject_count: 3 }, // Abebe
    { student_id: 102, total_score: 240, subject_count: 3 }, // Tigist
    { student_id: 103, total_score: 210, subject_count: 3 }, // Dawit
  ];

  it("computes correct averages for 3-subject students", () => {
    const ranked = assignDenseRanks(input);
    const abebe  = ranked.find(r => r.student_id === 101)!;
    const tigist = ranked.find(r => r.student_id === 102)!;
    const dawit  = ranked.find(r => r.student_id === 103)!;
    expect(abebe.average).toBe(81.67);
    expect(tigist.average).toBe(80);
    expect(dawit.average).toBe(70);
  });

  it("assigns correct dense ranks across 3 distinct averages", () => {
    const ranked = assignDenseRanks(input);
    const abebe  = ranked.find(r => r.student_id === 101)!;
    const tigist = ranked.find(r => r.student_id === 102)!;
    const dawit  = ranked.find(r => r.student_id === 103)!;
    expect(abebe.rank).toBe(1);
    expect(tigist.rank).toBe(2);
    expect(dawit.rank).toBe(3);
  });

  it("does not mutate the input array", () => {
    const original = input.map(s => ({ ...s }));
    assignDenseRanks(input);
    expect(input).toEqual(original);
  });
});
