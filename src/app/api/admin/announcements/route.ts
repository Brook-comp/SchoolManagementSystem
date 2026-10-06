import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { saveUpload } from "@/lib/upload";
import { logActivity } from "@/lib/activityLog";

// Exact ENUM values accepted by the `announcements.target_role` column
const VALID_TARGET_ROLES = new Set(["all", "teacher", "student"]);

export async function GET() {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }
  try {
    const rows = await query("SELECT * FROM announcements ORDER BY created_at DESC");
    return NextResponse.json(rows);
  } catch (err) {
    const message = (err as Error).message ?? "Failed to fetch announcements";
    console.error("[GET /api/admin/announcements]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  // ── 1. Parse multipart form data ────────────────────────────────────────
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch (err) {
    const message = (err as Error).message ?? "Invalid request body";
    console.error("[POST /api/admin/announcements] formData parse error:", message);
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }

  const title       = (formData.get("title")       as string | null)?.trim() ?? "";
  const content     = (formData.get("content")     as string | null)?.trim() ?? "";
  const target_role = (formData.get("target_role") as string | null)?.trim() ?? "all";
  const fileField   =  formData.get("file") as File | null;

  // ── 2. Field validation ──────────────────────────────────────────────────
  if (!title) {
    return NextResponse.json({ success: false, error: "Title is required" }, { status: 400 });
  }
  if (!content) {
    return NextResponse.json({ success: false, error: "Content is required" }, { status: 400 });
  }
  if (!VALID_TARGET_ROLES.has(target_role)) {
    return NextResponse.json(
      { success: false, error: `Invalid target audience "${target_role}". Must be one of: all, teacher, student` },
      { status: 400 }
    );
  }

  // ── 3. Optional file upload ──────────────────────────────────────────────
  let filePath: string | null = null;
  if (fileField && fileField.size > 0) {
    try {
      const result = await saveUpload(fileField);
      filePath = result.filePath;
    } catch (err) {
      const message = (err as Error).message ?? "File upload failed";
      console.error("[POST /api/admin/announcements] upload error:", message);
      return NextResponse.json({ success: false, error: message }, { status: 400 });
    }
  }

  // ── 4. Database INSERT ───────────────────────────────────────────────────
  //
  //  Column map (confirmed against schema.sql + migrate_announcements_file.sql):
  //    title       VARCHAR(255) NOT NULL
  //    content     TEXT NOT NULL
  //    target_role ENUM('all','teacher','student') NOT NULL DEFAULT 'all'
  //    file_path   VARCHAR(500) DEFAULT NULL   ← added by migration
  //    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP  ← auto-set by MySQL
  //
  //  No `created_by` column exists in the current schema.

  let insertId: number | undefined;
  try {
    const result = await query<{ insertId: number }>(
      `INSERT INTO announcements (title, content, target_role, file_path)
       VALUES (?, ?, ?, ?)`,
      [title, content, target_role, filePath]
    );
    insertId = result.insertId;
  } catch (err) {
    const message = (err as Error).message ?? "Database error";
    console.error("[POST /api/admin/announcements] INSERT error:", message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }

  const audience =
    target_role === "all" ? "everyone" :
    target_role === "teacher" ? "teachers" : "students";

  await logActivity({
    actorId:    user.id,
    actorName:  user.name,
    action:     "published_announcement",
    label:      `Published announcement "${title}" → ${audience}`,
    targetType: "announcement",
    targetId:   insertId,
  });

  return NextResponse.json({ success: true }, { status: 201 });
}
