import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { guardSuperAdmin } from "@/lib/superAdminAuth";
import { ensureCmsSchema, logCmsAudit } from "@/lib/cms";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const body = await req.json();
    const { title, description, icon, image_url, grade_levels, display_order, is_active } = body;
    const id = parseInt(params.id, 10);

    if (!title) {
      return NextResponse.json({ error: "title is required" }, { status: 400 });
    }

    await query(
      `UPDATE academic_programs
       SET title = ?, description = ?, icon = ?, image_url = ?, grade_levels = ?,
           display_order = ?, is_active = ?, updated_by = ?
       WHERE id = ?`,
      [
        title,
        description || null,
        icon || "BookOpen",
        image_url || null,
        grade_levels || null,
        display_order || 0,
        is_active !== false,
        user.id,
        id,
      ]
    );

    await logCmsAudit("academic_programs", id, "update", JSON.stringify({ title }), user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CMS Programs PUT]", error);
    return NextResponse.json({ error: "Failed to update program" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const id = parseInt(params.id, 10);
    await query(`DELETE FROM academic_programs WHERE id = ?`, [id]);
    await logCmsAudit("academic_programs", id, "delete", "{}", user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CMS Programs DELETE]", error);
    return NextResponse.json({ error: "Failed to delete program" }, { status: 500 });
  }
}
