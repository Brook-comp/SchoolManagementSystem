import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { query } from "@/lib/db";

/**
 * GET /api/admin/super-settings/stats
 * Fetch institutional overview statistics for Super Admin dashboard
 */
export async function GET() {
  const user = getAuthUser();
  
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const [students, teachers, classes, subjects, announcements] = await Promise.all([
      query<{ count: number }[]>("SELECT COUNT(*) as count FROM users WHERE role='student'"),
      query<{ count: number }[]>("SELECT COUNT(*) as count FROM users WHERE role='teacher'"),
      query<{ count: number }[]>("SELECT COUNT(*) as count FROM classes"),
      query<{ count: number }[]>("SELECT COUNT(*) as count FROM subjects"),
      query<{ count: number }[]>("SELECT COUNT(*) as count FROM announcements"),
    ]);

    return NextResponse.json({
      totalStudents: students[0]?.count || 0,
      totalTeachers: teachers[0]?.count || 0,
      totalClasses: classes[0]?.count || 0,
      totalSubjects: subjects[0]?.count || 0,
      totalAnnouncements: announcements[0]?.count || 0,
    });
  } catch (err) {
    console.error("[super-settings/stats] Error:", err);
    return NextResponse.json({ error: "Failed to fetch stats" }, { status: 500 });
  }
}
