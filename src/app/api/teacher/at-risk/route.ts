import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

/**
 * GET /api/teacher/at-risk?class_id=<id|all>
 * ─────────────────────────────────────────────────────────────────────────────
 * Returns detailed at-risk student information with actionable insights.
 * Filters by teacher's assigned classes and only includes students with
 * real grades (total > 0) scoring below 50%.
 *
 * Response includes:
 * - Student identification and class details
 * - Individual subject performance where failing
 * - Semester-specific data
 * - Severity indicators based on score ranges
 */

export const dynamic = "force-dynamic";

// ── Row interfaces ─────────────────────────────────────────────────────────────

interface AtRiskStudent {
  student_id:    number;
  student_name:  string;
  roll_number:   number | null;
  class_id:      number;
  class_name:    string;
  section:       string;
  subject_id:    number;
  subject_name:  string;
  semester:      string;
  average:       number;
  total:         number;
  test_mark:     number;
  exam_mark:     number;
  rank:          number;
  /** Severity: "critical" (<25%), "high" (25-39%), "moderate" (40-49%) */
  severity:      "critical" | "high" | "moderate";
}

// ── Handler ────────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const classIdParam = req.nextUrl.searchParams.get("class_id");
  const semesterParam = req.nextUrl.searchParams.get("semester");

  // Build class filter
  const isAll    = !classIdParam || classIdParam === "all";
  const classIds = isAll
    ? (await query<{ class_id: number }[]>(
        "SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = ?",
        [user.id]
      )).map(r => r.class_id)
    : [parseInt(classIdParam, 10)];

  if (classIds.length === 0) {
    return NextResponse.json([]);
  }

  // Build semester filter (optional)
  const semesterFilter = semesterParam && (semesterParam === "1" || semesterParam === "2")
    ? `AND g.semester = '${semesterParam}'`
    : "";

  const placeholders = classIds.map(() => "?").join(",");

  try {
    const atRiskRows = await query<AtRiskStudent[]>(
      `SELECT
         g.student_id,
         u.name           AS student_name,
         sp.roll_number,
         g.class_id,
         c.name           AS class_name,
         c.section,
         g.subject_id,
         s.subject_name,
         g.semester,
         g.average,
         g.total,
         g.test_mark,
         g.exam_mark,
         g.rank
       FROM   grades g
       JOIN   users           u  ON g.student_id = u.id
       JOIN   student_profiles sp ON g.student_id = sp.user_id
       JOIN   classes         c  ON g.class_id   = c.id
       JOIN   subjects        s  ON g.subject_id = s.id
       WHERE  g.class_id IN (${placeholders})
         AND  g.total > 0
         AND  g.average < 50
         ${semesterFilter}
       ORDER  BY g.average ASC, u.name ASC`,
      classIds
    );

    // Add severity classification
    const enrichedStudents: AtRiskStudent[] = atRiskRows.map(student => ({
      ...student,
      severity: student.average < 25 ? "critical" :
                student.average < 40 ? "high" :
                "moderate" as const,
    }));

    return NextResponse.json(enrichedStudents);

  } catch (err) {
    console.error("[at-risk] Database error:", err);
    return NextResponse.json(
      { error: "Failed to load at-risk student data" },
      { status: 500 }
    );
  }
}