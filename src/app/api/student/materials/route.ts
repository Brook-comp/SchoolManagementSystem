import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    // Fetch student's class_id
    const profileRows = await query<{ class_id: number | null }[]>(
      `SELECT class_id FROM student_profiles WHERE user_id = ?`,
      [user.id]
    );

    const classId = profileRows[0]?.class_id ?? null;

    if (!classId) {
      return NextResponse.json([]);
    }

    // Fetch materials for student's class
    const materials = await query(
      `SELECT
         m.id,
         m.title,
         m.description,
         m.file_path,
         m.file_size,
         m.file_type,
         m.uploaded_at,
         c.name AS class_name,
         c.section,
         u.name AS uploader_name,
         u.role AS uploader_role
       FROM materials m
       JOIN users u ON m.teacher_id = u.id
       JOIN classes c ON m.class_id = c.id
       WHERE m.class_id = ?
       ORDER BY m.uploaded_at DESC`,
      [classId]
    );

    return NextResponse.json(materials);
  } catch (err) {
    console.error("[student/materials GET]", err);
    return NextResponse.json({ error: "Failed to fetch materials" }, { status: 500 });
  }
}
