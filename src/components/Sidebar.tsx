"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

interface SidebarProps {
  role: "admin" | "teacher" | "student";
  userName: string;
}

// ─── Nav definitions ──────────────────────────────────────────────────────────

const adminNav: NavItem[] = [
  { href: "/admin",               label: "Dashboard",     icon: "🏠" },
  { href: "/admin/users",         label: "Users",         icon: "👥" },
  { href: "/admin/classes",       label: "Classes",       icon: "🏫" },
  { href: "/admin/subjects",      label: "Subjects",      icon: "📚" },
  { href: "/admin/assignments",   label: "Assignments",   icon: "📋" },
  { href: "/admin/materials",     label: "Materials",     icon: "📂" },
  { href: "/admin/announcements", label: "Announcements", icon: "📢" },
];

const teacherNav: NavItem[] = [
  { href: "/teacher",               label: "Dashboard",    icon: "🏠" },
  { href: "/teacher/marks",         label: "Mark Entry",   icon: "✏️" },
  { href: "/teacher/materials",     label: "Materials",    icon: "📂" },
  { href: "/teacher/announcements", label: "Announcements",icon: "📢" },
];

const studentNav: NavItem[] = [
  { href: "/student",               label: "Dashboard",    icon: "🏠" },
  { href: "/student/grades",        label: "My Grades",    icon: "📊" },
  { href: "/student/report",        label: "Report Card",  icon: "📄" },
  { href: "/student/materials",     label: "Materials",    icon: "📂" },
  { href: "/student/announcements", label: "Announcements",icon: "📢" },
];

const navMap = { admin: adminNav, teacher: teacherNav, student: studentNav };

const roleColors = {
  admin:   "bg-indigo-700",
  teacher: "bg-green-700",
  student: "bg-blue-700",
};

const roleBadgeColors = {
  admin:   "bg-indigo-500/40 text-indigo-100",
  teacher: "bg-green-500/40  text-green-100",
  student: "bg-blue-500/40   text-blue-100",
};

// ─── Bottom user card with popover ────────────────────────────────────────────

function UserCard({ role, userName }: { role: SidebarProps["role"]; userName: string }) {
  const [open,      setOpen]      = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Fetch avatar for admin only (only admin has a profile page / avatar endpoint)
  useEffect(() => {
    if (role !== "admin") return;
    fetch("/api/admin/profile")
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d?.avatar_url) setAvatarUrl(d.avatar_url); })
      .catch(() => {});
  }, [role]);

  // Close popover when clicking outside
  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  async function handleLogout() {
    setOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  // Build initials (up to 2 letters)
  const initials = userName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);

  return (
    <div ref={cardRef} className="relative p-3">
      {/* Popover menu — renders above the card */}
      {open && (
        <div className="absolute bottom-full left-3 right-3 mb-2 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-in fade-in slide-in-from-bottom-2 duration-150">
          {/* User summary row inside popover */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100">
            <div className="w-9 h-9 rounded-full overflow-hidden bg-gray-200 shrink-0 flex items-center justify-center">
              {avatarUrl ? (
                <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="text-sm font-bold text-gray-600">{initials}</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 truncate">{userName}</p>
              <p className="text-xs text-gray-500 capitalize">{roleLabel}</p>
            </div>
          </div>

          {/* Menu items */}
          <div className="py-1">
            {role === "admin" && (
              <Link
                href="/admin/profile"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <span className="text-base">⚙️</span>
                Profile Settings
              </Link>
            )}
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
            >
              <span className="text-base">🚪</span>
              Log out
            </button>
          </div>
        </div>
      )}

      {/* The card itself — always visible at the bottom */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors group ${
          open ? "bg-white/20" : "hover:bg-white/10"
        }`}
        aria-expanded={open}
        aria-haspopup="true"
      >
        {/* Avatar */}
        <div className="w-9 h-9 rounded-full overflow-hidden bg-white/20 shrink-0 flex items-center justify-center ring-2 ring-white/30 group-hover:ring-white/50 transition-all">
          {avatarUrl ? (
            <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
          ) : (
            <span className="text-sm font-bold text-white">{initials}</span>
          )}
        </div>

        {/* Name + role */}
        <div className="flex-1 min-w-0 text-left">
          <p className="text-sm font-semibold text-white truncate leading-tight">{userName}</p>
          <span className={`inline-block text-xs font-medium px-1.5 py-0.5 rounded-full mt-0.5 ${roleBadgeColors[role]}`}>
            {roleLabel}
          </span>
        </div>

        {/* Chevron */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className={`w-4 h-4 text-white/60 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M14.77 12.79a.75.75 0 01-1.06-.02L10 8.832 6.29 12.77a.75.75 0 11-1.08-1.04l4.25-4.5a.75.75 0 011.08 0l4.25 4.5a.75.75 0 01-.02 1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
    </div>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export default function Sidebar({ role, userName }: SidebarProps) {
  const pathname  = usePathname();
  const navItems  = navMap[role];

  return (
    <aside className={`w-64 h-full min-h-screen ${roleColors[role]} text-white flex flex-col`}>

      {/* Brand header */}
      <div className="p-6 border-b border-white/20 shrink-0">
        <h2 className="text-xl font-bold">School MS</h2>
        <p className="text-sm mt-1 opacity-75 capitalize">{role} Portal</p>
      </div>

      {/* Main nav — scrollable if items overflow */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== `/${role}` && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                isActive ? "bg-white/20" : "hover:bg-white/10"
              }`}
            >
              <span>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="border-t border-white/20 mx-3" />

      {/* Bottom user card */}
      <UserCard role={role} userName={userName} />

    </aside>
  );
}
