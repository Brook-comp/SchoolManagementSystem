/**
 * Shared grading-scale helpers.
 *
 * Server usage  → call loadGradingScales() (uses DB directly via query).
 * Client usage  → fetch /api/admin/grading-scales then pass to resolveGrade().
 */

import { query } from "@/lib/db";

export interface GradeScale {
  min_percent: number;
  max_percent: number;
  letter:      string;
  remark:      string;
}

// Default fallback (used when DB is unavailable)
export const DEFAULT_SCALES: GradeScale[] = [
  { min_percent: 90, max_percent: 100, letter: "A+", remark: "Excellent"    },
  { min_percent: 85, max_percent:  89, letter: "A",  remark: "Excellent"    },
  { min_percent: 80, max_percent:  84, letter: "A-", remark: "Very Good"    },
  { min_percent: 75, max_percent:  79, letter: "B+", remark: "Very Good"    },
  { min_percent: 70, max_percent:  74, letter: "B",  remark: "Good"         },
  { min_percent: 65, max_percent:  69, letter: "B-", remark: "Good"         },
  { min_percent: 60, max_percent:  64, letter: "C+", remark: "Satisfactory" },
  { min_percent: 55, max_percent:  59, letter: "C",  remark: "Satisfactory" },
  { min_percent: 50, max_percent:  54, letter: "C-", remark: "Pass"         },
  { min_percent: 40, max_percent:  49, letter: "D",  remark: "At Risk"      },
  { min_percent:  0, max_percent:  39, letter: "F",  remark: "Fail"         },
];

/**
 * Load grading scales from DB (server-side only).
 * Falls back to DEFAULT_SCALES if the table is missing or empty.
 */
export async function loadGradingScales(): Promise<GradeScale[]> {
  try {
    const rows = await query<GradeScale[]>(
      "SELECT min_percent, max_percent, letter, remark FROM grading_scales ORDER BY sort_order ASC"
    );
    return rows.length > 0 ? rows : DEFAULT_SCALES;
  } catch {
    return DEFAULT_SCALES;
  }
}

/**
 * Resolve a numeric score to { letter, remark } using the given scales.
 * Scales must be sorted highest-first (or any order — we scan all).
 * Returns { letter: "F", remark: "Fail" } for null input.
 */
export function resolveGrade(
  score: number | null,
  scales: GradeScale[]
): { letter: string; remark: string } {
  if (score === null) return { letter: "—", remark: "—" };
  // Sort descending by min_percent so first match wins
  const sorted = [...scales].sort((a, b) => b.min_percent - a.min_percent);
  for (const s of sorted) {
    if (score >= s.min_percent) return { letter: s.letter, remark: s.remark };
  }
  return { letter: "F", remark: "Fail" };
}

/**
 * Quick helper — returns just the letter (client or server).
 */
export function letterGradeFrom(score: number | null, scales: GradeScale[]): string {
  return resolveGrade(score, scales).letter;
}
