import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

// ─── Response shape ───────────────────────────────────────────────────────────

interface StudentResult {
  id: number;
  name: string;
  username: string;
  class_name: string | null;
  section: string | null;
  gender: string | null;
}

interface TeacherResult {
  id: number;
  name: string;
  username: string;
  teacher_type: string | null;
  department: string | null;
}

interface ClassResult {
  id: number;
  name: string;
  section: string;
  enrolled: number;
}

interface SubjectResult {
  id: number;
  subject_name: string;
  subject_code: string;
  grade_level: string | null;
}

// ─── GET /api/admin/search?q=<term> ──────────────────────────────────────────
//
//  Searches across:
//    users (role=student)  — name, username
//    users (role=teacher)  — name, username
//    classes               — name, section
//    subjects              — subject_name, subject_code
//
//  Returns up to 5 results per category to keep the dropdown compact.
//  Minimum query length enforced client-side (≥2 chars); the API accepts
//  any non-empty q and guards with a 400 for empty strings.

export async function GET(req: NextRequest) {
  try {
    // Safely get auth user with try-catch for potential cookie issues
    let user;
    try {
      user = getAuthUser();
    } catch (error) {
      console.error("[search] Auth error:", error);
      return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
    }

    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Validate and sanitize search query
    const q = req.nextUrl.searchParams.get("q")?.trim();
    if (!q || q.length < 1) {
      return NextResponse.json({ error: "Search query is required" }, { status: 400 });
    }

    // Prevent excessively long queries that could cause performance issues
    if (q.length > 100) {
      return NextResponse.json({ error: "Search query too long" }, { status: 400 });
    }

    const like = `%${q}%`; // parameterised — no injection risk

    // Initialize results with empty arrays to handle potential query failures gracefully
    let students: StudentResult[] = [];
    let teachers: TeacherResult[] = [];
    let classes: ClassResult[] = [];
    let subjects: SubjectResult[] = [];

    try {
      // Run queries with individual error handling using Promise.allSettled
      const results = await Promise.allSettled([
        // ── Students: join to student_profiles for class + gender ────────────────
        query<StudentResult[]>(
          `SELECT
             u.id,
             u.name,
             u.username,
             c.name AS class_name,
             c.section,
             sp.gender
           FROM users u
           LEFT JOIN student_profiles sp ON sp.user_id = u.id
           LEFT JOIN classes c ON c.id = sp.class_id
           WHERE u.role = 'student'
             AND (u.name LIKE ? OR u.username LIKE ?)
           ORDER BY u.name ASC
           LIMIT 5`,
          [like, like]
        ),

        // ── Teachers: join to teacher_profiles for type/department ───────────────
        query<TeacherResult[]>(
          `SELECT
             u.id,
             u.name,
             u.username,
             tp.teacher_type,
             tp.department
           FROM users u
           LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
           WHERE u.role = 'teacher'
             AND (u.name LIKE ? OR u.username LIKE ?)
           ORDER BY u.name ASC
           LIMIT 5`,
          [like, like]
        ),

        // ── Classes: include live enrollment count ────────────────────────────────
        query<ClassResult[]>(
          `SELECT
             c.id,
             c.name,
             c.section,
             COALESCE(COUNT(sp.user_id), 0) AS enrolled
           FROM classes c
           LEFT JOIN student_profiles sp ON sp.class_id = c.id
           WHERE (c.name LIKE ? OR c.section LIKE ?)
           GROUP BY c.id, c.name, c.section
           ORDER BY c.name ASC, c.section ASC
           LIMIT 5`,
          [like, like]
        ),

        // ── Subjects: search by name or code ─────────────────────────────────────
        query<SubjectResult[]>(
          `SELECT
             id,
             subject_name,
             subject_code,
             grade_level
           FROM subjects
           WHERE (subject_name LIKE ? OR subject_code LIKE ?)
           ORDER BY subject_name ASC
           LIMIT 5`,
          [like, like]
        ),
      ]);

      // Handle results from Promise.allSettled
      if (results[0].status === "fulfilled") {
        students = results[0].value || [];
      } else {
        console.error("[search] Students query failed:", results[0].reason);
      }

      if (results[1].status === "fulfilled") {
        teachers = results[1].value || [];
      } else {
        console.error("[search] Teachers query failed:", results[1].reason);
      }

      if (results[2].status === "fulfilled") {
        classes = results[2].value || [];
      } else {
        console.error("[search] Classes query failed:", results[2].reason);
      }

      if (results[3].status === "fulfilled") {
        subjects = results[3].value || [];
      } else {
        console.error("[search] Subjects query failed:", results[3].reason);
      }
    } catch (error) {
      console.error("[search] Database query error:", error);
      // Return partial results even if some queries fail
    }

    return NextResponse.json({ 
      students: students || [], 
      teachers: teachers || [], 
      classes: classes || [],
      subjects: subjects || []
    });

  } catch (error) {
    console.error("[search] Unexpected error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
