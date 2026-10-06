#!/usr/bin/env node
/**
 * migrate_all_grades_columns.js
 * ─────────────────────────────────────────────────────────────────────────────
 * ONE-SHOT consolidated migration for the grades table.
 *
 * Applies every column / index / constraint that was added across Phases 1–6
 * in the correct dependency order.  Safe to run as many times as needed —
 * every step queries information_schema before acting.
 *
 * Columns added (in order)
 * ────────────────────────
 *  Phase 2 (migrate_assessment_config.js)
 *    grades.quiz_mark       DECIMAL(5,2)  — CA quiz component
 *    grades.assignment_mark DECIMAL(5,2)  — CA assignment component
 *    grades.mid_mark        DECIMAL(5,2)  — CA mid-exam component
 *    grades.extra_marks     JSON          — ad-hoc dynamic columns
 *    UNIQUE KEY uq_grade_entry(student_id, class_id, subject_id, semester)
 *
 *  Phase 2 (migrate_grades_status.js)
 *    grades.status  ENUM('draft','submitted','published')  DEFAULT 'draft'
 *
 *  Phase 3 (migrate_grades_submission.js)
 *    grades.status  — ENUM extended to include 'submitted'
 *    grades.submitted_at  DATETIME        — handover timestamp
 *    grades.submitted_by  INT → FK users  — submitting teacher id
 *
 * Also ensures the classes table has the columns needed by the lock guard:
 *    classes.grades_locked  TINYINT(1)    — homeroom lock flag
 *
 * Usage
 * ─────
 *   node migrate_all_grades_columns.js
 *
 * Compatible with MySQL 5.7+, MySQL 8+, MariaDB 10.3+
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

// Load .env.local from project root before anything else
try {
  require("dotenv").config({
    path: require("path").resolve(__dirname, ".env.local"),
  });
} catch { /* dotenv optional — system env used on VPS */ }

const mysql = require("mysql2/promise");

const DB = process.env.DB_NAME || "school_db";

async function run() {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || "localhost",
    port:     Number(process.env.DB_PORT) || 3306,
    user:     process.env.DB_USER     || "root",
    password: process.env.DB_PASSWORD || "",
    database: DB,
  });

  console.log(`\n[migrate] Connected to ${DB}.\n`);

  try {
    // ─────────────────────────────────────────────────────────────────────────
    // PART 1 — grades table: component columns
    // ─────────────────────────────────────────────────────────────────────────
    console.log("── Part 1: grades component columns ──────────────────────");

    await addColumn(conn, "grades", "quiz_mark",
      "DECIMAL(5,2) DEFAULT NULL COMMENT 'CA quiz component mark'");

    await addColumn(conn, "grades", "assignment_mark",
      "DECIMAL(5,2) DEFAULT NULL COMMENT 'CA assignment component mark'");

    await addColumn(conn, "grades", "mid_mark",
      "DECIMAL(5,2) DEFAULT NULL COMMENT 'CA mid-exam component mark'");

    await addColumn(conn, "grades", "extra_marks",
      "JSON DEFAULT NULL COMMENT 'Ad-hoc dynamic CA columns as JSON key:value'");

    // ─────────────────────────────────────────────────────────────────────────
    // PART 2 — grades table: status column
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n── Part 2: grades.status column ──────────────────────────");

    const [statusRows] = await conn.execute(
      `SELECT COLUMN_TYPE
       FROM   information_schema.COLUMNS
       WHERE  TABLE_SCHEMA = DATABASE()
         AND  TABLE_NAME   = 'grades'
         AND  COLUMN_NAME  = 'status'`
    );

    if (statusRows.length === 0) {
      // Column does not exist at all — create with full ENUM
      await conn.execute(`
        ALTER TABLE grades
          ADD COLUMN status
            ENUM('draft','submitted','published') NOT NULL DEFAULT 'draft'
            COMMENT 'draft=saved; submitted=sent to homeroom; published=finalised'
      `);
      console.log("  ✅  grades.status column created (draft/submitted/published).");
    } else {
      const currentType = statusRows[0].COLUMN_TYPE || "";
      if (!currentType.includes("submitted")) {
        // Column exists but ENUM is missing 'submitted' — extend it
        await conn.execute(`
          ALTER TABLE grades
            MODIFY COLUMN status
              ENUM('draft','submitted','published') NOT NULL DEFAULT 'draft'
              COMMENT 'draft=saved; submitted=sent to homeroom; published=finalised'
        `);
        console.log("  ✅  grades.status ENUM extended to include 'submitted'.");
      } else {
        console.log("  ✓   grades.status already correct:", currentType);
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PART 3 — grades table: submission audit columns
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n── Part 3: grades submission audit columns ────────────────");

    await addColumn(conn, "grades", "submitted_at",
      "DATETIME DEFAULT NULL COMMENT 'UTC timestamp when subject teacher submitted marks'");

    await addColumn(conn, "grades", "submitted_by",
      "INT DEFAULT NULL COMMENT 'users.id of the teacher who submitted'");

    // Foreign key — add only if the column was just created and FK is absent
    const [fkRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM   information_schema.TABLE_CONSTRAINTS
       WHERE  TABLE_SCHEMA    = DATABASE()
         AND  TABLE_NAME      = 'grades'
         AND  CONSTRAINT_NAME = 'fk_grades_submitted_by'
         AND  CONSTRAINT_TYPE = 'FOREIGN KEY'`
    );
    if (Number(fkRows[0].cnt) === 0) {
      await conn.execute(`
        ALTER TABLE grades
          ADD CONSTRAINT fk_grades_submitted_by
            FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL
      `);
      console.log("  ✅  FK fk_grades_submitted_by added.");
    } else {
      console.log("  ✓   FK fk_grades_submitted_by already exists.");
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PART 4 — grades table: unique key for ON DUPLICATE KEY UPDATE
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n── Part 4: grades unique key ──────────────────────────────");

    const [uqRows] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM   information_schema.TABLE_CONSTRAINTS
       WHERE  TABLE_SCHEMA    = DATABASE()
         AND  TABLE_NAME      = 'grades'
         AND  CONSTRAINT_NAME = 'uq_grade_entry'
         AND  CONSTRAINT_TYPE = 'UNIQUE'`
    );
    if (Number(uqRows[0].cnt) === 0) {
      // Check for duplicate rows first — can't create unique key if dupes exist
      const [dupRows] = await conn.execute(`
        SELECT student_id, class_id, subject_id, semester, COUNT(*) AS cnt
        FROM   grades
        GROUP  BY student_id, class_id, subject_id, semester
        HAVING cnt > 1
        LIMIT  1
      `);
      if (dupRows.length > 0) {
        console.warn(
          "  ⚠️   Duplicate grade rows detected. Deduplicating (keeping highest id per group)…"
        );
        await conn.execute(`
          DELETE g1 FROM grades g1
          INNER JOIN grades g2
            ON  g1.student_id = g2.student_id
            AND g1.class_id   = g2.class_id
            AND g1.subject_id = g2.subject_id
            AND g1.semester   = g2.semester
            AND g1.id         < g2.id
        `);
        const affected = (await conn.execute("SELECT ROW_COUNT() AS n"))[0][0].n;
        console.log(`  ✅  Removed ${affected} duplicate row(s).`);
      }
      await conn.execute(`
        ALTER TABLE grades
          ADD UNIQUE KEY uq_grade_entry (student_id, class_id, subject_id, semester)
      `);
      console.log("  ✅  UNIQUE KEY uq_grade_entry added.");
    } else {
      console.log("  ✓   UNIQUE KEY uq_grade_entry already exists.");
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PART 5 — classes table: grades_locked column (lock guard)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n── Part 5: classes.grades_locked column ───────────────────");

    await addColumn(conn, "classes", "grades_locked",
      "TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = homeroom teacher locked grades'");

    // ─────────────────────────────────────────────────────────────────────────
    // PART 6 — Summary
    // ─────────────────────────────────────────────────────────────────────────
    console.log(`
╔══════════════════════════════════════════════════════════════════╗
║  Migration complete — grades table is fully up to date.         ║
╠══════════════════════════════════════════════════════════════════╣
║  grades columns verified / added:                               ║
║    quiz_mark, assignment_mark, mid_mark, extra_marks            ║
║    status  ENUM(draft, submitted, published)                    ║
║    submitted_at, submitted_by  (+ FK → users)                   ║
║    UNIQUE KEY uq_grade_entry                                    ║
║  classes columns verified / added:                              ║
║    grades_locked                                                ║
╚══════════════════════════════════════════════════════════════════╝
    `);

  } catch (err) {
    console.error("\n[migrate] ❌  Error:", err.message);
    console.error("  MySQL code    :", err.code     ?? "—");
    console.error("  SQL message   :", err.sqlMessage ?? "—");
    process.exitCode = 1;
  } finally {
    await conn.end();
    console.log("[migrate] Connection closed.");
  }
}

// ─── Helper: add a column if it does not already exist ───────────────────────

async function addColumn(conn, table, column, ddl) {
  const [rows] = await conn.execute(
    `SELECT COUNT(*) AS cnt
     FROM   information_schema.COLUMNS
     WHERE  TABLE_SCHEMA = DATABASE()
       AND  TABLE_NAME   = ?
       AND  COLUMN_NAME  = ?`,
    [table, column]
  );
  if (Number(rows[0].cnt) === 0) {
    await conn.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
    console.log(`  ✅  ${table}.${column} added.`);
  } else {
    console.log(`  ✓   ${table}.${column} already exists.`);
  }
}

run();
