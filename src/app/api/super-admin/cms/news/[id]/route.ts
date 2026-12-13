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
    const { title, content, excerpt, category, featured_image, is_published, publish_date, display_order } = body;
    const id = parseInt(params.id, 10);

    if (!title) {
      return NextResponse.json({ error: "title is required" }, { status: 400 });
    }

    await query(
      `UPDATE news_items
       SET title = ?, content = ?, excerpt = ?, category = ?, featured_image = ?,
           is_published = ?, publish_date = ?, display_order = ?, updated_by = ?
       WHERE id = ?`,
      [
        title,
        content || excerpt || "",
        excerpt || null,
        category || "news",
        featured_image || null,
        is_published !== false,
        publish_date || new Date().toISOString().split("T")[0],
        display_order || 0,
        user.id,
        id,
      ]
    );
    await logCmsAudit("news_items", id, "update", JSON.stringify({ title }), user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CMS News PUT]", error);
    return NextResponse.json({ error: "Failed to update news item" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const id = parseInt(params.id, 10);
    await query(`DELETE FROM news_items WHERE id = ?`, [id]);
    await logCmsAudit("news_items", id, "delete", "{}", user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CMS News DELETE]", error);
    return NextResponse.json({ error: "Failed to delete news item" }, { status: 500 });
  }
}
