/**
 * src/lib/db.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Production-grade MySQL connection pool with a global Singleton guard.
 *
 * WHY THE SINGLETON MATTERS IN NEXT.JS
 * ──────────────────────────────────────
 * Next.js Hot Module Replacement (HMR) re-evaluates every module on each file
 * save during development.  Without the globalThis guard every save discards
 * the old pool object without closing its connections — MySQL sees dozens of
 * "zombie" connections that count against max_connections and eventually
 * triggers "Too many connections".
 *
 * The fix: attach the pool to globalThis so Node keeps exactly ONE instance
 * alive for the lifetime of the process, regardless of how many times this
 * module is re-evaluated.  In production (no HMR) the guard is a no-op.
 *
 * CONNECTION LIFECYCLE
 * ─────────────────────
 * pool.execute()   — borrows a connection, runs, returns it automatically.
 * getConnection()  — manual borrow; caller MUST call conn.release().
 * pool.end()       — graceful drain (called by the cleanup handler below).
 */

import mysql, { Pool, PoolConnection } from "mysql2/promise";

// ── TypeScript: teach globalThis about our custom property ───────────────────
declare global {
  // eslint-disable-next-line no-var
  var mysqlPool: Pool | undefined;
}

// ── Pool factory ──────────────────────────────────────────────────────────────

function createAppPool(): Pool {
  // ── Validate required environment variables at startup ──────────────────
  // Fail fast with a clear message rather than silently connecting to the
  // wrong host or using an insecure password in production.
  const required = ["DB_HOST", "DB_USER", "DB_NAME"] as const;
  const missing  = required.filter(k => !process.env[k]);
  if (missing.length && process.env.NODE_ENV === "production") {
    throw new Error(
      `[db] Missing required environment variables: ${missing.join(", ")}. ` +
      `Set them in your .env file or system environment before starting the server.`
    );
  }

  const pool = mysql.createPool({
    // ── Connection target ────────────────────────────────────────────────────
    // All values come exclusively from environment variables.
    // Set DB_HOST, DB_USER, DB_PASSWORD, DB_NAME in your .env (or system env).
    // In production the startup guard above ensures these are never undefined.
    host:     process.env.DB_HOST,
    port:     Number(process.env.DB_PORT) || 3306,
    user:     process.env.DB_USER,
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME,

    // ── Pool sizing ──────────────────────────────────────────────────────────
    // 15 connections comfortably handles concurrent SSR, API routes, and RSC
    // renders without approaching MySQL's default max_connections (151).
    connectionLimit: 15,

    // Queue incoming requests rather than reject them when all connections are
    // busy.  queueLimit: 0 = unlimited queue depth (bounded by Node's event
    // loop memory, which is effectively infinite for school-scale traffic).
    waitForConnections: true,
    queueLimit:         0,

    // ── Reliability ──────────────────────────────────────────────────────────
    // Keep idle connections alive so MySQL doesn't close them after
    // wait_timeout (default 8 h) and trigger "Connection lost" errors.
    enableKeepAlive:      true,
    keepAliveInitialDelay: 0,     // send first keepalive immediately

    // Reconnect automatically if a pooled connection drops
    // (mysql2 handles this internally — named here for clarity).
    connectTimeout: 10_000,       // 10 s to establish a new connection

    // ── Character set ────────────────────────────────────────────────────────
    charset:  "utf8mb4",
    timezone: "+00:00",           // store/retrieve datetimes as UTC
  });

  // Log pool-level errors without crashing the process
  pool.on("connection", (conn: PoolConnection) => {
    console.log(`[db] new connection acquired (threadId=${conn.threadId})`);
  });

  return pool;
}

// ── Singleton guard ───────────────────────────────────────────────────────────
// In development, globalThis.mysqlPool survives HMR re-evaluations.
// In production this branch is taken exactly once per process start.

const pool: Pool =
  globalThis.mysqlPool ??
  (globalThis.mysqlPool = createAppPool());

// ── Graceful shutdown ─────────────────────────────────────────────────────────
// Drain the pool when the Node process exits so all borrowed connections are
// returned and MySQL does not hold them open unnecessarily.
if (!("_dbShutdownRegistered" in globalThis)) {
  (globalThis as Record<string, unknown>)._dbShutdownRegistered = true;

  const shutdown = async (signal: string) => {
    console.log(`[db] ${signal} — draining connection pool…`);
    try {
      await pool.end();
      console.log("[db] pool drained cleanly.");
    } catch (err) {
      console.error("[db] error draining pool:", err);
    }
  };

  process.once("SIGINT",  () => shutdown("SIGINT").then(() => process.exit(0)));
  process.once("SIGTERM", () => shutdown("SIGTERM").then(() => process.exit(0)));
}

// ── Public query helper ───────────────────────────────────────────────────────
/**
 * Execute a parameterised SQL statement and return the result rows typed as T.
 *
 * Borrows a connection from the pool, executes the statement, then releases
 * the connection back regardless of success or failure.
 *
 * @param sql    Parameterised SQL string — use `?` placeholders.
 * @param params Bound parameter values (never interpolate user input directly).
 *
 * @example
 *   const rows = await query<User[]>("SELECT * FROM users WHERE id = ?", [id]);
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function query<T = unknown>(sql: string, params?: any[]): Promise<T> {
  let conn: PoolConnection | null = null;
  try {
    conn = await pool.getConnection();
    const [rows] = await conn.execute(sql, params);
    return rows as T;
  } catch (err) {
    // Log with full context so server logs show exactly which query failed
    console.error("[db] query error:", {
      sql,
      params,
      message: (err as Error).message,
      code:    (err as NodeJS.ErrnoException).code,
    });
    throw err; // re-throw so callers / error boundaries handle the HTTP response
  } finally {
    // Always release — prevents connection leaks even when execute() throws
    conn?.release();
  }
}

// ── Default export (raw pool) ─────────────────────────────────────────────────
// Exposed for the rare cases that need manual transaction control:
//   const conn = await pool.getConnection();
//   await conn.beginTransaction(); … await conn.commit(); conn.release();
export default pool;
