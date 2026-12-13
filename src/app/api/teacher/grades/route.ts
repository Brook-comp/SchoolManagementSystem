import { NextRequest, NextResponse } from "next/server";
import pool                        from "@/lib/db";
import { getAuthUser }             from "@/lib/auth";
import { logActivity }             from "@/lib/activityLog";
import { invalidateDashboard }     from "@/lib/dashboardInvalidation";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import type { CAComponent } from "@/app/api/teacher/marks/config/route";

// ─── Shared types ─────────────────────────────────────────────────────────────

export interface GradeRow {
  id:              number;
  student_id:      number;
  student_name:    string;
  quiz_mark:       number | null;
  assignment_mark: number | null;
  mid_mark:        number | null;
  test_mark:       number;
  exam_mark:       number;
  extra_marks:     string | null;
  total:           number;
  average:         number;
  rank:            number;
  status:          "draft" | "published";
}

// ─── Column-existence cache (populated once per process, per table) ───────────
//
// Before the first write we probe information_schema to detect which optional
// migration columns exist.  Results are cached so subsequent requests pay no
// round-trip cost.

interface GradesSchema {
  hasStatus:     boolean;   // migrate_grades_status.js
  hasQuizMark:   boolean;   // migrate_assessment_config.js
  hasExtraMarks: boolean;   // migrate_assessment_config.js
  hasUniqueKey:  boolean;   // uq_grade_entry unique constraint
  hasGradesLocked: boolean; // migrate_report_card_publishing.js
}

let _schema: GradesSchema | null = null;

async function detectSchema(): Promise<GradesSchema> {
  if (_schema) return _schema;

  const [colRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COLUMN_NAME
     FROM   information_schema.COLUMNS
     WHERE  TABLE_SCHEMA = DATABASE()
       AND  TABLE_NAME   = 'grades'
       AND  COLUMN_NAME  IN ('status', 'quiz_mark', 'extra_marks')`
  );
  const cols = new Set((colRows as { COLUMN_NAME: string }[]).map(r => r.COLUMN_NAME));

  const [clsColRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COLUMN_NAME
     FROM   information_schema.COLUMNS
     WHERE  TABLE_SCHEMA = DATABASE()
       AND  TABLE_NAME   = 'classes'
       AND  COLUMN_NAME  = 'grades_locked'`
  );

  const [uqRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS cnt
     FROM   information_schema.TABLE_CONSTRAINTS
     WHERE  TABLE_SCHEMA    = DATABASE()
       AND  TABLE_NAME      = 'grades'
       AND  CONSTRAINT_NAME = 'uq_grade_entry'
       AND  CONSTRAINT_TYPE = 'UNIQUE'`
  );

  _schema = {
    hasStatus:      cols.has("status"),
    hasQuizMark:    cols.has("quiz_mark"),
    hasExtraMarks:  cols.has("extra_marks"),
    hasUniqueKey:   Number((uqRows[0] as { cnt: number }).cnt) > 0,
    hasGradesLocked:(clsColRows as { COLUMN_NAME: string }[]).length > 0,
  };

  console.info("[grades] Schema probe:", _schema);
  return _schema;
}

// ─── GET /api/teacher/grades ──────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const classId   = searchParams.get("class_id");
  const subjectId = searchParams.get("subject_id");
  const semester  = searchParams.get("semester");

  if (!classId || !subjectId || !semester) {
    return NextResponse.json({ error: "Missing params: class_id, subject_id, semester" }, { status: 400 });
  }

  const schema = await detectSchema();

  // Build SELECT list defensively — only include columns that exist.
  // Every fragment MUST end with a comma; the next selected column is g.test_mark.
  const extraSelects = [
    schema.hasQuizMark   ? "g.quiz_mark, g.assignment_mark, g.mid_mark," : "NULL AS quiz_mark, NULL AS assignment_mark, NULL AS mid_mark,",
    schema.hasExtraMarks ? "g.extra_marks," : "NULL AS extra_marks,",
    schema.hasStatus     ? "COALESCE(g.status, 'draft') AS status," : "'draft' AS status,",
  ].join("\n            ");

  const rows = await safeQuery<GradeRow[]>(
    `SELECT g.id,
            g.student_id,
            u.name           AS student_name,
            ${extraSelects}
            g.test_mark,
            g.exam_mark,
            g.total,
            g.average,
            g.rank
     FROM   grades g
     JOIN   users  u ON g.student_id = u.id
     WHERE  g.class_id   = ?
       AND  g.subject_id = ?
       AND  g.semester   = ?
     ORDER  BY u.name`,
    [classId, subjectId, semester]
  );

  return NextResponse.json(rows);
}

// ─── POST /api/teacher/grades ─────────────────────────────────────────────────

interface GradeInput {
  student_id:     number;
  class_id:       number;
  subject_id:     number;
  semester:       string;
  academic_year?: string;
  /** keyed by CAComponent.key; may be missing/partial — treated as 0 */
  components?:    Record<string, number | undefined | null>;
  /** extra dynamic columns; may be missing — treated as empty */
  extra?:         Record<string, number | undefined | null>;
  /** may be missing — treated as 0 */
  final_mark?:    number | null;
}

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { grades: GradeInput[]; academic_year?: string };
  try {
    body = (await req.json()) as { grades: GradeInput[]; academic_year?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { grades } = body;
  if (!Array.isArray(grades) || grades.length === 0) {
    return NextResponse.json({ error: "No grades provided" }, { status: 400 });
  }

  // ── Validate required integer fields on every row ─────────────────────────
  // Catches malformed payloads before any DB work begins.
  for (let i = 0; i < grades.length; i++) {
    const g = grades[i];
    const sid = sanitizeInt(g.student_id);
    const cid = sanitizeInt(g.class_id);
    const sbj = sanitizeInt(g.subject_id);
    if (sid === null || sid <= 0)
      return NextResponse.json({ error: `grades[${i}].student_id is missing or invalid` }, { status: 400 });
    if (cid === null || cid <= 0)
      return NextResponse.json({ error: `grades[${i}].class_id is missing or invalid` }, { status: 400 });
    if (sbj === null || sbj <= 0)
      return NextResponse.json({ error: `grades[${i}].subject_id is missing or invalid` }, { status: 400 });
    if (!g.semester || (g.semester !== "1" && g.semester !== "2"))
      return NextResponse.json({ error: `grades[${i}].semester must be "1" or "2"` }, { status: 400 });
  }

  const first        = grades[0];
  const academicYear = body.academic_year ?? first.academic_year ?? currentAcademicYear();

  // ── Detect schema once ────────────────────────────────────────────────────
  const schema = await detectSchema();

  // ── 1. Lock guard ─────────────────────────────────────────────────────────
  // Check per-semester: a class-wide grades_locked flag means Semester 1 was
  // finalized, but Semester 2 must remain editable until it is specifically
  // published. We check whether THIS semester's grade rows are already
  // published instead of using the class-wide flag.
  if (schema.hasGradesLocked && schema.hasStatus) {
    const publishedRows = await safeQuery<{ cnt: number }[]>(
      `SELECT COUNT(*) AS cnt
       FROM grades
       WHERE class_id   = ?
         AND subject_id = ?
         AND semester   = ?
         AND COALESCE(status, 'draft') = 'published'`,
      [first.class_id, first.subject_id, first.semester]
    );
    if (Number(publishedRows[0]?.cnt ?? 0) > 0) {
      return NextResponse.json(
        { error: "Grades are locked for this class. Contact the homeroom teacher." },
        { status: 403 }
      );
    }
  } else if (schema.hasGradesLocked) {
    // Fallback for installs without grades.status: use class-wide lock
    const classRows = await safeQuery<{ grades_locked: number | null }[]>(
      `SELECT COALESCE(grades_locked, 0) AS grades_locked FROM classes WHERE id = ? LIMIT 1`,
      [first.class_id]
    );
    if (classRows[0]?.grades_locked === 1) {
      return NextResponse.json(
        { error: "Grades are locked for this class. Contact the homeroom teacher." },
        { status: 403 }
      );
    }
  }

  // ── 2. Assessment config ──────────────────────────────────────────────────
  let configRows: { id: number; ca_percentage: string; final_percentage: string; ca_components: string; is_locked: number }[] = [];
  try {
    configRows = await safeQuery<typeof configRows>(
      `SELECT id, ca_percentage, final_percentage, ca_components, is_locked
       FROM   assessment_configs
       WHERE  teacher_id    = ?
         AND  class_id      = ?
         AND  subject_id    = ?
         AND  semester      = ?
         AND  academic_year = ?
       LIMIT 1`,
      [user.id, first.class_id, first.subject_id, first.semester, academicYear]
    );
  } catch {
    // assessment_configs table may not exist yet — treat as no config
    configRows = [];
  }

  let caComponents: CAComponent[];
  let finalMax: number;

  if (configRows.length) {
    caComponents = parseJSON<CAComponent[]>(configRows[0].ca_components, []);
    finalMax     = Number(configRows[0].final_percentage);
  } else {
    caComponents = [
      { key: "quiz",       label: "Quiz",       max: 10 },
      { key: "assignment", label: "Assignment", max: 20 },
      { key: "mid",        label: "Mid-Exam",   max: 20 },
    ];
    finalMax = 50;
  }

  const componentMaxMap: Record<string, number> = {};
  for (const c of caComponents) componentMaxMap[c.key] = Number(c.max);

  // ── 3. Server-side re-aggregation ─────────────────────────────────────────

  interface AggregatedRow {
    student_id:  number;
    class_id:    number;
    subject_id:  number;
    semester:    string;
    quizMark:    number | null;
    assignMark:  number | null;
    midMark:     number | null;
    caTotal:     number;
    fin:         number;
    extraJSON:   string | null;
    total:       number;
  }

  const aggregated: AggregatedRow[] = [];

  for (const g of grades) {
    let caTotal = 0;
    const cappedComponents: Record<string, number> = {};

    for (const c of caComponents) {
      // sanitizeNum: undefined/null/NaN all become 0
      const raw    = sanitizeNum(g.components?.[c.key]);
      const capped = round2(Math.min(componentMaxMap[c.key], Math.max(0, raw)));
      cappedComponents[c.key] = capped;
      caTotal += capped;
    }
    caTotal = round2(caTotal);

    const extraCapped: Record<string, number> = {};
    for (const [k, v] of Object.entries(g.extra ?? {})) {
      extraCapped[k] = round2(Math.max(0, sanitizeNum(v)));
    }
    const extraSum = round2(Object.values(extraCapped).reduce((s, v) => s + v, 0));

    const fin   = round2(Math.min(finalMax, Math.max(0, sanitizeNum(g.final_mark))));
    const total = round2(caTotal + fin + extraSum);

    // Component columns: undefined → null (DB column is nullable DECIMAL)
    const quizMark:   number | null = sanitizeNullableNum(cappedComponents["quiz"]);
    const assignMark: number | null = sanitizeNullableNum(cappedComponents["assignment"]);
    const midMark:    number | null = sanitizeNullableNum(cappedComponents["mid"]);
    // Persist custom CA components (anything other than quiz/assignment/mid)
    // inside extra_marks so they can be restored on reload. Extra-column values
    // stay in the same JSON object under their extra_* keys.
    const persistExtra: Record<string, number> = { ...extraCapped };
    for (const c of caComponents) {
      if (c.key !== "quiz" && c.key !== "assignment" && c.key !== "mid") {
        persistExtra[c.key] = cappedComponents[c.key] ?? 0;
      }
    }
    const extraJSON: string | null =
      Object.keys(persistExtra).length ? JSON.stringify(persistExtra) : null;

    aggregated.push({
      student_id:  sanitizeInt(g.student_id)!,
      class_id:    sanitizeInt(g.class_id)!,
      subject_id:  sanitizeInt(g.subject_id)!,
      semester:    g.semester,
      quizMark,
      assignMark,
      midMark,
      caTotal,
      fin,
      extraJSON,
      total,
    });
  }

  // ── 4. ACID transaction ───────────────────────────────────────────────────
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    if (schema.hasUniqueKey) {
      // ── Fast path: bulk INSERT … ON DUPLICATE KEY UPDATE ──────────────────
      // Build column list and placeholders depending on which cols exist
      const insertCols = [
        "student_id", "class_id", "subject_id", "semester",
        ...(schema.hasQuizMark  ? ["quiz_mark", "assignment_mark", "mid_mark"] : []),
        "test_mark", "exam_mark",
        ...(schema.hasExtraMarks ? ["extra_marks"] : []),
        "total", "average",
        ...(schema.hasStatus ? ["status"] : []),
      ];

      const rowPlaceholder = `(${insertCols.map(() => "?").join(", ")})`;
      const placeholders   = aggregated.map(() => rowPlaceholder).join(",\n");

      const updateCols = [
        ...(schema.hasQuizMark  ? [
          "quiz_mark = VALUES(quiz_mark)",
          "assignment_mark = VALUES(assignment_mark)",
          "mid_mark = VALUES(mid_mark)",
        ] : []),
        "test_mark  = VALUES(test_mark)",
        "exam_mark  = VALUES(exam_mark)",
        ...(schema.hasExtraMarks ? ["extra_marks = VALUES(extra_marks)"] : []),
        "total      = VALUES(total)",
        "average    = VALUES(average)",
        ...(schema.hasStatus ? ["status = VALUES(status)"] : []),
      ];

      const flatValues: (number | string | null)[] = [];
      for (const row of aggregated) {
        flatValues.push(row.student_id, row.class_id, row.subject_id, row.semester);
        if (schema.hasQuizMark)  flatValues.push(row.quizMark, row.assignMark, row.midMark);
        flatValues.push(row.caTotal, row.fin);
        if (schema.hasExtraMarks) flatValues.push(row.extraJSON);
        flatValues.push(row.total, row.total);
        if (schema.hasStatus)    flatValues.push("draft");
      }

      const sql = `
        INSERT INTO grades (${insertCols.join(", ")})
        VALUES ${placeholders}
        ON DUPLICATE KEY UPDATE ${updateCols.join(", ")}`;

      await conn.execute(sql, sanitizeParams(flatValues));

    } else {
      // ── Fallback path: SELECT + INSERT/UPDATE per row (no unique key yet) ──
      for (const row of aggregated) {
        const [existing] = await conn.execute<RowDataPacket[]>(
          "SELECT id FROM grades WHERE student_id=? AND class_id=? AND subject_id=? AND semester=? LIMIT 1",
          [row.student_id, row.class_id, row.subject_id, row.semester]
        );

        if ((existing as { id: number }[]).length > 0) {
          const updateCols: string[] = [];
          const updateVals: (number | string | null)[] = [];

          if (schema.hasQuizMark) {
            updateCols.push("quiz_mark=?", "assignment_mark=?", "mid_mark=?");
            updateVals.push(row.quizMark, row.assignMark, row.midMark);
          }
          updateCols.push("test_mark=?", "exam_mark=?");
          updateVals.push(row.caTotal, row.fin);
          if (schema.hasExtraMarks) { updateCols.push("extra_marks=?"); updateVals.push(row.extraJSON); }
          updateCols.push("total=?", "average=?");
          updateVals.push(row.total, row.total);
          if (schema.hasStatus) { updateCols.push("status=?"); updateVals.push("draft"); }

          updateVals.push((existing as { id: number }[])[0].id);
          await conn.execute(`UPDATE grades SET ${updateCols.join(", ")} WHERE id=?`, sanitizeParams(updateVals));
        } else {
          const insertCols = ["student_id", "class_id", "subject_id", "semester"];
          const insertVals: (number | string | null)[] = [row.student_id, row.class_id, row.subject_id, row.semester];

          if (schema.hasQuizMark) {
            insertCols.push("quiz_mark", "assignment_mark", "mid_mark");
            insertVals.push(row.quizMark, row.assignMark, row.midMark);
          }
          insertCols.push("test_mark", "exam_mark");
          insertVals.push(row.caTotal, row.fin);
          if (schema.hasExtraMarks) { insertCols.push("extra_marks"); insertVals.push(row.extraJSON); }
          insertCols.push("total", "average");
          insertVals.push(row.total, row.total);
          if (schema.hasStatus) { insertCols.push("status"); insertVals.push("draft"); }

          await conn.execute(
            `INSERT INTO grades (${insertCols.join(", ")}) VALUES (${insertCols.map(() => "?").join(", ")})`,
            sanitizeParams(insertVals)
          );
        }
      }
    }

    // ── Recalculate ranks ────────────────────────────────────────────────────
    const [rankRows] = await conn.execute<RowDataPacket[]>(
      `SELECT id, average FROM grades
       WHERE  class_id   = ?
         AND  subject_id = ?
         AND  semester   = ?
       ORDER  BY average DESC`,
      [first.class_id, first.subject_id, first.semester]
    );
    for (let i = 0; i < rankRows.length; i++) {
      const r = rankRows[i] as { id: number; average: number };
      await conn.execute("UPDATE grades SET rank = ? WHERE id = ?", [i + 1, r.id]);
    }

    await conn.commit();

  } catch (err) {
    await conn.rollback();

    // ── Detailed diagnostic log ──────────────────────────────────────────────
    const e = err as NodeJS.ErrnoException & { sqlMessage?: string; sql?: string; code?: string };
    console.error("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.error("[grades POST] ❌  Transaction rolled back.");
    console.error("  Error message :", e.message);
    console.error("  MySQL code    :", e.code      ?? "—");
    console.error("  SQL message   :", e.sqlMessage ?? "—");
    console.error("  Failing SQL   :", e.sql        ?? "—");
    console.error("  Schema cache  :", schema);
    console.error("  First grade   :", JSON.stringify(first));
    console.error("  Stack         :", e.stack);
    console.error("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

    // Invalidate schema cache so next request re-probes (in case a migration
    // was just applied between requests).
    _schema = null;

    return NextResponse.json(
      {
        error:   "Database error — grades not saved.",
        detail:  e.sqlMessage ?? e.message ?? "Unknown database error",
        code:    e.code ?? null,
      },
      { status: 500 }
    );
  } finally {
    conn.release();
  }

  // ── 5. Lock config ────────────────────────────────────────────────────────
  if (configRows.length && configRows[0].is_locked === 0) {
    try {
      await safeQuery(
        "UPDATE assessment_configs SET is_locked = 1 WHERE id = ?",
        [configRows[0].id]
      );
    } catch {
      // Non-fatal — config locking is best-effort
    }
  }

  // ── 6. Activity log + Dashboard invalidation ─────────────────────────────
  try {
    type ClassNameRow   = { name: string; section: string };
    type SubjectNameRow = { subject_name: string };

    const [[classRow], [subjectRow]] = await Promise.all([
      safeQuery<ClassNameRow[]>("SELECT name, section FROM classes WHERE id = ? LIMIT 1", [first.class_id]),
      safeQuery<SubjectNameRow[]>("SELECT subject_name FROM subjects WHERE id = ? LIMIT 1", [first.subject_id]),
    ]);

    const classLabel   = classRow   ? `${classRow.name} – Sec ${classRow.section}` : `Class #${first.class_id}`;
    const subjectLabel = subjectRow?.subject_name ?? `Subject #${first.subject_id}`;

    await logActivity({
      actorId:    user.id,
      actorName:  user.name,
      action:     "saved_grades",
      label:      `Draft grades saved — Sem ${first.semester} · ${classLabel} · ${subjectLabel} (${grades.length} student${grades.length !== 1 ? "s" : ""})`,
      targetType: "grade",
    });

    // Invalidate dashboard for this teacher in-process (no HTTP round-trip needed)
    invalidateDashboard(user.id, "grades_saved");

  } catch {
    // Non-fatal — activity logging must never break the main response
  }

  return NextResponse.json({ success: true, count: grades.length });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Coerce any value to a finite number, returning 0 for undefined / null / NaN.
 * Used for mark values — prevents `undefined` or `NaN` from reaching the driver.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeNum(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Like sanitizeNum but returns null instead of 0 for missing values.
 * Used for nullable DECIMAL columns (quiz_mark, assignment_mark, mid_mark)
 * where NULL means "not applicable / not yet entered" — distinct from a 0 score.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeNullableNum(v: any): number | null {
  if (v === undefined || v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parse a value as a positive integer, returning null for anything invalid.
 * Used for FK columns (student_id, class_id, subject_id) so a missing field
 * produces a 400 rather than inserting 0 or NaN into the database.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sanitizeInt(v: any): number | null {
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Normalise an entire SQL parameter array: replace every `undefined` entry
 * with `null` so mysql2 never receives the literal string "undefined".
 * Call this as the last step before passing values to conn.execute().
 */
function sanitizeParams(params: (number | string | null | undefined)[]): (number | string | null)[] {
  return params.map(v => (v === undefined ? null : v));
}

function currentAcademicYear(): string {
  const now = new Date(); const month = now.getMonth() + 1; const year = now.getFullYear();
  return month >= 9 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

function parseJSON<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try   { return JSON.parse(raw) as T; }
  catch { return fallback; }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function safeQuery<T = unknown>(sql: string, params?: any[]): Promise<T> {
  let conn: PoolConnection | null = null;
  try {
    conn = await pool.getConnection();
    const [rows] = await conn.execute(sql, params);
    return rows as T;
  } finally {
    conn?.release();
  }
}
