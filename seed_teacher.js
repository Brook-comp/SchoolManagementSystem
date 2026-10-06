/**
 * Seed: insert a demo teacher user with profile.
 * Usage: node seed_teacher.js
 */
"use strict";
const mysql  = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { dbConfig } = require("./scripts/db-config");

async function seed() {
  const conn = await mysql.createConnection(dbConfig);
  try {
    const hash = await bcrypt.hash("teacher123", 12);

    await conn.execute("DELETE FROM users WHERE username = ?", ["teacher1"]);
    const [result] = await conn.execute(
      "INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)",
      ["Demo Teacher", "teacher1", hash, "teacher"]
    );
    const teacherId = result.insertId;

    await conn.execute(
      `INSERT INTO teacher_profiles
         (user_id, first_name, middle_name, gender, phone, qualification, teacher_type)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE first_name = VALUES(first_name)`,
      [teacherId, "Demo", "Teacher", "male", "+251900000000", "Bachelor's Degree", "subject"]
    );

    console.log("✅  Demo teacher seeded.");
    console.log("   username: teacher1  |  password: teacher123");
  } finally {
    await conn.end();
  }
}

seed().catch(err => { console.error("Seed failed:", err.message); process.exit(1); });
