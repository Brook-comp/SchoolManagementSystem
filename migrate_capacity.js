/**
 * Migration: add max_capacity column to classes table.
 * Safe to run multiple times.
 * Usage: node migrate_capacity.js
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
        AND TABLE_NAME   = 'classes'
        AND COLUMN_NAME  = 'max_capacity'
    `);
    if (cols.length === 0) {
      await conn.execute(`
        ALTER TABLE classes
          ADD COLUMN max_capacity INT NOT NULL DEFAULT 40
            COMMENT 'Maximum students per section'
      `);
      console.log("✅  Added max_capacity column (default = 40).");
    } else {
      console.log("✅  max_capacity column already present.");
    }
  } finally {
    await conn.end();
  }
}

run().catch(err => { console.error("Migration failed:", err.message); process.exit(1); });
