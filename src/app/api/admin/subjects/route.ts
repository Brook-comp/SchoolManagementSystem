import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

// ─── Grade helpers ────────────────────────────────────────────────────────────

/**
 * A valid grade is any non-empty trimmed string.
 * We intentionally do NOT restrict to a hardcoded list so the logic works
 * for Grade 1 through Grade 12 (or any future naming).
 */
function isValidGrade(g: string): boolean {
  return typeof g === "string" && g.trim().length > 0;
}

/** Parse a stored comma-separated grade_level value into a clean array. */
function parseGrades(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw.split(",").map(g => g.trim()).filter(Boolean);
}

/**
 * Encode a grade array back to a comma-separated string for storage.
 * Filters out any blank entries but does NOT restrict to a fixed list.
 */
function encodeGrades(grades: string[]): string | null {
  const clean = grades.map(g => g.trim()).filter(Boolean);
  return clean.length ? clean.join(",") : null;
}

// ─── GET ──────────────────────────────────────────────────────────────────────

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const subjects = await query(`
      SELECT id, subject_name, subject_code, grade_level
      FROM subjects
      ORDER BY subject_name ASC
    `);
    return NextResponse.json(subjects);
  } catch (err) {
    console.error("[admin/subjects GET]", err);
    return NextResponse.json({ error: "Failed to fetch subjects" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { subject_name?: string; subject_code?: string; grade_levels?: unknown[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { subject_name, subject_code, grade_levels } = body;
  if (!subject_name || !subject_code) {
    return NextResponse.json({ error: "Subject name and code are required" }, { status: 400 });
  }

  const gradesArray: string[] = Array.isArray(grade_levels)
    ? grade_levels.map((g: unknown) => String(g).trim()).filter(isValidGrade)
    : [];

  try {
    const existing = await query<{ id: number; grade_level: string | null }[]>(
      "SELECT id, grade_level FROM subjects WHERE subject_code = ?",
      [subject_code]
    );

    if (existing.length) {
      const existingId     = existing[0].id;
      const existingGrades = parseGrades(existing[0].grade_level);

      if (gradesArray.length === 0) {
        return NextResponse.json(
          { error: `Subject code "${subject_code}" is already registered.` },
          { status: 409 }
        );
      }

      const newGrades = gradesArray.filter(g => !existingGrades.includes(g));

      if (newGrades.length === 0) {
        return NextResponse.json(
          { error: `Subject code "${subject_code}" is already registered for the selected grade(s): ${gradesArray.join(", ")}.` },
          { status: 409 }
        );
      }

      const mergedGrades = Array.from(new Set([...existingGrades, ...newGrades]));
      await query(
        "UPDATE subjects SET subject_name=?, grade_level=? WHERE id=?",
        [subject_name, encodeGrades(mergedGrades), existingId]
      );
      return NextResponse.json(
        {
          merged:  true,
          message: `Grade level(s) ${newGrades.join(", ")} added to existing subject "${subject_code}". It now covers: ${mergedGrades.join(", ")}.`,
          added:   newGrades,
          all:     mergedGrades,
        },
        { status: 200 }
      );
    }

    await query(
      "INSERT INTO subjects (subject_name, subject_code, grade_level) VALUES (?, ?, ?)",
      [subject_name, subject_code, encodeGrades(gradesArray)]
    );
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    const e = err as Error & { code?: string };
    console.error("[admin/subjects POST]", e.message);
    if (e.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: `Subject code "${subject_code}" is already taken.` },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to create subject" }, { status: 500 });
  }
}
