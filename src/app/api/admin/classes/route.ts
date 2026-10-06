import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { compareClassObjects } from "@/lib/sort";

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    // Enrollment count per class
    const classes = await query<{
      id: number; name: string; section: string;
      max_capacity: number; enrolled: number;
    }[]>(`
      SELECT
        c.id, c.name, c.section, c.max_capacity,
        COUNT(sp.id) AS enrolled
      FROM classes c
      LEFT JOIN student_profiles sp ON sp.class_id = c.id
      GROUP BY c.id, c.name, c.section, c.max_capacity
    `);

    // Homeroom teacher from teacher_profiles (most accurate source)
    const homeroomRows = await query<{ class_id: number; teacher_name: string }[]>(`
      SELECT tp.homeroom_class_id AS class_id, u.name AS teacher_name
      FROM teacher_profiles tp
      JOIN users u ON u.id = tp.user_id
      WHERE tp.homeroom_class_id IS NOT NULL
      ORDER BY u.name ASC
    `);

    const homeroomMap = new Map<number, string>();
    for (const row of homeroomRows) {
      if (!homeroomMap.has(row.class_id)) {
        homeroomMap.set(row.class_id, row.teacher_name);
      }
    }

    const result = classes
      .map(c => ({
        ...c,
        enrolled:         Number(c.enrolled),
        is_full:          Number(c.enrolled) >= c.max_capacity,
        homeroom_teacher: homeroomMap.get(c.id) ?? null,
      }))
      .sort(compareClassObjects);

    return NextResponse.json(result);
  } catch (err) {
    console.error("[admin/classes GET]", err);
    return NextResponse.json({ error: "Failed to fetch classes" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: { name?: string; section?: string; max_capacity?: string | number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { name, section, max_capacity } = body;
  if (!name || !section) {
    return NextResponse.json({ error: "Name and section required" }, { status: 400 });
  }

  // Sanitize: uppercase, trim whitespace
  const cleanSection = String(section).trim().toUpperCase();

  // Enforce alphabetical-only section identifiers (A, B, AB, etc. — no digits or symbols)
  if (!/^[A-Z]+$/.test(cleanSection)) {
    return NextResponse.json(
      { error: `Section must use letters only (e.g. "A", "B", "AA"). Got: "${cleanSection}"` },
      { status: 400 }
    );
  }

  const capacity = parseInt(String(max_capacity)) || 40;
  if (capacity < 1 || capacity > 200) {
    return NextResponse.json(
      { error: "Max capacity must be between 1 and 200" },
      { status: 400 }
    );
  }

  try {
    const existing = await query<{ id: number }[]>(
      "SELECT id FROM classes WHERE name = ? AND section = ?",
      [name, cleanSection]
    );
    if (existing.length) {
      return NextResponse.json(
        { error: `${name} — Section ${cleanSection} already exists` },
        { status: 409 }
      );
    }

    await query(
      "INSERT INTO classes (name, section, max_capacity) VALUES (?, ?, ?)",
      [name, cleanSection, capacity]
    );
    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    const e = err as Error & { code?: string };
    console.error("[admin/classes POST]", e.message);
    if (e.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: `${name} — Section ${cleanSection} already exists` },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to create class" }, { status: 500 });
  }
}
