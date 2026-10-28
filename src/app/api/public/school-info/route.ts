import { NextResponse } from "next/server";
import { query } from "@/lib/db";

/**
 * GET /api/public/school-info
 * Public endpoint — no auth required.
 * Returns just the school name, logo URL, and primary color from school_settings.
 */
export async function GET() {
  try {
    const rows = await query<{ setting_key: string; setting_value: string | null }[]>(
      `SELECT setting_key, setting_value
       FROM school_settings
       WHERE setting_key IN ('schoolName','logoUrl','primaryColor')`
    );
    const map: Record<string, string | null> = {};
    rows.forEach((r) => { map[r.setting_key] = r.setting_value; });
    return NextResponse.json({
      schoolName:   map.schoolName   ?? "School Management",
      logoUrl:      map.logoUrl      ?? null,
      primaryColor: map.primaryColor ?? "#10b981",
    });
  } catch (_e: unknown) {
    // Graceful fallback — sidebar must always render
    return NextResponse.json({
      schoolName:   "School Management",
      logoUrl:      null,
      primaryColor: "#10b981",
    });
  }
}
