/**
 * migrate_activity_log.js
 * Run once to create the activity_log table:
 *   node migrate_activity_log.js
 */
// Load .env.local manually without dotenv dependency
const fs = require("fs");
const envPath = require("path").join(__dirname, ".env.local");
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, "utf8").split(/\r?\n/).forEach(line => {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  });
}
const mysql = require("mysql2/promise");

async function main() {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || "127.0.0.1",
    port:     Number(process.env.DB_PORT) || 3306,
    user:     process.env.DB_USER     || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME     || "school_db",
    multipleStatements: true,
  });

  console.log("[migrate] connected — creating activity_log…");

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS activity_log (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      actor_id    INT          DEFAULT NULL,
      actor_name  VARCHAR(255) NOT NULL,
      action      VARCHAR(100) NOT NULL,
      label       VARCHAR(500) NOT NULL,
      target_type VARCHAR(50)  DEFAULT NULL,
      target_id   INT          DEFAULT NULL,
      created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
      INDEX idx_created_at (created_at DESC)
    )
  `);

  console.log("[migrate] activity_log table ready.");
  await conn.end();
}

main().catch(err => { console.error(err); process.exit(1); });
