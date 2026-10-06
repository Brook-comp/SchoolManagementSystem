import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

/**
 * API endpoint to reassign roll numbers for students in a specific class
 * based on alphabetical order by first_name
 */
export async function POST(req: NextRequest) {
  try {
    const { classId } = await req.json();

    if (!classId) {
      return NextResponse.json({ error: "Class ID is required" }, { status: 400 });
    }

    // Get all students in the specified class, ordered alphabetically by first_name
    const students = await query<{ id: number; first_name: string }[]>(
      `SELECT id, first_name 
       FROM student_profiles 
       WHERE class_id = ? 
       ORDER BY first_name ASC`,
      [classId]
    );

    if (students.length === 0) {
      return NextResponse.json({ message: "No students found in this class" });
    }

    // Reassign roll numbers sequentially (1, 2, 3, ...)
    for (let i = 0; i < students.length; i++) {
      const rollNumber = i + 1;
      await query(
        `UPDATE student_profiles 
         SET roll_number = ? 
         WHERE id = ?`,
        [rollNumber, students[i].id]
      );
    }

    return NextResponse.json({ 
      success: true, 
      message: `Roll numbers reassigned for ${students.length} students in class ${classId}`,
      studentsUpdated: students.length
    });

  } catch (error) {
    console.error("Error reassigning roll numbers:", error);
    return NextResponse.json(
      { error: "Failed to reassign roll numbers" },
      { status: 500 }
    );
  }
}