/**
 * Migration: add roll_number to student_profiles and back-fill per-class values.
 * Safe to run multiple times.
 * Usage: node migrate_roll_number.js
 */
"use strict";
const mysql = require("mysql2/promise");
const { dbConfig } = require("./scripts/db-config");

async function migrate() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    // 1. Add column + index if missing
    const [cols] = await conn.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME   = 'student_profiles'
        AND COLUMN_NAME  = 'roll_number'
    `);
    if (cols.length === 0) {
      await conn.execute(`
        ALTER TABLE student_profiles
          ADD COLUMN roll_number INT DEFAULT NULL AFTER class_id,
          ADD INDEX  idx_class_roll (class_id, roll_number)
      `);
      console.log("✅  Added roll_number column and index.");
    } else {
      console.log("✅  roll_number column already present.");
    }

    // 2. Back-fill NULL roll numbers per class (alphabetical by first_name)
    const [classes] = await conn.execute(
      "SELECT DISTINCT class_id FROM student_profiles WHERE class_id IS NOT NULL"
    );
    let updated = 0;
    for (const { class_id } of classes) {
      const [students] = await conn.execute(
        `SELECT id FROM student_profiles
         WHERE class_id = ? AND roll_number IS NULL
         ORDER BY first_name ASC, id ASC`,
        [class_id]
      );
      for (const { id } of students) {
        const [[{ max_rn }]] = await conn.execute(
          "SELECT COALESCE(MAX(roll_number), 0) AS max_rn FROM student_profiles WHERE class_id = ?",
          [class_id]
        );
        await conn.execute(
          "UPDATE student_profiles SET roll_number = ? WHERE id = ?",
          [max_rn + 1, id]
        );
        updated++;
      }
    }
    console.log(`✅  Back-filled roll numbers for ${updated} student(s).`);
  } finally {
    await conn.end();
  }
}

migrate().catch(err => { console.error("Migration failed:", err.message); process.exit(1); });
