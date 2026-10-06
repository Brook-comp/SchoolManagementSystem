#!/usr/bin/env node
/**
 * migrate_assessment_config.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Run this once to apply the assessment_configs table and the per-component
 * columns on the grades table.
 *
 * Usage:
 *   node migrate_assessment_config.js
 *
 * Reads DB credentials from the environment (or from .env.local if dotenv
 * is available).
 * ─────────────────────────────────────────────────────────────────────────────
 */

"use strict";

// Optional: load .env.local if dotenv is installed
try {
  require("dotenv").config({ path: ".env.local" });
} catch {
  // dotenv not installed — rely on process.env being pre-populated
}

const mysql = require("mysql2/promise");
const fs    = require("fs");
const path  = require("path");

async function run() {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || "localhost",
    port:     Number(process.env.DB_PORT) || 3306,
    user:     process.env.DB_USER     || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME     || "school_db",
    multipleStatements: true,
  });

  console.log("[migrate] Connected to MySQL.");

  const sqlPath = path.join(__dirname, "migrate_assessment_config.sql");
  const sql     = fs.readFileSync(sqlPath, "utf8");

  try {
    await conn.query(sql);
    console.log("[migrate] assessment_configs migration applied successfully.");
  } catch (err) {
    console.error("[migrate] ERROR:", err.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
    console.log("[migrate] Connection closed.");
  }
}

run();
