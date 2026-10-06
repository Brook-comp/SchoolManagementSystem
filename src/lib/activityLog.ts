/**
 * src/lib/activityLog.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Shared helper for writing to the activity_log table.
 *
 * Call `logActivity()` inside any API route after a successful mutation.
 * It never throws — a logging failure must not break the user-facing operation.
 *
 * Usage:
 *   import { logActivity } from "@/lib/activityLog";
 *   await logActivity({
 *     actorId:    authUser.id,
 *     actorName:  authUser.name,
 *     action:     "registered_student",
 *     label:      `Registered student ${fullName} (${grade})`,
 *     targetType: "user",
 *     targetId:   newUserId,
 *   });
 */

import { query } from "@/lib/db";

export interface ActivityLogEntry {
  actorId:    number;
  actorName:  string;
  action:     string;        // snake_case verb, e.g. "registered_student"
  label:      string;        // human-readable sentence shown in the feed
  targetType?: string;       // "user" | "announcement" | "grade" | "assignment" | …
  targetId?:  number;
}

export async function logActivity(entry: ActivityLogEntry): Promise<void> {
  try {
    await query(
      `INSERT INTO activity_log
         (actor_id, actor_name, action, label, target_type, target_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        entry.actorId,
        entry.actorName,
        entry.action,
        entry.label,
        entry.targetType ?? null,
        entry.targetId   ?? null,
      ]
    );
  } catch (err) {
    // Log to server console but never bubble — logging must be fire-and-forget
    console.error("[activityLog] failed to write entry:", err, entry);
  }
}
