"use client";

/**
 * useNotifications
 * ─────────────────────────────────────────────────────────────────────────────
 * Fetches the admin activity feed from /api/admin/notifications.
 *
 * - Polls every 60 seconds so the bell stays current without a page reload.
 * - Tracks an "unread" count: the number of entries newer than the last time
 *   the popover was opened.  Opening the popover resets the count.
 * - Never returns mock data — returns [] when the table is empty.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export interface Notification {
  id:          number;
  actor_name:  string;
  action:      string;
  label:       string;
  target_type: string | null;
  target_id:   number | null;
  created_at:  string;   // ISO string
}

interface UseNotificationsResult {
  notifications: Notification[];
  unreadCount:   number;
  loading:       boolean;
  /** Call when the popover opens — marks everything as read */
  markRead:      () => void;
  /** Force an immediate refresh */
  refresh:       () => void;
}

const POLL_MS = 60_000; // re-fetch every 60 s

export function useNotifications(): UseNotificationsResult {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [unreadCount,   setUnreadCount]   = useState(0);

  // ISO string of the newest item seen when popover was last opened
  const lastReadAt = useRef<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res  = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data: Notification[] = await res.json();
      const safe = Array.isArray(data) ? data : [];

      setNotifications(safe);

      // Count items newer than the last time the user opened the popover
      const cutoff = lastReadAt.current;
      const newCount = cutoff
        ? safe.filter(n => n.created_at > cutoff).length
        : safe.length;
      setUnreadCount(newCount);
    } catch {
      // Silently ignore network errors — stale data is better than a crash
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch + polling interval
  useEffect(() => {
    fetchNotifications();
    const id = setInterval(fetchNotifications, POLL_MS);
    return () => clearInterval(id);
  }, [fetchNotifications]);

  const markRead = useCallback(() => {
    lastReadAt.current =
      notifications.length > 0 ? notifications[0].created_at : new Date().toISOString();
    setUnreadCount(0);
  }, [notifications]);

  return {
    notifications,
    unreadCount,
    loading,
    markRead,
    refresh: fetchNotifications,
  };
}
