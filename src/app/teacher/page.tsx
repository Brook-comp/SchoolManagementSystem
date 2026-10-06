import { getAuthUser } from "@/lib/auth";
import { query }       from "@/lib/db";
import TeacherDashboardClient from "@/components/TeacherDashboardClient";

export const dynamic = "force-dynamic";

interface AssignmentRow {
  class_id: number; subject_id: number;
  class_name: string; section: string;
  subject_name: string; student_count: number;
}

export default async function TeacherDashboard() {
  const user = getAuthUser();
  if (!user) return null;

  // ── SSR data for the initial "All Classes" aggregate view ─────────────────
  // ALL grade queries include `AND total > 0` to exclude blank placeholder
  // rows (seeded draft rows / Phase-2 DRAFT rows with 0 marks).  A row with
  // total = 0 means "not yet graded" and must never appear in averages,
  // distributions, or at-risk counts.

  const [
    assignmentCountRows,
    materialsCountRows,
    assignments,
    totalStudentsRows,
    pendingGradesRows,
    classAvgRows,
    gradeDistRows,
    testAvgRows,
    examAvgRows,
    recentGradeRows,
    atRiskRows,
  ] = await (async () => {
    try {
      return await Promise.all([

        // Counts for header stats (independent of grades)
        query<{ count: number }[]>(
          "SELECT COUNT(*) AS count FROM teacher_assignments WHERE teacher_id = ?",
          [user.id]
        ),
        query<{ count: number }[]>(
          "SELECT COUNT(*) AS count FROM materials WHERE teacher_id = ?",
          [user.id]
        ),

        // Assigned classes + subjects
        query<AssignmentRow[]>(`
          SELECT
            c.id           AS class_id,
            s.id           AS subject_id,
            c.name         AS class_name,
            c.section,
            s.subject_name,
            (SELECT COUNT(*) FROM student_profiles sp WHERE sp.class_id = c.id) AS student_count,
            CAST(REGEXP_REPLACE(c.name, '[^0-9]', '') AS UNSIGNED) AS grade_num
          FROM   teacher_assignments ta
          JOIN   classes  c ON ta.class_id   = c.id
          JOIN   subjects s ON ta.subject_id = s.id
          WHERE  ta.teacher_id = ?
          ORDER  BY grade_num, c.section, s.subject_name
        `, [user.id]),

        // Enrolled students — independent of grade data
        query<{ total: number }[]>(`
          SELECT COUNT(DISTINCT sp.user_id) AS total
          FROM   student_profiles sp
          WHERE  sp.class_id IN (
            SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
          )
        `, [user.id]),

        // Pending grading — subjects where NO student has a real mark yet.
        // NOT EXISTS on total > 0 correctly ignores blank seed / draft rows.
        query<{ count: number }[]>(`
          SELECT COUNT(*) AS count
          FROM   teacher_assignments ta
          WHERE  ta.teacher_id = ?
            AND  EXISTS (
              SELECT 1 FROM student_profiles sp WHERE sp.class_id = ta.class_id
            )
            AND  NOT EXISTS (
              SELECT 1 FROM grades g
              WHERE  g.class_id   = ta.class_id
                AND  g.subject_id = ta.subject_id
                AND  g.total      > 0
            )
        `, [user.id]),

        // Class average — only graded rows
        query<{ avg: number }[]>(`
          SELECT ROUND(AVG(g.average), 1) AS avg
          FROM   grades g
          WHERE  g.class_id IN (
            SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
          )
            AND  g.total > 0
        `, [user.id]),

        // Grade distribution — only graded rows
        query<{ bucket: string; cnt: number }[]>(`
          SELECT
            CASE
              WHEN average >= 80 THEN 'A'
              WHEN average >= 70 THEN 'B'
              WHEN average >= 60 THEN 'C'
              WHEN average >= 50 THEN 'D'
              ELSE 'F'
            END AS bucket,
            COUNT(*) AS cnt
          FROM   grades g
          WHERE  g.class_id IN (
            SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
          )
            AND  g.total > 0
          GROUP  BY bucket
        `, [user.id]),

        // Test/CA average — only graded rows
        query<{ val: number }[]>(`
          SELECT ROUND(AVG(test_mark), 1) AS val
          FROM   grades
          WHERE  class_id IN (
            SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
          )
            AND  total > 0
        `, [user.id]),

        // Exam average — only graded rows
        query<{ val: number }[]>(`
          SELECT ROUND(AVG(exam_mark), 1) AS val
          FROM   grades
          WHERE  class_id IN (
            SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
          )
            AND  total > 0
        `, [user.id]),

        // Recent grades — only rows with real marks, ordered newest first
        query<{ student_name: string; subject_name: string; average: number; class_name: string }[]>(`
          SELECT u.name AS student_name, s.subject_name, g.average, c.name AS class_name
          FROM   grades g
          JOIN   users    u ON g.student_id = u.id
          JOIN   subjects s ON g.subject_id = s.id
          JOIN   classes  c ON g.class_id   = c.id
          WHERE  g.class_id IN (
            SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
          )
            AND  g.total > 0
          ORDER  BY g.id DESC
          LIMIT  6
        `, [user.id]),

        // At-risk — distinct students with average < 50 on graded rows only
        query<{ cnt: number }[]>(`
          SELECT COUNT(DISTINCT student_id) AS cnt
          FROM   grades g
          WHERE  g.class_id IN (
            SELECT class_id FROM teacher_assignments WHERE teacher_id = ?
          )
            AND  g.total   > 0
            AND  g.average < 50
        `, [user.id]),
      ]);
    } catch (err) {
      console.error("[teacher/page] DB error — rendering with empty data:", (err as Error).message);
      const zero = [{ count: 0 }];
      return [
        zero, zero, [], [{ total: 0 }], zero,
        [{ avg: 0 }], [], [{ val: 0 }], [{ val: 0 }], [],
        [{ cnt: 0 }],
      ];
    }
  })();

  const distMap: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  (gradeDistRows as { bucket: string; cnt: number }[])
    .forEach(r => { distMap[r.bucket] = Number(r.cnt); });

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" :
    hour < 17 ? "Good afternoon" :
    "Good evening";

  // atRiskCount is a dedicated distinct-student query, NOT distMap["F"].
  // distMap["F"] counts grade rows (one per student-subject pair); a student
  // with three failing subjects would be counted three times.
  const atRiskCount = Number((atRiskRows as { cnt: number }[])[0]?.cnt ?? 0);

  return (
    <TeacherDashboardClient
      userName        = {user.name}
      assignmentCount = {(assignmentCountRows as { count: number }[])[0]?.count ?? 0}
      materialsCount  = {(materialsCountRows  as { count: number }[])[0]?.count ?? 0}
      assignments     = {assignments as AssignmentRow[]}
      greeting        = {greeting}
      initialStats    = {{
        classAvg:      Number((classAvgRows as { avg: number }[])[0]?.avg  ?? 0) || 0,
        testAvg:       Number((testAvgRows  as { val: number }[])[0]?.val  ?? 0) || 0,
        examAvg:       Number((examAvgRows  as { val: number }[])[0]?.val  ?? 0) || 0,
        totalStudents: Number((totalStudentsRows as { total: number }[])[0]?.total ?? 0),
        pendingGrades: Number((pendingGradesRows as { count: number }[])[0]?.count ?? 0),
        distMap,
        atRiskCount,
        recentGrades:  recentGradeRows as { student_name: string; subject_name: string; average: number; class_name: string }[],
      }}
    />
  );
}
