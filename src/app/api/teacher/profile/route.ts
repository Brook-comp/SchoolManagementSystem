import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser, hashPassword, comparePassword, signToken, cookieSecure } from "@/lib/auth";
import { cookies } from "next/headers";

// ─── GET /api/teacher/profile ─────────────────────────────────────────────────
// Returns the authenticated teacher's full profile (personal + academic info).

export async function GET() {
  const auth = getAuthUser();
  if (!auth || auth.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query<{
      id:                  number;
      name:                string;
      username:            string;
      email:               string | null;
      avatar_url:          string | null;
      created_at:          string;
      first_name:          string | null;
      middle_name:         string | null;
      gender:              string | null;
      phone:               string | null;
      qualification:       string | null;
      teacher_type:        string | null;
      department:          string | null;
      homeroom_class_id:   number | null;
      homeroom_class_name: string | null;
      homeroom_section:    string | null;
    }[]>(`
      SELECT
        u.id,
        u.name,
        u.username,
        u.email,
        u.avatar_url,
        u.created_at,
        tp.first_name,
        tp.middle_name,
        tp.gender,
        tp.phone,
        tp.qualification,
        tp.teacher_type,
        tp.department,
        tp.homeroom_class_id,
        hc.name    AS homeroom_class_name,
        hc.section AS homeroom_section
      FROM users u
      LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
      LEFT JOIN classes hc ON hc.id = tp.homeroom_class_id
      WHERE u.id = ?
      LIMIT 1
    `, [auth.id]);

    if (!rows.length) {
      // Fallback: JWT payload only — profile row may not exist yet
      return NextResponse.json({
        id:            auth.id,
        name:          auth.name,
        username:      auth.username,
        email:         null,
        avatar_url:    null,
        created_at:    new Date().toISOString(),
        first_name:    null,
        middle_name:   null,
        gender:        null,
        phone:         null,
        qualification: null,
        teacher_type:  null,
        department:    null,
        homeroom_class_id:   null,
        homeroom_class_name: null,
        homeroom_section:    null,
      });
    }

    return NextResponse.json(rows[0]);
  } catch (err) {
    console.error("[GET /api/teacher/profile]", (err as Error).message);
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 });
  }
}

// ─── PUT /api/teacher/profile ─────────────────────────────────────────────────
// Teachers can only change their own password.
// Name, username and other fields are admin-managed.

export async function PUT(req: NextRequest) {
  const auth = getAuthUser();
  if (!auth || auth.role !== "teacher") {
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

  // ── Verify current password ───────────────────────────────────────────────
  try {
    const [userRow] = await query<{ password: string }[]>(
      "SELECT password FROM users WHERE id = ?",
      [auth.id]
    );
    const valid = await comparePassword(body.currentPassword, userRow?.password ?? "");
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 });
    }

    // ── Persist new password ────────────────────────────────────────────────
    const hashed = await hashPassword(body.newPassword);
    await query("UPDATE users SET password = ? WHERE id = ?", [hashed, auth.id]);

    // ── Re-issue cookie (refreshes expiry, payload unchanged) ───────────────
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
    console.error("[PUT /api/teacher/profile]", (err as Error).message);
    return NextResponse.json({ error: "Failed to update password" }, { status: 500 });
  }
}
