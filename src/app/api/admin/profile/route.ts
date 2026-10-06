import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser, hashPassword, comparePassword, signToken, cookieSecure } from "@/lib/auth";
import { cookies } from "next/headers";

// ─── GET /api/admin/profile ───────────────────────────────────────────────────
// Returns the logged-in admin's own row (no password).
// Uses safe fallback to prevent 500 errors on missing profile rows.

export async function GET() {
  try {
    const auth = getAuthUser();
    if (!auth || auth.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const rows = await query<{
      id: number;
      name: string;
      username: string;
      email: string | null;
      avatar_url: string | null;
      role: string;
      created_at: string;
    }[]>(
      "SELECT id, name, username, email, avatar_url, role, created_at FROM users WHERE id = ? LIMIT 1",
      [auth.id]
    );

    // Safe fallback: return minimal profile from JWT if DB row missing
    if (!rows.length) {
      return NextResponse.json({
        id: auth.id,
        name: auth.name,
        username: auth.username,
        email: null,
        avatar_url: null,
        role: auth.role,
        created_at: new Date().toISOString(),
      });
    }

    return NextResponse.json(rows[0]);
  } catch (error) {
    console.error("GET /api/admin/profile error:", error);
    return NextResponse.json(
      { error: "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

// ─── PUT /api/admin/profile ───────────────────────────────────────────────────
// Updates name, username, and/or email.
// Optionally changes password when currentPassword + newPassword are provided.
// Re-issues the auth cookie with updated name/username if they changed.

export async function PUT(req: NextRequest) {
  const auth = getAuthUser();
  if (!auth || auth.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json() as {
    name?: string;
    username?: string;
    email?: string;
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  };

  const name     = body.name?.trim()     || "";
  const username = body.username?.trim() || "";
  const email    = body.email?.trim()    || null;

  // ── Basic validation ───────────────────────────────────────────────────────
  if (!name)     return NextResponse.json({ error: "Full name is required" },  { status: 400 });
  if (!username) return NextResponse.json({ error: "Username is required" },   { status: 400 });
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    return NextResponse.json(
      { error: "Username must be 3–30 characters (letters, numbers, underscores only)" },
      { status: 400 }
    );
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Invalid email address" }, { status: 400 });
  }

  // ── Username uniqueness (excluding self) ──────────────────────────────────
  const taken = await query<{ id: number }[]>(
    "SELECT id FROM users WHERE username = ? AND id != ?",
    [username, auth.id]
  );
  if (taken.length) {
    return NextResponse.json({ error: "Username is already taken" }, { status: 409 });
  }

  // ── Password change (optional) ────────────────────────────────────────────
  let newHashedPassword: string | null = null;

  const wantsPasswordChange =
    body.currentPassword || body.newPassword || body.confirmPassword;

  if (wantsPasswordChange) {
    if (!body.currentPassword) {
      return NextResponse.json({ error: "Current password is required to set a new one" }, { status: 400 });
    }
    if (!body.newPassword) {
      return NextResponse.json({ error: "New password is required" }, { status: 400 });
    }
    if (body.newPassword.length < 6) {
      return NextResponse.json({ error: "New password must be at least 6 characters" }, { status: 400 });
    }
    if (body.newPassword !== body.confirmPassword) {
      return NextResponse.json({ error: "Passwords do not match" }, { status: 400 });
    }

    // Verify current password
    const userRow = await query<{ password: string }[]>(
      "SELECT password FROM users WHERE id = ?",
      [auth.id]
    );
    const valid = await comparePassword(body.currentPassword, userRow[0]?.password ?? "");
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 });
    }

    newHashedPassword = await hashPassword(body.newPassword);
  }

  // ── Persist updates ───────────────────────────────────────────────────────
  if (newHashedPassword) {
    await query(
      "UPDATE users SET name = ?, username = ?, email = ?, password = ? WHERE id = ?",
      [name, username, email, newHashedPassword, auth.id]
    );
  } else {
    await query(
      "UPDATE users SET name = ?, username = ?, email = ? WHERE id = ?",
      [name, username, email, auth.id]
    );
  }

  // ── Re-issue auth cookie with updated name/username ───────────────────────
  const newToken = signToken({
    id:       auth.id,
    username: username,
    role:     auth.role,
    name:     name,
  });

  const res = NextResponse.json({ success: true, name, username, email });
  res.cookies.set("auth_token", newToken, {
    httpOnly: true,
    secure:   cookieSecure,
    sameSite: "lax",
    maxAge:   60 * 60 * 24 * 7,
    path:     "/",
  });

  // Also set a plain (non-httpOnly) cookie so client can read updated name
  res.cookies.set("user_name", name, {
    secure:   cookieSecure,
    sameSite: "lax",
    maxAge:   60 * 60 * 24 * 7,
    path:     "/",
  });

  return res;
}
