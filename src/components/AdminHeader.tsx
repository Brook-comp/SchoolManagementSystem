"use client";

import { useState }                from "react";
import { Bell, Menu, RefreshCw }   from "lucide-react";
import ThemeToggle                  from "./ThemeToggle";
import AdminSearchBar               from "./AdminSearchBar";
import { useNotifications }         from "@/hooks/useNotifications";
import type { Notification }        from "@/hooks/useNotifications";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Convert an action key to an emoji icon. */
function actionIcon(action: string): string {
  if (action.includes("student"))      return "🎓";
  if (action.includes("teacher"))      return "👨‍🏫";
  if (action.includes("admin"))        return "🛡️";
  if (action.includes("announcement")) return "📢";
  if (action.includes("grade"))        return "📝";
  if (action.includes("assignment"))   return "📋";
  if (action.includes("material"))     return "📁";
  return "🔔";
}

/** Turn an ISO timestamp into a short human-readable age string. */
function timeAgo(iso: string): string {
  const diffMs  = Date.now() - new Date(iso).getTime();
  const diffSec = Math.floor(diffMs / 1_000);
  if (diffSec <  60)   return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin <  60)   return `${diffMin}m ago`;
  const diffH   = Math.floor(diffMin / 60);
  if (diffH   <  24)   return `${diffH}h ago`;
  const diffD   = Math.floor(diffH   / 24);
  return `${diffD}d ago`;
}

// ─── Notification item ────────────────────────────────────────────────────────

function NotifItem({ n }: { n: Notification }) {
  return (
    <div
      className="flex items-start gap-3 px-4 py-3 transition-colors cursor-default"
      onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
      onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
    >
      <span className="text-base mt-0.5 flex-shrink-0 select-none">
        {actionIcon(n.action)}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium leading-snug truncate"
           style={{ color: "var(--card-text)" }}>
          {n.label}
        </p>
        <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
          {n.actor_name} · {timeAgo(n.created_at)}
        </p>
      </div>
    </div>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface AdminHeaderProps {
  onMenuToggle: () => void;
  userName?:    string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AdminHeader({ onMenuToggle }: AdminHeaderProps) {
  const [open, setOpen] = useState(false);
  const { notifications, unreadCount, loading, markRead, refresh } =
    useNotifications();

  function handleOpen() {
    setOpen(true);
    markRead();
  }

  function handleClose() {
    setOpen(false);
  }

  return (
    <header className="h-16 portal-header flex items-center gap-3 px-4 sm:px-6 shrink-0 z-30">

      {/* Mobile sidebar toggle */}
      <button
        onClick={onMenuToggle}
        className="lg:hidden w-9 h-9 flex items-center justify-center rounded-lg transition-colors flex-shrink-0"
        style={{ color: "var(--sidebar-muted)" }}
        onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
        onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
        aria-label="Toggle sidebar"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Search */}
      <AdminSearchBar />

      {/* Spacer */}
      <div className="flex-1" />

      {/* Right controls */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <ThemeToggle />

        {/* ── Notifications bell ─────────────────────────────────────── */}
        <div className="relative">
          <button
            onClick={open ? handleClose : handleOpen}
            className="relative w-9 h-9 flex items-center justify-center rounded-lg transition-colors"
            style={{ color: "var(--sidebar-muted)" }}
            onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
            onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {/* Unread badge — hidden when count is zero */}
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white px-1 ring-2 ring-[var(--card-bg)] leading-none">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
            {unreadCount === 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-slate-500/40 rounded-full" />
            )}
          </button>

          {/* ── Popover ──────────────────────────────────────────────── */}
          {open && (
            <>
              {/* Click-away backdrop */}
              <div className="fixed inset-0 z-40" onClick={handleClose} />

              <div
                className="absolute right-0 mt-2 w-96 rounded-xl shadow-2xl overflow-hidden z-50 flex flex-col"
                style={{
                  backgroundColor: "var(--card-bg)",
                  border:          "1px solid var(--card-border)",
                  maxHeight:       "480px",
                }}
              >
                {/* Header */}
                <div
                  className="flex items-center justify-between px-4 py-3 flex-shrink-0"
                  style={{ borderBottom: "1px solid var(--card-border)" }}
                >
                  <span className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
                    Activity Feed
                  </span>
                  <button
                    onClick={() => { refresh(); }}
                    className="w-6 h-6 flex items-center justify-center rounded-md transition-colors"
                    style={{ color: "var(--card-muted)" }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
                    title="Refresh"
                    aria-label="Refresh notifications"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Body */}
                <div className="overflow-y-auto flex-1">
                  {loading ? (
                    /* Loading skeleton */
                    <div className="px-4 py-8 flex flex-col items-center gap-2"
                         style={{ color: "var(--card-muted)" }}>
                      <svg className="w-5 h-5 animate-spin text-emerald-500" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10"
                                stroke="currentColor" strokeWidth="4" />
                        <path  className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      <span className="text-xs">Loading activity…</span>
                    </div>
                  ) : notifications.length === 0 ? (
                    /* Empty state — zero mock data, zero hardcoded strings */
                    <div className="px-4 py-10 flex flex-col items-center gap-2 text-center"
                         style={{ color: "var(--card-muted)" }}>
                      <span className="text-3xl select-none">🔕</span>
                      <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>
                        No recent activity
                      </p>
                      <p className="text-xs">
                        Actions like registering users, publishing announcements, or
                        saving grades will appear here.
                      </p>
                    </div>
                  ) : (
                    /* Real entries from activity_log */
                    <div style={{ borderTop: "none" }}>
                      {notifications.map((n, i) => (
                        <div
                          key={n.id}
                          style={
                            i < notifications.length - 1
                              ? { borderBottom: "1px solid var(--card-border)" }
                              : undefined
                          }
                        >
                          <NotifItem n={n} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer */}
                {!loading && notifications.length > 0 && (
                  <div
                    className="px-4 py-2.5 flex-shrink-0 text-center"
                    style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}
                  >
                    <span className="text-xs" style={{ color: "var(--card-muted)" }}>
                      Showing {notifications.length} most recent action{notifications.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
