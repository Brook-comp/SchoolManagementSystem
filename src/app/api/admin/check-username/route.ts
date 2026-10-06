import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

/**
 * GET /api/admin/check-username?username=xxx&exclude_id=1
 * Returns { available: boolean }
 * Used for real-time username uniqueness checks in the frontend.
 */
export async function GET(req: NextRequest) {
  const auth = getAuthUser();
  if (!auth || auth.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = req.nextUrl;
  const username  = searchParams.get("username")?.trim() ?? "";
  const excludeId = searchParams.get("exclude_id") ?? null;

  if (!username) {
    return NextResponse.json({ available: false, error: "Username is required" });
  }
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    return NextResponse.json({
      available: false,
      error: "Username must be 3–30 characters (letters, numbers, underscores only)",
    });
  }

  try {
    const rows = excludeId
      ? await query<{ id: number }[]>(
          "SELECT id FROM users WHERE username = ? AND id != ?",
          [username, excludeId]
        )
      : await query<{ id: number }[]>(
          "SELECT id FROM users WHERE username = ?",
          [username]
        );

    if (rows.length > 0) {
      return NextResponse.json({ available: false, error: "Username is already taken" });
    }
    return NextResponse.json({ available: true });
  } catch (err) {
    console.error("[check-username GET]", err);
    return NextResponse.json({ available: false, error: "Check failed, please try again" }, { status: 500 });
  }
}
