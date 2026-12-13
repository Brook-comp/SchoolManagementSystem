import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export interface GradingScale {
  id: number;
  min_percent: number;
  max_percent: number;
  letter: string;
  remark: string;
  sort_order: number;
}

// Ensure the grading_scales table exists and is seeded
async function ensureTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS grading_scales (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      min_percent DECIMAL(5,2) NOT NULL,
      max_percent DECIMAL(5,2) NOT NULL,
      letter      VARCHAR(10)  NOT NULL DEFAULT '',
      remark      VARCHAR(100) NOT NULL DEFAULT '',
      sort_order  INT          NOT NULL DEFAULT 0,
      updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Seed defaults if empty
  const existing = await query<{ cnt: number }[]>("SELECT COUNT(*) AS cnt FROM grading_scales");
  if (Number(existing[0]?.cnt) === 0) {
    await query(`
      INSERT INTO grading_scales (min_percent, max_percent, letter, remark, sort_order) VALUES
        (90, 100, 'A+', 'Excellent',    1),
        (85,  89, 'A',  'Excellent',    2),
        (80,  84, 'A-', 'Very Good',    3),
        (75,  79, 'B+', 'Very Good',    4),
        (70,  74, 'B',  'Good',         5),
        (65,  69, 'B-', 'Good',         6),
        (60,  64, 'C+', 'Satisfactory', 7),
        (55,  59, 'C',  'Satisfactory', 8),
        (50,  54, 'C-', 'Pass',         9),
        (40,  49, 'D',  'At Risk',     10),
        ( 0,  39, 'F',  'Fail',        11)
    `);
  }
}

// GET — public read (used by all roles to resolve grades dynamically)
export async function GET() {
  try {
    await ensureTable();
    const scales = await query<GradingScale[]>(
      "SELECT id, min_percent, max_percent, letter, remark, sort_order FROM grading_scales ORDER BY sort_order ASC"
    );
    return NextResponse.json(scales);
  } catch (err) {
    console.error("grading-scales GET error:", err);
    return NextResponse.json({ error: "Failed to load grading scales" }, { status: 500 });
  }
}

// PUT — super_admin only: replace all scales at once
export async function PUT(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await req.json() as { scales: Omit<GradingScale, "id">[] };
    if (!Array.isArray(body.scales) || body.scales.length === 0) {
      return NextResponse.json({ error: "scales array required" }, { status: 400 });
    }

    await ensureTable();
    await query("DELETE FROM grading_scales");

    for (let i = 0; i < body.scales.length; i++) {
      const s = body.scales[i];
      // Allow empty letters and remarks — users can delete/clear any field
      await query(
        "INSERT INTO grading_scales (min_percent, max_percent, letter, remark, sort_order) VALUES (?, ?, ?, ?, ?)",
        [Number(s.min_percent), Number(s.max_percent), String(s.letter || ''), String(s.remark || ''), i + 1]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("grading-scales PUT error:", err);
    return NextResponse.json({ error: "Failed to save grading scales" }, { status: 500 });
  }
}
