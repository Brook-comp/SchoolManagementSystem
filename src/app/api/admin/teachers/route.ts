import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

/**
 * GET /api/admin/teachers
 * Returns a lightweight list of teachers for targeting dropdowns.
 */
export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query<{ id: number; name: string }[]>(
      "SELECT id, name FROM users WHERE role = 'teacher' ORDER BY name ASC"
    );
    return NextResponse.json(rows);
  } catch (err) {
    console.error("[admin/teachers GET]", err);
    return NextResponse.json({ error: "Failed to fetch teachers" }, { status: 500 });
  }
}
