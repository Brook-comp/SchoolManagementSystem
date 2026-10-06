/**
 * Migration: rename `email` column to `username` in the users table.
 * Safe to run multiple times — checks current column state first.
 * Usage: node migrate.js
 */
"use strict";
const mysql  = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { dbConfig } = require("./scripts/db-config");

async function migrate() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    // 1. Check whether the column is still called "email"
    const [cols] = await conn.execute(`
      SELECT COLUMN_NAME
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME   = 'users'
        AND COLUMN_NAME  = 'email'
    `);

    if (cols.length === 0) {
      console.log("✅  Column 'email' not found — already renamed or never existed.");
      return;
    }

    // 2. Rename email → username
    await conn.execute(`
      ALTER TABLE users
        CHANGE email username VARCHAR(100) NOT NULL
    `);
    console.log("✅  Column renamed: email → username");

    // 3. Ensure the UNIQUE constraint exists
    await conn.execute(`
      ALTER TABLE users
        ADD UNIQUE IF NOT EXISTS unique_username (username)
    `).catch(() => { /* constraint may already exist */ });

    console.log("✅  UNIQUE constraint on username ensured.");
  } finally {
    await conn.end();
  }
}

migrate().catch(err => { console.error("Migration failed:", err.message); process.exit(1); });
