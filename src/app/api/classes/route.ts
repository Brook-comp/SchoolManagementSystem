import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { compareClassObjects } from "@/lib/sort";

/**
 * GET /api/classes
 * Returns all classes with enrollment and capacity, numerically sorted.
 * Accessible by any authenticated user (used in registration dropdowns).
 */
export async function GET() {
  const user = getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const classes = await query<{
      id: number; name: string; section: string;
      max_capacity: number; enrolled: number;
    }[]>(`
      SELECT
        c.id, c.name, c.section, c.max_capacity,
        COUNT(sp.id) AS enrolled
      FROM classes c
      LEFT JOIN student_profiles sp ON sp.class_id = c.id
      GROUP BY c.id, c.name, c.section, c.max_capacity
    `);

    return NextResponse.json(
      classes
        .map(c => ({
          ...c,
          enrolled: Number(c.enrolled),
          is_full:  Number(c.enrolled) >= c.max_capacity,
        }))
        .sort(compareClassObjects)
    );
  } catch (err) {
    console.error("[classes GET]", err);
    return NextResponse.json({ error: "Failed to fetch classes" }, { status: 500 });
  }
}
