/**
 * Seed: insert the default admin user.
 * Usage: node seed.js
 */
"use strict";
const mysql  = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { dbConfig } = require("./scripts/db-config");

async function seed() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    const hash = await bcrypt.hash("admin123", 12);

    await conn.execute("DELETE FROM users WHERE username = ?", ["admin"]);
    await conn.execute(
      "INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)",
      ["Admin", "admin", hash, "admin"]
    );

    console.log("✅  Admin user seeded.");
    console.log("   username: admin  |  password: admin123");
    console.log("   ⚠  Change the password after first login.");
  } finally {
    await conn.end();
  }
}

seed().catch(err => { console.error("Seed failed:", err.message); process.exit(1); });
