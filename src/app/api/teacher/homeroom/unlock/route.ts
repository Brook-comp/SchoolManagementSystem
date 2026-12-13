/**
 * POST /api/teacher/homeroom/unlock
 * ─────────────────────────────────────────────────────────────────────────────
 * Allows a homeroom teacher to revert a submitted semester's grades back to
 * 'draft' for a specific subject, re-opening them for the subject teacher to
 * edit and re-submit.
 *
 * Body: { class_id: number; subject_id: number; semester: "1" | "2" }
 *
 * Guards:
 *  - Caller must be a teacher with homeroom_class_id = class_id
 *  - Only affects rows whose status = 'submitted' (leaves 'published' alone)
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { logActivity } from "@/lib/activityLog";

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { class_id?: unknown; subject_id?: unknown; semester?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const classId   = parseInt(String(body.class_id),   10);
  const subjectId = parseInt(String(body.subject_id), 10);
  const semester  = String(body.semester);

  if (!classId || !subjectId || (semester !== "1" && semester !== "2")) {
    return NextResponse.json(
      { error: "class_id, subject_id, and semester (1|2) are required" },
      { status: 400 }
    );
  }

  // ── Verify caller is the homeroom teacher for this class ──────────────────
  const profileRows = await query<{ homeroom_class_id: number | null }[]>(
    "SELECT homeroom_class_id FROM teacher_profiles WHERE user_id = ? LIMIT 1",
    [user.id]
  );
  const homeroomClassId = profileRows[0]?.homeroom_class_id ?? null;
  if (homeroomClassId !== classId) {
    return NextResponse.json(
      { error: "Forbidden — you are not the homeroom teacher for this class." },
      { status: 403 }
    );
  }

  // ── Revert submitted grades back to draft ─────────────────────────────────
  // Only touch rows that are 'submitted'; leave 'published' rows intact.
  await query(
    `UPDATE grades
     SET    status       = 'draft',
            submitted_at = NULL,
            submitted_by = NULL
     WHERE  class_id   = ?
       AND  subject_id = ?
       AND  semester   = ?
       AND  COALESCE(status, 'draft') = 'submitted'`,
    [classId, subjectId, semester]
  );

  // ── Resolve display names for activity log ────────────────────────────────
  try {
    type ClassRow   = { name: string; section: string };
    type SubjectRow = { subject_name: string };
    const [[cls], [sub]] = await Promise.all([
      query<ClassRow[]>  ("SELECT name, section FROM classes  WHERE id = ? LIMIT 1", [classId]),
      query<SubjectRow[]>("SELECT subject_name  FROM subjects WHERE id = ? LIMIT 1", [subjectId]),
    ]);
    await logActivity({
      actorId:    user.id,
      actorName:  user.name,
      action:     "unlocked_grades",
      label:      `Unlocked Sem ${semester} grades for ${sub?.subject_name ?? `Subject #${subjectId}`} in ${cls ? `${cls.name} – Sec ${cls.section}` : `Class #${classId}`} for revision`,
      targetType: "grade",
    });
  } catch { /* non-fatal */ }

  return NextResponse.json({ success: true });
}
