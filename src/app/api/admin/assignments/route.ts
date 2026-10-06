import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { logActivity } from "@/lib/activityLog";

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query<{
      id: number; teacher_id: number; class_id: number; subject_id: number;
      teacher_name: string; class_name: string; section: string; subject_name: string;
    }[]>(`
      SELECT
        ta.id, ta.teacher_id, ta.class_id, ta.subject_id,
        u.name  AS teacher_name,
        c.name  AS class_name,
        c.section,
        s.subject_name,
        CAST(REGEXP_REPLACE(c.name, '[^0-9]', '') AS UNSIGNED) AS grade_num
      FROM teacher_assignments ta
      JOIN users    u ON ta.teacher_id  = u.id
      JOIN classes  c ON ta.class_id    = c.id
      JOIN subjects s ON ta.subject_id  = s.id
      ORDER BY grade_num ASC, c.section ASC, s.subject_name ASC, u.name ASC
    `);
    return NextResponse.json(rows);
  } catch (err) {
    console.error("[admin/assignments GET]", err);
    return NextResponse.json({ error: "Failed to fetch assignments" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { teacher_id?: unknown; class_id?: unknown; subject_id?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { teacher_id, class_id, subject_id } = body;
  if (!teacher_id || !class_id || !subject_id) {
    return NextResponse.json({ error: "All fields required" }, { status: 400 });
  }

  try {
    const existing = await query<{ id: number }[]>(
      "SELECT id FROM teacher_assignments WHERE teacher_id=? AND class_id=? AND subject_id=?",
      [teacher_id, class_id, subject_id]
    );
    if (existing.length) {
      return NextResponse.json({ error: "This assignment already exists" }, { status: 409 });
    }

    await query(
      "INSERT INTO teacher_assignments (teacher_id, class_id, subject_id) VALUES (?,?,?)",
      [teacher_id, class_id, subject_id]
    );

    type NameRow    = { name: string };
    type ClassRow   = { name: string; section: string };
    type SubjectRow = { subject_name: string };
    const [[teacherRow], [classRow], [subjectRow]] = await Promise.all([
      query<NameRow[]>   ("SELECT name          FROM users    WHERE id = ? LIMIT 1", [teacher_id]),
      query<ClassRow[]>  ("SELECT name, section FROM classes  WHERE id = ? LIMIT 1", [class_id]),
      query<SubjectRow[]>("SELECT subject_name  FROM subjects WHERE id = ? LIMIT 1", [subject_id]),
    ]);
    const teacherLabel = teacherRow?.name         ?? `Teacher #${teacher_id}`;
    const classLabel   = classRow
      ? `${classRow.name} – Sec ${classRow.section}`
      : `Class #${class_id}`;
    const subjectLabel = subjectRow?.subject_name ?? `Subject #${subject_id}`;

    await logActivity({
      actorId:    user.id,
      actorName:  user.name,
      action:     "assigned_teacher",
      label:      `Assigned ${teacherLabel} to teach ${subjectLabel} in ${classLabel}`,
      targetType: "assignment",
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    const e = err as Error & { code?: string };
    console.error("[admin/assignments POST]", e.message);
    if (e.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "This assignment already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to create assignment" }, { status: 500 });
  }
}
