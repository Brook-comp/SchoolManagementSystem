/**
 * POST /api/teacher/homeroom/calculate
 * ─────────────────────────────────────────────────────────────────────────────
 * Calculates 3-tier (Sem I, Sem II, Annual) averages and dense section ranks
 * for every student in the locked homeroom class, then persists results back
 * to the grades table.
 *
 * ── Ethiopian 3-tier grading ─────────────────────────────────────────────────
 *   Sem I  avg  = SUM(total WHERE semester='1') / COUNT(distinct subject_ids)
 *   Sem II avg  = SUM(total WHERE semester='2') / COUNT(distinct subject_ids)
 *   Annual avg  = (sem1_avg + sem2_avg) / 2   (requires both semesters)
 *
 *   Dense ranks are assigned PER TIER independently across the section.
 *   A student with only one semester of data receives null for Annual.
 *
 * ── Persistence strategy (zero schema migration) ─────────────────────────────
 *   We reuse the existing grades.average and grades.rank columns but write
 *   semester-specific values per row:
 *     • Rows WHERE semester = '1'  get sem1_avg  + sem1_rank
 *     • Rows WHERE semester = '2'  get sem2_avg  + sem2_rank
 *   A single UPDATE per student atomically keeps the values aligned with the
 *   row's own semester.  The roster-grades endpoint reconstructs all three
 *   tiers directly from raw totals at query time (no denormalised annual col).
 *
 * Guards:
 *   - Caller must be homeroom teacher for the class
 *   - Class must be locked (grades_locked = 1)
 *
 * Response:
 *   200 { success: true, results: TieredResult[] }
 *   400/403/404 { error: string }
 */
import { NextRequest, NextResponse } from "next/server";
import { query }                     from "@/lib/db";
import { getAuthUser }               from "@/lib/auth";
import { logActivity }               from "@/lib/activityLog";

export const dynamic = "force-dynamic";

// ── Interfaces ─────────────────────────────────────────────────────────────────

interface ClassRow    { grades_locked: number; name: string; section: string }
interface HomeroomRow { homeroom_class_id: number | null }

interface SemGradeRow {
  student_id:    number;
  semester:      string;   // "1" | "2"
  total_sum:     number;
  subject_count: number;
}

interface TieredResult {
  student_id:  number;
  sem1_avg:    number | null;
  sem1_rank:   number | null;
  sem2_avg:    number | null;
  sem2_rank:   number | null;
  annual_avg:  number | null;
  annual_rank: number | null;
}

// ── Pure helpers ───────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Dense rank: ties share the same rank; the next distinct value gets rank+1.
 * Returns a Map<student_id, rank>. Students with avg=null are excluded.
 */
function buildDenseRanks(
  entries: { student_id: number; avg: number | null }[]
): Map<number, number | null> {
  const out = new Map<number, number | null>();

  const eligible = entries
    .filter((e): e is { student_id: number; avg: number } => e.avg !== null)
    .sort((a, b) => b.avg - a.avg);

  let rank = 1;
  let lastAvg: number | null = null;

  for (const e of eligible) {
    if (lastAvg === null || e.avg !== lastAvg) {
      out.set(e.student_id, rank);
      lastAvg = e.avg;
    } else {
      // tie — reuse the rank already assigned for this average
      out.set(e.student_id, out.get(eligible.find(x => x.avg === e.avg)!.student_id)!);
    }
    rank = out.get(e.student_id)! + 1;
  }

  // Students without an avg for this tier
  for (const e of entries) {
    if (!out.has(e.student_id)) out.set(e.student_id, null);
  }

  return out;
}

// ── Handler ────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { class_id?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { class_id } = body;
  if (!class_id || isNaN(Number(class_id))) {
    return NextResponse.json({ error: "class_id is required" }, { status: 400 });
  }

  // ── 1. Caller must be the homeroom teacher ─────────────────────────────────
  const profileRows = await query<HomeroomRow[]>(
    "SELECT homeroom_class_id FROM teacher_profiles WHERE user_id = ? LIMIT 1",
    [user.id]
  );
  if (!profileRows.length || profileRows[0].homeroom_class_id !== class_id) {
    return NextResponse.json(
      { error: "You are not the homeroom teacher for this class." },
      { status: 403 }
    );
  }

  // ── 2. Class must be locked ────────────────────────────────────────────────
  const classRows = await query<ClassRow[]>(
    "SELECT grades_locked, name, section FROM classes WHERE id = ? LIMIT 1",
    [class_id]
  );
  if (!classRows.length) {
    return NextResponse.json({ error: "Class not found." }, { status: 404 });
  }
  if (!classRows[0].grades_locked) {
    return NextResponse.json(
      {
        error:
          "Grades must be finalized and locked before computing ranks. " +
          "Please lock grades first.",
      },
      { status: 400 }
    );
  }

  const classLabel = `${classRows[0].name} – Sec ${classRows[0].section}`;

  // ── 3. Aggregate per-student, per-semester totals ─────────────────────────
  //       One query groups by (student_id, semester) so we get two rows per
  //       student (one for each semester that has submitted grades).
  const semRows = await query<SemGradeRow[]>(
    `
    SELECT student_id,
           semester,
           SUM(total)             AS total_sum,
           COUNT(DISTINCT subject_id) AS subject_count
    FROM   grades
    WHERE  class_id = ?
      AND  total    > 0
    GROUP  BY student_id, semester
    `,
    [class_id]
  );

  if (!Array.isArray(semRows) || semRows.length === 0) {
    return NextResponse.json(
      {
        error:
          "No grade data found for this class. " +
          "Subject teachers must submit marks first.",
      },
      { status: 400 }
    );
  }

  // ── 4. Build per-student tier maps ─────────────────────────────────────────
  // sem1Data / sem2Data: student_id → { sum, count }
  const sem1Data = new Map<number, { sum: number; count: number }>();
  const sem2Data = new Map<number, { sum: number; count: number }>();

  for (const r of semRows) {
    const sum   = Number(r.total_sum);
    const count = Number(r.subject_count);
    if (r.semester === "1") {
      sem1Data.set(r.student_id, { sum, count });
    } else {
      sem2Data.set(r.student_id, { sum, count });
    }
  }

  // All student IDs that appear in any semester
  const allStudentIds = Array.from(new Set(semRows.map(r => r.student_id)));

  // ── 5. Compute per-tier averages ───────────────────────────────────────────
  const avgEntries = allStudentIds.map(sid => {
    const s1 = sem1Data.get(sid);
    const s2 = sem2Data.get(sid);

    const sem1_avg = s1 && s1.count > 0 ? round2(s1.sum / s1.count) : null;
    const sem2_avg = s2 && s2.count > 0 ? round2(s2.sum / s2.count) : null;
    const annual_avg =
      sem1_avg !== null && sem2_avg !== null
        ? round2((sem1_avg + sem2_avg) / 2)
        : null;  // only award annual avg when BOTH semesters are present

    return { student_id: sid, sem1_avg, sem2_avg, annual_avg };
  });

  // ── 6. Dense rank per tier ─────────────────────────────────────────────────
  const sem1Ranks   = buildDenseRanks(avgEntries.map(e => ({ student_id: e.student_id, avg: e.sem1_avg   })));
  const sem2Ranks   = buildDenseRanks(avgEntries.map(e => ({ student_id: e.student_id, avg: e.sem2_avg   })));
  const annualRanks = buildDenseRanks(avgEntries.map(e => ({ student_id: e.student_id, avg: e.annual_avg })));

  // ── 7. Persist: update grades.average + grades.rank per semester row ───────
  //       • semester-1 rows  ← sem1_avg  / sem1_rank
  //       • semester-2 rows  ← sem2_avg  / sem2_rank
  //       This keeps the column values aligned to the row's own semester,
  //       which is what the roster-grades endpoint relies on to reconstruct
  //       annual averages without a separate column.
  for (const e of avgEntries) {
    const s1avg  = e.sem1_avg   ?? 0;
    const s1rank = sem1Ranks.get(e.student_id)   ?? 0;
    const s2avg  = e.sem2_avg   ?? 0;
    const s2rank = sem2Ranks.get(e.student_id)   ?? 0;

    // Update Semester I rows
    if (sem1Data.has(e.student_id)) {
      await query(
        `UPDATE grades
         SET    average = ?,
                rank    = ?
         WHERE  class_id   = ?
           AND  student_id = ?
           AND  semester   = '1'`,
        [s1avg, s1rank, class_id, e.student_id]
      );
    }

    // Update Semester II rows
    if (sem2Data.has(e.student_id)) {
      await query(
        `UPDATE grades
         SET    average = ?,
                rank    = ?
         WHERE  class_id   = ?
           AND  student_id = ?
           AND  semester   = '2'`,
        [s2avg, s2rank, class_id, e.student_id]
      );
    }
  }

  // ── 8. Build response payload ──────────────────────────────────────────────
  const results: TieredResult[] = avgEntries.map(e => ({
    student_id:  e.student_id,
    sem1_avg:    e.sem1_avg,
    sem1_rank:   sem1Ranks.get(e.student_id)   ?? null,
    sem2_avg:    e.sem2_avg,
    sem2_rank:   sem2Ranks.get(e.student_id)   ?? null,
    annual_avg:  e.annual_avg,
    annual_rank: annualRanks.get(e.student_id) ?? null,
  }));

  // ── 9. Log activity ────────────────────────────────────────────────────────
  await logActivity({
    actorId:    user.id,
    actorName:  user.name,
    action:     "computed_ranks",
    label:      `Computed 3-tier averages & dense ranks for ${results.length} students in ${classLabel}`,
    targetType: "class",
    targetId:   class_id,
  });

  return NextResponse.json({ success: true, results });
}
