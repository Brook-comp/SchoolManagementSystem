#!/usr/bin/env node
/**
 * migrate_grades_status.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Adds the `status` ENUM column to the `grades` table and back-fills existing
 * rows to 'draft'.
 *
 * Usage:
 *   node migrate_grades_status.js
 *
 * Reads DB credentials from process.env (or .env.local via dotenv if available).
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

try { require("dotenv").config({ path: ".env.local" }); } catch { /* dotenv optional */ }

const mysql = require("mysql2/promise");
const fs    = require("fs");
const path  = require("path");

async function run() {
  const conn = await mysql.createConnection({
    host:               process.env.DB_HOST     || "localhost",
    port:               Number(process.env.DB_PORT) || 3306,
    user:               process.env.DB_USER     || "root",
    password:           process.env.DB_PASSWORD || "",
    database:           process.env.DB_NAME     || "school_db",
    multipleStatements: true,
  });

  console.log("[migrate] Connected to MySQL.");

  const sql = fs.readFileSync(
    path.join(__dirname, "migrate_grades_status.sql"),
    "utf8"
  );

  try {
    await conn.query(sql);
    console.log("[migrate] grades.status column migration applied successfully.");
  } catch (err) {
    console.error("[migrate] ERROR:", err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
    console.log("[migrate] Connection closed.");
  }
}

run();
