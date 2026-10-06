/**
 * Pure client-safe upload constants.
 * NO Node.js imports — safe to use in client components.
 *
 * Server-side file I/O lives in src/lib/upload.ts (API routes only).
 */

/** All accepted MIME types and their canonical extensions. */
export const ACCEPTED_TYPES: Record<string, string> = {
  "application/pdf":                                                             "pdf",
  "application/msword":                                                          "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":    "docx",
  "application/vnd.ms-excel":                                                    "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":          "xlsx",
  "image/png":  "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** Accept string for <input type="file"> elements. */
export const ACCEPT_ATTR =
  ".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp";

/** Human-readable label used in error messages and form hints. */
export const ACCEPTED_LABEL =
  "PDF, Word (.doc/.docx), Excel (.xls/.xlsx), or image (.png/.jpg/.webp)";
