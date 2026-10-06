import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query(
      "SELECT * FROM announcements WHERE target_role IN ('all', 'teacher') ORDER BY created_at DESC"
    );
    return NextResponse.json(rows);
  } catch (err) {
    console.error("[teacher/announcements GET]", err);
    return NextResponse.json({ error: "Failed to fetch announcements" }, { status: 500 });
  }
}
