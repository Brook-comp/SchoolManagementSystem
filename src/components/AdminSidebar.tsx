"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  LayoutDashboard, Users, School, BookOpen, ClipboardList,
  Megaphone, Settings, LogOut, ChevronUp, ShieldCheck, ShieldAlert, Globe,
} from "lucide-react";

const NAV_GROUPS = [
  {
    group: "Overview",
    items: [{ href: "/admin", icon: LayoutDashboard, label: "Dashboard" }],
  },
  {
    group: "Management",
    items: [
      { href: "/admin/users",       icon: Users,         label: "User Management" },
      { href: "/admin/classes",     icon: School,        label: "Classes"         },
      { href: "/admin/subjects",    icon: BookOpen,      label: "Subjects"        },
      { href: "/admin/assignments", icon: ClipboardList, label: "Assignments"     },
    ],
  },
  {
    group: "Content",
    items: [
      { href: "/admin/announcements", icon: Megaphone, label: "Announcements" },
    ],
  },
];

interface AdminSidebarProps {
  userName:   string;
  avatarUrl?: string | null;
  role?:      "admin" | "super_admin";
}

interface SchoolInfo {
  schoolName:   string;
  logoUrl:      string | null;
  primaryColor: string;
}

const ACCENT = {
  activePill:   "bg-emerald-500/15 dark:bg-emerald-500/20",
  activeText:   "text-emerald-600 dark:text-emerald-400",
  activeIcon:   "bg-emerald-500/15 dark:bg-emerald-500/25",
  activeBar:    "bg-emerald-500  dark:bg-emerald-400",
  activeIconC:  "text-emerald-600 dark:text-emerald-400",
  avatarRing:   "border-emerald-400/40 dark:border-emerald-500/40",
  avatarBg:     "bg-emerald-50   dark:bg-emerald-500/20",
  avatarText:   "text-emerald-600 dark:text-emerald-400",
};

export default function AdminSidebar({ userName, avatarUrl, role }: AdminSidebarProps) {
  const pathname = usePathname();
  const router   = useRouter();
  const [open, setOpen] = useState(false);
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo>({
    schoolName:   "School Management",
    logoUrl:      null,
    primaryColor: "#10b981",
  });
  const ref = useRef<HTMLDivElement>(null);

  const initials = (userName || "A").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);

  const isActive = (href: string) => {
    if (href === "/admin") return pathname === "/admin";
    if (href === "/admin/super-settings") return pathname === "/admin/super-settings";
    return pathname.startsWith(href);
  };

  useEffect(() => {
    fetch("/api/public/school-info")
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setSchoolInfo(data); })
      .catch(() => {});
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/landing");
  }

  useEffect(() => {
    if (!open) return;
    const fn = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, [open]);

  return (
    <aside className="sidebar-surface w-64 h-screen flex flex-col select-none border-r">

      {/* Brand */}
      <div className="px-5 py-6 shrink-0" style={{borderBottom: "1px solid var(--sidebar-border)"}}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg flex-shrink-0 overflow-hidden">
            {schoolInfo.logoUrl ? (
              <Image
                src={schoolInfo.logoUrl}
                alt={schoolInfo.schoolName}
                width={40}
                height={40}
                className="w-full h-full object-cover"
                unoptimized
              />
            ) : (
              <ShieldCheck className="w-5 h-5 text-white drop-shadow-sm" />
            )}
          </div>
          <div>
            <p className="text-[15px] font-bold leading-tight" style={{color: "var(--sidebar-text)"}}>
              {role === "super_admin" ? "Super Admin" : schoolInfo.schoolName}
            </p>
            <span className={`inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wide border
              ${ role === "super_admin"
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-400/30"
                : "bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-400/30"
              }`}>
              {role === "super_admin" ? "Super Admin" : "Administrator"}
            </span>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-5 min-h-0">
        {/* Super admin top link */}
        {role === "super_admin" && (() => {
          const href   = "/admin/super-settings";
          const active = isActive(href);
          return (
            <div key="super">
              <p className="text-[10px] font-semibold uppercase tracking-widest px-3 mb-2" style={{color: "var(--sidebar-group-txt)"}}>
                Super Admin
              </p>
              <ul className="space-y-0.5">
                <li>
                  <Link
                    href={href}
                    className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group
                      ${active
                        ? `${ACCENT.activePill} ${ACCENT.activeText}`
                        : "hover:bg-[--hover-bg] dark:hover:bg-[--hover-bg]"
                      }`}
                    style={!active ? { color: "var(--sidebar-muted)" } : undefined}
                  >
                    {active && (
                      <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-full ${ACCENT.activeBar}`} />
                    )}
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors
                      ${active ? ACCENT.activeIcon : "bg-[--hover-bg] group-hover:bg-[--hover-bg-strong]"}`}>
                      <ShieldAlert className={`w-4 h-4 ${active ? ACCENT.activeIconC : "text-gray-400 dark:text-white/50 group-hover:text-gray-600 dark:group-hover:text-white/80"}`} />
                    </div>
                    <span className="flex-1 truncate">Super Settings</span>
                  </Link>
                </li>
              </ul>
            </div>
          );
        })()}

        {NAV_GROUPS.map(group => {
          const items = group.group === "Content" && role === "super_admin"
            ? [...group.items, { href: "/admin/super-settings/cms", icon: Globe, label: "Landing Page CMS" }]
            : group.items;
          return (
          <div key={group.group}>
            <p className="text-[10px] font-semibold uppercase tracking-widest px-3 mb-2" style={{color: "var(--sidebar-group-txt)"}}>
              {group.group}
            </p>
            <ul className="space-y-0.5">
              {items.map(({ href, icon: Icon, label }) => {
                const active = isActive(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group
                        ${active
                          ? `${ACCENT.activePill} ${ACCENT.activeText}`
                          : "hover:bg-[--hover-bg] dark:hover:bg-[--hover-bg]"
                        }`}
                      style={!active ? { color: "var(--sidebar-muted)" } : undefined}
                    >
                      {active && (
                        <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-full ${ACCENT.activeBar}`} />
                      )}
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors
                        ${active ? ACCENT.activeIcon : "bg-[--hover-bg] group-hover:bg-[--hover-bg-strong]"}`}>
                        <Icon className={`w-4 h-4 ${active ? ACCENT.activeIconC : "text-gray-400 dark:text-white/50 group-hover:text-gray-600 dark:group-hover:text-white/80"}`} />
                      </div>
                      <span className="flex-1 truncate">{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          );
        })}
      </nav>

      {/* System info strip */}
      <div className="mx-3 mb-2 px-3 py-2.5 rounded-xl shrink-0" style={{backgroundColor: "var(--sidebar-strip-bg)", border: "1px solid var(--sidebar-border)"}}>
        <p className="text-[10px] uppercase tracking-wider font-semibold" style={{color: "var(--sidebar-group-txt)"}}>System</p>
        <p className="text-xs font-medium mt-0.5 truncate" style={{color: "var(--sidebar-muted)"}}>{schoolInfo.schoolName}</p>
      </div>

      {/* Profile footer */}
      <div className="mx-3 mb-3 pt-3 shrink-0" style={{borderTop: "1px solid var(--sidebar-border)"}} ref={ref}>
        {open && (
          <div className="mb-2 rounded-xl overflow-hidden shadow-xl border" style={{backgroundColor: "var(--sidebar-popup-bg)", borderColor: "var(--sidebar-border)"}}>
            <div className="px-4 py-3" style={{borderBottom: "1px solid var(--sidebar-border)"}}>
              <p className="text-sm font-semibold truncate" style={{color: "var(--sidebar-text)"}}>{userName}</p>
              <p className="text-xs mt-0.5" style={{color: "var(--sidebar-muted)"}}>{role === "super_admin" ? "Super Administrator" : "Administrator"}</p>
            </div>
            <div className="py-1">
              <Link href="/admin/profile" onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-sm transition-colors"
                style={{color: "var(--sidebar-muted)"}}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
              >
                <Settings className="w-4 h-4" /> Profile Settings
              </Link>
              <button onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors">
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
        )}
        <button type="button" onClick={() => setOpen(!open)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors group"
          style={{color: "var(--sidebar-text)"}}
          onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
          onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
        >
          <div className={`w-9 h-9 rounded-full overflow-hidden border-2 flex items-center justify-center flex-shrink-0 ${ACCENT.avatarRing} ${ACCENT.avatarBg}`}>
            {avatarUrl
              ? <img src={avatarUrl} alt={userName} className="w-full h-full object-cover" />
              : <span className={`text-sm font-bold ${ACCENT.avatarText}`}>{initials}</span>}
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-sm font-semibold truncate leading-tight" style={{color: "var(--sidebar-text)"}}>{userName}</p>
            <p className="text-[11px] truncate" style={{color: "var(--sidebar-group-txt)"}}>{role === "super_admin" ? "Super Administrator" : "Administrator"}</p>
          </div>
          <ChevronUp className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${open ? "rotate-0" : "rotate-180"}`} style={{color: "var(--sidebar-group-txt)"}} />
        </button>
      </div>
    </aside>
  );
}
