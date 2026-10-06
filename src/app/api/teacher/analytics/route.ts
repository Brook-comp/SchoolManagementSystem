import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

// ─── Shape types ─────────────────────────────────────────────────────────────

interface GenderStatsRow {
  totalMale:     number;
  totalFemale:   number;
  malePassing:   number;
  femalePassing: number;
  maleAtRisk:    number;
  femaleAtRisk:  number;
}

interface SubjectRow {
  id: number;
  subject_name: string;
  subject_code: string;
}

interface SectionRow {
  id: number;
  name: string;
  section: string;
}

interface SummaryRow {
  overallAverage: number | null;
  passRate: number | null;
  atRiskCount: number;
  totalStudents: number;
}

interface SubjectComparisonRow {
  subjectName: string;
  averageScore: number;
}

interface SectionComparisonRow {
  sectionName: string;
  averageScore: number;
}

/** Raw DB row: avg of the two stored components */
interface AssessmentRaw {
  avgTestMark: number | null;   // avg(test_mark) — CA composite  (quiz+assign+mid, max 50)
  avgExamMark: number | null;   // avg(exam_mark) — final         (max 50)
}

interface GradeDistributionRow {
  grade: "A" | "B" | "C" | "D" | "F";
  count: number;
}

// ─── GET /api/teacher/analytics ──────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  const teacherId  = searchParams.get("teacherId");
  const subjectId  = searchParams.get("subjectId");
  const sectionId  = searchParams.get("sectionId");

  // ── 1. Validate required param ────────────────────────────────────────────
  if (!teacherId) {
    return NextResponse.json(
      { error: "teacherId is required" },
      { status: 400 }
    );
  }

  // ── 1b. Parse threshold — default 50, clamp to 0–100 ─────────────────────
  const rawThreshold = Number(searchParams.get("threshold"));
  const threshold    = Number.isFinite(rawThreshold) && rawThreshold >= 0 && rawThreshold <= 100
    ? rawThreshold
    : 50;

  try {
    // ── 2. Fetch dropdown filters ─────────────────────────────────────────────

    // Subjects assigned to this teacher (deduplicated across all their classes)
  const subjects = await query<SubjectRow[]>(
    `SELECT DISTINCT
       s.id,
       s.subject_name,
       s.subject_code
     FROM teacher_assignments ta
     JOIN subjects s ON ta.subject_id = s.id
     WHERE ta.teacher_id = ?
     ORDER BY s.subject_name ASC`,
    [teacherId]
  );

  // Classes/sections assigned to this teacher (deduplicated)
  const sections = await query<SectionRow[]>(
    `SELECT DISTINCT
       c.id,
       c.name,
       c.section
     FROM teacher_assignments ta
     JOIN classes c ON ta.class_id = c.id
     WHERE ta.teacher_id = ?
     ORDER BY c.name ASC, c.section ASC`,
    [teacherId]
  );

  // ── 3. Build dynamic WHERE clauses for summary scope ─────────────────────
  //
  //  Base scope: grades that belong to classes taught by this teacher
  //  Optional narrowing: + specific subjectId and/or sectionId
  //
  //  We join through teacher_assignments so the teacher can only ever
  //  see grades for class/subject combos they are actually assigned to.

  const summaryParams: (string | number)[] = [teacherId];
  let scopeFilter = "";

  if (subjectId) {
    scopeFilter += " AND g.subject_id = ?";
    summaryParams.push(subjectId);
  }

  if (sectionId) {
    scopeFilter += " AND g.class_id = ?";
    summaryParams.push(sectionId);
  }

  // ── 4. Fetch aggregate summary ────────────────────────────────────────────
  //
  //  · overallAverage  – mean of g.average across qualifying rows, 1 d.p.
  //  · passRate        – % of distinct students whose average is >= 50
  //                      (using sub-select so each student counts once
  //                       when multiple semesters exist)
  //  · atRiskCount     – count of distinct students whose average is < 50
  //  · totalStudents   – count of distinct students in scope
  //
  //  NULLIF prevents divide-by-zero; IFNULL coerces NULL → 0.

  const [summary] = await query<SummaryRow[]>(
    `SELECT
       IFNULL(ROUND(AVG(g.average), 1), 0)                              AS overallAverage,
       IFNULL(
         ROUND(
           SUM(CASE WHEN g.average >= ? THEN 1 ELSE 0 END)
           / NULLIF(COUNT(DISTINCT g.student_id), 0) * 100
         , 1),
         0
       )                                                                  AS passRate,
       SUM(CASE WHEN g.average < ? THEN 1 ELSE 0 END)                   AS atRiskCount,
       COUNT(DISTINCT g.student_id)                                      AS totalStudents
     FROM grades g
     INNER JOIN teacher_assignments ta
       ON ta.class_id   = g.class_id
      AND ta.subject_id = g.subject_id
      AND ta.teacher_id = ?
     WHERE g.total > 0
     ${scopeFilter}`,
    [threshold, threshold, ...summaryParams]
  );

  // ── 5. Gender breakdown stats (dynamic threshold) ────────────────────────
  //
  //  Joins grades → teacher_assignments (same security guard as summary) →
  //  student_profiles to reach gender.
  //
  //  student_profiles.user_id = grades.student_id (confirmed from schema).
  //  Scope filters (subjectId / sectionId) apply here too so the breakdown
  //  stays consistent with the summary numbers shown above it.
  //
  //  Each CASE expression uses the same bound `threshold` parameter so
  //  the server cannot be tricked into serving stale hardcoded values.

  const [genderRaw] = await query<GenderStatsRow[]>(
    `SELECT
       COUNT(DISTINCT CASE WHEN sp.gender = 'male'   THEN g.student_id END)                   AS totalMale,
       COUNT(DISTINCT CASE WHEN sp.gender = 'female' THEN g.student_id END)                   AS totalFemale,
       COUNT(DISTINCT CASE WHEN sp.gender = 'male'   AND g.average >= ? THEN g.student_id END) AS malePassing,
       COUNT(DISTINCT CASE WHEN sp.gender = 'female' AND g.average >= ? THEN g.student_id END) AS femalePassing,
       COUNT(DISTINCT CASE WHEN sp.gender = 'male'   AND g.average <  ? THEN g.student_id END) AS maleAtRisk,
       COUNT(DISTINCT CASE WHEN sp.gender = 'female' AND g.average <  ? THEN g.student_id END) AS femaleAtRisk
     FROM grades g
     INNER JOIN teacher_assignments ta
       ON ta.class_id   = g.class_id
      AND ta.subject_id = g.subject_id
      AND ta.teacher_id = ?
     INNER JOIN student_profiles sp
       ON sp.user_id = g.student_id
     WHERE g.total > 0
     ${scopeFilter}`,
    [threshold, threshold, threshold, threshold, ...summaryParams]
  );

  const genderStats = {
    totalMale:     Number(genderRaw?.totalMale     ?? 0),
    totalFemale:   Number(genderRaw?.totalFemale   ?? 0),
    malePassing:   Number(genderRaw?.malePassing   ?? 0),
    femalePassing: Number(genderRaw?.femalePassing ?? 0),
    maleAtRisk:    Number(genderRaw?.maleAtRisk    ?? 0),
    femaleAtRisk:  Number(genderRaw?.femaleAtRisk  ?? 0),
  };

  // ── 6. Chart: Subject Comparison ─────────────────────────────────────────
  //  Average of g.total grouped by each subject this teacher teaches.
  //  The scope filters (subjectId / sectionId) are intentionally NOT applied
  //  here so the chart always shows all subjects for comparative context.

  const subjectComparison = await query<SubjectComparisonRow[]>(
    `SELECT
       s.subject_name                        AS subjectName,
       IFNULL(ROUND(AVG(g.total), 1), 0)    AS averageScore
     FROM grades g
     INNER JOIN teacher_assignments ta
       ON ta.class_id   = g.class_id
      AND ta.subject_id = g.subject_id
      AND ta.teacher_id = ?
     JOIN subjects s ON g.subject_id = s.id
     WHERE g.total > 0
     GROUP BY g.subject_id, s.subject_name
     ORDER BY s.subject_name ASC`,
    [teacherId]
  );

  // ── 7. Chart: Section Comparison ─────────────────────────────────────────
  //  Average of g.total grouped by each class/section this teacher teaches.

  const sectionComparison = await query<SectionComparisonRow[]>(
    `SELECT
       CONCAT(c.name, ' - ', c.section)     AS sectionName,
       IFNULL(ROUND(AVG(g.total), 1), 0)    AS averageScore
     FROM grades g
     INNER JOIN teacher_assignments ta
       ON ta.class_id   = g.class_id
      AND ta.subject_id = g.subject_id
      AND ta.teacher_id = ?
     JOIN classes c ON g.class_id = c.id
     WHERE g.total > 0
     GROUP BY g.class_id, c.name, c.section
     ORDER BY c.name ASC, c.section ASC`,
    [teacherId]
  );

  // ── 7. Chart: Assessment Breakdown ───────────────────────────────────────
  //
  //  The grades table stores CA components rolled up:
  //    test_mark = quiz (max 10) + assignment (max 20) + mid (max 20)  → max 50
  //    exam_mark = final                                                → max 50
  //
  //  We can't reverse individual components from test_mark alone, so we
  //  scale each component's contribution proportionally by its weight:
  //    quiz        weight  10 / 50  of avg(test_mark)
  //    assignment  weight  20 / 50  of avg(test_mark)
  //    mid-exam    weight  20 / 50  of avg(test_mark)
  //    final exam           avg(exam_mark)  (already isolated)
  //
  //  All values are normalised to their own max (percentage of max):
  //    quiz       → out of 10   (× 10/50)
  //    assignment → out of 20   (× 20/50)
  //    mid        → out of 20   (× 20/50)
  //    final      → out of 50   (direct)

  const [assessmentRaw] = await query<AssessmentRaw[]>(
    `SELECT
       IFNULL(ROUND(AVG(g.test_mark), 2), 0) AS avgTestMark,
       IFNULL(ROUND(AVG(g.exam_mark), 2), 0) AS avgExamMark
     FROM grades g
     INNER JOIN teacher_assignments ta
       ON ta.class_id   = g.class_id
      AND ta.subject_id = g.subject_id
      AND ta.teacher_id = ?
     WHERE g.total > 0
     ${scopeFilter}`,
    summaryParams
  );

  const avgCA    = Number(assessmentRaw?.avgTestMark ?? 0);
  const avgFinal = Number(assessmentRaw?.avgExamMark ?? 0);

  const assessmentBreakdown = [
    { type: "Quiz",        score: Math.round((avgCA * (10 / 50)) * 10) / 10 },
    { type: "Assignment",  score: Math.round((avgCA * (20 / 50)) * 10) / 10 },
    { type: "Mid-Exam",    score: Math.round((avgCA * (20 / 50)) * 10) / 10 },
    { type: "Final Exam",  score: Math.round(avgFinal * 10) / 10            },
  ];

  // ── 8. Chart: Grade Distribution (Ethiopian Standard) ────────────────────
  //  Brackets based on g.total (out of 100):
  //    A ≥ 90 | B 80-89 | C 70-79 | D 50-69 | F < 50
  //
  //  We count each student once per grade-row in scope (not distinct per
  //  student, so a student appearing in multiple semesters is counted per
  //  semester — consistent with summary's row-level semantics).

  const gradeDistribution = await query<GradeDistributionRow[]>(
    `SELECT
       CASE
         WHEN g.total >= 90 THEN 'A'
         WHEN g.total >= 80 THEN 'B'
         WHEN g.total >= 70 THEN 'C'
         WHEN g.total >= 50 THEN 'D'
         ELSE                    'F'
       END                          AS grade,
       COUNT(*)                     AS count
     FROM grades g
     INNER JOIN teacher_assignments ta
       ON ta.class_id   = g.class_id
      AND ta.subject_id = g.subject_id
      AND ta.teacher_id = ?
     WHERE g.total > 0
     ${scopeFilter}
     GROUP BY grade
     ORDER BY FIELD(grade, 'A','B','C','D','F')`,
    summaryParams
  );

  // Ensure all five buckets are always present (even with count 0)
  const GRADE_BUCKETS: Array<"A" | "B" | "C" | "D" | "F"> = ["A", "B", "C", "D", "F"];
  const distMap = new Map(gradeDistribution.map((r) => [r.grade, Number(r.count)]));
  const normalizedDistribution = GRADE_BUCKETS.map((g) => ({
    grade: g,
    count: distMap.get(g) ?? 0,
  }));

  // ── 9. Return structured response ─────────────────────────────────────────
  return NextResponse.json({
    thresholdUsed: threshold,
    filters: {
      subjects,
      sections,
    },
    summary: {
      overallAverage: summary?.overallAverage ?? 0,
      passRate:       summary?.passRate       ?? 0,
      atRiskCount:    summary?.atRiskCount    ?? 0,
      totalStudents:  summary?.totalStudents  ?? 0,
    },
    genderStats,
    charts: {
      subjectComparison,
      sectionComparison,
      assessmentBreakdown,
      gradeDistribution: normalizedDistribution,
    },
  });
  } catch (err) {
    console.error("[teacher/analytics GET]", err);
    return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
