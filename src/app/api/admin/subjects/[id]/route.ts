import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

function isValidGrade(g: string): boolean {
  return typeof g === "string" && g.trim().length > 0;
}
function encodeGrades(grades: string[]): string | null {
  const clean = grades.map(g => g.trim()).filter(Boolean);
  return clean.length ? clean.join(",") : null;
}

// ─── DELETE ───────────────────────────────────────────────────────────────────

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const id = parseInt(params.id);
  if (isNaN(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid subject ID" }, { status: 400 });
  }
  try {
    await query("DELETE FROM subjects WHERE id = ?", [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[admin/subjects DELETE]", err);
    return NextResponse.json({ error: "Failed to delete subject" }, { status: 500 });
  }
}

// ─── PUT ──────────────────────────────────────────────────────────────────────

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  const id = parseInt(params.id);
  if (isNaN(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid subject ID" }, { status: 400 });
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
    const conflict = await query<{ id: number }[]>(
      "SELECT id FROM subjects WHERE subject_code = ? AND id != ?",
      [subject_code, id]
    );
    if (conflict.length) {
      return NextResponse.json(
        { error: `Subject code "${subject_code}" is already taken by another subject.` },
        { status: 409 }
      );
    }

    await query(
      "UPDATE subjects SET subject_name=?, subject_code=?, grade_level=? WHERE id=?",
      [subject_name, subject_code, encodeGrades(gradesArray), id]
    );
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[admin/subjects PUT]", err);
    return NextResponse.json({ error: "Failed to update subject" }, { status: 500 });
  }
}
