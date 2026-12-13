import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

// ─── Row shape returned by the SQL query ─────────────────────────────────────

interface StudentRow {
  user_id:                number;
  name:                   string;
  first_name:             string | null;
  last_name:              string | null;
  gender:                 "male" | "female";
  class_id:               number;
  class_name:             string;
  section:                string;
  roll_number:            number | null;
  guardian_name:          string;
  guardian_relationship:  string;
  guardian_phone_primary: string;
  emergency_contact_phone: string | null;
}

// ─── GET /api/teacher/students ────────────────────────────────────────────────
//
// Query params
//   class_id  (optional) — filter to one specific class; omit or pass "all"
//                          to return all students across every assigned class.
//
// Security: the INNER JOIN on teacher_assignments ensures the teacher can
// never retrieve students from a class they are not assigned to.

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const classIdParam = req.nextUrl.searchParams.get("class_id");
  const filterByClass =
    classIdParam && classIdParam !== "all" && classIdParam !== "";

  const params: (string | number)[] = [user.id];
  const classFilter = filterByClass ? "AND sp.class_id = ?" : "";
  if (filterByClass) params.push(classIdParam!);

  try {
    const students = await query<StudentRow[]>(
      `SELECT DISTINCT
         u.id                          AS user_id,
         u.name,
         sp.first_name,
         sp.last_name,
         sp.gender,
         sp.class_id,
         c.name                        AS class_name,
         c.section,
         sp.roll_number,
         sp.guardian_name,
         sp.guardian_relationship,
         sp.guardian_phone_primary,
         sp.emergency_contact_phone
       FROM student_profiles sp
       INNER JOIN users u ON sp.user_id = u.id
       INNER JOIN classes c ON sp.class_id = c.id
       INNER JOIN teacher_assignments ta
         ON ta.class_id   = sp.class_id
        AND ta.teacher_id = ?
       WHERE u.role = 'student'
       ${classFilter}
       ORDER BY c.name ASC, c.section ASC, u.name ASC`,
      params
    );

    return NextResponse.json(students);
  } catch (err) {
    console.error("[teacher/students GET]", err);
    return NextResponse.json({ error: "Failed to fetch students" }, { status: 500 });
  }
}
