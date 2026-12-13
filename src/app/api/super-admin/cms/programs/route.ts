import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { guardSuperAdmin } from "@/lib/superAdminAuth";
import { ensureCmsSchema, logCmsAudit } from "@/lib/cms";

interface AcademicProgram {
  id: number;
  title: string;
  description: string | null;
  icon: string;
  image_url: string | null;
  grade_levels: string | null;
  display_order: number;
  is_active: boolean;
}

export async function GET() {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const programs = await query<AcademicProgram[]>(
      `SELECT id, title, description, icon, image_url, grade_levels, display_order, is_active
       FROM academic_programs
       ORDER BY display_order ASC, id ASC`
    );
    return NextResponse.json({ programs });
  } catch (error) {
    console.error("[CMS Programs GET]", error);
    return NextResponse.json({ error: "Failed to fetch programs" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const body = await req.json();
    const { title, description, icon, image_url, grade_levels, display_order, is_active } = body;

    if (!title) {
      return NextResponse.json({ error: "title is required" }, { status: 400 });
    }

    const result = await query(
      `INSERT INTO academic_programs
       (title, description, icon, image_url, grade_levels, display_order, is_active, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        description || null,
        icon || "BookOpen",
        image_url || null,
        grade_levels || null,
        display_order || 0,
        is_active !== false,
        user.id,
        user.id,
      ]
    );

    const insertId = (result as { insertId: number }).insertId;
    await logCmsAudit("academic_programs", insertId, "create", JSON.stringify({ title }), user.id);
    return NextResponse.json({ success: true, id: insertId });
  } catch (error) {
    console.error("[CMS Programs POST]", error);
    return NextResponse.json({ error: "Failed to create program" }, { status: 500 });
  }
}
