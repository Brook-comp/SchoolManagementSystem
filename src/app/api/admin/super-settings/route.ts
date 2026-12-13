import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser, hashPassword } from "@/lib/auth";

function isSuperAdmin() {
  const user = getAuthUser();
  return user?.role === "super_admin" ? user : null;
}

// ─── GET: fetch school settings + list of school_admin accounts ─────────────
export async function GET() {
  const user = isSuperAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  try {
    // Ensure the table exists before querying
    await query(`
      CREATE TABLE IF NOT EXISTS school_settings (
        id                 INT AUTO_INCREMENT PRIMARY KEY,
        schoolName         VARCHAR(200) NOT NULL DEFAULT 'My School',
        logoUrl            VARCHAR(500) DEFAULT NULL,
        primaryColor       VARCHAR(20)  NOT NULL DEFAULT '#10b981',
        passThreshold      INT          NOT NULL DEFAULT 50,
        maxFailedSubjects  INT          NOT NULL DEFAULT 3,
        isSuspended        TINYINT(1)   NOT NULL DEFAULT 0,
        licenseExpiryDate  DATETIME     DEFAULT NULL,
        updatedAt          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    let rows = await query<{
      id: number;
      schoolName: string;
      logoUrl: string | null;
      primaryColor: string;
      passThreshold: number;
      maxFailedSubjects: number;
      isSuspended: number;
      licenseExpiryDate: string | null;
      updatedAt: string;
    }[]>("SELECT * FROM school_settings LIMIT 1");

    if (!rows.length) {
      await query("INSERT INTO school_settings (schoolName) VALUES ('My School')");
      rows = await query("SELECT * FROM school_settings LIMIT 1");
    }

    // Fetch school_admin accounts
    const admins = await query<{ id: number; name: string; username: string; created_at: string }[]>(
      "SELECT id, name, username, created_at FROM users WHERE role = 'admin' ORDER BY name"
    );

    return NextResponse.json({ settings: rows[0], admins });
  } catch (err) {
    console.error("[super-settings GET]", err);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

// ─── PUT: update school settings ────────────────────────────────────────────
export async function PUT(req: NextRequest) {
  const user = isSuperAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const {
    schoolName, logoUrl, primaryColor,
    passThreshold, maxFailedSubjects,
    isSuspended, licenseExpiryDate,
  } = body as {
    schoolName?: string;
    logoUrl?: string | null;
    primaryColor?: string;
    passThreshold?: number;
    maxFailedSubjects?: number;
    isSuspended?: boolean;
    licenseExpiryDate?: string | null;
  };

  try {
    await query(
      `UPDATE school_settings SET
        schoolName        = COALESCE(?, schoolName),
        logoUrl           = ?,
        primaryColor      = COALESCE(?, primaryColor),
        passThreshold     = COALESCE(?, passThreshold),
        maxFailedSubjects = COALESCE(?, maxFailedSubjects),
        isSuspended       = COALESCE(?, isSuspended),
        licenseExpiryDate = ?
       WHERE id = (SELECT id FROM (SELECT id FROM school_settings LIMIT 1) AS t)`,
      [
        schoolName ?? null,
        logoUrl !== undefined ? logoUrl : null,
        primaryColor ?? null,
        passThreshold ?? null,
        maxFailedSubjects ?? null,
        isSuspended !== undefined ? (isSuspended ? 1 : 0) : null,
        licenseExpiryDate !== undefined ? licenseExpiryDate : null,
      ]
    );
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[super-settings PUT]", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}

// ─── POST: create a new admin account OR reset password ─────────────────────
export async function POST(req: NextRequest) {
  const user = isSuperAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action = body.action as string | undefined;

  // ── Create new admin ──────────────────────────────────────────────────────
  if (action === "create_admin") {
    const { name, username, password } = body as {
      name?: string; username?: string; password?: string;
    };
    if (!name || !username || !password) {
      return NextResponse.json({ error: "Name, username and password are required" }, { status: 400 });
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
      return NextResponse.json({ error: "Username must be 3–30 alphanumeric characters" }, { status: 400 });
    }
    try {
      const existing = await query<{ id: number }[]>(
        "SELECT id FROM users WHERE username = ?", [username]
      );
      if (existing.length) {
        return NextResponse.json({ error: "Username already taken" }, { status: 409 });
      }
      const hashed = await hashPassword(password);
      await query(
        "INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, 'admin')",
        [name, username, hashed]
      );
      return NextResponse.json({ success: true }, { status: 201 });
    } catch (err) {
      console.error("[super-settings POST create_admin]", err);
      return NextResponse.json({ error: "Failed to create admin" }, { status: 500 });
    }
  }

  // ── Reset admin password ──────────────────────────────────────────────────
  if (action === "reset_password") {
    const { adminId, newPassword } = body as { adminId?: number; newPassword?: string };
    if (!adminId || !newPassword) {
      return NextResponse.json({ error: "adminId and newPassword are required" }, { status: 400 });
    }
    if (newPassword.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }
    try {
      const target = await query<{ id: number; role: string }[]>(
        "SELECT id, role FROM users WHERE id = ? LIMIT 1", [adminId]
      );
      if (!target.length) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      if (target[0].role !== "admin") {
        return NextResponse.json({ error: "Can only reset admin passwords" }, { status: 400 });
      }
      const hashed = await hashPassword(newPassword);
      await query("UPDATE users SET password = ? WHERE id = ?", [hashed, adminId]);
      return NextResponse.json({ success: true });
    } catch (err) {
      console.error("[super-settings POST reset_password]", err);
      return NextResponse.json({ error: "Failed to reset password" }, { status: 500 });
    }
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
