/**
 * GET /api/teacher/homeroom/report-card/[studentId]?academic_year=2024-2025
 * ─────────────────────────────────────────────────────────────────────────────
 * Phase 6 — Report Card Data API
 *
 * Returns a single student's complete report card payload:
 *   • Student profile  (name, roll_number, gender)
 *   • Class details    (name, section)
 *   • Homeroom teacher name (from JWT)
 *   • Per-subject marks: CA total / Final Exam / Subject Total — both semesters
 *   • 3-tier summary from student_semester_summaries
 *     (sem1_total, sem1_avg, sem1_rank, sem2_*, yearly_*)
 *   • Academic year
 *
 * Guards
 * ──────
 *   403  Not a teacher, or not the homeroom teacher for this student's class
 *   404  Student not found or not in the homeroom class
 *
 * Response: ReportCardPayload (exported below)
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

// ─── Exported types ────────────────────────────────────────────────────────────

export interface ReportCardSubject {
  subject_id:    number;
  subject_name:  string;
  subject_code:  string;
  sem1_ca:       number | null;
  sem1_final:    number | null;
  sem1_total:    number | null;
  sem2_ca:       number | null;
  sem2_final:    number | null;
  sem2_total:    number | null;
  /** Average of sem1_total and sem2_total when both exist */
  yearly_avg:    number | null;
}

export interface ReportCardSummary {
  sem1_total:         number | null;
  sem1_avg:           number | null;
  sem1_rank:          number | null;
  sem1_subject_count: number;
  sem2_total:         number | null;
  sem2_avg:           number | null;
  sem2_rank:          number | null;
  sem2_subject_count: number;
  yearly_avg:         number | null;
  yearly_rank:        number | null;
  total_students:     number;
}

export interface ReportCardPayload {
  student_id:       number;
  student_name:     string;
  first_name:       string;
  middle_name:      string | null;
  last_name:        string;
  roll_number:      number | null;
  gender:           string;
  class_name:       string;
  class_section:    string;
  academic_year:    string;
  homeroom_teacher: string;
  subjects:         ReportCardSubject[];
  summary:          ReportCardSummary;
}

// ─── Internal DB row types ─────────────────────────────────────────────────────

interface StudentProfileRow {
  user_id:     number;
  name:        string;
  first_name:  string;
  middle_name: string | null;
  last_name:   string;
  gender:      string;
  roll_number: number | null;
  class_id:    number;
  class_name:  string;
  class_section: string;
}

interface HomeroomRow  { homeroom_class_id: number | null }

interface SubjectRow {
  subject_id:   number;
  subject_name: string;
  subject_code: string;
}

interface GradeRow {
  subject_id: number;
  semester:   string;
  test_mark:  number;
  exam_mark:  number;
  total:      number;
}

interface SummaryRow {
  sem1_total:          number | null;
  sem1_avg:            number | null;
  sem1_rank:           number | null;
  sem1_subject_count:  number;
  sem2_total:          number | null;
  sem2_avg:            number | null;
  sem2_rank:           number | null;
  sem2_subject_count:  number;
  yearly_avg:          number | null;
  yearly_rank:         number | null;
}

interface ClassCountRow { total: number }

// ─── Handler ───────────────────────────────────────────────────────────────────

export async function GET(
  req:     NextRequest,
  { params }: { params: { studentId: string } }
) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const studentId   = Number(params.studentId);
  const academicYear = req.nextUrl.searchParams.get("academic_year") ?? currentAcademicYear();

  if (!studentId || isNaN(studentId)) {
    return NextResponse.json({ error: "Invalid studentId" }, { status: 400 });
  }

  // ── 1. Verify teacher is the homeroom teacher ──────────────────────────────
  const profileRows = await query<HomeroomRow[]>(
    "SELECT homeroom_class_id FROM teacher_profiles WHERE user_id = ? LIMIT 1",
    [user.id]
  );
  const homeroomClassId = profileRows[0]?.homeroom_class_id ?? null;
  if (!homeroomClassId) {
    return NextResponse.json(
      { error: "You are not assigned as a homeroom teacher." },
      { status: 403 }
    );
  }

  // ── 2. Load student profile — must belong to the homeroom class ────────────
  const studentRows = await query<StudentProfileRow[]>(`
    SELECT
      sp.user_id,
      u.name,
      sp.first_name,
      sp.middle_name,
      sp.last_name,
      sp.gender,
      sp.roll_number,
      sp.class_id,
      c.name    AS class_name,
      c.section AS class_section
    FROM   student_profiles sp
    JOIN   users   u ON u.id   = sp.user_id
    JOIN   classes c ON c.id   = sp.class_id
    WHERE  sp.user_id  = ?
      AND  sp.class_id = ?
    LIMIT  1
  `, [studentId, homeroomClassId]);

  if (!studentRows.length) {
    return NextResponse.json(
      { error: "Student not found in your homeroom class." },
      { status: 404 }
    );
  }
  const student = studentRows[0];

  // ── 3. Subjects assigned to this class ────────────────────────────────────
  const subjectRows = await query<SubjectRow[]>(`
    SELECT DISTINCT s.id AS subject_id, s.subject_name, s.subject_code
    FROM   teacher_assignments ta
    JOIN   subjects s ON s.id = ta.subject_id
    WHERE  ta.class_id = ?
    ORDER  BY s.subject_name ASC
  `, [homeroomClassId]);

  // ── 4. Submitted grade rows for this student ───────────────────────────────
  //       Only submitted/published rows; ignores drafts (score integrity).
  const gradeRows = await query<GradeRow[]>(`
    SELECT
      subject_id,
      semester,
      COALESCE(test_mark, 0) AS test_mark,
      COALESCE(exam_mark, 0) AS exam_mark,
      COALESCE(total,     0) AS total
    FROM   grades
    WHERE  student_id = ?
      AND  class_id   = ?
      AND  COALESCE(status, 'draft') IN ('submitted', 'published')
      AND  total > 0
  `, [studentId, homeroomClassId]);

  // Build lookup: subjectId_semester → GradeRow
  const gradeMap = new Map<string, GradeRow>();
  for (const g of gradeRows) {
    gradeMap.set(`${g.subject_id}_${g.semester}`, g);
  }

  // ── 5. Assemble per-subject rows ───────────────────────────────────────────
  const subjects: ReportCardSubject[] = subjectRows.map(s => {
    const g1 = gradeMap.get(`${s.subject_id}_1`);
    const g2 = gradeMap.get(`${s.subject_id}_2`);

    const sem1_ca    = g1 ? round2(Number(g1.test_mark)) : null;
    const sem1_final = g1 ? round2(Number(g1.exam_mark)) : null;
    const sem1_total = g1 ? round2(Number(g1.total))     : null;
    const sem2_ca    = g2 ? round2(Number(g2.test_mark)) : null;
    const sem2_final = g2 ? round2(Number(g2.exam_mark)) : null;
    const sem2_total = g2 ? round2(Number(g2.total))     : null;

    const yearly_avg =
      sem1_total !== null && sem2_total !== null
        ? round2((sem1_total + sem2_total) / 2)
        : sem1_total ?? sem2_total;

    return {
      subject_id:   s.subject_id,
      subject_name: s.subject_name,
      subject_code: s.subject_code,
      sem1_ca, sem1_final, sem1_total,
      sem2_ca, sem2_final, sem2_total,
      yearly_avg,
    };
  });

  // ── 6. 3-tier summary from student_semester_summaries ─────────────────────
  const summaryRows = await query<SummaryRow[]>(`
    SELECT
      sem1_total, sem1_avg, sem1_rank, COALESCE(sem1_subject_count, 0) AS sem1_subject_count,
      sem2_total, sem2_avg, sem2_rank, COALESCE(sem2_subject_count, 0) AS sem2_subject_count,
      yearly_avg, yearly_rank
    FROM   student_semester_summaries
    WHERE  student_id    = ?
      AND  class_id      = ?
      AND  academic_year = ?
    LIMIT  1
  `, [studentId, homeroomClassId, academicYear]);

  const raw = summaryRows[0] ?? null;

  // Total students in class for rank context
  const countRows = await query<ClassCountRow[]>(
    "SELECT COUNT(*) AS total FROM student_profiles WHERE class_id = ?",
    [homeroomClassId]
  );
  const totalStudents = Number(countRows[0]?.total ?? 0);

  const summary: ReportCardSummary = {
    sem1_total:         raw ? toNum(raw.sem1_total)         : null,
    sem1_avg:           raw ? toNum(raw.sem1_avg)           : null,
    sem1_rank:          raw ? toNum(raw.sem1_rank)          : null,
    sem1_subject_count: raw ? Number(raw.sem1_subject_count): 0,
    sem2_total:         raw ? toNum(raw.sem2_total)         : null,
    sem2_avg:           raw ? toNum(raw.sem2_avg)           : null,
    sem2_rank:          raw ? toNum(raw.sem2_rank)          : null,
    sem2_subject_count: raw ? Number(raw.sem2_subject_count): 0,
    yearly_avg:         raw ? toNum(raw.yearly_avg)         : null,
    yearly_rank:        raw ? toNum(raw.yearly_rank)        : null,
    total_students:     totalStudents,
  };

  const payload: ReportCardPayload = {
    student_id:       student.user_id,
    student_name:     student.name,
    first_name:       student.first_name,
    middle_name:      student.middle_name,
    last_name:        student.last_name,
    roll_number:      student.roll_number,
    gender:           student.gender,
    class_name:       student.class_name,
    class_section:    student.class_section,
    academic_year:    academicYear,
    homeroom_teacher: user.name,
    subjects,
    summary,
  };

  return NextResponse.json(payload);
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toNum(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return isNaN(n) ? null : round2(n);
}

function currentAcademicYear(): string {
  const now   = new Date();
  const month = now.getMonth() + 1;
  const year  = now.getFullYear();
  return month >= 9 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}
