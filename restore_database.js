/**
 * Restore Database - Safe Recovery Script
 * This checks what's in the database and helps restore if needed
 */
const mysql = require("mysql2/promise");
require("dotenv").config({ path: ".env.local" });

async function restore() {
  console.log("\n🔍 Checking Database Status...\n");

  try {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME,
    });

    console.log("✅ Connected to database\n");

    // Check tables
    const [tables] = await conn.execute("SHOW TABLES");
    console.log(`📊 Found ${tables.length} tables in database`);

    if (tables.length === 0) {
      console.log("\n⚠️  DATABASE IS EMPTY!");
      console.log("You need to restore the schema and seed data.");
      console.log("\nRun these commands in MySQL Workbench:");
      console.log("1. File → Open SQL Script → database/schema.sql → Execute");
      console.log("2. File → Open SQL Script → database/seed.sql → Execute");
      await conn.end();
      return;
    }

    // Check key tables
    const checkTables = ['users', 'classes', 'subjects', 'grades', 'materials'];
    console.log("\n📋 Checking key tables:\n");

    for (const table of checkTables) {
      try {
        const [rows] = await conn.execute(`SELECT COUNT(*) as count FROM ${table}`);
        const count = rows[0].count;
        console.log(`  ${table.padEnd(20)} ${count} rows ${count > 0 ? '✅' : '⚠️'}`);
      } catch (err) {
        console.log(`  ${table.padEnd(20)} ❌ MISSING`);
      }
    }

    // Check super admin
    console.log("\n👤 Checking users:");
    const [users] = await conn.execute(
      "SELECT id, username, role FROM users ORDER BY role, id"
    );

    if (users.length === 0) {
      console.log("  ⚠️  No users found - run seed.sql");
    } else {
      users.forEach(u => {
        console.log(`  ${u.role.padEnd(12)} ${u.username} (ID: ${u.id})`);
      });
    }

    console.log("\n" + "=".repeat(60));
    console.log("📊 Database Status Summary:");
    console.log("=".repeat(60));

    if (users.length > 0 && tables.length >= 10) {
      console.log("✅ Database looks healthy!");
      console.log("\nYou can login with:");
      const superAdmin = users.find(u => u.role === 'super_admin');
      if (superAdmin) {
        console.log("  Username: superadmin");
        console.log("  Password: SuperAdmin@1100");
      } else {
        console.log("  Username: admin");
        console.log("  Password: admin123");
      }
    } else {
      console.log("⚠️  Database needs restoration!");
      console.log("\n📝 To restore:");
      console.log("1. Open MySQL Workbench");
      console.log("2. File → Open SQL Script → database/schema.sql");
      console.log("3. Click Execute (⚡)");
      console.log("4. File → Open SQL Script → database/seed.sql");
      console.log("5. Click Execute (⚡)");
    }

    await conn.end();

  } catch (err) {
    console.error("❌ Error:", err.message);
    if (err.code === 'ER_BAD_DB_ERROR') {
      console.log("\n⚠️  Database 'school_db' doesn't exist!");
      console.log("\nTo create it:");
      console.log("1. Open MySQL Workbench");
      console.log("2. Run: CREATE DATABASE school_db;");
      console.log("3. Then run database/schema.sql");
      console.log("4. Then run database/seed.sql");
    }
    process.exit(1);
  }
}

restore();
