import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { deleteUpload } from "@/lib/upload";

// ─── PUT /api/admin/announcements/[id] ───────────────────────────────────────
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const id = parseInt(params.id, 10);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  let body: { title?: string; content?: string; target_role?: string };
  try {
    body = (await req.json()) as { title?: string; content?: string; target_role?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const title       = body.title?.trim()       ?? "";
  const content     = body.content?.trim()     ?? "";
  const target_role = body.target_role?.trim() ?? "";

  if (!title)   return NextResponse.json({ error: "Title is required" },   { status: 400 });
  if (!content) return NextResponse.json({ error: "Content is required" }, { status: 400 });

  const VALID = new Set(["all", "teacher", "student"]);
  if (!VALID.has(target_role)) {
    return NextResponse.json(
      { error: `Invalid target_role "${target_role}". Must be one of: all, teacher, student` },
      { status: 400 }
    );
  }

  try {
    await query(
      "UPDATE announcements SET title = ?, content = ?, target_role = ? WHERE id = ?",
      [title, content, target_role, id]
    );
  } catch (err) {
    const message = (err as Error).message ?? "Database error";
    console.error("[PUT /api/admin/announcements/:id]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

// ─── DELETE /api/admin/announcements/[id] ────────────────────────────────────
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  // Fetch the stored file path before deleting the row so we can remove the file
  const rows = await query<{ file_path: string | null }[]>(
    "SELECT file_path FROM announcements WHERE id = ?",
    [params.id]
  );

  await query("DELETE FROM announcements WHERE id = ?", [params.id]);

  // Clean up the uploaded file from disk (best-effort)
  await deleteUpload(rows[0]?.file_path);

  return NextResponse.json({ success: true });
}
