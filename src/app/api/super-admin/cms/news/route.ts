import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { guardSuperAdmin } from "@/lib/superAdminAuth";
import { ensureCmsSchema, logCmsAudit } from "@/lib/cms";

export async function GET() {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const items = await query(
      `SELECT id, title, content, excerpt, category, featured_image,
              is_published, publish_date, display_order
       FROM news_items
       ORDER BY publish_date DESC, display_order ASC`
    );
    return NextResponse.json({ items });
  } catch (error) {
    console.error("[CMS News GET]", error);
    return NextResponse.json({ error: "Failed to fetch news" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const body = await req.json();
    const { title, content, excerpt, category, featured_image, is_published, publish_date, display_order } = body;

    if (!title) {
      return NextResponse.json({ error: "title is required" }, { status: 400 });
    }

    const result = await query(
      `INSERT INTO news_items
       (title, content, excerpt, category, featured_image, is_published, publish_date, display_order, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        user.id,
      ]
    );
    const insertId = (result as { insertId: number }).insertId;
    await logCmsAudit("news_items", insertId, "create", JSON.stringify({ title }), user.id);
    return NextResponse.json({ success: true, id: insertId });
  } catch (error) {
    console.error("[CMS News POST]", error);
    return NextResponse.json({ error: "Failed to create news item" }, { status: 500 });
  }
}
