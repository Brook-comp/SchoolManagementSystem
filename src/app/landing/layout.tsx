import type { Metadata } from "next";
import { query } from "@/lib/db";

interface Branding {
  schoolName: string;
  logoUrl: string | null;
  primaryColor: string;
}

async function getBranding(): Promise<Branding> {
  try {
    let rows: { setting_key: string; setting_value: string | null }[] = [];
    try {
      rows = await query<{ setting_key: string; setting_value: string | null }[]>(
        `SELECT setting_key, setting_value
         FROM site_settings
         WHERE setting_key IN ('school_name','logo_url','primary_color')`
      );
    } catch { /* table may not exist on first boot */ }

    const map: Record<string, string | null> = {};
    rows.forEach((r) => { map[r.setting_key] = r.setting_value; });

    if (!map.school_name) {
      try {
        const legacy = await query<{ schoolName: string; logoUrl: string | null; primaryColor: string }[]>(
          `SELECT schoolName, logoUrl, primaryColor FROM school_settings LIMIT 1`
        );
        if (legacy[0]) {
          map.school_name   = legacy[0].schoolName;
          map.logo_url      = legacy[0].logoUrl;
          map.primary_color = legacy[0].primaryColor;
        }
      } catch { /* school_settings may not exist */ }
    }

    return {
      schoolName:   map.school_name   || "School Management",
      logoUrl:      map.logo_url      || null,
      primaryColor: map.primary_color || "#10b981",
    };
  } catch {
    return { schoolName: "School Management", logoUrl: null, primaryColor: "#10b981" };
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const { schoolName, logoUrl } = await getBranding();
  return {
    title: schoolName,
    description: `Welcome to ${schoolName}`,
    icons: logoUrl
      ? {
          icon:     [{ url: logoUrl }],
          shortcut: logoUrl,
          apple:    logoUrl,
        }
      : {
          icon:     [{ url: "/favicon.svg", type: "image/svg+xml" }],
          shortcut: "/favicon.svg",
          apple:    "/favicon.svg",
        },
  };
}

export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
