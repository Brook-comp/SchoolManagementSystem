import { NextRequest, NextResponse } from "next/server";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { logActivity } from "@/lib/activityLog";

// ─── Shared types ─────────────────────────────────────────────────────────────

export interface CAComponent {
  key:   string;   // e.g. "quiz", "assignment", "mid"
  label: string;   // display name
  max:   number;   // max marks — must sum to ca_percentage
}

export interface AssessmentConfig {
  id?:              number;
  teacher_id:       number;
  class_id:         number;
  subject_id:       number;
  semester:         "1" | "2";
  academic_year:    string;
  ca_percentage:    number;   // 0–100; ca + final MUST = 100
  final_percentage: number;
  ca_components:    CAComponent[];
  is_locked:        boolean;
}

// ─── Defaults used when no config exists yet ──────────────────────────────────

const DEFAULT_CA_COMPONENTS: CAComponent[] = [
  { key: "quiz",       label: "Quiz",       max: 10 },
  { key: "assignment", label: "Assignment", max: 20 },
  { key: "mid",        label: "Mid-Exam",   max: 20 },
];
const DEFAULT_CA_FINAL = { ca_percentage: 50, final_percentage: 50 };

// ─── GET /api/teacher/marks/config ───────────────────────────────────────────
//
// Query params: class_id, subject_id, semester, academic_year (optional)
//
// Returns the saved config for the authenticated teacher's class–subject–semester
// pair, or a default config (50 / 50) when none exists yet.
// Also returns whether the config is locked (grades already recorded).

export async function GET(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const classId     = searchParams.get("class_id");
  const subjectId   = searchParams.get("subject_id");
  const semester    = searchParams.get("semester") as "1" | "2" | null;
  const academicYear = searchParams.get("academic_year") ?? currentAcademicYear();

  if (!classId || !subjectId || !semester) {
    return NextResponse.json({ error: "Missing params: class_id, subject_id, semester" }, { status: 400 });
  }

  // ── Verify the teacher is actually assigned to this class–subject ─────────
  const ownership = await query<{ id: number }[]>(
    `SELECT id FROM teacher_assignments
     WHERE teacher_id = ? AND class_id = ? AND subject_id = ?
     LIMIT 1`,
    [user.id, classId, subjectId]
  );
  if (!ownership.length) {
    return NextResponse.json({ error: "Forbidden: not your assignment" }, { status: 403 });
  }

  // ── Fetch saved config ────────────────────────────────────────────────────
  const rows = await query<{
    id:               number;
    ca_percentage:    string;
    final_percentage: string;
    ca_components:    string;
    is_locked:        number;
  }[]>(
    `SELECT id, ca_percentage, final_percentage, ca_components, is_locked
     FROM assessment_configs
     WHERE teacher_id = ? AND class_id = ? AND subject_id = ?
       AND semester = ? AND academic_year = ?
     LIMIT 1`,
    [user.id, classId, subjectId, semester, academicYear]
  );

  if (rows.length === 0) {
    // Return default config — not yet saved
    const config: AssessmentConfig = {
      teacher_id:       user.id,
      class_id:         Number(classId),
      subject_id:       Number(subjectId),
      semester,
      academic_year:    academicYear,
      ca_percentage:    DEFAULT_CA_FINAL.ca_percentage,
      final_percentage: DEFAULT_CA_FINAL.final_percentage,
      ca_components:    DEFAULT_CA_COMPONENTS,
      is_locked:        false,
    };
    return NextResponse.json({ config, saved: false });
  }

  const row = rows[0];
  const config: AssessmentConfig = {
    id:               row.id,
    teacher_id:       user.id,
    class_id:         Number(classId),
    subject_id:       Number(subjectId),
    semester,
    academic_year:    academicYear,
    ca_percentage:    Number(row.ca_percentage),
    final_percentage: Number(row.final_percentage),
    ca_components:    parseJSON<CAComponent[]>(row.ca_components, DEFAULT_CA_COMPONENTS),
    is_locked:        row.is_locked === 1,
  };

  return NextResponse.json({ config, saved: true });
}

// ─── POST /api/teacher/marks/config ──────────────────────────────────────────
//
// Body: AssessmentConfig (without id)
//
// Validation:
//   1. ca_percentage + final_percentage MUST equal 100   → 422
//   2. Sum of ca_components[].max MUST equal ca_percentage → 422
//   3. Config is locked once grades exist for this session → 409
//
// On success: upserts the row and returns the full saved config.

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = (await req.json()) as Partial<AssessmentConfig>;

  const { class_id, subject_id, semester, academic_year } = body;
  const academicYear = academic_year ?? currentAcademicYear();

  if (!class_id || !subject_id || !semester) {
    return NextResponse.json({ error: "Missing fields: class_id, subject_id, semester" }, { status: 400 });
  }

  // ── Verify ownership ──────────────────────────────────────────────────────
  const ownership = await query<{ id: number }[]>(
    `SELECT id FROM teacher_assignments
     WHERE teacher_id = ? AND class_id = ? AND subject_id = ?
     LIMIT 1`,
    [user.id, class_id, subject_id]
  );
  if (!ownership.length) {
    return NextResponse.json({ error: "Forbidden: not your assignment" }, { status: 403 });
  }

  // ── Parse and validate percentages ───────────────────────────────────────
  const caPercent    = Number(body.ca_percentage    ?? 0);
  const finalPercent = Number(body.final_percentage ?? 0);
  const components   = Array.isArray(body.ca_components) ? body.ca_components : DEFAULT_CA_COMPONENTS;

  // Rule 1: CA + Final = 100
  if (Math.round((caPercent + finalPercent) * 100) !== 10000) {
    return NextResponse.json(
      {
        error:   "Weight mismatch",
        message: `CA (${caPercent}%) + Final (${finalPercent}%) must equal exactly 100%. Got ${caPercent + finalPercent}%.`,
      },
      { status: 422 }
    );
  }

  // Rule 2: component maxima must sum to ca_percentage
  const componentSum = components.reduce((s, c) => s + Number(c.max), 0);
  if (Math.round(componentSum * 100) !== Math.round(caPercent * 100)) {
    return NextResponse.json(
      {
        error:   "Component mismatch",
        message: `Sum of CA component maxima (${componentSum}) must equal CA percentage (${caPercent}).`,
      },
      { status: 422 }
    );
  }

  // Rule 3: lock check — are there already grades for this session?
  const gradeCount = await query<{ cnt: number }[]>(
    `SELECT COUNT(*) AS cnt FROM grades
     WHERE class_id = ? AND subject_id = ? AND semester = ?
       AND (test_mark > 0 OR exam_mark > 0)`,
    [class_id, subject_id, semester]
  );
  const hasGrades = (gradeCount[0]?.cnt ?? 0) > 0;

  // If a config already exists, check if it was previously locked
  const existing = await query<{ id: number; is_locked: number }[]>(
    `SELECT id, is_locked FROM assessment_configs
     WHERE teacher_id = ? AND class_id = ? AND subject_id = ?
       AND semester = ? AND academic_year = ?
     LIMIT 1`,
    [user.id, class_id, subject_id, semester, academicYear]
  );

  if (existing.length && existing[0].is_locked === 1) {
    return NextResponse.json(
      { error: "Locked", message: "This weight configuration is locked because grades have already been recorded for this session." },
      { status: 409 }
    );
  }

  // Upsert
  const componentsJSON = JSON.stringify(components);
  const shouldLock     = hasGrades ? 1 : 0;

  if (existing.length) {
    await query(
      `UPDATE assessment_configs
       SET ca_percentage=?, final_percentage=?, ca_components=?, is_locked=?, updated_at=NOW()
       WHERE id=?`,
      [caPercent, finalPercent, componentsJSON, shouldLock, existing[0].id]
    );
  } else {
    await query(
      `INSERT INTO assessment_configs
         (teacher_id, class_id, subject_id, semester, academic_year,
          ca_percentage, final_percentage, ca_components, is_locked)
       VALUES (?,?,?,?,?, ?,?,?,?)`,
      [user.id, class_id, subject_id, semester, academicYear,
       caPercent, finalPercent, componentsJSON, shouldLock]
    );
  }

  // Fetch and return the freshly saved config
  const saved = await query<{
    id: number; ca_percentage: string; final_percentage: string;
    ca_components: string; is_locked: number;
  }[]>(
    `SELECT id, ca_percentage, final_percentage, ca_components, is_locked
     FROM assessment_configs
     WHERE teacher_id=? AND class_id=? AND subject_id=? AND semester=? AND academic_year=?
     LIMIT 1`,
    [user.id, class_id, subject_id, semester, academicYear]
  );

  const savedConfig: AssessmentConfig = {
    id:               saved[0].id,
    teacher_id:       user.id,
    class_id,
    subject_id,
    semester,
    academic_year:    academicYear,
    ca_percentage:    caPercent,
    final_percentage: finalPercent,
    ca_components:    components,
    is_locked:        saved[0].is_locked === 1,
  };

  await logActivity({
    actorId:    user.id,
    actorName:  user.name,
    action:     "saved_assessment_config",
    label:      `Saved assessment weight config: CA ${caPercent}% / Final ${finalPercent}% for class #${class_id} subject #${subject_id} Sem ${semester}`,
    targetType: "grade",
  });

  return NextResponse.json({ config: savedConfig }, { status: 200 });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function currentAcademicYear(): string {
  const now   = new Date();
  const month = now.getMonth() + 1; // 1-based
  const year  = now.getFullYear();
  // Ethiopian academic year starts in September
  return month >= 9
    ? `${year}-${year + 1}`
    : `${year - 1}-${year}`;
}

function parseJSON<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
