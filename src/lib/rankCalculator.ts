/**
 * src/lib/rankCalculator.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Pure, side-effect-free functions for per-student score aggregation and
 * dense rank assignment.  Imported by both the API route and the unit tests.
 *
 * Dense ranking rules:
 *   - Students are sorted descending by average.
 *   - Tied students receive the SAME rank.
 *   - The next distinct average receives rank = (previous rank + 1), NOT
 *     (previous rank + number of tied students) — this is the key difference
 *     from standard/competition ranking.
 *
 * Example:
 *   averages [90, 85, 85, 72]  →  ranks [1, 2, 2, 3]
 */

// ─── Input / output types ──────────────────────────────────────────────────

export interface StudentScoreInput {
  /** DB primary key from users.id */
  student_id: number;
  /** Sum of all total columns for this student across all subjects */
  total_score: number;
  /** Number of subjects that have a grade row with total > 0 */
  subject_count: number;
}

export interface RankedStudent {
  student_id:    number;
  total_score:   number;
  subject_count: number;
  /** total_score / subject_count, rounded to 2 decimal places.  0 when subject_count === 0. */
  average:       number;
  /** Dense rank (1-based, ties share rank) */
  rank:          number;
}

// ─── Core helpers ──────────────────────────────────────────────────────────

/**
 * Calculate per-student average.
 * Returns 0 (not NaN) when subject_count is 0 to keep DB columns clean.
 */
export function calcAverage(totalScore: number, subjectCount: number): number {
  if (subjectCount === 0) return 0;
  return Math.round((totalScore / subjectCount) * 100) / 100;
}

/**
 * Assign dense ranks to an array of students.
 *
 * Input array is NOT mutated; a new sorted array is returned.
 * Students with equal averages receive the same rank.
 * The next distinct average gets rank = previousRank + 1 (dense, not skip).
 */
export function assignDenseRanks(students: StudentScoreInput[]): RankedStudent[] {
  if (students.length === 0) return [];

  // 1. Compute averages
  const withAvg = students.map(s => ({
    ...s,
    average: calcAverage(s.total_score, s.subject_count),
    rank:    0, // placeholder
  }));

  // 2. Sort descending by average, stable (preserve insertion order for ties)
  withAvg.sort((a, b) => b.average - a.average);

  // 3. Dense rank assignment
  let currentRank    = 1;
  let lastAvg: number | null = null;

  for (const student of withAvg) {
    if (lastAvg === null || student.average !== lastAvg) {
      // New distinct average — advance rank
      student.rank = currentRank;
      lastAvg      = student.average;
    } else {
      // Same average as previous — share rank
      student.rank = currentRank - 1; // currentRank was already incremented
    }
    currentRank = student.rank + 1;
  }

  return withAvg as RankedStudent[];
}
