import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { loadGradingScales, resolveGrade } from "@/lib/gradingScale";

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
  avgQuizMark:       number | null;   // avg(quiz_mark)       — if column exists
  avgAssignmentMark: number | null;   // avg(assignment_mark) — if column exists
  avgMidMark:        number | null;   // avg(mid_mark)        — if column exists
  avgTestMark:       number | null;   // avg(test_mark) — CA composite fallback
  avgExamMark:       number | null;   // avg(exam_mark) — final (max 50)
}

interface GradeDistributionRow {
  grade: "A" | "B" | "C" | "D" | "F";
  count: number;
  male:  number;
  female: number;
}

// ─── GET /api/teacher/analytics ──────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  const teacherId  = searchParams.get("teacherId");
  const subjectId  = searchParams.get("subjectId");
  const sectionId  = searchParams.get("sectionId");
  // semester: "1" | "2" | "yearly" (default = "yearly" = all rows)
  const semesterParam = searchParams.get("semester") ?? "yearly";
  // homeroomMode=1: stats are scoped to students enrolled in the section (student_profiles.class_id)
  // rather than the broader teacher_assignments scope.
  const homeroomMode = searchParams.get("homeroomMode") === "1";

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

  // Semester filter — applied to every grade query
  if (semesterParam === "1" || semesterParam === "2") {
    scopeFilter += " AND g.semester = ?";
    summaryParams.push(semesterParam);
  }

  // ── 4. Fetch aggregate summary ────────────────────────────────────────────
  //
  //  In homeroom mode with a sectionId, scope stats to students ENROLLED in
  //  that class (student_profiles.class_id = sectionId) instead of relying
  //  on teacher_assignments — this ensures the homeroom teacher sees stats
  //  for ALL students in their section, not just those in their own subjects.
  //
  //  In standard mode, scope through teacher_assignments (existing behaviour).
  //
  //  · overallAverage  – mean of g.average across qualifying rows, 1 d.p.
  //  · passRate        – % of distinct students whose average is >= threshold
  //  · atRiskCount     – count of distinct students whose average is < threshold
  //  · totalStudents   – count of distinct students in scope
  //
  //  NULLIF prevents divide-by-zero; IFNULL coerces NULL → 0.

  let summary: SummaryRow;
  let genderStats: {
    totalMale: number; totalFemale: number;
    malePassing: number; femalePassing: number;
    maleAtRisk: number; femaleAtRisk: number;
  };

  if (homeroomMode && sectionId) {
    // ── Homeroom mode: join via student_profiles.class_id ─────────────────
    // Homeroom teacher can optionally filter by subject or view all subjects
    const homeroomSemFilter = (semesterParam === "1" || semesterParam === "2")
      ? " AND g.semester = ?"
      : "";
    const homeroomSubFilter = subjectId ? " AND g.subject_id = ?" : "";
    const homeroomParams: (string | number)[] = [threshold, threshold, sectionId];
    if (subjectId) homeroomParams.push(subjectId);
    if (semesterParam === "1" || semesterParam === "2") homeroomParams.push(semesterParam);

    const [summaryRow] = await query<SummaryRow[]>(
      `SELECT
         IFNULL(ROUND(AVG(g.average), 1), 0) AS overallAverage,
         IFNULL(
           ROUND(
             COUNT(DISTINCT CASE WHEN g.average >= ? THEN g.student_id END)
             / NULLIF(COUNT(DISTINCT g.student_id), 0) * 100
           , 1),
           0
         )                                   AS passRate,
         SUM(CASE WHEN g.average < ? THEN 1 ELSE 0 END) AS atRiskCount,
         COUNT(DISTINCT g.student_id)        AS totalStudents
       FROM grades g
       INNER JOIN student_profiles sp ON sp.user_id = g.student_id
       WHERE g.total > 0
         AND sp.class_id = ?
         ${homeroomSubFilter}
         ${homeroomSemFilter}`,
      homeroomParams
    );
    summary = summaryRow;

    const genderParams: (string | number)[] = [threshold, threshold, threshold, threshold, sectionId];
    if (subjectId) genderParams.push(subjectId);
    if (semesterParam === "1" || semesterParam === "2") genderParams.push(semesterParam);

    const [genderRaw] = await query<GenderStatsRow[]>(
      `SELECT
         COUNT(DISTINCT CASE WHEN sp.gender = 'male'   THEN g.student_id END)                    AS totalMale,
         COUNT(DISTINCT CASE WHEN sp.gender = 'female' THEN g.student_id END)                    AS totalFemale,
         COUNT(DISTINCT CASE WHEN sp.gender = 'male'   AND g.average >= ? THEN g.student_id END) AS malePassing,
         COUNT(DISTINCT CASE WHEN sp.gender = 'female' AND g.average >= ? THEN g.student_id END) AS femalePassing,
         COUNT(DISTINCT CASE WHEN sp.gender = 'male'   AND g.average <  ? THEN g.student_id END) AS maleAtRisk,
         COUNT(DISTINCT CASE WHEN sp.gender = 'female' AND g.average <  ? THEN g.student_id END) AS femaleAtRisk
       FROM grades g
       INNER JOIN student_profiles sp ON sp.user_id = g.student_id
       WHERE g.total > 0
         AND sp.class_id = ?
         ${homeroomSubFilter}
         ${homeroomSemFilter}`,
      genderParams
    );
    genderStats = {
      totalMale:     Number(genderRaw?.totalMale     ?? 0),
      totalFemale:   Number(genderRaw?.totalFemale   ?? 0),
      malePassing:   Number(genderRaw?.malePassing   ?? 0),
      femalePassing: Number(genderRaw?.femalePassing ?? 0),
      maleAtRisk:    Number(genderRaw?.maleAtRisk    ?? 0),
      femaleAtRisk:  Number(genderRaw?.femaleAtRisk  ?? 0),
    };
  } else {
    // ── Standard mode: scope through teacher_assignments ──────────────────
    const [summaryRow] = await query<SummaryRow[]>(
      `SELECT
         IFNULL(ROUND(AVG(g.average), 1), 0)                              AS overallAverage,
         IFNULL(
           ROUND(
             COUNT(DISTINCT CASE WHEN g.average >= ? THEN g.student_id END)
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
    summary = summaryRow;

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
    genderStats = {
      totalMale:     Number(genderRaw?.totalMale     ?? 0),
      totalFemale:   Number(genderRaw?.totalFemale   ?? 0),
      malePassing:   Number(genderRaw?.malePassing   ?? 0),
      femalePassing: Number(genderRaw?.femalePassing ?? 0),
      maleAtRisk:    Number(genderRaw?.maleAtRisk    ?? 0),
      femaleAtRisk:  Number(genderRaw?.femaleAtRisk  ?? 0),
    };
  }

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
  //  Read individual component columns (quiz_mark, assignment_mark, mid_mark)
  //  when they exist in the schema; otherwise fall back to proportional
  //  splitting of test_mark (CA composite, max 50).

  // Detect if the migrated columns exist
  interface ColRow { COLUMN_NAME: string }
  const colCheckRows = await query<ColRow[]>(
    `SELECT COLUMN_NAME
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = 'grades'
       AND COLUMN_NAME  IN ('quiz_mark', 'assignment_mark', 'mid_mark')`
  );
  const gradeCols = new Set(colCheckRows.map(r => r.COLUMN_NAME));
  const hasComponents = gradeCols.has("quiz_mark") && gradeCols.has("assignment_mark") && gradeCols.has("mid_mark");

  const [assessmentRaw] = await query<AssessmentRaw[]>(
    hasComponents
      ? `SELECT
           IFNULL(ROUND(AVG(CASE WHEN g.quiz_mark       > 0 THEN g.quiz_mark       END), 2), 0) AS avgQuizMark,
           IFNULL(ROUND(AVG(CASE WHEN g.assignment_mark > 0 THEN g.assignment_mark END), 2), 0) AS avgAssignmentMark,
           IFNULL(ROUND(AVG(CASE WHEN g.mid_mark        > 0 THEN g.mid_mark        END), 2), 0) AS avgMidMark,
           0                                                                                      AS avgTestMark,
           IFNULL(ROUND(AVG(CASE WHEN g.exam_mark       > 0 THEN g.exam_mark       END), 2), 0) AS avgExamMark
         FROM grades g
         INNER JOIN teacher_assignments ta
           ON ta.class_id   = g.class_id
          AND ta.subject_id = g.subject_id
          AND ta.teacher_id = ?
         WHERE g.total > 0
         ${scopeFilter}`
      : `SELECT
           0 AS avgQuizMark, 0 AS avgAssignmentMark, 0 AS avgMidMark,
           IFNULL(ROUND(AVG(CASE WHEN g.test_mark > 0 THEN g.test_mark END), 2), 0) AS avgTestMark,
           IFNULL(ROUND(AVG(CASE WHEN g.exam_mark > 0 THEN g.exam_mark END), 2), 0) AS avgExamMark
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

  const assessmentBreakdown = hasComponents
    ? [
        { type: "Quiz",       score: Math.round(Number(assessmentRaw?.avgQuizMark       ?? 0) * 10) / 10 },
        { type: "Assignment", score: Math.round(Number(assessmentRaw?.avgAssignmentMark ?? 0) * 10) / 10 },
        { type: "Mid-Exam",   score: Math.round(Number(assessmentRaw?.avgMidMark        ?? 0) * 10) / 10 },
        { type: "Final Exam", score: Math.round(avgFinal * 10) / 10 },
      ]
    : [
        { type: "Quiz",       score: Math.round((avgCA * (10 / 50)) * 10) / 10 },
        { type: "Assignment", score: Math.round((avgCA * (20 / 50)) * 10) / 10 },
        { type: "Mid-Exam",   score: Math.round((avgCA * (20 / 50)) * 10) / 10 },
        { type: "Final Exam", score: Math.round(avgFinal * 10) / 10            },
      ];

  // ── 8. Chart: Grade Distribution — one count per DISTINCT STUDENT ────────
  //
  //  In homeroom mode scope to enrolled students (student_profiles.class_id).
  //  In standard mode scope via teacher_assignments (existing behaviour).
  //
  //  The root cause of inflated totals: when a student has grades in multiple
  //  subjects (or both semesters when scope = "yearly"), the old query counted
  //  every grade row, so 5 students × 2 subjects = 10 counted instead of 5.
  //
  //  Fix: sub-select the average per student first (AVG across their rows in
  //  scope), then bucket that single representative score per student.
  //  This guarantees SUM(all buckets) == COUNT(DISTINCT student_id in scope).

  const gradingScales = await loadGradingScales();

  interface StudentAvgRow { student_id: number; student_avg: number; gender: string }
  let studentAvgRows: StudentAvgRow[];

  if (homeroomMode && sectionId) {
    // Homeroom mode: allow optional subject filtering
    const distSemFilter = (semesterParam === "1" || semesterParam === "2")
      ? " AND g.semester = ?"
      : "";
    const distSubFilter = subjectId ? " AND g.subject_id = ?" : "";
    const distParams: (string | number)[] = [sectionId];
    if (subjectId) distParams.push(subjectId);
    if (semesterParam === "1" || semesterParam === "2") distParams.push(semesterParam);

    studentAvgRows = await query<StudentAvgRow[]>(
      `SELECT
         g.student_id,
         ROUND(AVG(g.average), 2) AS student_avg,
         COALESCE(MAX(sp.gender), 'male') AS gender
       FROM grades g
       INNER JOIN student_profiles sp ON sp.user_id = g.student_id
       WHERE g.total > 0
         AND g.average > 0
         AND sp.class_id = ?
         ${distSubFilter}
         ${distSemFilter}
       GROUP BY g.student_id`,
      distParams
    );
  } else {
    studentAvgRows = await query<StudentAvgRow[]>(
      `SELECT
         g.student_id,
         ROUND(AVG(g.average), 2) AS student_avg,
         COALESCE(MAX(sp.gender), 'male') AS gender
       FROM grades g
       INNER JOIN teacher_assignments ta
         ON ta.class_id   = g.class_id
        AND ta.subject_id = g.subject_id
        AND ta.teacher_id = ?
       LEFT JOIN student_profiles sp ON sp.user_id = g.student_id
       WHERE g.total > 0
         AND g.average > 0
       ${scopeFilter}
       GROUP BY g.student_id`,
      summaryParams
    );
  }

  // Bucket each student's average using the live grading scale
  type GradeBucket = "A" | "B" | "C" | "D" | "F";
  const bucketMap: Record<GradeBucket, { count: number; male: number; female: number }> = {
    A: { count: 0, male: 0, female: 0 },
    B: { count: 0, male: 0, female: 0 },
    C: { count: 0, male: 0, female: 0 },
    D: { count: 0, male: 0, female: 0 },
    F: { count: 0, male: 0, female: 0 },
  };
  for (const row of studentAvgRows) {
    const { letter } = resolveGrade(Number(row.student_avg), gradingScales);
    const bucket = letter.charAt(0).toUpperCase() as GradeBucket;
    if (bucket in bucketMap) {
      bucketMap[bucket].count++;
      if (row.gender === "female") bucketMap[bucket].female++;
      else bucketMap[bucket].male++;
    }
  }

  const GRADE_BUCKETS: Array<GradeBucket> = ["A", "B", "C", "D", "F"];
  const normalizedDistribution = GRADE_BUCKETS.map((g) => ({
    grade:  g,
    count:  bucketMap[g].count,
    male:   bucketMap[g].male,
    female: bucketMap[g].female,
  }));

  // ── 9. Return structured response ─────────────────────────────────────────
  return NextResponse.json({
    thresholdUsed: threshold,
    semesterUsed:  semesterParam,
    filters: {
      subjects,
      sections,
    },
    summary: {
      overallAverage: summary?.overallAverage ?? 0,
      passRate:       Math.min(100, Math.max(0, Number(summary?.passRate ?? 0))),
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
