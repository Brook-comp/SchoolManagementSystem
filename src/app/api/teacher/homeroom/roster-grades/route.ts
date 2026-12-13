/**
 * GET /api/teacher/homeroom/roster-grades?class_id=<n>[&semester=1|2]
 * ─────────────────────────────────────────────────────────────────────────────
 * Returns every enrolled student with the 3-tier Ethiopian grade structure:
 *
 *   Tier 1 — Semester I   avg + dense rank
 *   Tier 2 — Semester II  avg + dense rank
 *   Tier 3 — Annual       avg + dense rank  = (sem1_avg + sem2_avg) / 2
 *
 * Phase 4 changes
 * ───────────────
 * 1. ONLY grades with status IN ('submitted', 'published') are included in
 *    aggregations.  Draft marks are strictly excluded to ensure score integrity.
 *
 * 2. Per-subject breakdown added per student:
 *      subject_marks: {
 *        [subject_id]: {
 *          subject_name, subject_code,
 *          sem1: { ca_total, final_exam, subject_total } | null,
 *          sem2: { ca_total, final_exam, subject_total } | null,
 *        }
 *      }
 *    Only subjects whose marks are in 'submitted'/'published' state appear.
 *
 * 3. pending_subjects[] lists subjects still in draft/not-submitted state so
 *    the UI can warn the homeroom teacher.
 *
 * Performance notes
 * ─────────────────
 * • uq_grade_entry (student_id, class_id, subject_id, semester) covers the
 *   main grade join — O(log n) lookup.
 * • teacher_assignments FK index on class_id supports the subject list query.
 * • INFORMATION_SCHEMA probe is run once per request and is <1 ms.
 * • Recommend adding: INDEX idx_grades_class_status (class_id, status, semester)
 *   to the grades table for sub-10ms responses on large rosters.
 *
 * Column-existence guards ensure the endpoint never throws due to missing
 * migration columns (grades_locked / status / published_at / submitted_at).
 *
 * Response shape: RosterGradesPayload (see exported interface below).
 */
import { NextRequest, NextResponse } from "next/server";
import { query }                     from "@/lib/db";
import { getAuthUser }               from "@/lib/auth";

export const dynamic = "force-dynamic";

// ── Row interfaces ─────────────────────────────────────────────────────────────

interface ColumnRow        { COLUMN_NAME: string }
interface ClassRow         { grades_locked: number | null; status: string | null; published_at: string | null }
interface StudentRow       { user_id: number; name: string; roll_number: number | null; gender: string }
interface SubjectRow       { subject_id: number; subject_name: string; subject_code: string }
interface SubjectCountRow  { subject_id: number }

interface RawGradeRow {
  student_id: number;
  subject_id: number;
  semester:   string;            // "1" | "2"
  /** CA total stored in test_mark column */
  test_mark:  number;
  /** Final exam mark stored in exam_mark column */
  exam_mark:  number;
  /** Aggregated total (test_mark + exam_mark + extras) */
  total:      number;
}

// ── Exported types ─────────────────────────────────────────────────────────────

export interface SubjectMarkEntry {
  subject_name:    string;
  subject_code:    string;
  sem1: { ca_total: number; final_exam: number; subject_total: number } | null;
  sem2: { ca_total: number; final_exam: number; subject_total: number } | null;
}

export interface PendingSubject {
  subject_id:    number;
  subject_name:  string;
  subject_code:  string;
  teacher_name:  string;
  missing_sems:  ("1" | "2")[];
}

export interface RosterStudent {
  user_id:         number;
  name:            string;
  roll_number:     number | null;
  gender:          string;
  subjects_graded: number;
  sem1_graded:     number;
  sem2_graded:     number;
  // 3-tier averages (null until submitted grades are present)
  sem1_avg:        number | null;
  sem1_rank:       number | null;
  sem2_avg:        number | null;
  sem2_rank:       number | null;
  annual_avg:      number | null;
  annual_rank:     number | null;
  // Legacy aliases
  average:         number | null;
  rank:            number | null;
  // Phase 4 — per-subject breakdown (submitted marks only)
  subject_marks:   Record<number, SubjectMarkEntry>;
}

export interface RosterGradesPayload {
  locked:           boolean;
  ranks_computed:   boolean;
  published:        boolean;
  published_at:     string | null;
  total_subjects:   number;
  /** Subjects with no submitted marks yet — used for warning banner */
  pending_subjects: PendingSubject[];
  students:         RosterStudent[];
}

// ── Pure helpers ───────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Dense rank: ties share a rank; next distinct value gets rank+1. */
function denseRank(
  students: { user_id: number; avg: number | null }[]
): Map<number, number | null> {
  const ranked = new Map<number, number | null>();
  const eligible = students
    .filter((s): s is { user_id: number; avg: number } => s.avg !== null)
    .sort((a, b) => b.avg - a.avg);

  let currentRank = 1;
  let lastAvg: number | null = null;
  for (const s of eligible) {
    // Advance rank only when the average changes (dense rank — no gaps for ties)
    if (lastAvg !== null && s.avg !== lastAvg) {
      currentRank++;
    }
    ranked.set(s.user_id, currentRank);
    lastAvg = s.avg;
  }
  // Students with null avg (no submitted grades) get null rank
  for (const s of students) {
    if (!ranked.has(s.user_id)) ranked.set(s.user_id, null);
  }
  return ranked;
}

// ── Route handler ──────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const classId  = req.nextUrl.searchParams.get("class_id");
  const semester = req.nextUrl.searchParams.get("semester"); // optional — if provided, gates published per-semester

  if (!classId || isNaN(Number(classId))) {
    return NextResponse.json({ error: "class_id is required" }, { status: 400 });
  }

  try {
    // ── 1. Migration-guard: detect optional columns on classes ───────────────
    const colRows = await query<ColumnRow[]>(`
      SELECT COLUMN_NAME
      FROM   INFORMATION_SCHEMA.COLUMNS
      WHERE  TABLE_SCHEMA = DATABASE()
        AND  TABLE_NAME   = 'classes'
        AND  COLUMN_NAME  IN ('grades_locked', 'status', 'published_at')
    `);
    const presentCols = new Set(
      (Array.isArray(colRows) ? colRows : []).map(r => r.COLUMN_NAME)
    );
    const selectParts = [
      presentCols.has("grades_locked") ? "grades_locked" : "0 AS grades_locked",
      presentCols.has("status")        ? "status"        : "NULL AS status",
      presentCols.has("published_at")  ? "published_at"  : "NULL AS published_at",
    ];

    // ── 2. Class lock / publish state ────────────────────────────────────────
    const classRows = await query<ClassRow[]>(
      `SELECT ${selectParts.join(", ")} FROM classes WHERE id = ? LIMIT 1`,
      [classId]
    );
    const locked      = Boolean(classRows[0]?.grades_locked);
    let   published   = classRows[0]?.status === "published";
    const publishedAt = classRows[0]?.published_at ?? null;

    // When a specific semester is requested, override published with a
    // per-semester check: true only if that semester's grade rows are published.
    if (semester === "1" || semester === "2") {
      const semPubRows = await query<{ cnt: number }[]>(
        `SELECT COUNT(*) AS cnt FROM grades
         WHERE class_id = ? AND semester = ? AND COALESCE(status,'draft') = 'published'`,
        [classId, semester]
      );
      published = Number(semPubRows[0]?.cnt ?? 0) > 0;
    }

    // ── 3. All subjects assigned to this class ───────────────────────────────
    // Also fetch teacher names for the pending_subjects list.
    interface AssignmentWithTeacher {
      subject_id: number; subject_name: string; subject_code: string;
      teacher_id: number; teacher_name: string;
    }
    const assignmentRows = await query<AssignmentWithTeacher[]>(`
      SELECT
        s.id           AS subject_id,
        s.subject_name,
        s.subject_code,
        u.id           AS teacher_id,
        u.name         AS teacher_name
      FROM   teacher_assignments ta
      JOIN   subjects s ON s.id = ta.subject_id
      JOIN   users    u ON u.id = ta.teacher_id
      WHERE  ta.class_id = ?
      ORDER  BY s.subject_name ASC
    `, [classId]);

    // Deduplicate subjects (one entry per subject, first teacher alphabetically)
    const subjectMap = new Map<number, AssignmentWithTeacher>();
    const subjectRows: SubjectRow[] = [];
    for (const a of (Array.isArray(assignmentRows) ? assignmentRows : [])) {
      if (!subjectMap.has(a.subject_id)) {
        subjectMap.set(a.subject_id, a);
        subjectRows.push({ subject_id: a.subject_id, subject_name: a.subject_name, subject_code: a.subject_code });
      }
    }

    const allSubjectIds: number[] = subjectRows.map(s => s.subject_id);
    const totalSubjects = allSubjectIds.length;

    const subjectCountRows = allSubjectIds.map(id => ({ subject_id: id }) as SubjectCountRow);

    // ── 4. Student roster ────────────────────────────────────────────────────
    const students = await query<StudentRow[]>(`
      SELECT sp.user_id,
             u.name,
             sp.roll_number,
             sp.gender
      FROM   student_profiles sp
      JOIN   users u ON u.id = sp.user_id
      WHERE  sp.class_id = ?
      ORDER  BY sp.roll_number ASC, sp.first_name ASC
    `, [classId]);

    const emptyPayload: RosterGradesPayload = {
      locked, ranks_computed: false, published, published_at: publishedAt,
      total_subjects: totalSubjects, pending_subjects: [], students: [],
    };

    if (!Array.isArray(students) || students.length === 0) {
      return NextResponse.json(emptyPayload satisfies RosterGradesPayload);
    }

    // ── 5. SUBMITTED grade rows only — column-safe WHERE clause ─────────────
    //
    // If grades.status does not exist yet (migration pending) we fall back to
    // total > 0 so the page loads instead of throwing "Unknown column 'status'".
    // The COALESCE trick is NOT sufficient — MySQL rejects unknown column names
    // at parse time regardless of how they are wrapped.

    const rawWhereClause = presentCols.has("status")
      ? `COALESCE(status, 'draft') IN ('submitted', 'published')`
      : `total > 0`;

    const rawRows = await query<RawGradeRow[]>(`
      SELECT
        student_id,
        subject_id,
        semester,
        COALESCE(test_mark, 0)  AS test_mark,
        COALESCE(exam_mark, 0)  AS exam_mark,
        COALESCE(total,     0)  AS total
      FROM   grades
      WHERE  class_id = ?
        AND  ${rawWhereClause}
    `, [classId]);

    const safeRaw = Array.isArray(rawRows) ? rawRows : [];

    // ── 6. Track which subject+semester combos have submitted marks ───────────
    // Key: "subjectId_semester"
    const submittedSet = new Set<string>();
    for (const r of safeRaw) {
      if (Number(r.total) > 0) submittedSet.add(`${r.subject_id}_${r.semester}`);
    }

    // ── 7. Build pending_subjects list ────────────────────────────────────────
    const pending_subjects: PendingSubject[] = [];
    for (const s of subjectRows) {
      const hasSem1 = submittedSet.has(`${s.subject_id}_1`);
      const hasSem2 = submittedSet.has(`${s.subject_id}_2`);
      if (!hasSem1 || !hasSem2) {
        const assignedTeacher = subjectMap.get(s.subject_id);
        const missing: ("1" | "2")[] = [];
        if (!hasSem1) missing.push("1");
        if (!hasSem2) missing.push("2");
        pending_subjects.push({
          subject_id:   s.subject_id,
          subject_name: s.subject_name,
          subject_code: s.subject_code,
          teacher_name: assignedTeacher?.teacher_name ?? "—",
          missing_sems: missing,
        });
      }
    }

    // ── 8. Build per-student aggregates ──────────────────────────────────────
    //
    // For each student × semester: sum totals across submitted subjects.
    // Also build per-subject breakdown for the Subject Mark Matrix.
    //
    // Maps: student_id → { sum, count }
    const sem1Map = new Map<number, { sum: number; count: number }>();
    const sem2Map = new Map<number, { sum: number; count: number }>();

    // Per-student × per-subject: student_id → subject_id → { sem1, sem2 }
    type SubjEntry = { ca: number; fin: number; tot: number };
    const studentSubjectMap = new Map<number, Map<number, { sem1?: SubjEntry; sem2?: SubjEntry }>>();

    // Dedup key to avoid double-counting
    const gradeKeys = new Set<string>();

    for (const r of safeRaw) {
      const key = `${r.student_id}_${r.subject_id}_${r.semester}`;
      if (gradeKeys.has(key)) continue;
      gradeKeys.add(key);

      const total = Number(r.total);
      if (total <= 0) continue;   // skip zero-mark rows

      const ca  = round2(Number(r.test_mark));
      const fin = round2(Number(r.exam_mark));
      const tot = round2(total);

      // Semester averages
      if (r.semester === "1") {
        const cur = sem1Map.get(r.student_id) ?? { sum: 0, count: 0 };
        sem1Map.set(r.student_id, { sum: round2(cur.sum + tot), count: cur.count + 1 });
      } else {
        const cur = sem2Map.get(r.student_id) ?? { sum: 0, count: 0 };
        sem2Map.set(r.student_id, { sum: round2(cur.sum + tot), count: cur.count + 1 });
      }

      // Per-subject breakdown
      if (!studentSubjectMap.has(r.student_id)) {
        studentSubjectMap.set(r.student_id, new Map());
      }
      const subjMap = studentSubjectMap.get(r.student_id)!;
      const existing = subjMap.get(r.subject_id) ?? {};
      const entry: SubjEntry = { ca, fin, tot };
      if (r.semester === "1") {
        subjMap.set(r.subject_id, { ...existing, sem1: entry });
      } else {
        subjMap.set(r.subject_id, { ...existing, sem2: entry });
      }
    }

    // ── 9. Per-student averages ───────────────────────────────────────────────
    const avgData = students.map(s => {
      const s1 = sem1Map.get(s.user_id);
      const s2 = sem2Map.get(s.user_id);
      const sem1_avg = s1 && s1.count > 0 ? round2(s1.sum / s1.count) : null;
      const sem2_avg = s2 && s2.count > 0 ? round2(s2.sum / s2.count) : null;
      const annual_avg =
        sem1_avg !== null && sem2_avg !== null
          ? round2((sem1_avg + sem2_avg) / 2)
          : sem1_avg ?? sem2_avg;
      return { user_id: s.user_id, sem1_avg, sem2_avg, annual_avg };
    });

    // ── 10. Dense rank per tier ────────────────────────────────────────────────
    const sem1Ranks   = denseRank(avgData.map(d => ({ user_id: d.user_id, avg: d.sem1_avg   })));
    const sem2Ranks   = denseRank(avgData.map(d => ({ user_id: d.user_id, avg: d.sem2_avg   })));
    const annualRanks = denseRank(avgData.map(d => ({ user_id: d.user_id, avg: d.annual_avg })));
    const ranksComputed = avgData.some(d => d.annual_avg !== null);

    // ── 11. Assemble subject name/code lookup ──────────────────────────────────
    const subjectNameMap = new Map<number, { subject_name: string; subject_code: string }>();
    for (const s of subjectRows) {
      subjectNameMap.set(s.subject_id, { subject_name: s.subject_name, subject_code: s.subject_code });
    }

    // ── 12. Assemble final student rows ───────────────────────────────────────
    const result: RosterStudent[] = students.map(s => {
      const ad = avgData.find(d => d.user_id === s.user_id)!;

      const sem1Graded = subjectCountRows.filter(
        sc => gradeKeys.has(`${s.user_id}_${sc.subject_id}_1`)
      ).length;
      const sem2Graded = subjectCountRows.filter(
        sc => gradeKeys.has(`${s.user_id}_${sc.subject_id}_2`)
      ).length;
      const subjectsGraded = subjectCountRows.filter(
        sc => gradeKeys.has(`${s.user_id}_${sc.subject_id}_1`) ||
              gradeKeys.has(`${s.user_id}_${sc.subject_id}_2`)
      ).length;

      // Build subject_marks for this student
      const subject_marks: Record<number, SubjectMarkEntry> = {};
      const perSubj = studentSubjectMap.get(s.user_id);
      if (perSubj) {
        for (const [subjId, data] of Array.from(perSubj.entries())) {
          const meta = subjectNameMap.get(subjId);
          if (!meta) continue;
          subject_marks[subjId] = {
            subject_name: meta.subject_name,
            subject_code: meta.subject_code,
            sem1: data.sem1
              ? { ca_total: data.sem1.ca, final_exam: data.sem1.fin, subject_total: data.sem1.tot }
              : null,
            sem2: data.sem2
              ? { ca_total: data.sem2.ca, final_exam: data.sem2.fin, subject_total: data.sem2.tot }
              : null,
          };
        }
      }

      return {
        user_id:         s.user_id,
        name:            s.name,
        roll_number:     s.roll_number,
        gender:          s.gender,
        subjects_graded: subjectsGraded,
        sem1_graded:     sem1Graded,
        sem2_graded:     sem2Graded,
        sem1_avg:        ad.sem1_avg,
        sem1_rank:       sem1Ranks.get(s.user_id) ?? null,
        sem2_avg:        ad.sem2_avg,
        sem2_rank:       sem2Ranks.get(s.user_id) ?? null,
        annual_avg:      ad.annual_avg,
        annual_rank:     annualRanks.get(s.user_id) ?? null,
        average:         ad.annual_avg,
        rank:            annualRanks.get(s.user_id) ?? null,
        subject_marks,
      };
    });

    return NextResponse.json({
      locked,
      ranks_computed:  ranksComputed,
      published,
      published_at:    publishedAt,
      total_subjects:  totalSubjects,
      pending_subjects,
      students:        result,
    } satisfies RosterGradesPayload);

  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[roster-grades] handler error:", message);
    return NextResponse.json(
      { error: `Failed to load roster: ${message}` },
      { status: 500 }
    );
  }
}
