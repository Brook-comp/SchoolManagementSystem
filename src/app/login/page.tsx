import { query } from "@/lib/db";
import LoginClient from "./LoginClient";

export const dynamic = "force-dynamic";

interface Branding {
  schoolName: string;
  logoUrl: string | null;
  primaryColor: string;
  tagline: string;
}

async function getBranding(): Promise<Branding> {
  try {
    // Primary: CMS site_settings
    let rows: { setting_key: string; setting_value: string | null }[] = [];
    try {
      rows = await query<{ setting_key: string; setting_value: string | null }[]>(
        `SELECT setting_key, setting_value
         FROM site_settings
         WHERE setting_key IN ('school_name','logo_url','primary_color','school_tagline')`
      );
    } catch {
      /* table may not exist yet on first boot */
    }

    const map: Record<string, string | null> = {};
    rows.forEach((r) => { map[r.setting_key] = r.setting_value; });

    // Fallback: legacy school_settings
    if (!map.school_name) {
      try {
        const legacy = await query<{ schoolName: string; logoUrl: string | null; primaryColor: string }[]>(
          `SELECT schoolName, logoUrl, primaryColor FROM school_settings LIMIT 1`
        );
        if (legacy[0]) {
          map.school_name   = map.school_name   || legacy[0].schoolName;
          map.logo_url      = map.logo_url      || legacy[0].logoUrl;
          map.primary_color = map.primary_color || legacy[0].primaryColor;
        }
      } catch {
        /* school_settings may not exist */
      }
    }

    return {
      schoolName:   map.school_name   || "School Management",
      logoUrl:      map.logo_url      || null,
      primaryColor: map.primary_color || "#10b981",
      tagline:      map.school_tagline || "",
    };
  } catch {
    return {
      schoolName:   "School Management",
      logoUrl:      null,
      primaryColor: "#10b981",
      tagline:      "",
    };
  }
}

export default async function LoginPage() {
  const branding = await getBranding();
  return <LoginClient {...branding} />;
}
