import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

/**
 * GET /api/teacher/classes
 * 
 * Returns all classes assigned to the authenticated teacher.
 * Used for dropdowns in materials upload, assignment creation, etc.
 * 
 * Response: Array of { id, name, section }
 */
export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json(
      { error: "Unauthorized - Teacher access only" },
      { status: 403 }
    );
  }

  try {
    // Query distinct classes assigned to this teacher
    const classes = await query<{ id: number; name: string; section: string }[]>(
      `SELECT DISTINCT 
         c.id,
         c.name,
         c.section
       FROM teacher_assignments ta
       JOIN classes c ON ta.class_id = c.id
       WHERE ta.teacher_id = ?
       ORDER BY c.name ASC, c.section ASC`,
      [user.id]
    );

    console.log(`[Teacher Classes] Found ${classes.length} classes for teacher ID ${user.id}`);
    return NextResponse.json(classes, { status: 200 });
  } catch (error) {
    console.error("[Teacher Classes] Error fetching classes:", error);
    return NextResponse.json(
      { error: "Failed to fetch classes" },
      { status: 500 }
    );
  }
}
