"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookMarked,
  CalendarDays,
  Users,
  Bell,
  ChevronDown,
  LogOut,
  UserCircle,
  Menu,
  X,
  GraduationCap,
  RefreshCw,
} from "lucide-react";
import { useNotifications }   from "@/hooks/useNotifications";

// ─── Nav items ────────────────────────────────────────────────────────────────

const NAV_ITEMS = [
  { href: "/teacher",            icon: LayoutDashboard, label: "Dashboard"            },
  { href: "/teacher/marks",      icon: BookMarked,      label: "Gradebook & Scores"    },
  { href: "/teacher/schedule",   icon: CalendarDays,    label: "Class Schedule"         },
  { href: "/teacher/students",   icon: Users,           label: "Student Directory"     },
];

// ─── Props ────────────────────────────────────────────────────────────────────

interface TeacherTopNavProps {
  userName: string;
  avatarUrl?: string | null;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function TeacherTopNav({ userName, avatarUrl }: TeacherTopNavProps) {
  const pathname  = usePathname();
  const router    = useRouter();
  const { notifications, unreadCount, loading: notifLoading, markRead, refresh } =
    useNotifications();

  const [mobileOpen,   setMobileOpen]   = useState(false);
  const [profileOpen,  setProfileOpen]  = useState(false);
  const [notifOpen,    setNotifOpen]    = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef   = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Close mobile menu on route change
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Initials fallback
  const initials = (userName || "T")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  function isActive(href: string) {
    if (href === "/teacher") return pathname === "/teacher";
    return pathname.startsWith(href);
  }

  function handleNotifOpen() {
    setNotifOpen(!notifOpen);
    setProfileOpen(false);
    if (!notifOpen) markRead();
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
    if (action.includes("student"))      return "🎓";
    if (action.includes("teacher"))      return "👨‍🏫";
    if (action.includes("admin"))        return "🛡️";
    if (action.includes("announcement")) return "📢";
    if (action.includes("grade"))        return "📝";
    if (action.includes("assignment"))   return "📋";
    if (action.includes("material"))     return "📁";
    return "🔔";
  }

  return (
    <>
      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">

            {/* Brand */}
            <div className="flex items-center gap-3 flex-shrink-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shadow-sm">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <div className="hidden sm:block">
                <span className="text-base font-bold text-gray-900 leading-none block">Teacher Portal</span>
                <span className="text-[11px] text-emerald-600 font-medium">School Management</span>
              </div>
            </div>

            {/* Desktop nav */}
            <nav className="hidden lg:flex items-center gap-1">
              {NAV_ITEMS.map(({ href, icon: Icon, label }) => (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                    isActive(href)
                      ? "bg-emerald-50 text-emerald-700 shadow-sm"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                  }`}
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  {label}
                </Link>
              ))}
            </nav>

            {/* Right controls */}
            <div className="flex items-center gap-2">

              {/* Notifications */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={handleNotifOpen}
                  className="relative w-9 h-9 flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-1 leading-none">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-96 rounded-xl shadow-lg border border-gray-200 overflow-hidden z-50 flex flex-col bg-white dark:bg-[#1e293b] dark:border-slate-700"
                       style={{ maxHeight: "440px" }}>
                    <div className="px-4 py-3 border-b border-gray-100 dark:border-slate-700 flex items-center justify-between flex-shrink-0">
                      <span className="font-semibold text-sm text-gray-900 dark:text-slate-100">Activity Feed</span>
                      <button
                        onClick={() => refresh()}
                        className="w-6 h-6 flex items-center justify-center rounded text-gray-400 hover:text-gray-600 dark:hover:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors"
                        title="Refresh"
                        aria-label="Refresh"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="overflow-y-auto flex-1">
                      {notifLoading ? (
                        <div className="flex flex-col items-center justify-center py-8 gap-2 text-gray-400">
                          <svg className="w-5 h-5 animate-spin text-emerald-500" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path  className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                          </svg>
                          <span className="text-xs">Loading…</span>
                        </div>
                      ) : notifications.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 gap-2 text-center px-4">
                          <span className="text-3xl select-none">🔕</span>
                          <p className="text-sm font-medium text-gray-700 dark:text-slate-200">No recent activity</p>
                          <p className="text-xs text-gray-400 dark:text-slate-400">
                            System activity will appear here once actions are taken.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-gray-50 dark:divide-slate-700/60">
                          {notifications.map(n => (
                            <div key={n.id} className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-slate-700/40 transition-colors cursor-default">
                              <span className="text-base mt-0.5 flex-shrink-0 select-none">{actionIcon(n.action)}</span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-gray-800 dark:text-slate-200 leading-snug truncate">{n.label}</p>
                                <p className="text-xs text-gray-400 dark:text-slate-400 mt-0.5">
                                  {n.actor_name} · {timeAgo(n.created_at)}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {!notifLoading && notifications.length > 0 && (
                      <div className="px-4 py-2.5 border-t border-gray-100 dark:border-slate-700 text-center bg-gray-50 dark:bg-slate-800/50 flex-shrink-0">
                        <span className="text-xs text-gray-500 dark:text-slate-400">
                          {notifications.length} most recent action{notifications.length !== 1 ? "s" : ""}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Profile dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => { setProfileOpen(!profileOpen); setNotifOpen(false); }}
                  className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
                  aria-label="User menu"
                >
                  <div className="w-7 h-7 rounded-full overflow-hidden bg-emerald-100 flex items-center justify-center flex-shrink-0">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={userName} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xs font-bold text-emerald-700">{initials}</span>
                    )}
                  </div>
                  <span className="hidden sm:block text-sm font-medium text-gray-700 max-w-[120px] truncate">{userName}</span>
                  <ChevronDown className={`hidden sm:block w-3.5 h-3.5 text-gray-400 transition-transform ${profileOpen ? "rotate-180" : ""}`} />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                      <p className="text-sm font-semibold text-gray-900 truncate">{userName}</p>
                      <p className="text-xs text-emerald-600 font-medium mt-0.5">Instructor</p>
                    </div>
                    <div className="py-1">
                      <Link
                        href="/teacher/profile"
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        onClick={() => setProfileOpen(false)}
                      >
                        <UserCircle className="w-4 h-4 text-gray-400" />
                        My Profile
                      </Link>
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile hamburger */}
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden w-9 h-9 flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 transition-colors"
                aria-label="Toggle menu"
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ── Mobile slide-down menu ───────────────────────────────────────── */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 top-16 z-40 bg-black/20" onClick={() => setMobileOpen(false)}>
          <div
            className="bg-white border-b border-gray-200 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Nav links */}
            <nav className="py-2">
              {NAV_ITEMS.map(({ href, icon: Icon, label }) => (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 px-5 py-3.5 text-sm font-medium transition-colors ${
                    isActive(href)
                      ? "bg-emerald-50 text-emerald-700 border-r-4 border-emerald-600"
                      : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
