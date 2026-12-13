import { query } from "@/lib/db";

const DEFAULT_SETTINGS: { key: string; value: string; type: string }[] = [
  { key: "school_name", value: "Our School", type: "text" },
  { key: "school_tagline", value: "Excellence in Education", type: "text" },
  { key: "logo_url", value: "", type: "image" },
  { key: "primary_color", value: "#10b981", type: "text" },
  { key: "hero_headline", value: "Welcome to Our School", type: "text" },
  { key: "hero_subtitle", value: "Empowering students with quality education and modern learning.", type: "textarea" },
  { key: "hero_banner_url", value: "", type: "image" },
  { key: "hero_cta_text", value: "Student / Teacher Login", type: "text" },
  { key: "hero_cta_link", value: "/login", type: "url" },
  { key: "about_title", value: "About Our School", type: "text" },
  { key: "about_content", value: "We are committed to providing a world-class education in a nurturing environment.", type: "textarea" },
  { key: "about_image_url", value: "", type: "image" },
  { key: "mission_statement", value: "To nurture well-rounded individuals equipped with knowledge, skills, and values.", type: "textarea" },
  { key: "vision_statement", value: "To be a center of academic excellence recognized for innovation and student success.", type: "textarea" },
  { key: "contact_email", value: "", type: "email" },
  { key: "contact_phone", value: "", type: "phone" },
  { key: "contact_phone_alt", value: "", type: "phone" },
  { key: "contact_address", value: "", type: "textarea" },
  { key: "facebook_url", value: "", type: "url" },
  { key: "twitter_url", value: "", type: "url" },
  { key: "instagram_url", value: "", type: "url" },
  { key: "youtube_url", value: "", type: "url" },
  { key: "telegram_url", value: "", type: "url" },
  { key: "footer_tagline", value: "", type: "text" },
  { key: "stats_students", value: "500+", type: "text" },
  { key: "stats_subjects", value: "20+", type: "text" },
  { key: "stats_pass_rate", value: "95%", type: "text" },
  { key: "stats_years", value: "10+", type: "text" },
  // Multi-image hero slideshow (JSON array of URL strings)
  { key: "hero_banner_images", value: "[]", type: "textarea" },
];

async function tryQuery(sql: string, params?: unknown[]) {
  try {
    await query(sql, params);
  } catch {
    /* column/table already exists or optional */
  }
}

async function runEnsure() {
  await query(`
    CREATE TABLE IF NOT EXISTS site_settings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      setting_key VARCHAR(100) NOT NULL UNIQUE,
      setting_value TEXT,
      setting_type ENUM('text', 'textarea', 'url', 'image', 'email', 'phone') DEFAULT 'text',
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      updated_by INT DEFAULT NULL,
      INDEX idx_setting_key (setting_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS academic_programs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      icon VARCHAR(100) DEFAULT 'BookOpen',
      image_url VARCHAR(500) DEFAULT NULL,
      grade_levels VARCHAR(100),
      display_order INT DEFAULT 0,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_by INT DEFAULT NULL,
      updated_by INT DEFAULT NULL,
      INDEX idx_display_order (display_order),
      INDEX idx_active (is_active)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await tryQuery(`ALTER TABLE academic_programs ADD COLUMN image_url VARCHAR(500) DEFAULT NULL AFTER icon`);

  await query(`
    CREATE TABLE IF NOT EXISTS gallery_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      image_url VARCHAR(500) NOT NULL,
      category VARCHAR(50) DEFAULT 'other',
      display_order INT DEFAULT 0,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_by INT DEFAULT NULL,
      updated_by INT DEFAULT NULL,
      INDEX idx_category (category),
      INDEX idx_display_order (display_order),
      INDEX idx_active (is_active)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS news_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      excerpt VARCHAR(500),
      category VARCHAR(50) DEFAULT 'news',
      featured_image VARCHAR(500),
      is_published BOOLEAN DEFAULT FALSE,
      publish_date DATE,
      display_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_by INT DEFAULT NULL,
      updated_by INT DEFAULT NULL,
      INDEX idx_category (category),
      INDEX idx_published (is_published),
      INDEX idx_publish_date (publish_date),
      INDEX idx_display_order (display_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS cms_audit_log (
      id INT AUTO_INCREMENT PRIMARY KEY,
      table_name VARCHAR(100) NOT NULL,
      record_id INT NOT NULL,
      action ENUM('create', 'update', 'delete') NOT NULL,
      old_value TEXT,
      new_value TEXT,
      changed_by INT NOT NULL,
      changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      ip_address VARCHAR(45),
      INDEX idx_table_record (table_name, record_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  for (const s of DEFAULT_SETTINGS) {
    await query(
      `INSERT IGNORE INTO site_settings (setting_key, setting_value, setting_type) VALUES (?, ?, ?)`,
      [s.key, s.value, s.type]
    );
  }

  try {
    const rows = await query<{ schoolName: string; logoUrl: string | null; primaryColor: string }[]>(
      `SELECT schoolName, logoUrl, primaryColor FROM school_settings LIMIT 1`
    );
    if (rows[0]) {
      const current = await query<{ setting_key: string; setting_value: string | null }[]>(
        `SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN ('school_name','logo_url','primary_color')`
      );
      const map: Record<string, string | null> = {};
      current.forEach((r) => { map[r.setting_key] = r.setting_value; });
      if (!map.school_name || map.school_name === "Our School") {
        await query(`UPDATE site_settings SET setting_value = ? WHERE setting_key = 'school_name'`, [rows[0].schoolName]);
      }
      if ((!map.logo_url || map.logo_url === "") && rows[0].logoUrl) {
        await query(`UPDATE site_settings SET setting_value = ? WHERE setting_key = 'logo_url'`, [rows[0].logoUrl]);
      }
      if ((!map.primary_color || map.primary_color === "#10b981") && rows[0].primaryColor) {
        await query(`UPDATE site_settings SET setting_value = ? WHERE setting_key = 'primary_color'`, [rows[0].primaryColor]);
      }
    }
  } catch {
    /* school_settings may not exist */
  }
}

let cmsReady: Promise<void> | null = null;

export function ensureCmsSchema(): Promise<void> {
  if (!cmsReady) {
    cmsReady = runEnsure().catch((err) => {
      cmsReady = null;
      throw err;
    });
  }
  return cmsReady;
}

export async function upsertSetting(key: string, value: string | null, userId?: number) {
  await query(
    `INSERT INTO site_settings (setting_key, setting_value, updated_by)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    [key, value ?? "", userId ?? null]
  );
}

export async function logCmsAudit(
  tableName: string,
  recordId: number,
  action: "create" | "update" | "delete",
  payload: string,
  userId: number
) {
  try {
    await query(
      `INSERT INTO cms_audit_log (table_name, record_id, action, new_value, changed_by)
       VALUES (?, ?, ?, ?, ?)`,
      [tableName, recordId, action, payload, userId]
    );
  } catch {
    /* audit is optional */
  }
}
