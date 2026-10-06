#!/usr/bin/env node
/**
 * migrate_grades_submission.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Extends grades.status ENUM with 'submitted' and adds submitted_at /
 * submitted_by audit columns plus a foreign key constraint.
 *
 * Compatible with: MySQL 5.7+, MySQL 8+, MariaDB 10.3+
 *
 * Each step is guarded by an existence check in JavaScript so the script is
 * fully idempotent — safe to re-run any number of times.
 *
 * Usage:
 *   node migrate_grades_submission.js
 *
 * Reads DB credentials from process.env (or .env.local via dotenv).
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

try { require("dotenv").config({ path: ".env.local" }); } catch { /* dotenv optional */ }

const mysql = require("mysql2/promise");

async function run() {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || "localhost",
    port:     Number(process.env.DB_PORT) || 3306,
    user:     process.env.DB_USER     || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME     || "school_db",
    // multipleStatements NOT needed — every statement is executed separately.
  });

  const db = process.env.DB_NAME || "school_db";
  console.log(`[migrate] Connected to ${db}.`);

  try {

    // ── Step 1: Extend grades.status ENUM ──────────────────────────────────
    // Read the current ENUM definition first so we only ALTER when needed.
    // Works on both MySQL and MariaDB.
    console.log("[migrate] Checking grades.status ENUM…");
    const [colRows] = await conn.execute(
      `SELECT COLUMN_TYPE
       FROM   information_schema.COLUMNS
       WHERE  TABLE_SCHEMA = ?
         AND  TABLE_NAME   = 'grades'
         AND  COLUMN_NAME  = 'status'`,
      [db]
    );

    const currentType = colRows[0]?.COLUMN_TYPE ?? "";
    if (!currentType.includes("submitted")) {
      await conn.execute(`
        ALTER TABLE grades
          MODIFY COLUMN status
            ENUM('draft', 'submitted', 'published') NOT NULL DEFAULT 'draft'
            COMMENT 'draft = saved; submitted = sent to homeroom; published = finalised'
      `);
      console.log("  ✅  grades.status ENUM extended to include 'submitted'.");
    } else {
      console.log("  ✓   grades.status already contains 'submitted'.");
    }

    // ── Step 2: Add submitted_at column ────────────────────────────────────
    console.log("[migrate] Checking submitted_at column…");
    const [atRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM   information_schema.COLUMNS
       WHERE  TABLE_SCHEMA = ?
         AND  TABLE_NAME   = 'grades'
         AND  COLUMN_NAME  = 'submitted_at'`,
      [db]
    );

    if (Number(atRows[0].cnt) === 0) {
      await conn.execute(`
        ALTER TABLE grades
          ADD COLUMN submitted_at DATETIME DEFAULT NULL
            COMMENT 'UTC timestamp when subject teacher clicked Send to Homeroom'
      `);
      console.log("  ✅  submitted_at column added.");
    } else {
      console.log("  ✓   submitted_at already exists.");
    }

    // ── Step 3: Add submitted_by column ────────────────────────────────────
    // Added separately from the FK constraint — MariaDB requires the column
    // to exist before a foreign key referencing it can be created.
    console.log("[migrate] Checking submitted_by column…");
    const [byRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM   information_schema.COLUMNS
       WHERE  TABLE_SCHEMA = ?
         AND  TABLE_NAME   = 'grades'
         AND  COLUMN_NAME  = 'submitted_by'`,
      [db]
    );

    if (Number(byRows[0].cnt) === 0) {
      await conn.execute(`
        ALTER TABLE grades
          ADD COLUMN submitted_by INT DEFAULT NULL
            COMMENT 'users.id of the subject teacher who submitted this grade row'
      `);
      console.log("  ✅  submitted_by column added.");
    } else {
      console.log("  ✓   submitted_by already exists.");
    }

    // ── Step 4: Add FK constraint on submitted_by → users(id) ──────────────
    // Check information_schema.KEY_COLUMN_USAGE — works on MySQL and MariaDB.
    console.log("[migrate] Checking fk_grades_submitted_by constraint…");
    const [fkRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM   information_schema.TABLE_CONSTRAINTS
       WHERE  TABLE_SCHEMA     = ?
         AND  TABLE_NAME       = 'grades'
         AND  CONSTRAINT_NAME  = 'fk_grades_submitted_by'
         AND  CONSTRAINT_TYPE  = 'FOREIGN KEY'`,
      [db]
    );

    if (Number(fkRows[0].cnt) === 0) {
      await conn.execute(`
        ALTER TABLE grades
          ADD CONSTRAINT fk_grades_submitted_by
            FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL
      `);
      console.log("  ✅  fk_grades_submitted_by foreign key added.");
    } else {
      console.log("  ✓   fk_grades_submitted_by already exists.");
    }

    console.log("\n[migrate] grades submission migration completed successfully.");

  } catch (err) {
    console.error("[migrate] ERROR:", err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
    console.log("[migrate] Connection closed.");
  }
}

run();
