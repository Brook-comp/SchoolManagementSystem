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
    const { title, description, image_url, category, display_order, is_active } = body;
    const id = parseInt(params.id, 10);

    if (!image_url) {
      return NextResponse.json({ error: "image_url is required" }, { status: 400 });
    }

    await query(
      `UPDATE gallery_items
       SET title = ?, description = ?, image_url = ?, category = ?,
           display_order = ?, is_active = ?, updated_by = ?
       WHERE id = ?`,
      [
        title || "Gallery photo",
        description || null,
        image_url,
        category || "other",
        display_order || 0,
        is_active !== false,
        user.id,
        id,
      ]
    );
    await logCmsAudit("gallery_items", id, "update", JSON.stringify({ title }), user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CMS Gallery PUT]", error);
    return NextResponse.json({ error: "Failed to update gallery item" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const id = parseInt(params.id, 10);
    await query(`DELETE FROM gallery_items WHERE id = ?`, [id]);
    await logCmsAudit("gallery_items", id, "delete", "{}", user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CMS Gallery DELETE]", error);
    return NextResponse.json({ error: "Failed to delete gallery item" }, { status: 500 });
  }
}
