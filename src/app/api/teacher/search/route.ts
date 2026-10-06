import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// ─── Types returned to the client ────────────────────────────────────────────

export interface StudentResult {
  type:       "student";
  id:         number;     // users.id
  name:       string;
  class_name: string;
  section:    string;
  class_id:   number;     // for redirect to marks page
}

export interface SubjectResult {
  type:         "subject";
  id:           number;   // subjects.id
  subject_name: string;
  class_id:     number;   // first class this teacher teaches this subject in
  class_name:   string;
  section:      string;
}

export type SearchResult = StudentResult | SubjectResult;

// ─── GET /api/teacher/search?q=<term> ────────────────────────────────────────
// Returns up to 5 students + 5 subjects whose names match the query,
// scoped to classes assigned to the logged-in teacher.

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ students: [], subjects: [] });

  const term = `%${q}%`;

  const [students, subjects] = await Promise.all([
    // Students enrolled in any class assigned to this teacher
    query<Omit<StudentResult, "type">[]>(`
      SELECT
        u.id,
        u.name,
        c.name    AS class_name,
        c.section,
        c.id      AS class_id
      FROM users u
      JOIN student_profiles sp ON sp.user_id  = u.id
      JOIN classes           c  ON c.id        = sp.class_id
      WHERE u.role = 'student'
        AND u.name LIKE ?
        AND sp.class_id IN (
          SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
        )
      ORDER BY u.name
      LIMIT 5
    `, [term, user.id]),

    // Distinct subjects this teacher teaches, filtered by name
    query<Omit<SubjectResult, "type">[]>(`
      SELECT
        s.id,
        s.subject_name,
        c.id      AS class_id,
        c.name    AS class_name,
        c.section
      FROM teacher_assignments ta
      JOIN subjects s ON s.id = ta.subject_id
      JOIN classes  c ON c.id = ta.class_id
      WHERE ta.teacher_id = ?
        AND s.subject_name LIKE ?
      GROUP BY s.id, c.id
      ORDER BY s.subject_name, c.name, c.section
      LIMIT 5
    `, [user.id, term]),
  ]);

  return NextResponse.json({
    students: students.map(r => ({ ...r, type: "student" as const })),
    subjects: subjects.map(r => ({ ...r, type: "subject"  as const })),
  });
}
