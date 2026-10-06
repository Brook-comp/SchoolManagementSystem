/**
 * Migration: ensure teacher_profiles table exists and has the department column.
 * Safe to run multiple times.
 * Usage: node migrate_teacher_profiles.js
 */
"use strict";
const mysql = require("mysql2/promise");
const { dbConfig } = require("./scripts/db-config");

async function run() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS teacher_profiles (
        id                INT AUTO_INCREMENT PRIMARY KEY,
        user_id           INT NOT NULL UNIQUE,
        first_name        VARCHAR(100) NOT NULL,
        middle_name       VARCHAR(100) DEFAULT NULL,
        gender            ENUM('male','female') NOT NULL,
        phone             VARCHAR(30)  DEFAULT NULL,
        qualification     VARCHAR(50)  DEFAULT NULL,
        teacher_type      VARCHAR(50)  DEFAULT NULL,
        department        VARCHAR(150) DEFAULT NULL,
        homeroom_class_id INT DEFAULT NULL,
        created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    console.log("✅  teacher_profiles table ensured.");

    const [cols] = await conn.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME   = 'teacher_profiles'
        AND COLUMN_NAME  = 'department'
    `);
    if (cols.length === 0) {
      await conn.execute(`
        ALTER TABLE teacher_profiles
          ADD COLUMN department VARCHAR(150) DEFAULT NULL
            COMMENT 'Faculty / department name'
            AFTER teacher_type
      `);
      console.log("✅  Added department column.");
    } else {
      console.log("✅  department column already present.");
    }
  } finally {
    await conn.end();
  }
}

run().catch(err => { console.error("Migration failed:", err.message); process.exit(1); });
