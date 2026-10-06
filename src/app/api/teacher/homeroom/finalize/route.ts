/**
 * POST /api/teacher/homeroom/finalize
 * ─────────────────────────────────────────────────────────────────────────────
 * Locks (or unlocks) grades for the homeroom teacher's class.
 *
 * Body: { class_id: number; lock: boolean }
 *
 * Graceful degradation
 * ────────────────────
 * • If classes.grades_locked is missing (migrate_report_card_publishing.js not
 *   run) the lock/unlock step is skipped and a clear advisory message is
 *   returned rather than crashing with "Unknown column 'grades_locked'".
 *
 * • If grades.status is missing the lock-eligibility check falls back to
 *   total > 0 instead of filtering on status IN ('submitted','published').
 *
 * Response:
 *   200  { success: true, locked: boolean }
 *   400  { error: "...", pending: string[] }
 *   403  Unauthorized
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { logActivity } from "@/lib/activityLog";

export const dynamic = "force-dynamic";

// ── Row interfaces ─────────────────────────────────────────────────────────────

interface ColumnRow     { TABLE_NAME: string; COLUMN_NAME: string }
interface HomeroomRow   { homeroom_class_id: number | null }
interface SubjectRow    { subject_id: number; subject_name: string }
interface GradeSetRow   { subject_id: number; semester: string }
interface ClassNameRow  { name: string; section: string }

// ── Handler ────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { class_id?: number; lock?: boolean };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const { class_id, lock } = body;
  if (!class_id || typeof lock !== "boolean") {
    return NextResponse.json(
      { error: "class_id and lock (boolean) are required" },
      { status: 400 }
    );
  }

  // ── 0. Probe required migration columns ────────────────────────────────────
  const colRows = await query<ColumnRow[]>(`
    SELECT TABLE_NAME, COLUMN_NAME
    FROM   information_schema.COLUMNS
    WHERE  TABLE_SCHEMA = DATABASE()
      AND  (
            (TABLE_NAME = 'classes' AND COLUMN_NAME = 'grades_locked')
         OR (TABLE_NAME = 'grades'  AND COLUMN_NAME = 'status')
           )
  `);

  const classesCols = new Set<string>();
  const gradesCols  = new Set<string>();
  for (const r of (Array.isArray(colRows) ? colRows : [])) {
    if (r.TABLE_NAME === "classes") classesCols.add(r.COLUMN_NAME);
    if (r.TABLE_NAME === "grades")  gradesCols.add(r.COLUMN_NAME);
  }

  const hasGradesLocked = classesCols.has("grades_locked");
  const hasGradesStatus = gradesCols.has("status");

  // ── 1. Confirm homeroom teacher ────────────────────────────────────────────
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

  // ── 2. When locking: verify all subjects have both semesters submitted ──────
  if (lock) {
    const subjects = await query<SubjectRow[]>(`
      SELECT DISTINCT ta.subject_id, s.subject_name
      FROM   teacher_assignments ta
      JOIN   subjects s ON s.id = ta.subject_id
      WHERE  ta.class_id = ?
      ORDER  BY s.subject_name ASC
    `, [class_id]);

    if (!Array.isArray(subjects) || subjects.length === 0) {
      return NextResponse.json(
        { error: "No subjects are assigned to this class yet." },
        { status: 400 }
      );
    }

    // Build WHERE clause that works whether or not grades.status exists
    const gradeWhereClause = hasGradesStatus
      ? `COALESCE(status, 'draft') IN ('submitted', 'published') AND total > 0`
      : `total > 0`;

    const gradedRows = await query<GradeSetRow[]>(`
      SELECT DISTINCT subject_id, semester
      FROM   grades
      WHERE  class_id = ?
        AND  ${gradeWhereClause}
    `, [class_id]);

    const graded = new Set(
      (Array.isArray(gradedRows) ? gradedRows : []).map(r => `${r.subject_id}_${r.semester}`)
    );

    const pending: string[] = [];
    for (const s of subjects) {
      const hasSem1 = graded.has(`${s.subject_id}_1`);
      const hasSem2 = graded.has(`${s.subject_id}_2`);
      if (!hasSem1 || !hasSem2) {
        const missing = [!hasSem1 && "Sem I", !hasSem2 && "Sem II"]
          .filter(Boolean).join(" & ");
        pending.push(`${s.subject_name} (${missing} pending)`);
      }
    }

    if (pending.length > 0) {
      return NextResponse.json(
        { error: "Cannot lock: some subjects have not been fully submitted.", pending },
        { status: 400 }
      );
    }
  }

  // ── 3. Apply lock / unlock — only if the column exists ────────────────────
  if (hasGradesLocked) {
    await query(
      "UPDATE classes SET grades_locked = ? WHERE id = ?",
      [lock ? 1 : 0, class_id]
    );
  } else {
    // Column missing — migration not yet run. Return a clear advisory instead
    // of silently succeeding or crashing.
    console.warn(
      "[finalize] classes.grades_locked column is missing. " +
      "Run migrate_all_grades_columns.js (or migrate_report_card_publishing.js) to enable locking."
    );
    return NextResponse.json(
      {
        error:   "Grade locking is not available yet.",
        detail:  "The grades_locked column is missing. Run the database migration first: node migrate_all_grades_columns.js",
        success: false,
        locked:  false,
      },
      { status: 503 }
    );
  }

  // ── 4. Activity log ────────────────────────────────────────────────────────
  const classRows = await query<ClassNameRow[]>(
    "SELECT name, section FROM classes WHERE id = ? LIMIT 1",
    [class_id]
  );
  const classLabel = classRows[0]
    ? `${classRows[0].name} – Sec ${classRows[0].section}`
    : `Class #${class_id}`;

  await logActivity({
    actorId:    user.id,
    actorName:  user.name,
    action:     lock ? "locked_grades" : "unlocked_grades",
    label:      lock
      ? `Finalized & locked grades for ${classLabel}`
      : `Unlocked grades for ${classLabel}`,
    targetType: "class",
    targetId:   class_id,
  });

  return NextResponse.json({ success: true, locked: lock });
}
