import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query(`
      SELECT
        ta.id, ta.class_id, ta.subject_id,
        c.name    AS class_name,
        c.section,
        s.subject_name,
        CAST(REGEXP_REPLACE(c.name, '[^0-9]', '') AS UNSIGNED) AS grade_num
      FROM teacher_assignments ta
      JOIN classes  c ON ta.class_id   = c.id
      JOIN subjects s ON ta.subject_id = s.id
      WHERE ta.teacher_id = ?
      ORDER BY grade_num ASC, c.section ASC, s.subject_name ASC
    `, [user.id]);

    return NextResponse.json(rows);
  } catch (err) {
    console.error("[teacher/assignments GET]", err);
    return NextResponse.json({ error: "Failed to fetch assignments" }, { status: 500 });
  }
}
