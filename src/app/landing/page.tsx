import { ensureCmsSchema } from "@/lib/cms";
import LandingClient, { type LandingData } from "./LandingClient";

async function getCmsData(): Promise<LandingData> {
  try {
    const { query } = await import("@/lib/db");
    await ensureCmsSchema();

    const settingsRows = await query<{ setting_key: string; setting_value: string | null }[]>(
      `SELECT setting_key, setting_value FROM site_settings`
    );
    const settings: Record<string, string | null> = {};
    settingsRows.forEach((s) => { settings[s.setting_key] = s.setting_value; });

    // Parse multi-image JSON array; fall back to single hero_banner_url for backward compat
    let heroBannerImages: string[] = [];
    try {
      const raw = settings.hero_banner_images;
      if (raw && raw !== "[]") {
        heroBannerImages = JSON.parse(raw) as string[];
      }
    } catch { /* malformed JSON — stay empty */ }
    // Backward compat: if no multi-images set but single URL exists, use it
    if (heroBannerImages.length === 0 && settings.hero_banner_url) {
      heroBannerImages = [settings.hero_banner_url];
    }

    const programs = await query<LandingData["programs"]>(
      `SELECT id, title, description, icon, image_url, grade_levels
       FROM academic_programs WHERE is_active = TRUE ORDER BY display_order ASC`
    );

    const gallery = await query<LandingData["gallery"]>(
      `SELECT id, title, description, image_url, category
       FROM gallery_items WHERE is_active = TRUE ORDER BY display_order ASC LIMIT 24`
    );

    const news = await query<LandingData["news"]>(
      `SELECT id, title, excerpt, content, category, featured_image, publish_date
       FROM news_items WHERE is_published = TRUE ORDER BY publish_date DESC LIMIT 9`
    );

    return { settings, programs, gallery, news, heroBannerImages };
  } catch {
    return { settings: {}, programs: [], gallery: [], news: [], heroBannerImages: [] };
  }
}

export default async function LandingPage() {
  const data = await getCmsData();
  return <LandingClient {...data} />;
}
