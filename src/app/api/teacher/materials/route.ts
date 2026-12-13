import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

interface Material {
  id: number;
  title: string;
  description: string | null;
  file_path: string;
  file_size: number | null;
  file_type: string | null;
  class_id: number;
  class_name: string;
  section: string;
  uploaded_at: string;
}

// GET - Fetch all materials uploaded by this teacher
export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const materials = await query<Material[]>(`
      SELECT 
        m.id,
        m.title,
        m.description,
        m.file_path,
        m.file_size,
        m.file_type,
        m.class_id,
        c.name AS class_name,
        c.section,
        m.uploaded_at
      FROM materials m
      JOIN classes c ON m.class_id = c.id
      WHERE m.teacher_id = ?
      ORDER BY m.uploaded_at DESC
    `, [user.id]);

    return NextResponse.json(materials);
  } catch (err) {
    console.error("[teacher/materials GET]", err);
    return NextResponse.json({ error: "Failed to fetch materials" }, { status: 500 });
  }
}

// POST - Upload new material (supports up to 100MB, multiple formats)
export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    console.log("[teacher/materials POST] Unauthorized:", user);
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    console.log("[teacher/materials POST] Starting upload for teacher:", user.id);
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const title = formData.get("title") as string;
    const description = formData.get("description") as string | null;
    const classId = formData.get("class_id") as string;

    console.log("[teacher/materials POST] Form data:", { 
      hasFile: !!file, 
      title, 
      classId, 
      fileSize: file?.size,
      fileName: file?.name 
    });

    if (!file || !title || !classId) {
      console.log("[teacher/materials POST] Missing required fields");
      return NextResponse.json(
        { error: "File, title, and class are required" },
        { status: 400 }
      );
    }

    // Validate file size (100MB max)
    const MAX_SIZE = 100 * 1024 * 1024; // 100MB in bytes
    if (file.size > MAX_SIZE) {
      console.log("[teacher/materials POST] File too large:", file.size);
      return NextResponse.json(
        { error: "File size exceeds 100MB limit" },
        { status: 400 }
      );
    }

    // Validate file type (allow common formats)
    const allowedExtensions = [
      "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx",
      "png", "jpg", "jpeg", "gif", "webp", "svg",
      "txt", "csv", "zip", "rar"
    ];
    const fileExtension = file.name.split(".").pop()?.toLowerCase() || "";
    
    if (!allowedExtensions.includes(fileExtension)) {
      console.log("[teacher/materials POST] Invalid file type:", fileExtension);
      return NextResponse.json(
        { error: `File type .${fileExtension} not supported` },
        { status: 400 }
      );
    }

    // Verify teacher has access to this class
    console.log("[teacher/materials POST] Checking teacher assignment:", { teacher_id: user.id, class_id: classId });
    const assignments = await query<{ id: number }[]>(
      "SELECT id FROM teacher_assignments WHERE teacher_id = ? AND class_id = ? LIMIT 1",
      [user.id, parseInt(classId)]
    );

    if (!assignments.length) {
      console.log("[teacher/materials POST] No assignment found");
      return NextResponse.json(
        { error: "You don't have access to this class" },
        { status: 403 }
      );
    }

    // Create uploads directory
    const uploadsDir = path.join(process.cwd(), "public", "uploads", "materials");
    console.log("[teacher/materials POST] Creating upload directory:", uploadsDir);
    await mkdir(uploadsDir, { recursive: true });

    // Generate unique filename
    const timestamp = Date.now();
    const originalName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const filename = `${timestamp}_${originalName}`;
    const filepath = path.join(uploadsDir, filename);

    console.log("[teacher/materials POST] Saving file to:", filepath);
    // Save file
    const bytes = await file.arrayBuffer();
    await writeFile(filepath, Buffer.from(bytes));

    // Store in database with file metadata
    const filePath = `/uploads/materials/${filename}`;
    console.log("[teacher/materials POST] Inserting to database:", { teacher_id: user.id, class_id: classId, title, filePath });
    
    // Try inserting with enhanced columns first, fall back to basic columns if they don't exist
    try {
      await query(
        `INSERT INTO materials (teacher_id, class_id, title, description, file_path, file_size, file_type)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [user.id, parseInt(classId), title, description || null, filePath, file.size, file.type || "application/octet-stream"]
      );
    } catch (dbError: any) {
      // If enhanced columns don't exist, try basic insert
      if (dbError.code === 'ER_BAD_FIELD_ERROR') {
        console.log("[teacher/materials POST] Enhanced columns not found, using basic insert");
        await query(
          `INSERT INTO materials (teacher_id, class_id, title, file_path)
           VALUES (?, ?, ?, ?)`,
          [user.id, parseInt(classId), title, filePath]
        );
      } else {
        throw dbError;
      }
    }

    console.log("[teacher/materials POST] Upload successful");
    return NextResponse.json({ success: true, filePath });
  } catch (err) {
    console.error("[teacher/materials POST] Error:", err);
    return NextResponse.json({ 
      error: "Failed to upload material", 
      details: err instanceof Error ? err.message : String(err) 
    }, { status: 500 });
  }
}

// DELETE - Remove material
export async function DELETE(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "teacher") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Material ID required" }, { status: 400 });
    }

    // Verify ownership
    const materials = await query<{ id: number }[]>(
      "SELECT id FROM materials WHERE id = ? AND teacher_id = ? LIMIT 1",
      [parseInt(id), user.id]
    );

    if (!materials.length) {
      return NextResponse.json({ error: "Material not found or unauthorized" }, { status: 404 });
    }

    // Delete from database
    await query("DELETE FROM materials WHERE id = ?", [parseInt(id)]);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[teacher/materials DELETE]", err);
    return NextResponse.json({ error: "Failed to delete material" }, { status: 500 });
  }
}
