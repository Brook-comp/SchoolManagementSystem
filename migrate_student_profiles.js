/**
 * Migration: ensure student_profiles table exists with full schema.
 * Safe to run multiple times.
 * Usage: node migrate_student_profiles.js
 */
"use strict";
const mysql = require("mysql2/promise");
const { dbConfig } = require("./scripts/db-config");

async function migrate() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS student_profiles (
        id                       INT AUTO_INCREMENT PRIMARY KEY,
        user_id                  INT NOT NULL UNIQUE,
        first_name               VARCHAR(100) NOT NULL,
        middle_name              VARCHAR(100) DEFAULT NULL,
        last_name                VARCHAR(100) NOT NULL,
        gender                   ENUM('male','female') NOT NULL,
        class_id                 INT DEFAULT NULL,
        roll_number              INT DEFAULT NULL,
        guardian_name            VARCHAR(255) NOT NULL,
        guardian_relationship    ENUM('father','mother','guardian') NOT NULL DEFAULT 'guardian',
        guardian_phone_primary   VARCHAR(30) NOT NULL,
        guardian_phone_secondary VARCHAR(30) DEFAULT NULL,
        subcity_address          VARCHAR(255) DEFAULT NULL,
        emergency_contact_phone  VARCHAR(30) DEFAULT NULL,
        created_at               TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id)  REFERENCES users(id)   ON DELETE CASCADE,
        FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL
      )
    `);
    console.log("✅  student_profiles table ensured.");

    // Idempotently add any columns introduced after the original table creation
    const additions = [
      ["roll_number",             "INT DEFAULT NULL AFTER class_id"],
      ["subcity_address",         "VARCHAR(255) DEFAULT NULL AFTER guardian_phone_secondary"],
      ["emergency_contact_phone", "VARCHAR(30) DEFAULT NULL AFTER subcity_address"],
    ];
    for (const [col, def] of additions) {
      const [rows] = await conn.execute(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME   = 'student_profiles'
          AND COLUMN_NAME  = ?
      `, [col]);
      if (rows.length === 0) {
        await conn.execute(`ALTER TABLE student_profiles ADD COLUMN ${col} ${def}`);
        console.log(`✅  Added column: ${col}`);
      }
    }
  } finally {
    await conn.end();
  }
}

migrate().catch(err => { console.error("Migration failed:", err.message); process.exit(1); });
