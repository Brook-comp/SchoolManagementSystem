/**
 * GET /api/teacher/homeroom/grades-status?class_id=<n>
 * ─────────────────────────────────────────────────────────────────────────────
 * Returns every subject taught in the given class, the assigned teacher, and
 * whether marks have been formally submitted for Semester I and Semester II.
 *
 * Graceful degradation
 * ────────────────────
 * The query is built at runtime after probing information_schema so the
 * endpoint never throws even if migrations have not yet been applied:
 *
 *   • grades.status missing    → falls back to total > 0 as "submitted" proxy
 *   • grades.submitted_at missing → omits the timestamp from GROUP BY / MAX
 *
 * When all migration columns exist the response reflects formal handover state
 * (status IN ('submitted','published')).
 *
 * Response shape: SubjectStatus[]
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { NextRequest, NextResponse } from "next/server";
import { query }                     from "@/lib/db";
import { getAuthUser }               from "@/lib/auth";

export const dynamic = "force-dynamic";

// ── Row interfaces ─────────────────────────────────────────────────────────────

interface ColumnRow {
  COLUMN_NAME: string;
}

interface AssignmentRow {
  subject_id:   number;
  subject_name: string;
  subject_code: string;
  teacher_id:   number;
  teacher_name: string;
}

interface SubmissionRow {
  subject_id:    number;
  semester:      string;
  student_count: number;
  latest_at:     string | null;
}

// ── Exported type ──────────────────────────────────────────────────────────────

export interface SubjectStatus {
  subject_id:         number;
  subject_name:       string;
  subject_code:       string;
  teacher_id:         number;
  teacher_name:       string;
  sem1_submitted:     boolean;
  sem2_submitted:     boolean;
  sem1_submitted_at:  string | null;
  sem2_submitted_at:  string | null;
  sem1_student_count: number;
  sem2_student_count: number;
}

// ── Handler ────────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const classId = req.nextUrl.searchParams.get("class_id");
  if (!classId || isNaN(Number(classId))) {
    return NextResponse.json({ error: "class_id is required" }, { status: 400 });
  }

  try {
    // ── 1. Probe which optional grades columns exist ──────────────────────────
    const colRows = await query<ColumnRow[]>(
      `SELECT COLUMN_NAME
       FROM   information_schema.COLUMNS
       WHERE  TABLE_SCHEMA = DATABASE()
         AND  TABLE_NAME   = 'grades'
         AND  COLUMN_NAME  IN ('status', 'submitted_at')`,
    );
    const gradesCols = new Set(
      (Array.isArray(colRows) ? colRows : []).map(r => r.COLUMN_NAME)
    );
    const hasStatus      = gradesCols.has("status");
    const hasSubmittedAt = gradesCols.has("submitted_at");

    // ── 2. Subjects + assigned teachers for this class ────────────────────────
    const assignments = await query<AssignmentRow[]>(`
      SELECT
        s.id           AS subject_id,
        s.subject_name,
        s.subject_code,
        u.id           AS teacher_id,
        u.name         AS teacher_name
      FROM   teacher_assignments ta
      JOIN   subjects s ON s.id = ta.subject_id
      JOIN   users    u ON u.id = ta.teacher_id
      WHERE  ta.class_id = ?
      ORDER  BY s.subject_name ASC, u.name ASC
    `, [classId]);

    if (!Array.isArray(assignments) || assignments.length === 0) {
      return NextResponse.json([] as SubjectStatus[]);
    }

    // ── 3. Submission counts — SQL built to match what columns actually exist ──
    //
    // Case A (migrations applied): filter on status IN ('submitted','published')
    //         and use submitted_at for the timestamp.
    // Case B (status col missing): fall back to total > 0 (old behaviour) —
    //         all non-zero grades count as "submitted" so the page still loads.
    // Case C (status exists, submitted_at missing): filter on status but skip
    //         the timestamp aggregate.

    let whereClause: string;
    let selectLatest: string;

    if (hasStatus) {
      whereClause  = `COALESCE(status, 'draft') IN ('submitted', 'published')`;
      selectLatest = hasSubmittedAt
        ? `MAX(submitted_at) AS latest_at`
        : `NULL              AS latest_at`;
    } else {
      // Pre-migration fallback: any row with marks counts
      whereClause  = `total > 0`;
      selectLatest = `NULL AS latest_at`;
    }

    const submissionRows = await query<SubmissionRow[]>(`
      SELECT
        subject_id,
        semester,
        COUNT(*)     AS student_count,
        ${selectLatest}
      FROM   grades
      WHERE  class_id = ?
        AND  ${whereClause}
      GROUP  BY subject_id, semester
    `, [classId]);

    // ── 4. Build lookup map ───────────────────────────────────────────────────
    const submissionMap = new Map<string, SubmissionRow>();
    for (const r of (Array.isArray(submissionRows) ? submissionRows : [])) {
      submissionMap.set(`${r.subject_id}_${r.semester}`, r);
    }

    // ── 5. Deduplicate by subject_id, assemble result ─────────────────────────
    const seen   = new Set<number>();
    const result: SubjectStatus[] = [];

    for (const a of assignments) {
      if (seen.has(a.subject_id)) continue;
      seen.add(a.subject_id);

      const s1 = submissionMap.get(`${a.subject_id}_1`);
      const s2 = submissionMap.get(`${a.subject_id}_2`);

      result.push({
        subject_id:         a.subject_id,
        subject_name:       a.subject_name,
        subject_code:       a.subject_code,
        teacher_id:         a.teacher_id,
        teacher_name:       a.teacher_name,
        sem1_submitted:     s1 !== undefined,
        sem2_submitted:     s2 !== undefined,
        sem1_submitted_at:  s1?.latest_at   ?? null,
        sem2_submitted_at:  s2?.latest_at   ?? null,
        sem1_student_count: s1 ? Number(s1.student_count) : 0,
        sem2_student_count: s2 ? Number(s2.student_count) : 0,
      });
    }

    return NextResponse.json(result);

  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[grades-status] handler error:", msg);
    return NextResponse.json(
      { error: `Failed to load grade status: ${msg}` },
      { status: 500 }
    );
  }
}
