#!/usr/bin/env node
/**
 * migrate_student_summaries.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Creates (or upgrades) the `student_semester_summaries` table used by Phase 5:
 * Ethiopian 3-Tier Average & Rank Engine.
 *
 * Table purpose
 * ─────────────
 * Stores pre-computed per-student, per-class, per-academic-year grade summaries
 * so report cards and analytics can be served without re-aggregating raw grades
 * on every request.
 *
 * State machine:
 *   grades (raw)  →  [calculate API]  →  student_semester_summaries (cached)
 *                                         ↓
 *                                    report card views
 *
 * Compatible with: MySQL 5.7+, MySQL 8+, MariaDB 10.3+
 *
 * Idempotency
 * ───────────
 * Every step queries information_schema before acting.  Re-running the script
 * any number of times is safe — it will skip steps that are already applied and
 * report each one clearly.
 *
 * Usage:
 *   node migrate_student_summaries.js
 *
 * Reads DB credentials from process.env (or .env.local via dotenv if available).
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

try { require("dotenv").config({ path: ".env.local" }); } catch { /* dotenv optional */ }

const mysql = require("mysql2/promise");

async function run() {
  const db   = process.env.DB_NAME || "school_db";
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || "localhost",
    port:     Number(process.env.DB_PORT) || 3306,
    user:     process.env.DB_USER     || "root",
    password: process.env.DB_PASSWORD || "",
    database: db,
    // multipleStatements NOT used — every statement is a separate execute() call.
  });

  console.log(`[migrate] Connected to ${db}.`);

  try {

    // ── Step 1: Create the table if it does not exist ─────────────────────
    //
    // We use CREATE TABLE IF NOT EXISTS so this step is always safe.
    // The minimal column set is defined here; additional columns are added
    // idempotently in the steps below.
    console.log("[migrate] Ensuring student_semester_summaries table exists…");

    await conn.execute(`
      CREATE TABLE IF NOT EXISTS student_semester_summaries (
        id           INT AUTO_INCREMENT PRIMARY KEY,
        student_id   INT         NOT NULL,
        class_id     INT         NOT NULL,
        academic_year VARCHAR(9) NOT NULL DEFAULT '2024-2025'
                        COMMENT 'e.g. 2024-2025 — Ethiopian school year starts September',
        updated_at   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP
                        ON UPDATE CURRENT_TIMESTAMP,

        UNIQUE KEY uq_summary (student_id, class_id, academic_year),

        CONSTRAINT fk_summary_student
          FOREIGN KEY (student_id) REFERENCES users(id)   ON DELETE CASCADE,
        CONSTRAINT fk_summary_class
          FOREIGN KEY (class_id)   REFERENCES classes(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        COMMENT='Pre-computed 3-tier per-student grade summaries for report cards'
    `);

    console.log("  ✅  student_semester_summaries table created (or already exists).");

    // ── Helper: add a column if it is missing ─────────────────────────────
    async function addColumnIfMissing(table, column, ddl, comment) {
      const [rows] = await conn.execute(
        `SELECT COUNT(*) AS cnt
         FROM   information_schema.COLUMNS
         WHERE  TABLE_SCHEMA = ?
           AND  TABLE_NAME   = ?
           AND  COLUMN_NAME  = ?`,
        [db, table, column]
      );
      if (Number(rows[0].cnt) === 0) {
        await conn.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
        console.log(`  ✅  ${table}.${column} added.  ${comment ? `(${comment})` : ""}`);
      } else {
        console.log(`  ✓   ${table}.${column} already exists.`);
      }
    }

    // ── Step 2: Semester I columns ────────────────────────────────────────
    console.log("[migrate] Checking Semester I columns…");

    await addColumnIfMissing(
      "student_semester_summaries", "sem1_total",
      "DECIMAL(7,2) DEFAULT NULL COMMENT 'Sum of all submitted subject totals for Semester I'",
      "Sem I raw total"
    );
    await addColumnIfMissing(
      "student_semester_summaries", "sem1_avg",
      "DECIMAL(5,2) DEFAULT NULL COMMENT 'Semester I average = sem1_total / subjects_with_grades'",
      "Sem I average"
    );
    await addColumnIfMissing(
      "student_semester_summaries", "sem1_rank",
      "INT DEFAULT NULL COMMENT 'Dense rank within the class for Semester I (1 = highest)'",
      "Sem I dense rank"
    );

    // ── Step 3: Semester II columns ───────────────────────────────────────
    console.log("[migrate] Checking Semester II columns…");

    await addColumnIfMissing(
      "student_semester_summaries", "sem2_total",
      "DECIMAL(7,2) DEFAULT NULL COMMENT 'Sum of all submitted subject totals for Semester II'",
      "Sem II raw total"
    );
    await addColumnIfMissing(
      "student_semester_summaries", "sem2_avg",
      "DECIMAL(5,2) DEFAULT NULL COMMENT 'Semester II average = sem2_total / subjects_with_grades'",
      "Sem II average"
    );
    await addColumnIfMissing(
      "student_semester_summaries", "sem2_rank",
      "INT DEFAULT NULL COMMENT 'Dense rank within the class for Semester II (1 = highest)'",
      "Sem II dense rank"
    );

    // ── Step 4: Yearly summary columns ────────────────────────────────────
    console.log("[migrate] Checking yearly summary columns…");

    await addColumnIfMissing(
      "student_semester_summaries", "yearly_avg",
      "DECIMAL(5,2) DEFAULT NULL COMMENT 'Annual average = (sem1_avg + sem2_avg) / 2'",
      "Annual average"
    );
    await addColumnIfMissing(
      "student_semester_summaries", "yearly_rank",
      "INT DEFAULT NULL COMMENT 'Dense annual rank within the class (1 = highest)'",
      "Annual dense rank"
    );

    // ── Step 5: Subject count columns (needed for recalculation audit) ────
    //   Stored so the calculate API can detect stale summaries without
    //   re-counting raw grade rows.
    console.log("[migrate] Checking subject-count audit columns…");

    await addColumnIfMissing(
      "student_semester_summaries", "sem1_subject_count",
      "SMALLINT UNSIGNED DEFAULT 0 COMMENT 'Number of subjects with submitted marks in Semester I'",
      "Sem I subject count"
    );
    await addColumnIfMissing(
      "student_semester_summaries", "sem2_subject_count",
      "SMALLINT UNSIGNED DEFAULT 0 COMMENT 'Number of subjects with submitted marks in Semester II'",
      "Sem II subject count"
    );

    // ── Step 6: Performance index on academic_year ────────────────────────
    //   Queries filtering by (class_id, academic_year) for roster reports
    //   benefit from this composite index.
    console.log("[migrate] Checking idx_summary_class_year index…");

    const [idxRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM   information_schema.STATISTICS
       WHERE  TABLE_SCHEMA = ?
         AND  TABLE_NAME   = 'student_semester_summaries'
         AND  INDEX_NAME   = 'idx_summary_class_year'`,
      [db]
    );

    if (Number(idxRows[0].cnt) === 0) {
      await conn.execute(`
        ALTER TABLE student_semester_summaries
          ADD INDEX idx_summary_class_year (class_id, academic_year)
      `);
      console.log("  ✅  idx_summary_class_year index added.");
    } else {
      console.log("  ✓   idx_summary_class_year already exists.");
    }

    // ── Step 7: Performance index on student_id ───────────────────────────
    //   Student portal queries filter by student_id alone.
    console.log("[migrate] Checking idx_summary_student index…");

    const [sidxRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM   information_schema.STATISTICS
       WHERE  TABLE_SCHEMA = ?
         AND  TABLE_NAME   = 'student_semester_summaries'
         AND  INDEX_NAME   = 'idx_summary_student'`,
      [db]
    );

    if (Number(sidxRows[0].cnt) === 0) {
      await conn.execute(`
        ALTER TABLE student_semester_summaries
          ADD INDEX idx_summary_student (student_id)
      `);
      console.log("  ✅  idx_summary_student index added.");
    } else {
      console.log("  ✓   idx_summary_student already exists.");
    }

    console.log("\n[migrate] student_semester_summaries migration completed successfully.");
    console.log("[migrate] Final schema summary:");
    console.log("  student_semester_summaries");
    console.log("  ├─ id, student_id (FK→users), class_id (FK→classes), academic_year");
    console.log("  ├─ sem1_total, sem1_avg, sem1_rank, sem1_subject_count");
    console.log("  ├─ sem2_total, sem2_avg, sem2_rank, sem2_subject_count");
    console.log("  ├─ yearly_avg, yearly_rank");
    console.log("  ├─ updated_at (auto-updated)");
    console.log("  ├─ UNIQUE (student_id, class_id, academic_year)");
    console.log("  ├─ INDEX  (class_id, academic_year)");
    console.log("  └─ INDEX  (student_id)");

  } catch (err) {
    console.error("[migrate] ERROR:", err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
    console.log("[migrate] Connection closed.");
  }
}

run();
