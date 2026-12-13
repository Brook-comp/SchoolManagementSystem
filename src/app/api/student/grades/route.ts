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

  // ── Yearly / Cumulative path ───────────────────────────────────────────────
  if (semester === "yearly") {
    try {
      const enrollRows = await query<EnrollmentRow[]>(
        "SELECT class_id FROM student_profiles WHERE user_id = ? LIMIT 1",
        [user.id]
      );
      const classId = enrollRows[0]?.class_id ?? null;
      if (!classId) return NextResponse.json({ published: false, published_at: null, grades: [], yearly: null });

      // Check if both semesters are published in grades rows
      const sem1Pub = await query<{ cnt: number }[]>(
        `SELECT COUNT(*) AS cnt FROM grades WHERE student_id=? AND class_id=? AND semester='1' AND COALESCE(status,'draft')='published'`,
        [user.id, classId]
      );
      const sem2Pub = await query<{ cnt: number }[]>(
        `SELECT COUNT(*) AS cnt FROM grades WHERE student_id=? AND class_id=? AND semester='2' AND COALESCE(status,'draft')='published'`,
        [user.id, classId]
      );
      const bothPublished = Number(sem1Pub[0]?.cnt ?? 0) > 0 && Number(sem2Pub[0]?.cnt ?? 0) > 0;

      if (!bothPublished) {
        return NextResponse.json({ published: false, published_at: null, grades: [], yearly: null });
      }

      // Fetch per-subject data for both semesters
      interface SubjectGradeRow { subject_id: number; subject_name: string; subject_code: string; semester: string; total: number; average: number; rank: number }
      const subjectRows = await query<SubjectGradeRow[]>(
        `SELECT g.subject_id, s.subject_name, s.subject_code, g.semester,
                COALESCE(g.total,0) AS total, COALESCE(g.average,0) AS average, COALESCE(g.rank,0) AS rank
         FROM grades g JOIN subjects s ON s.id=g.subject_id
         WHERE g.student_id=? AND g.class_id=? AND g.semester IN ('1','2') AND g.total>0
         ORDER BY s.subject_name, g.semester`,
        [user.id, classId]
      );

      // Build per-subject yearly map
      const subjMap = new Map<number, { subject_name: string; subject_code: string; sem1_total: number | null; sem2_total: number | null }>();
      for (const r of subjectRows) {
        const existing = subjMap.get(r.subject_id) ?? { subject_name: r.subject_name, subject_code: r.subject_code, sem1_total: null, sem2_total: null };
        if (r.semester === "1") existing.sem1_total = Number(r.total);
        else existing.sem2_total = Number(r.total);
        subjMap.set(r.subject_id, existing);
      }

      // Fetch yearly summary from student_summaries
      const academicYear = (() => { const now = new Date(); const m = now.getMonth()+1; const y = now.getFullYear(); return m>=9 ? `${y}-${y+1}` : `${y-1}-${y}`; })();
      interface SumRow { sem1_avg: number|null; sem1_rank: number|null; sem2_avg: number|null; sem2_rank: number|null; yearly_avg: number|null; yearly_rank: number|null }
      const sumRows = await query<SumRow[]>(
        `SELECT sem1_avg, sem1_rank, sem2_avg, sem2_rank, yearly_avg, yearly_rank
         FROM student_summaries WHERE student_id=? AND class_id=? AND academic_year=? LIMIT 1`,
        [user.id, classId, academicYear]
      );
      const sum = sumRows[0] ?? null;

      const totalStudents = await query<{ cnt: number }[]>(
        "SELECT COUNT(*) AS cnt FROM student_profiles WHERE class_id=?", [classId]
      );
      const total = Number(totalStudents[0]?.cnt ?? 0);

      const classPublishedAt = await query<{ published_at: string | null }[]>(
        "SELECT published_at FROM classes WHERE id=? LIMIT 1", [classId]
      );

      return NextResponse.json({
        published:    true,
        published_at: classPublishedAt[0]?.published_at ?? null,
        grades:       [],
        yearly: {
          subjects: Array.from(subjMap.entries()).map(([subject_id, v]) => ({
            subject_id,
            subject_name: v.subject_name,
            subject_code: v.subject_code,
            sem1_total:   v.sem1_total,
            sem2_total:   v.sem2_total,
            annual_avg:   (v.sem1_total !== null && v.sem2_total !== null)
              ? Math.round(((v.sem1_total + v.sem2_total) / 2) * 100) / 100
              : v.sem1_total ?? v.sem2_total,
          })),
          summary: sum ? {
            sem1_avg:    Number(sum.sem1_avg   ?? 0),
            sem1_rank:   sum.sem1_rank   ? Number(sum.sem1_rank)   : null,
            sem2_avg:    Number(sum.sem2_avg   ?? 0),
            sem2_rank:   sum.sem2_rank   ? Number(sum.sem2_rank)   : null,
            yearly_avg:  Number(sum.yearly_avg  ?? 0),
            yearly_rank: sum.yearly_rank ? Number(sum.yearly_rank) : null,
            total_students: total,
          } : null,
        },
      });
    } catch (err) {
      console.error("[student/grades yearly]", err);
      return NextResponse.json({ published: false, published_at: null, grades: [], yearly: null });
    }
  }

  try {
    // ── 1. Resolve the student's enrolled class ──────────────────────────────
    const enrollRows = await query<EnrollmentRow[]>(
      "SELECT class_id FROM student_profiles WHERE user_id = ? LIMIT 1",
      [user.id]
    );
    const classId = enrollRows[0]?.class_id ?? null;

    // ── 2. Check which optional columns exist (migration guard) ──────────────
    // published_at still read from classes for display in the student UI
    let classPublishedAt: string | null = null;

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

      if (hasCols.has("published_at")) {
        const statusRows = await query<ClassStatusRow[]>(
          `SELECT published_at FROM classes WHERE id = ? LIMIT 1`,
          [classId]
        );
        classPublishedAt = statusRows[0]?.published_at ?? null;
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
              COALESCE(g.status, 'draft') AS status,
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

    // ── 5. Gate average + rank behind per-semester published status ──────────
    // Use `some` not `every`: the semester is published if at least one grade row
    // for this semester has status='published'. This handles cases where new subjects
    // were added after publishing — they show as unpublished individually but the
    // semester itself was already published.
    type GradeWithStatus = GradeRow & { status: string };
    const published   = gradeList.length > 0 &&
      (gradeList as GradeWithStatus[]).some(g => g.status === "published");
    const publishedAt = published ? classPublishedAt : null;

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
