import { NextResponse } from "next/server";
import { query } from "@/lib/db";

/**
 * GET /api/public/school-info
 * Public endpoint — no auth required.
 *
 * Returns school name, logo URL, tagline, and primary color.
 * Primary source: site_settings (CMS). Fallback: school_settings (legacy).
 */
export async function GET() {
  try {
    // Primary: CMS site_settings table
    let rows: { setting_key: string; setting_value: string | null }[] = [];
    try {
      rows = await query<{ setting_key: string; setting_value: string | null }[]>(
        `SELECT setting_key, setting_value
         FROM site_settings
         WHERE setting_key IN ('school_name','logo_url','primary_color','school_tagline')`
      );
    } catch {
      /* site_settings may not exist on a fresh deploy */
    }

    const map: Record<string, string | null> = {};
    rows.forEach((r) => { map[r.setting_key] = r.setting_value; });

    // Fallback to legacy school_settings if CMS values are absent
    if (!map.school_name) {
      try {
        const legacy = await query<{ schoolName: string; logoUrl: string | null; primaryColor: string }[]>(
          `SELECT schoolName, logoUrl, primaryColor FROM school_settings LIMIT 1`
        );
        if (legacy[0]) {
          if (!map.school_name)    map.school_name    = legacy[0].schoolName;
          if (!map.logo_url)       map.logo_url       = legacy[0].logoUrl;
          if (!map.primary_color)  map.primary_color  = legacy[0].primaryColor;
        }
      } catch {
        /* school_settings may not exist */
      }
    }

    return NextResponse.json({
      schoolName:   map.school_name   || "School Management",
      logoUrl:      map.logo_url      || null,
      primaryColor: map.primary_color || "#10b981",
      tagline:      map.school_tagline || "",
    });
  } catch {
    return NextResponse.json({
      schoolName:   "School Management",
      logoUrl:      null,
      primaryColor: "#10b981",
      tagline:      "",
    });
  }
}
