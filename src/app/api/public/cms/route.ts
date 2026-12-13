import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { ensureCmsSchema } from "@/lib/cms";

export async function GET() {
  try {
    await ensureCmsSchema();

    const settings = await query<{ setting_key: string; setting_value: string | null }[]>(
      `SELECT setting_key, setting_value FROM site_settings`
    );
    const settingsMap: Record<string, string | null> = {};
    settings.forEach((s) => {
      settingsMap[s.setting_key] = s.setting_value;
    });

    const programs = await query(
      `SELECT id, title, description, icon, image_url, grade_levels, display_order
       FROM academic_programs
       WHERE is_active = TRUE
       ORDER BY display_order ASC`
    );

    const gallery = await query(
      `SELECT id, title, description, image_url, category, display_order
       FROM gallery_items
       WHERE is_active = TRUE
       ORDER BY display_order ASC
       LIMIT 24`
    );

    const news = await query(
      `SELECT id, title, excerpt, content, category, featured_image, publish_date
       FROM news_items
       WHERE is_published = TRUE
       ORDER BY publish_date DESC, display_order ASC
       LIMIT 9`
    );

    return NextResponse.json({
      settings: settingsMap,
      programs,
      gallery,
      news,
    });
  } catch (error) {
    console.error("[Public CMS GET]", error);
    return NextResponse.json({ error: "Failed to fetch CMS content" }, { status: 500 });
  }
}
