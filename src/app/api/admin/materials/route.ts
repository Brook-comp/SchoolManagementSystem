import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { saveUpload } from "@/lib/upload";

// ─── GET — all materials with uploader + targeting info ───────────────────────

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const rows = await query(`
      SELECT
        m.id,
        m.title,
        m.file_path,
        m.uploaded_at,
        COALESCE(m.target_audience, 'all')   AS target_audience,
        m.target_teacher_id,
        m.target_grade,
        m.target_class_id,
        u.id    AS uploader_id,
        u.name  AS uploader_name,
        u.role  AS uploader_role,
        COALESCE(c.name,    '') AS class_name,
        COALESCE(c.section, '') AS section,
        tt.name AS target_teacher_name,
        tc.name    AS target_class_name,
        tc.section AS target_class_section
      FROM materials m
      JOIN  users   u  ON m.teacher_id         = u.id
      LEFT JOIN classes c  ON m.class_id        = c.id
      LEFT JOIN users  tt  ON m.target_teacher_id = tt.id
      LEFT JOIN classes tc ON m.target_class_id   = tc.id
      ORDER BY m.uploaded_at DESC
    `);
    return NextResponse.json(rows);
  } catch (err) {
    console.error("[admin/materials GET]", err);
    return NextResponse.json({ error: "Failed to fetch materials" }, { status: 500 });
  }
}

// ─── POST — admin upload with targeting ───────────────────────────────────────

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const title          = (formData.get("title")            as string | null)?.trim();
    const fileField      =  formData.get("file")             as File | null;
    const targetAudience = (formData.get("target_audience")  as string | null) ?? "all";
    const targetTeacherId = (formData.get("target_teacher_id") as string | null) || null;
    const targetGrade     = (formData.get("target_grade")      as string | null) || null;
    const targetClassId   = (formData.get("target_class_id")   as string | null) || null;

    if (!title || !fileField || fileField.size === 0) {
      return NextResponse.json(
        { error: "Title and file are required" },
        { status: 400 }
      );
    }

    const validAudiences = ["all", "teachers", "students"];
    if (!validAudiences.includes(targetAudience)) {
      return NextResponse.json({ error: "Invalid target_audience value" }, { status: 400 });
    }

    let filePath: string;
    try {
      const result = await saveUpload(fileField);
      filePath = result.filePath;
    } catch (err) {
      return NextResponse.json({ error: (err as Error).message }, { status: 400 });
    }

    // class_id: use target_class_id for specific-section uploads, otherwise NULL
    const classId = targetAudience === "students" && targetClassId ? targetClassId : null;

    await query(
      `INSERT INTO materials
         (teacher_id, class_id, file_path, title,
          target_audience, target_teacher_id, target_grade, target_class_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.id,
        classId,
        filePath,
        title,
        targetAudience,
        targetAudience === "teachers" ? targetTeacherId : null,
        targetAudience === "students" ? targetGrade     : null,
        targetAudience === "students" ? targetClassId   : null,
      ]
    );

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (err) {
    console.error("[admin/materials POST]", err);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }
}

// ─── DELETE ───────────────────────────────────────────────────────────────────

export async function DELETE(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { id } = await req.json() as { id: number };
    if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

    const rows = await query<{ file_path: string }[]>(
      "SELECT file_path FROM materials WHERE id = ?", [id]
    );

    await query("DELETE FROM materials WHERE id = ?", [id]);

    // Clean up the file from disk (best-effort)
    if (rows[0]?.file_path) {
      const { deleteUpload } = await import("@/lib/upload");
      await deleteUpload(rows[0].file_path);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[admin/materials DELETE]", err);
    return NextResponse.json({ error: "Delete failed. Please try again." }, { status: 500 });
  }
}
