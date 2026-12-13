"use client";

import { useState }            from "react";
import { Bell, Search, Menu, RefreshCw } from "lucide-react";
import ThemeToggle              from "./ThemeToggle";
import { useNotifications }     from "@/hooks/useNotifications";

interface StudentHeaderProps {
  onMenuToggle: () => void;
}

function timeAgo(iso: string): string {
  const diffMs  = Date.now() - new Date(iso).getTime();
  const diffSec = Math.floor(diffMs / 1_000);
  if (diffSec <  60)  return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin <  60)  return `${diffMin}m ago`;
  const diffH   = Math.floor(diffMin / 60);
  if (diffH   <  24)  return `${diffH}h ago`;
  return `${Math.floor(diffH / 24)}d ago`;
}

function actionIcon(action: string): string {
  if (action.includes("announcement")) return "📢";
  if (action.includes("grade"))        return "📝";
  if (action.includes("material"))     return "📁";
  if (action.includes("student"))      return "🎓";
  return "🔔";
}

export default function StudentHeader({ onMenuToggle }: StudentHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);

  const { notifications, unreadCount, loading: notifLoading, markRead, refresh } =
    useNotifications();

  function handleNotifToggle() {
    setNotifOpen(v => !v);
    if (!notifOpen) markRead();
  }

  return (
    <header className="h-16 portal-header flex items-center gap-3 px-4 sm:px-6 shrink-0 z-30">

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
      <div className="flex-1 max-w-sm hidden sm:block">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="search"
            placeholder="Search grades, materials…"
            className="w-full pl-9 pr-4 py-1.5 text-sm bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-gray-700 dark:text-gray-300 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
          />
        </div>
      </div>

      <div className="flex-1" />

      <div className="flex items-center gap-2 flex-shrink-0">
        <ThemeToggle />

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={handleNotifToggle}
            className="relative w-9 h-9 flex items-center justify-center rounded-lg transition-colors"
            style={{ color: "var(--sidebar-muted)" }}
            onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
            onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 ? (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-1 ring-2 ring-white dark:ring-[#161b27] leading-none">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-slate-400/30 rounded-full" />
            )}
          </button>

          {notifOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
              <div
                className="absolute right-0 mt-2 w-96 rounded-xl shadow-xl border overflow-hidden z-50 flex flex-col"
                style={{
                  backgroundColor: "var(--card-bg)",
                  borderColor:     "var(--card-border)",
                  maxHeight:       "440px",
                }}
              >
                {/* Header */}
                <div
                  className="px-4 py-3 flex items-center justify-between flex-shrink-0"
                  style={{ borderBottom: "1px solid var(--card-border)" }}
                >
                  <span className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
                    Activity Feed
                  </span>
                  <button
                    onClick={() => refresh()}
                    className="w-6 h-6 flex items-center justify-center rounded transition-colors"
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
                  {notifLoading ? (
                    <div className="flex flex-col items-center justify-center py-8 gap-2"
                         style={{ color: "var(--card-muted)" }}>
                      <svg className="w-5 h-5 animate-spin text-emerald-500" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10"
                                stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      <span className="text-xs">Loading…</span>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div
                      className="flex flex-col items-center justify-center py-10 gap-2 text-center px-4"
                      style={{ color: "var(--card-muted)" }}
                    >
                      <span className="text-3xl select-none">🔕</span>
                      <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>
                        No recent activity
                      </p>
                      <p className="text-xs">
                        School events and updates will appear here.
                      </p>
                    </div>
                  ) : (
                    notifications.map((n, i) => (
                      <div
                        key={n.id}
                        className="flex items-start gap-3 px-4 py-3 cursor-default transition-colors"
                        style={
                          i < notifications.length - 1
                            ? { borderBottom: "1px solid var(--card-border)" }
                            : undefined
                        }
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
                    ))
                  )}
                </div>

                {/* Footer */}
                {!notifLoading && notifications.length > 0 && (
                  <div
                    className="px-4 py-2.5 text-center flex-shrink-0"
                    style={{
                      borderTop:       "1px solid var(--card-border)",
                      backgroundColor: "var(--hover-bg)",
                    }}
                  >
                    <span className="text-xs" style={{ color: "var(--card-muted)" }}>
                      {notifications.length} most recent action{notifications.length !== 1 ? "s" : ""}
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
