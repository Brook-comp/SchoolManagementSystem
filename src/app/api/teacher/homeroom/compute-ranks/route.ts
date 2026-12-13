/**
 * POST /api/teacher/homeroom/compute-ranks
 * ─────────────────────────────────────────────────────────────────────────────
 * Phase 5: Ethiopian 3-Tier Average & Dense Rank Engine.
 *
 * Tier definitions (Ethiopian academic standard)
 * ───────────────────────────────────────────────
 *   Sem I  avg  = ROUND( SUM(submitted_total WHERE semester='1')
 *                        / COUNT(distinct submitted subjects), 2 )
 *
 *   Sem II avg  = ROUND( SUM(submitted_total WHERE semester='2')
 *                        / COUNT(distinct submitted subjects), 2 )
 *
 *   Yearly avg  = ROUND( (sem1_avg + sem2_avg) / 2, 2 )
 *                 — only awarded when BOTH semesters have submitted data
 *
 * Dense-rank rule (RANK() OVER … equivalent, computed in JS)
 * ─────────────────────────────────────────────────────────
 *   Ties share the same rank.  The next distinct average gets rank+1 (not +n).
 *   e.g. [95, 90, 90, 85] → ranks [1, 2, 2, 3]
 *
 * Guards
 * ──────
 *   403  Caller is not the homeroom teacher for this class
 *   400  Class grades not yet locked
 *   422  Any subject for this class has no submitted marks (pending_subjects > 0)
 *   400  No submitted grade rows found at all
 *
 * Persistence
 * ───────────
 *   Writes to student_summaries via INSERT … ON DUPLICATE KEY UPDATE
 *   inside a single ACID transaction.  The existing grades.average / grades.rank
 *   columns are also updated (preserving backwards compatibility with the
 *   roster-grades endpoint which reads those columns for display).
 *
 * Response
 * ────────
 *   200  { success, computed, results: ComputedResult[], summary: ClassSummary }
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { NextRequest, NextResponse }    from "next/server";
import pool            from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { logActivity } from "@/lib/activityLog";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";

export const dynamic = "force-dynamic";

// ─── Interfaces ────────────────────────────────────────────────────────────────

interface HomeroomRow  { homeroom_class_id: number | null }
interface ClassRow     { grades_locked: number; name: string; section: string }
interface AssignmentRow { subject_id: number; subject_name: string }

interface SemGradeRow extends RowDataPacket {
  student_id:    number;
  semester:      string;
  total_sum:     number;
  subject_count: number;
}

export interface ComputedResult {
  student_id:  number;
  sem1_avg:    number | null;
  sem1_rank:   number | null;
  sem2_avg:    number | null;
  sem2_rank:   number | null;
  yearly_avg:  number | null;
  yearly_rank: number | null;
  sem1_total:  number | null;
  sem2_total:  number | null;
  sem1_subject_count: number;
  sem2_subject_count: number;
}

export interface ClassSummary {
  top_student_id:   number | null;
  top_student_name: string | null;
  top_yearly_avg:   number | null;
  class_avg:        number | null;
  pass_count:       number;
  fail_count:       number;
  pass_rate:        number;   // 0–100
  total_students:   number;
}

// ─── Pure helpers ──────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Dense rank: ties share the same rank; next distinct value gets rank + 1.
 * Equivalent to SQL:  RANK() OVER (ORDER BY avg DESC)  with DENSE_RANK semantics.
 */
function denseRank(
  entries: { student_id: number; avg: number | null }[]
): Map<number, number | null> {
  const out = new Map<number, number | null>();
  const eligible = entries
    .filter((e): e is { student_id: number; avg: number } => e.avg !== null)
    .sort((a, b) => b.avg - a.avg);

  let rank = 1;
  let prevAvg: number | null = null;

  for (const e of eligible) {
    if (prevAvg === null || e.avg !== prevAvg) {
      // New distinct value — advance rank to current position
      rank = out.size + 1;
      prevAvg = e.avg;
    }
    out.set(e.student_id, rank);
  }

  // Students with null avg
  for (const e of entries) {
    if (!out.has(e.student_id)) out.set(e.student_id, null);
  }

  return out;
}

// ─── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { class_id?: number; academic_year?: string; semester?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const { class_id } = body;
  const semester = body.semester === "2" ? "2" : "1"; // default Sem 1
  if (!class_id || isNaN(Number(class_id))) {
    return NextResponse.json({ error: "class_id is required" }, { status: 400 });
  }

  const academicYear = body.academic_year ?? currentAcademicYear();

  // ── 1. Homeroom teacher guard ───────────────────────────────────────────────
  const profileRows = await safeQuery<HomeroomRow[]>(
    "SELECT homeroom_class_id FROM teacher_profiles WHERE user_id = ? LIMIT 1",
    [user.id]
  );
  if (!profileRows.length || profileRows[0].homeroom_class_id !== class_id) {
    return NextResponse.json(
      { error: "You are not the homeroom teacher for this class." },
      { status: 403 }
    );
  }

  // ── 2. Grades must be locked ────────────────────────────────────────────────
  const classRows = await safeQuery<ClassRow[]>(
    "SELECT grades_locked, name, section FROM classes WHERE id = ? LIMIT 1",
    [class_id]
  );
  if (!classRows.length) {
    return NextResponse.json({ error: "Class not found." }, { status: 404 });
  }
  if (!classRows[0].grades_locked) {
    return NextResponse.json(
      { error: "Grades must be finalized and locked before computing ranks. Lock grades first." },
      { status: 400 }
    );
  }

  const classLabel = `${classRows[0].name} – Sec ${classRows[0].section}`;

  // ── 3. Pending-subjects guard (HTTP 422) ────────────────────────────────────
  //
  // All subjects assigned to this class must have at least one student with
  // status IN ('submitted','published') for BOTH semesters before we compute.
  // If any are still pending, reject with the list of missing subjects.

  const allSubjects = await safeQuery<AssignmentRow[]>(`
    SELECT DISTINCT ta.subject_id, s.subject_name
    FROM   teacher_assignments ta
    JOIN   subjects s ON s.id = ta.subject_id
    WHERE  ta.class_id = ?
    ORDER  BY s.subject_name ASC
  `, [class_id]);

  // Which subject+semester combos have at least one submitted row?
  const submittedCombos = await safeQuery<{ subject_id: number; semester: string }[]>(`
    SELECT DISTINCT subject_id, semester
    FROM   grades
    WHERE  class_id = ?
      AND  COALESCE(status, 'draft') IN ('submitted', 'published')
      AND  total > 0
  `, [class_id]);

  const submittedSet = new Set(
    submittedCombos.map(r => `${r.subject_id}_${r.semester}`)
  );

  const pendingSubjects: string[] = [];
  for (const s of allSubjects) {
    const hasSem = submittedSet.has(`${s.subject_id}_${semester}`);
    if (!hasSem) {
      const semLabel = semester === "1" ? "Sem I" : "Sem II";
      pendingSubjects.push(`${s.subject_name} (${semLabel} pending)`);
    }
  }

  if (pendingSubjects.length > 0) {
    return NextResponse.json(
      {
        error:           "Cannot compute ranks — pending subjects exist",
        message:         `${pendingSubjects.length} subject${pendingSubjects.length !== 1 ? "s have" : " has"} not yet been submitted. All subjects must be submitted before computing ranks.`,
        pending_subjects: pendingSubjects,
      },
      { status: 422 }
    );
  }

  // ── 4. Aggregate submitted grades per student, per semester ────────────────
  //       Only rows with status IN ('submitted','published') count.
  const semRows = await safeQuery<SemGradeRow[]>(`
    SELECT
      student_id,
      semester,
      ROUND(SUM(total), 2)                  AS total_sum,
      COUNT(DISTINCT subject_id)            AS subject_count
    FROM   grades
    WHERE  class_id = ?
      AND  COALESCE(status, 'draft') IN ('submitted', 'published')
      AND  total > 0
    GROUP  BY student_id, semester
  `, [class_id]);

  if (!semRows.length) {
    return NextResponse.json(
      { error: "No submitted grade data found. Subject teachers must submit marks first." },
      { status: 400 }
    );
  }

  // ── 5. Build per-student, per-tier maps ─────────────────────────────────────
  const sem1Map = new Map<number, { sum: number; count: number }>();
  const sem2Map = new Map<number, { sum: number; count: number }>();

  for (const r of semRows) {
    const sum   = Number(r.total_sum)     || 0;
    const count = Number(r.subject_count) || 0;
    if (r.semester === "1") sem1Map.set(r.student_id, { sum, count });
    else                    sem2Map.set(r.student_id, { sum, count });
  }

  const allIds = Array.from(new Set(semRows.map(r => r.student_id)));

  // ── 6. Compute per-student averages (ROUND to 2 dp) ────────────────────────
  const avgEntries = allIds.map(sid => {
    const s1 = sem1Map.get(sid);
    const s2 = sem2Map.get(sid);

    const sem1_avg   = s1 ? round2(s1.sum / s1.count) : null;
    const sem2_avg   = s2 ? round2(s2.sum / s2.count) : null;
    // Yearly only when BOTH semesters have data
    const yearly_avg = (sem1_avg !== null && sem2_avg !== null)
      ? round2((sem1_avg + sem2_avg) / 2)
      : null;

    return {
      student_id:         sid,
      sem1_total:         s1 ? round2(s1.sum)   : null,
      sem2_total:         s2 ? round2(s2.sum)   : null,
      sem1_subject_count: s1?.count ?? 0,
      sem2_subject_count: s2?.count ?? 0,
      sem1_avg,
      sem2_avg,
      yearly_avg,
    };
  });

  // ── 7. Dense ranks per tier ──────────────────────────────────────────────────
  const sem1Ranks   = denseRank(avgEntries.map(e => ({ student_id: e.student_id, avg: e.sem1_avg   })));
  const sem2Ranks   = denseRank(avgEntries.map(e => ({ student_id: e.student_id, avg: e.sem2_avg   })));
  const yearlyRanks = denseRank(avgEntries.map(e => ({ student_id: e.student_id, avg: e.yearly_avg })));

  // ── 8. ACID transaction ───────────────────────────────────────────────────────
  //   a) INSERT … ON DUPLICATE KEY UPDATE into student_summaries
  //   b) UPDATE grades.average + grades.rank per semester row  (backwards compat)
  const conn: PoolConnection = await pool.getConnection();
  try {
    await conn.beginTransaction();

    for (const e of avgEntries) {
      const sem1Rank   = sem1Ranks.get(e.student_id)   ?? null;
      const sem2Rank   = sem2Ranks.get(e.student_id)   ?? null;
      const yearlyRank = yearlyRanks.get(e.student_id) ?? null;

      // ── 8a. Persist to student_summaries ─────────────────────────
      await conn.execute<ResultSetHeader>(
        `INSERT INTO student_summaries
           (student_id, class_id, academic_year,
            sem1_total, sem1_avg, sem1_rank, sem1_subject_count,
            sem2_total, sem2_avg, sem2_rank, sem2_subject_count,
            yearly_avg, yearly_rank,
            updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
           sem1_total         = VALUES(sem1_total),
           sem1_avg           = VALUES(sem1_avg),
           sem1_rank          = VALUES(sem1_rank),
           sem1_subject_count = VALUES(sem1_subject_count),
           sem2_total         = VALUES(sem2_total),
           sem2_avg           = VALUES(sem2_avg),
           sem2_rank          = VALUES(sem2_rank),
           sem2_subject_count = VALUES(sem2_subject_count),
           yearly_avg         = VALUES(yearly_avg),
           yearly_rank        = VALUES(yearly_rank),
           updated_at         = NOW()`,
        [
          e.student_id, class_id, academicYear,
          e.sem1_total, e.sem1_avg, sem1Rank, e.sem1_subject_count,
          e.sem2_total, e.sem2_avg, sem2Rank, e.sem2_subject_count,
          e.yearly_avg, yearlyRank,
        ]
      );

      // ── 8b. Keep grades.average + grades.rank in sync (backwards compat) ──
      if (sem1Map.has(e.student_id)) {
        await conn.execute(
          `UPDATE grades
           SET average = ?, rank = ?
           WHERE class_id = ? AND student_id = ? AND semester = '1'`,
          [e.sem1_avg ?? 0, sem1Rank ?? 0, class_id, e.student_id]
        );
      }
      if (sem2Map.has(e.student_id)) {
        await conn.execute(
          `UPDATE grades
           SET average = ?, rank = ?
           WHERE class_id = ? AND student_id = ? AND semester = '2'`,
          [e.sem2_avg ?? 0, sem2Rank ?? 0, class_id, e.student_id]
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error("[compute-ranks] Transaction rolled back:", err);
    return NextResponse.json(
      { error: "Database error — ranks not saved. Please try again." },
      { status: 500 }
    );
  } finally {
    conn.release();
  }

  // ── 9. Build results payload ─────────────────────────────────────────────────
  const results: ComputedResult[] = avgEntries.map(e => ({
    student_id:         e.student_id,
    sem1_avg:           e.sem1_avg,
    sem1_rank:          sem1Ranks.get(e.student_id)   ?? null,
    sem2_avg:           e.sem2_avg,
    sem2_rank:          sem2Ranks.get(e.student_id)   ?? null,
    yearly_avg:         e.yearly_avg,
    yearly_rank:        yearlyRanks.get(e.student_id) ?? null,
    sem1_total:         e.sem1_total,
    sem2_total:         e.sem2_total,
    sem1_subject_count: e.sem1_subject_count,
    sem2_subject_count: e.sem2_subject_count,
  }));

  // ── 10. Class-level summary ──────────────────────────────────────────────────
  // Use yearly_avg when both semesters exist; fall back to the active semester's
  // avg when only one semester has been computed (e.g. Sem 1 only).
  const summaryAvgFn = (r: ComputedResult): number | null =>
    r.yearly_avg ?? (semester === "1" ? r.sem1_avg : r.sem2_avg);
  const summaryRankFn = (r: ComputedResult): number | null =>
    r.yearly_rank ?? (semester === "1" ? r.sem1_rank : r.sem2_rank);

  const withAvg   = results.filter(r => summaryAvgFn(r) !== null);
  const classAvg  = withAvg.length
    ? round2(withAvg.reduce((s, r) => s + summaryAvgFn(r)!, 0) / withAvg.length)
    : null;

  const topEntry  = withAvg.find(r => summaryRankFn(r) === 1) ?? null;
  const passCount = withAvg.filter(r => summaryAvgFn(r)! >= 50).length;
  const failCount = withAvg.filter(r => summaryAvgFn(r)! <  50).length;
  const passRate  = withAvg.length
    ? round2((passCount / withAvg.length) * 100)
    : 0;

  // Resolve top student's name for the summary card
  let topStudentName: string | null = null;
  if (topEntry) {
    const nameRows = await safeQuery<{ name: string }[]>(
      "SELECT name FROM users WHERE id = ? LIMIT 1",
      [topEntry.student_id]
    );
    topStudentName = nameRows[0]?.name ?? null;
  }

  const summary: ClassSummary = {
    top_student_id:   topEntry?.student_id ?? null,
    top_student_name: topStudentName,
    top_yearly_avg:   topEntry ? (summaryAvgFn(topEntry) ?? null) : null,
    class_avg:        classAvg,
    pass_count:       passCount,
    fail_count:       failCount,
    pass_rate:        passRate,
    total_students:   results.length,
  };

  // ── 11. Activity log ──────────────────────────────────────────────────────────
  await logActivity({
    actorId:    user.id,
    actorName:  user.name,
    action:     "computed_ranks",
    label:      `Phase 5 — Computed 3-tier averages & dense ranks for ${results.length} students in ${classLabel} (${academicYear})`,
    targetType: "class",
    targetId:   class_id,
  });

  return NextResponse.json({
    success:  true,
    computed: results.length,
    results,
    summary,
  });
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function currentAcademicYear(): string {
  const now   = new Date();
  const month = now.getMonth() + 1;
  const year  = now.getFullYear();
  return month >= 9 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function safeQuery<T = unknown>(sql: string, params?: any[]): Promise<T> {
  let conn: PoolConnection | null = null;
  try {
    conn = await pool.getConnection();
    const [rows] = await conn.execute(sql, params);
    return rows as T;
  } finally {
    conn?.release();
  }
}
