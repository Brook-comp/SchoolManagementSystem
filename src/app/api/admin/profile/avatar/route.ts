import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import { saveUpload, deleteUpload } from "@/lib/upload";

const IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

// ─── POST /api/admin/profile/avatar ──────────────────────────────────────────
// Accepts multipart/form-data with field "avatar".
// Deletes the old avatar from disk, saves the new one, updates the DB row.

export async function POST(req: NextRequest) {
  try {
    const auth = getAuthUser();
    if (!auth || auth.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get("avatar") as File | null;

    if (!file || file.size === 0) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }
    if (!IMAGE_MIME.has(file.type)) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, WebP, or GIF images are accepted" },
        { status: 400 }
      );
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json(
        { error: `Image must be under 5 MB (received ${(file.size / 1024 / 1024).toFixed(1)} MB)` },
        { status: 400 }
      );
    }

    // Delete old avatar from disk (best-effort)
    const existing = await query<{ avatar_url: string | null }[]>(
      "SELECT avatar_url FROM users WHERE id = ?",
      [auth.id]
    );
    if (existing[0]?.avatar_url) {
      await deleteUpload(existing[0].avatar_url);
    }

    // Save new avatar
    let filePath: string;
    try {
      const result = await saveUpload(file);
      filePath = result.filePath;
    } catch (err) {
      console.error("[avatar/POST] saveUpload error:", (err as Error).message);
      return NextResponse.json({ error: (err as Error).message }, { status: 400 });
    }

    await query("UPDATE users SET avatar_url = ? WHERE id = ?", [filePath, auth.id]);

    return NextResponse.json({ avatar_url: filePath });
  } catch (error) {
    console.error("[avatar/POST] unexpected error:", error);
    return NextResponse.json(
      { error: "Failed to upload avatar. Please try again." },
      { status: 500 }
    );
  }
}

// ─── DELETE /api/admin/profile/avatar ────────────────────────────────────────
// Removes the current avatar, sets avatar_url to NULL.

export async function DELETE() {
  try {
    const auth = getAuthUser();
    if (!auth || auth.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const existing = await query<{ avatar_url: string | null }[]>(
      "SELECT avatar_url FROM users WHERE id = ?",
      [auth.id]
    );

    if (existing[0]?.avatar_url) {
      await deleteUpload(existing[0].avatar_url);
    }

    await query("UPDATE users SET avatar_url = NULL WHERE id = ?", [auth.id]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[avatar/DELETE] unexpected error:", error);
    return NextResponse.json(
      { error: "Failed to remove avatar. Please try again." },
      { status: 500 }
    );
  }
}
