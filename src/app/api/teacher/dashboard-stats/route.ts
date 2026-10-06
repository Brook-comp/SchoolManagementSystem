import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

// ─── GET /api/teacher/dashboard-stats?class_id=<id|all> ──────────────────────
// Returns analytics stats filtered by a specific class_id, or all classes.
//
// IMPORTANT: All grade aggregation queries add `AND total > 0` so that blank
// placeholder rows inserted by the seed script (or Phase 2 DRAFT rows with
// 0 marks) are not counted as real grades.  A row with total = 0 means
// "not yet graded" — it must never appear in averages, distributions, or the
// at-risk count.

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const classIdParam = req.nextUrl.searchParams.get("class_id");
  const isAll    = !classIdParam || classIdParam === "all";

  const emptyResponse = {
    classAvg: 0, testAvg: 0, examAvg: 0,
    totalStudents: 0, pendingGrades: 0,
    distMap: { A: 0, B: 0, C: 0, D: 0, F: 0 },
    atRiskCount: 0,
    recentGrades: [],
  };

  try {
    const classIds = isAll
      ? (await query<{ class_id: number }[]>(
          "SELECT DISTINCT class_id FROM teacher_assignments WHERE teacher_id = ?",
          [user.id]
        )).map(r => r.class_id)
      : [parseInt(classIdParam!, 10)];

    if (classIds.length === 0) {
      return NextResponse.json(emptyResponse);
    }

    const ph = classIds.map(() => "?").join(",");

  const [
    classAvgRows, testAvgRows, examAvgRows,
    totalStudentsRows, pendingGradesRows,
    gradeDistRows, atRiskRows, recentGradesRows,
  ] = await Promise.all([

    // ── Class average — only graded rows (total > 0) ────────────────────────
    query<{ avg: number }[]>(
      `SELECT ROUND(AVG(g.average), 1) AS avg
       FROM   grades g
       WHERE  g.class_id IN (${ph})
         AND  g.total > 0`,
      classIds
    ),

    // ── Test (CA) average — only graded rows ────────────────────────────────
    query<{ val: number }[]>(
      `SELECT ROUND(AVG(test_mark), 1) AS val
       FROM   grades
       WHERE  class_id IN (${ph})
         AND  total > 0`,
      classIds
    ),

    // ── Exam average — only graded rows ─────────────────────────────────────
    query<{ val: number }[]>(
      `SELECT ROUND(AVG(exam_mark), 1) AS val
       FROM   grades
       WHERE  class_id IN (${ph})
         AND  total > 0`,
      classIds
    ),

    // ── Enrolled students — independent of grades ────────────────────────────
    query<{ total: number }[]>(
      `SELECT COUNT(DISTINCT sp.user_id) AS total
       FROM   student_profiles sp
       WHERE  sp.class_id IN (${ph})`,
      classIds
    ),

    // ── Pending grading ──────────────────────────────────────────────────────
    // A subject is "pending" when NO student in that class+subject combo has a
    // non-zero total yet.  Blank seed rows (total = 0) do NOT count as graded.
    isAll
      ? query<{ count: number }[]>(
          `SELECT COUNT(*) AS count
           FROM   teacher_assignments ta
           WHERE  ta.teacher_id = ?
             AND  EXISTS (
               SELECT 1 FROM student_profiles sp
               WHERE  sp.class_id = ta.class_id)
             AND  NOT EXISTS (
               SELECT 1 FROM grades g
               WHERE  g.class_id   = ta.class_id
                 AND  g.subject_id = ta.subject_id
                 AND  g.total      > 0)`,
          [user.id]
        )
      : query<{ count: number }[]>(
          `SELECT COUNT(*) AS count
           FROM   teacher_assignments ta
           WHERE  ta.teacher_id = ?
             AND  ta.class_id IN (${ph})
             AND  EXISTS (
               SELECT 1 FROM student_profiles sp
               WHERE  sp.class_id = ta.class_id)
             AND  NOT EXISTS (
               SELECT 1 FROM grades g
               WHERE  g.class_id   = ta.class_id
                 AND  g.subject_id = ta.subject_id
                 AND  g.total      > 0)`,
          [user.id, ...classIds]
        ),

    // ── Grade distribution — only graded rows (total > 0) ───────────────────
    // Excluding total = 0 is critical: without it, every ungraded placeholder
    // falls into the 'F' bucket producing misleading "X students at risk".
    query<{ bucket: string; cnt: number }[]>(
      `SELECT
         CASE
           WHEN average >= 80 THEN 'A'
           WHEN average >= 70 THEN 'B'
           WHEN average >= 60 THEN 'C'
           WHEN average >= 50 THEN 'D'
           ELSE 'F'
         END AS bucket,
         COUNT(*) AS cnt
       FROM   grades g
       WHERE  g.class_id IN (${ph})
         AND  g.total > 0
       GROUP  BY bucket`,
      classIds
    ),

    // ── At-risk students — distinct students with average < 50, total > 0 ───
    // Counted per student (DISTINCT), not per grade row, so a student with
    // multiple failing subjects is counted once, not multiple times.
    query<{ cnt: number }[]>(
      `SELECT COUNT(DISTINCT student_id) AS cnt
       FROM   grades g
       WHERE  g.class_id IN (${ph})
         AND  g.total   > 0
         AND  g.average < 50`,
      classIds
    ),

    // ── Recent grades — only rows with real marks ────────────────────────────
    query<{ student_name: string; subject_name: string; average: number; class_name: string }[]>(
      `SELECT u.name AS student_name, s.subject_name, g.average, c.name AS class_name
       FROM   grades g
       JOIN   users    u ON g.student_id = u.id
       JOIN   subjects s ON g.subject_id = s.id
       JOIN   classes  c ON g.class_id   = c.id
       WHERE  g.class_id IN (${ph})
         AND  g.total > 0
       ORDER  BY g.id DESC
       LIMIT  6`,
      classIds
    ),
  ]);

  const distMap: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  for (const r of gradeDistRows) distMap[r.bucket] = Number(r.cnt);

  const atRiskCount = Number(atRiskRows[0]?.cnt ?? 0);

  return NextResponse.json({
    classAvg:      Number(classAvgRows[0]?.avg  ?? 0) || 0,
    testAvg:       Number(testAvgRows[0]?.val   ?? 0) || 0,
    examAvg:       Number(examAvgRows[0]?.val   ?? 0) || 0,
    totalStudents: Number(totalStudentsRows[0]?.total ?? 0),
    pendingGrades: Number(pendingGradesRows[0]?.count ?? 0),
    distMap,
    atRiskCount,
    recentGrades:  recentGradesRows,
  });
  } catch (err) {
    console.error("[teacher/dashboard-stats GET]", err);
    return NextResponse.json(emptyResponse);
  }
}
