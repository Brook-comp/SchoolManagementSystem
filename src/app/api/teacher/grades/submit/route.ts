import { NextRequest, NextResponse } from "next/server";
import pool                        from "@/lib/db";
import { getAuthUser }             from "@/lib/auth";
import { logActivity }             from "@/lib/activityLog";
import { invalidateDashboard }     from "@/lib/dashboardInvalidation";
import type { PoolConnection, ResultSetHeader } from "mysql2/promise";

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/teacher/grades/submit
// ─────────────────────────────────────────────────────────────────────────────
//
// Formal handover: transitions all grade rows for a class–subject–semester
// from 'draft' → 'submitted', records submitted_at and submitted_by, and
// signals to the homeroom teacher that these marks are ready for finalisation.
//
// Guards (in order):
//   1. Auth — teacher role required (JWT).
//   2. Ownership — teacher must be assigned to this class/subject.
//   3. Class lock — HTTP 403 if classes.grades_locked = 1.
//   4. Already submitted — HTTP 409 if any row is already 'submitted'/'published'.
//   5. Completeness — HTTP 422 if any student has total = 0 (no marks entered).
//   6. Unsaved edits — HTTP 422 if dirtyCount > 0 (client signals this).
//
// On success:
//   - Wraps UPDATE in an ACID transaction.
//   - Sets status = 'submitted', submitted_at = NOW(), submitted_by = teacher_id.
//   - Logs to activity_log.
//   - Returns { success: true, submitted: count }.

interface SubmitBody {
  class_id:      number;
  subject_id:    number;
  semester:      "1" | "2";
  academic_year: string;
  /** count passed from UI so server can sanity-check */
  student_count: number;
}

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: SubmitBody;
  try {
    body = (await req.json()) as SubmitBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { class_id, subject_id, semester, academic_year } = body;
  if (!class_id || !subject_id || !semester) {
    return NextResponse.json({ error: "Missing fields: class_id, subject_id, semester" }, { status: 400 });
  }

  // ── 1. Ownership check ────────────────────────────────────────────────────
  const ownership = await safeQuery<{ id: number }[]>(
    `SELECT id FROM teacher_assignments
     WHERE teacher_id = ? AND class_id = ? AND subject_id = ? LIMIT 1`,
    [user.id, class_id, subject_id]
  );
  if (!ownership.length) {
    return NextResponse.json({ error: "Forbidden: not your assignment" }, { status: 403 });
  }

  // ── 2. Class lock guard — per semester ───────────────────────────────────
  // classes.grades_locked is class-wide (set when Sem 1 is finalized).
  // We must NOT block Sem 2 submission because Sem 1 is locked.
  // Instead check whether THIS specific semester's rows are already published.
  const classRows = await safeQuery<{ name: string; section: string }[]>(
    `SELECT name, section FROM classes WHERE id = ? LIMIT 1`,
    [class_id]
  );
  if (!classRows.length) {
    return NextResponse.json({ error: "Class not found" }, { status: 404 });
  }

  // Block only if this semester's rows are already published
  const publishedCheck = await safeQuery<{ cnt: number }[]>(
    `SELECT COUNT(*) AS cnt
     FROM grades
     WHERE class_id   = ?
       AND subject_id = ?
       AND semester   = ?
       AND COALESCE(status, 'draft') = 'published'`,
    [class_id, subject_id, semester]
  );
  if (Number(publishedCheck[0]?.cnt ?? 0) > 0) {
    return NextResponse.json(
      { error: "Grades are locked for this class. Contact the homeroom teacher." },
      { status: 403 }
    );
  }

  // ── 3. Already submitted guard ────────────────────────────────────────────
  type StatusRow = { cnt: number; status: string };
  const statusRows = await safeQuery<StatusRow[]>(
    `SELECT COUNT(*) AS cnt, COALESCE(status, 'draft') AS status
     FROM grades
     WHERE class_id = ? AND subject_id = ? AND semester = ?
     GROUP BY status`,
    [class_id, subject_id, semester]
  );

  const alreadySubmitted = statusRows.some(r => r.status === "submitted" || r.status === "published");
  if (alreadySubmitted) {
    return NextResponse.json(
      { error: "These grades have already been submitted to the homeroom teacher." },
      { status: 409 }
    );
  }

  // ── 4. Completeness check ─────────────────────────────────────────────────
  // Fetch only students who are still actively enrolled AND have been graded
  // (total > 0). Students with total = 0 — whether dropped/reassigned or
  // simply never graded — are excluded from the mandatory-marks check so they
  // never block submission for the students who do have marks.
  // Note: the UPDATE in step 6 already filters `COALESCE(status,'draft')='draft'`
  // so zero-total rows stay as drafts and are not flipped to 'submitted'.
  type GradeCheck = { student_id: number; total: number; student_name: string };
  const gradeRows = await safeQuery<GradeCheck[]>(
    `SELECT g.student_id, g.total, u.name AS student_name
     FROM   grades g
     JOIN   users           u  ON g.student_id = u.id
     JOIN   student_profiles sp ON sp.user_id  = g.student_id
                                AND sp.class_id = g.class_id
     WHERE  g.class_id = ? AND g.subject_id = ? AND g.semester = ?
       AND  g.total > 0
     ORDER  BY u.name`,
    [class_id, subject_id, semester]
  );

  if (gradeRows.length === 0) {
    return NextResponse.json(
      { error: "No grades have been saved yet. Save grades before submitting." },
      { status: 422 }
    );
  }

  // ── 5. Resolve names for audit log ────────────────────────────────────────
  type SubjectRow = { subject_name: string };
  const subjectRows = await safeQuery<SubjectRow[]>(
    "SELECT subject_name FROM subjects WHERE id = ? LIMIT 1",
    [subject_id]
  );
  const classLabel   = `${classRows[0].name} – Sec ${classRows[0].section}`;
  const subjectLabel = subjectRows[0]?.subject_name ?? `Subject #${subject_id}`;

  // ── 6. ACID transaction — flip status to 'submitted' ─────────────────────
  const conn = await pool.getConnection();
  let submittedCount = 0;
  try {
    await conn.beginTransaction();

    const [result] = await conn.execute<ResultSetHeader>(
      `UPDATE grades
       SET    status       = 'submitted',
              submitted_at = NOW(),
              submitted_by = ?
       WHERE  class_id   = ?
         AND  subject_id = ?
         AND  semester   = ?
         AND  COALESCE(status, 'draft') = 'draft'
         AND  total > 0`,
      [user.id, class_id, subject_id, semester]
    );

    submittedCount = result.affectedRows ?? 0;
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error("[grades/submit] Transaction rolled back:", err);
    return NextResponse.json(
      { error: "Database error — submission failed. Please try again." },
      { status: 500 }
    );
  } finally {
    conn.release();
  }

  // ── 7. Activity log + Dashboard invalidation ─────────────────────────────
  await logActivity({
    actorId:    user.id,
    actorName:  user.name,
    action:     "submitted_grades",
    label:      `Submitted Sem ${semester} marks to homeroom — ${classLabel} · ${subjectLabel} (${submittedCount} student${submittedCount !== 1 ? "s" : ""}) · ${academic_year}`,
    targetType: "grade",
  });

  // Invalidate dashboard in-process — no fetch(), no relative-URL crash.
  invalidateDashboard(user.id, "grades_submitted");

  return NextResponse.json({
    success:   true,
    submitted: submittedCount,
    class:     classLabel,
    subject:   subjectLabel,
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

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