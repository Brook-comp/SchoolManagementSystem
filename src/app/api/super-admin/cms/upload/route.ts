import { NextRequest, NextResponse } from "next/server";
import { guardSuperAdmin } from "@/lib/superAdminAuth";
import { saveUpload } from "@/lib/upload";

const IMAGE_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * POST /api/super-admin/cms/upload
 * Accepts: multipart/form-data with field "file"
 * Returns: { url: "/uploads/<filename>" }
 *
 * Super-admin only. Stores files in public/uploads/ via the shared saveUpload
 * utility and returns the public-relative path.
 */
export async function POST(req: NextRequest) {
  const user = guardSuperAdmin();
  if (user instanceof NextResponse) return user;

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file || file.size === 0) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!IMAGE_MIME.has(file.type)) {
      return NextResponse.json(
        { error: `Invalid file type "${file.type}". Only images (JPEG, PNG, WebP, GIF, SVG) are accepted.` },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        {
          error: `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum is 10 MB.`,
        },
        { status: 400 }
      );
    }

    const result = await saveUpload(file);
    return NextResponse.json({ url: result.filePath });
  } catch (err) {
    console.error("[CMS Upload POST]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Upload failed" },
      { status: 500 }
    );
  }
}
