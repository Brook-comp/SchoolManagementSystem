/**
 * scripts/db-config.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralised MySQL connection config for ALL migration and seed scripts.
 * Reads exclusively from environment variables — zero hardcoded credentials.
 *
 * Resolution order for environment variables:
 *   1. System environment  (VPS: set via /etc/environment or systemd unit)
 *   2. .env.local          (local dev: auto-loaded by this file via dotenv)
 *
 * Required variables:
 *   DB_HOST      — MySQL host    (e.g. 127.0.0.1 or remote IP)
 *   DB_USER      — MySQL user
 *   DB_PASSWORD  — MySQL password
 *   DB_NAME      — Database name
 *
 * Optional:
 *   DB_PORT      — Defaults to 3306
 *
 * Usage in any script:
 *   const { dbConfig, requireEnv } = require("./scripts/db-config");
 *   const conn = await mysql.createConnection(dbConfig);
 */

"use strict";

const path = require("path");

// ── Load .env.local for local development ─────────────────────────────────────
// dotenv is a dev dependency; on VPS env vars come from the system environment.
try {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env.local") });
} catch {
  // dotenv not installed — system environment must supply the variables
}

// ── Strict validation ─────────────────────────────────────────────────────────
const REQUIRED_VARS = ["DB_HOST", "DB_USER", "DB_NAME"];
const missing = REQUIRED_VARS.filter((k) => !process.env[k]);

if (missing.length > 0) {
  console.error(
    `[db-config] ❌  Missing required environment variables: ${missing.join(", ")}\n` +
    `           Set them in .env.local (local dev) or the system environment (VPS).`
  );
  process.exit(1);
}

// ── Connection config ─────────────────────────────────────────────────────────
const dbConfig = {
  host:               process.env.DB_HOST,
  port:               Number(process.env.DB_PORT) || 3306,
  user:               process.env.DB_USER,
  password:           process.env.DB_PASSWORD ?? "",
  database:           process.env.DB_NAME,
  multipleStatements: true,
  charset:            "utf8mb4",
  timezone:           "+00:00",
};

module.exports = { dbConfig };
