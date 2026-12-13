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
      `SELECT id, title, description, image_url, category, display_order, is_active
       FROM gallery_items
       ORDER BY display_order ASC, id DESC`
    );
    return NextResponse.json({ items });
  } catch (error) {
    console.error("[CMS Gallery GET]", error);
    return NextResponse.json({ error: "Failed to fetch gallery" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const body = await req.json();
    const { title, description, image_url, category, display_order, is_active } = body;

    if (!image_url) {
      return NextResponse.json({ error: "image_url is required" }, { status: 400 });
    }

    const result = await query(
      `INSERT INTO gallery_items
       (title, description, image_url, category, display_order, is_active, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title || "Gallery photo",
        description || null,
        image_url,
        category || "other",
        display_order || 0,
        is_active !== false,
        user.id,
        user.id,
      ]
    );
    const insertId = (result as { insertId: number }).insertId;
    await logCmsAudit("gallery_items", insertId, "create", JSON.stringify({ image_url }), user.id);
    return NextResponse.json({ success: true, id: insertId });
  } catch (error) {
    console.error("[CMS Gallery POST]", error);
    return NextResponse.json({ error: "Failed to create gallery item" }, { status: 500 });
  }
}
