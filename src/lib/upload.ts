/**
 * Server-side file-upload utility — API routes ONLY.
 * Contains Node.js fs/promises calls. Never import this in client components.
 *
 * Client-safe constants (ACCEPT_ATTR, ACCEPTED_LABEL, ACCEPTED_TYPES) live in
 * src/lib/upload-constants.ts.
 */
import { writeFile, unlink, mkdir } from "fs/promises";
import path from "path";
import { ACCEPTED_TYPES, ACCEPTED_LABEL } from "@/lib/upload-constants";

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB hard limit per file

export interface SaveResult {
  filePath: string;  // public URL path — e.g. /uploads/1234567890_report.pdf
  fileName: string;  // bare filename on disk
}

/**
 * Validate and save an uploaded File to public/uploads/.
 * Returns the public /uploads/<filename> path on success.
 * Throws a descriptive Error on validation failure.
 * Must only be called from API routes (server environment).
 */
export async function saveUpload(file: File): Promise<SaveResult> {
  if (file.size > MAX_BYTES) {
    throw new Error(
      `File too large (max 20 MB). Received ${(file.size / 1024 / 1024).toFixed(1)} MB.`
    );
  }

  // Resolve extension: MIME type first, then fall back to original extension
  let ext = ACCEPTED_TYPES[file.type];
  if (!ext) {
    const origExt = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (Object.values(ACCEPTED_TYPES).includes(origExt)) {
      ext = origExt;
    } else {
      throw new Error(
        `Unsupported file type "${file.type || origExt}". Accepted: ${ACCEPTED_LABEL}.`
      );
    }
  }

  const safeName = file.name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\s+/g, "_");

  const fileName  = `${Date.now()}_${safeName}`;
  const uploadDir = path.join(process.cwd(), "public", "uploads");

  await mkdir(uploadDir, { recursive: true });
  const fullPath = path.join(uploadDir, fileName);
  await writeFile(fullPath, Buffer.from(await file.arrayBuffer()));

  return { filePath: `/uploads/${fileName}`, fileName };
}

/**
 * Delete a previously saved upload from disk.
 * Silently ignores missing files.
 * Must only be called from API routes (server environment).
 */
export async function deleteUpload(publicPath: string | null | undefined): Promise<void> {
  if (!publicPath) return;
  try {
    await unlink(path.join(process.cwd(), "public", publicPath));
  } catch {
    // File may already be gone — not a fatal error
  }
}
