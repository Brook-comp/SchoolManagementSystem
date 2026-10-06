import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    // Fetch student's class info (class_id + grade name)
    const profileRows = await query<{ class_id: number | null; class_name: string | null }[]>(
      `SELECT sp.class_id, c.name AS class_name
       FROM student_profiles sp
       LEFT JOIN classes c ON sp.class_id = c.id
       WHERE sp.user_id = ?`,
      [user.id]
    );

    const classId   = profileRows[0]?.class_id   ?? null;
    const gradeName = profileRows[0]?.class_name  ?? null;

    // A student sees a material if ANY of the following is true:
    //   1. target_audience = 'all'
    //   2. target_audience = 'students' AND target_grade IS NULL AND target_class_id IS NULL
    //   3. target_audience = 'students' AND target_grade = student's grade AND target_class_id IS NULL
    //   4. target_audience = 'students' AND target_class_id = student's class_id
    const rows = await query(
      `SELECT
         m.id,
         m.title,
         m.file_path,
         m.uploaded_at,
         COALESCE(m.target_audience, 'all')   AS target_audience,
         COALESCE(c.name,    '')               AS class_name,
         COALESCE(c.section, '')               AS section,
         u.name AS uploader_name,
         u.role AS uploader_role
       FROM materials m
       JOIN  users   u  ON m.teacher_id = u.id
       LEFT JOIN classes c  ON m.class_id   = c.id
       WHERE
         COALESCE(m.target_audience, 'all') = 'all'
         OR (
           COALESCE(m.target_audience, 'all') = 'students'
           AND (
             (m.target_grade IS NULL     AND m.target_class_id IS NULL)
             OR (m.target_grade = ?      AND m.target_class_id IS NULL)
             OR (m.target_class_id = ?   AND ? IS NOT NULL)
           )
         )
       ORDER BY m.uploaded_at DESC`,
      [gradeName, classId, classId]
    );

    return NextResponse.json(rows);
  } catch (err) {
    console.error("[student/materials GET]", err);
    return NextResponse.json({ error: "Failed to fetch materials" }, { status: 500 });
  }
}
