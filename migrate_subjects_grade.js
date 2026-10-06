/**
 * Migration: add grade_level column to subjects if missing.
 * Safe to run multiple times.
 * Usage: node migrate_subjects_grade.js
 */
"use strict";
const mysql = require("mysql2/promise");
const { dbConfig } = require("./scripts/db-config");

async function run() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    const [cols] = await conn.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME   = 'subjects'
        AND COLUMN_NAME  = 'grade_level'
    `);
    if (cols.length === 0) {
      await conn.execute(`
        ALTER TABLE subjects
          ADD COLUMN grade_level VARCHAR(20) DEFAULT NULL AFTER subject_code
      `);
      console.log("✅  Added grade_level column to subjects.");
    } else {
      console.log("✅  grade_level column already present.");
    }
  } finally {
    await conn.end();
  }
}

run().catch(err => { console.error("Migration failed:", err.message); process.exit(1); });
