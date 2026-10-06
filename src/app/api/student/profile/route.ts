import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser, hashPassword, comparePassword, signToken, cookieSecure } from "@/lib/auth";
import { cookies } from "next/headers";

// ─── GET /api/student/profile ─────────────────────────────────────────────────

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query<{
      name:          string;
      username:      string;
      email:         string | null;
      avatar_url:    string | null;
      created_at:    string;
      class_name:    string | null;
      class_section: string | null;
      first_name:    string | null;
      last_name:     string | null;
      gender:        string | null;
    }[]>(`
      SELECT
        u.name,
        u.username,
        u.email,
        u.avatar_url,
        u.created_at,
        c.name    AS class_name,
        c.section AS class_section,
        sp.first_name,
        sp.last_name,
        sp.gender
      FROM users u
      LEFT JOIN student_profiles sp ON sp.user_id = u.id
      LEFT JOIN classes c ON sp.class_id = c.id
      WHERE u.id = ?
    `, [user.id]);

    if (!rows.length) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    return NextResponse.json({ id: user.id, ...rows[0] });
  } catch (err) {
    console.error("[GET /api/student/profile]", (err as Error).message);
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 });
  }
}

// ─── PUT /api/student/profile ─────────────────────────────────────────────────
// Students can only change their password — name/username are admin-managed.

export async function PUT(req: NextRequest) {
  const auth = getAuthUser();
  if (!auth || auth.role !== "student") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: {
    currentPassword?: string;
    newPassword?:     string;
    confirmPassword?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // ── Validation ────────────────────────────────────────────────────────────
  if (!body.currentPassword) {
    return NextResponse.json({ error: "Current password is required" }, { status: 400 });
  }
  if (!body.newPassword) {
    return NextResponse.json({ error: "New password is required" }, { status: 400 });
  }
  if (body.newPassword.length < 6) {
    return NextResponse.json(
      { error: "New password must be at least 6 characters" },
      { status: 400 }
    );
  }
  if (body.newPassword !== body.confirmPassword) {
    return NextResponse.json({ error: "Passwords do not match" }, { status: 400 });
  }
  if (body.newPassword === body.currentPassword) {
    return NextResponse.json(
      { error: "New password must be different from your current password" },
      { status: 400 }
    );
  }

  try {
    // ── Verify current password ──────────────────────────────────────────────
    const userRows = await query<{ password: string }[]>(
      "SELECT password FROM users WHERE id = ?",
      [auth.id]
    );
    const valid = await comparePassword(
      body.currentPassword,
      userRows[0]?.password ?? ""
    );
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 });
    }

    // ── Persist new password ─────────────────────────────────────────────────
    const hashed = await hashPassword(body.newPassword);
    await query("UPDATE users SET password = ? WHERE id = ?", [hashed, auth.id]);

    // ── Re-issue cookie (refreshes expiry, payload unchanged) ────────────────
    const newToken = signToken({
      id:       auth.id,
      username: auth.username,
      role:     auth.role,
      name:     auth.name,
    });

    const cookieStore = cookies();
    (cookieStore as unknown as {
      set: (name: string, value: string, opts: object) => void;
    }).set("auth_token", newToken, {
      httpOnly: true,
      secure:   cookieSecure,
      sameSite: "lax",
      maxAge:   60 * 60 * 24 * 7,
      path:     "/",
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[PUT /api/student/profile]", (err as Error).message);
    return NextResponse.json({ error: "Failed to update password" }, { status: 500 });
  }
}
