/**
 * migrate_report_card_publishing.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Adds grades_locked, status, and published_at columns to the classes table.
 * Safe to run multiple times — checks for each column before adding it.
 * Usage: node migrate_report_card_publishing.js
 */
"use strict";

const fs    = require("fs");
const path  = require("path");
const mysql = require("mysql2/promise");

// ── Load .env.local manually (dotenv may not be a top-level dep) ──────────────
const envFile = path.resolve(__dirname, ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

const dbConfig = {
  host:     process.env.DB_HOST     || "127.0.0.1",
  port:     Number(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME     || "school_db",
  charset:  "utf8mb4",
};

async function migrate() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    console.log("Checking classes table columns…");

    // Fetch existing column names in one query
    const [existing] = await conn.execute(`
      SELECT COLUMN_NAME
      FROM   INFORMATION_SCHEMA.COLUMNS
      WHERE  TABLE_SCHEMA = DATABASE()
        AND  TABLE_NAME   = 'classes'
        AND  COLUMN_NAME  IN ('grades_locked', 'status', 'published_at')
    `);
    const have = new Set(existing.map((r) => r.COLUMN_NAME));

    if (!have.has("grades_locked")) {
      await conn.execute(`
        ALTER TABLE classes
          ADD COLUMN grades_locked TINYINT(1) NOT NULL DEFAULT 0
            COMMENT '1 = grades are locked for editing'
      `);
      console.log("  ✅  Added grades_locked column.");
    } else {
      console.log("  ✓   grades_locked already present.");
    }

    if (!have.has("status")) {
      await conn.execute(`
        ALTER TABLE classes
          ADD COLUMN status ENUM('draft','published') NOT NULL DEFAULT 'draft'
            COMMENT 'Report card publishing status'
      `);
      console.log("  ✅  Added status column.");
    } else {
      console.log("  ✓   status already present.");
    }

    if (!have.has("published_at")) {
      await conn.execute(`
        ALTER TABLE classes
          ADD COLUMN published_at TIMESTAMP NULL DEFAULT NULL
            COMMENT 'When report cards were published to students/parents'
      `);
      console.log("  ✅  Added published_at column.");
    } else {
      console.log("  ✓   published_at already present.");
    }

    console.log("\n✅  Migration complete.");
  } finally {
    await conn.end();
  }
}

migrate().catch((err) => {
  console.error("✗  Migration failed:", err.message);
  process.exit(1);
});
