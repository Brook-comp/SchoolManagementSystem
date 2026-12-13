import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { guardSuperAdmin } from "@/lib/superAdminAuth";
import { ensureCmsSchema, logCmsAudit, upsertSetting } from "@/lib/cms";

interface SiteSetting {
  id: number;
  setting_key: string;
  setting_value: string | null;
  setting_type: string;
  updated_at: string;
}

export async function GET() {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const settings = await query<SiteSetting[]>(
      `SELECT id, setting_key, setting_value, setting_type, updated_at
       FROM site_settings
       ORDER BY setting_key ASC`
    );
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("[CMS Settings GET]", error);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    await ensureCmsSchema();
    const body = await req.json();

    const entries: [string, string | null][] = body.settings && typeof body.settings === "object"
      ? Object.entries(body.settings as Record<string, string | null>)
      : body.setting_key
        ? [[body.setting_key, body.setting_value ?? ""]]
        : [];

    if (!entries.length) {
      return NextResponse.json({ error: "No settings provided" }, { status: 400 });
    }

    for (const [key, value] of entries) {
      await upsertSetting(key, value, user.id);
      await logCmsAudit("site_settings", 0, "update", JSON.stringify({ [key]: value }), user.id);
    }

    const map = Object.fromEntries(entries);
    if (map.school_name !== undefined || map.logo_url !== undefined || map.primary_color !== undefined) {
      try {
        await query(
          `UPDATE school_settings SET
            schoolName   = COALESCE(?, schoolName),
            logoUrl      = COALESCE(?, logoUrl),
            primaryColor = COALESCE(?, primaryColor)
           WHERE id = (SELECT id FROM (SELECT id FROM school_settings LIMIT 1) AS t)`,
          [
            map.school_name ?? null,
            map.logo_url ?? null,
            map.primary_color ?? null,
          ]
        );
      } catch {
        /* school_settings may not exist */
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[CMS Settings PUT]", error);
    return NextResponse.json({ error: "Failed to update setting" }, { status: 500 });
  }
}
