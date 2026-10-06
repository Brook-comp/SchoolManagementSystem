/**
 * GET /api/student/grades?semester=<1|2>
 * ─────────────────────────────────────────────────────────────────────────────
 * Returns the authenticated student's grade rows for the requested semester.
 *
 * Visibility rules:
 *  - test_mark, exam_mark, total  → always visible once the teacher has entered them
 *  - average, rank                → only visible when the homeroom teacher has
 *                                   PUBLISHED the report cards (classes.status = 'published')
 *                                   Before that they are returned as null.
 *
 * Each row also includes ca_percentage / final_percentage from the teacher's
 * assessment_configs so the frontend can render accurate column headers.
 */
import { NextRequest, NextResponse } from "next/server";
import { query }                     from "@/lib/db";
import { getAuthUser }               from "@/lib/auth";

export const dynamic = "force-dynamic";

// ── Row interfaces ─────────────────────────────────────────────────────────────

interface EnrollmentRow {
  class_id: number;
}

interface ColumnRow {
  COLUMN_NAME: string;
}

interface ClassStatusRow {
  status:       string | null;
  published_at: string | null;
}

interface GradeRow {
  id:              number;
  class_id:        number;
  subject_id:      number;
  test_mark:       number;
  exam_mark:       number;
  total:           number;
  average:         number;
  rank:            number;
  semester:        string;
  subject_name:    string;
  subject_code:    string;
  class_name:      string;
  section:         string;
  // Joined from assessment_configs (nullable — may not have a saved config)
  ca_percentage:   number | null;
  final_percentage: number | null;
}

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const semester = req.nextUrl.searchParams.get("semester") || "1";

  try {
    // ── 1. Resolve the student's enrolled class ──────────────────────────────
    const enrollRows = await query<EnrollmentRow[]>(
      "SELECT class_id FROM student_profiles WHERE user_id = ? LIMIT 1",
      [user.id]
    );
    const classId = enrollRows[0]?.class_id ?? null;

    // ── 2. Check which optional columns exist (migration guard) ──────────────
    let published   = false;
    let publishedAt: string | null = null;

    if (classId) {
      const colRows = await query<ColumnRow[]>(`
        SELECT COLUMN_NAME
        FROM   INFORMATION_SCHEMA.COLUMNS
        WHERE  TABLE_SCHEMA = DATABASE()
          AND  TABLE_NAME   = 'classes'
          AND  COLUMN_NAME  IN ('status', 'published_at')
      `);
      const hasCols = new Set(
        (Array.isArray(colRows) ? colRows : []).map((r) => r.COLUMN_NAME)
      );

      if (hasCols.has("status")) {
        const statusSelect = [
          "status",
          hasCols.has("published_at") ? "published_at" : "NULL AS published_at",
        ].join(", ");
        const statusRows = await query<ClassStatusRow[]>(
          `SELECT ${statusSelect} FROM classes WHERE id = ? LIMIT 1`,
          [classId]
        );
        published   = statusRows[0]?.status === "published";
        publishedAt = statusRows[0]?.published_at ?? null;
      }
    }

    // ── 3. Check whether assessment_configs table exists ─────────────────────
    const [cfgTableRow] = await query<{ cnt: number }[]>(
      `SELECT COUNT(*) AS cnt
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'assessment_configs'`
    );
    const hasConfigTable = Number(cfgTableRow?.cnt ?? 0) > 0;

    // ── 4. Fetch raw grade rows + assessment config weights ──────────────────
    //
    // LEFT JOIN assessment_configs using the teacher assigned to each
    // class+subject so we get the correct CA%/Final% per subject.
    // COALESCE falls back to 50/50 defaults when no config was saved.
    const joinFragment = hasConfigTable
      ? `LEFT JOIN assessment_configs ac
           ON  ac.class_id   = g.class_id
           AND ac.subject_id = g.subject_id
           AND ac.semester   = g.semester`
      : "";

    const selectFragment = hasConfigTable
      ? `COALESCE(ac.ca_percentage,    50) AS ca_percentage,
             COALESCE(ac.final_percentage, 50) AS final_percentage,`
      : `50 AS ca_percentage,
             50 AS final_percentage,`;

    const rows = await query<GradeRow[]>(
      `SELECT g.id,
              g.class_id,
              g.subject_id,
              g.test_mark,
              g.exam_mark,
              g.total,
              g.average,
              g.rank,
              g.semester,
              s.subject_name,
              s.subject_code,
              c.name    AS class_name,
              c.section,
              ${selectFragment}
              NULL AS _dummy
       FROM   grades    g
       JOIN   subjects  s ON g.subject_id = s.id
       JOIN   classes   c ON g.class_id   = c.id
       ${joinFragment}
       WHERE  g.student_id = ?
         AND  g.semester   = ?
         AND  g.total      > 0
       ORDER  BY s.subject_name`,
      [user.id, semester]
    );

    const gradeList = Array.isArray(rows) ? rows : [];

    // ── 5. Gate average + rank behind published status ───────────────────────
    const result = gradeList.map((g) => ({
      id:               g.id,
      test_mark:        Number(g.test_mark),
      exam_mark:        Number(g.exam_mark),
      total:            Number(g.total),
      average:          published ? Number(g.average) : null,
      rank:             published ? Number(g.rank)    : null,
      semester:         g.semester,
      subject_name:     g.subject_name,
      subject_code:     g.subject_code,
      class_name:       g.class_name,
      section:          g.section,
      // Assessment weights — used by the frontend for accurate column labels
      ca_percentage:    Number(g.ca_percentage    ?? 50),
      final_percentage: Number(g.final_percentage ?? 50),
    }));

    return NextResponse.json({
      published,
      published_at: publishedAt,
      grades:       result,
    });

  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[student/grades] error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
