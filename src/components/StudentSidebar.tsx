"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import Image from "next/image";
import {
  LayoutDashboard, BarChart2, FileText, FolderOpen,
  Megaphone, LogOut, BookUser, ChevronUp, Settings,
} from "lucide-react";

const NAV_GROUPS = [
  {
    group: "Learning",
    items: [
      { href: "/student",               icon: LayoutDashboard, label: "Dashboard"    },
      { href: "/student/grades",        icon: BarChart2,       label: "My Grades"    },
      { href: "/student/report",        icon: FileText,        label: "Report Card"  },
    ],
  },
  {
    group: "Resources",
    items: [
      { href: "/student/materials",     icon: FolderOpen, label: "Study Materials" },
      { href: "/student/announcements", icon: Megaphone,  label: "Announcements"   },
      { href: "/student/profile",       icon: Settings,   label: "My Profile"      },
    ],
  },
];

interface StudentSidebarProps {
  userName:   string;
  avatarUrl?: string | null;
}

interface SchoolInfo {
  schoolName:   string;
  logoUrl:      string | null;
  primaryColor: string;
}

const ACCENT = {
  activePill:  "bg-emerald-500/15 dark:bg-emerald-500/20",
  activeText:  "text-emerald-600 dark:text-emerald-400",
  activeIcon:  "bg-emerald-500/15 dark:bg-emerald-500/25",
  activeBar:   "bg-emerald-500 dark:bg-emerald-400",
  activeIconC: "text-emerald-600 dark:text-emerald-400",
  avatarRing:  "border-emerald-400/40 dark:border-emerald-500/40",
  avatarBg:    "bg-emerald-50   dark:bg-emerald-500/20",
  avatarText:  "text-emerald-600 dark:text-emerald-400",
};

export default function StudentSidebar({ userName, avatarUrl }: StudentSidebarProps) {
  const pathname = usePathname();
  const router   = useRouter();
  const [open, setOpen]         = useState(false);
  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo>({
    schoolName:   "School Management",
    logoUrl:      null,
    primaryColor: "#10b981",
  });

  const initials = (userName || "S").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
  const isActive = (href: string) =>
    href === "/student" ? pathname === "/student" : pathname.startsWith(href);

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

  return (
    <aside className="sidebar-surface w-64 h-full min-h-screen flex flex-col select-none border-r">

      {/* Brand */}
      <div className="px-5 py-6 shrink-0" style={{borderBottom: "1px solid var(--sidebar-border)"}}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg flex-shrink-0 overflow-hidden">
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
              <BookUser className="w-5 h-5 text-white" />
            )}
          </div>
          <div>
            <p className="text-[15px] font-bold leading-tight" style={{color: "var(--sidebar-text)"}}>
              {schoolInfo.schoolName}
            </p>
            <span className="inline-block mt-0.5 text-[10px] font-semibold bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-400/30 px-2 py-0.5 rounded-full uppercase tracking-wide">
              Student
            </span>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-5">
        {NAV_GROUPS.map(group => (
          <div key={group.group}>
            <p className="text-[10px] font-semibold uppercase tracking-widest px-3 mb-2" style={{color: "var(--sidebar-group-txt)"}}>
              {group.group}
            </p>
            <ul className="space-y-0.5">
              {group.items.map(({ href, icon: Icon, label }) => {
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
        ))}
      </nav>

      {/* System info strip */}
      <div className="mx-3 mb-2 px-3 py-2.5 rounded-xl" style={{backgroundColor: "var(--sidebar-strip-bg)", border: "1px solid var(--sidebar-border)"}}>
        <p className="text-[10px] uppercase tracking-wider font-semibold" style={{color: "var(--sidebar-group-txt)"}}>System</p>
        <p className="text-xs font-medium mt-0.5 truncate" style={{color: "var(--sidebar-muted)"}}>{schoolInfo.schoolName}</p>
      </div>

      {/* Profile footer */}
      <div className="mx-3 mb-3 pt-3" style={{borderTop: "1px solid var(--sidebar-border)"}}>
        {open && (
          <div className="mb-2 rounded-xl overflow-hidden shadow-xl border" style={{backgroundColor: "var(--sidebar-popup-bg)", borderColor: "var(--sidebar-border)"}}>
            <div className="px-4 py-3" style={{borderBottom: "1px solid var(--sidebar-border)"}}>
              <p className="text-sm font-semibold truncate" style={{color: "var(--sidebar-text)"}}>{userName}</p>
              <p className="text-xs mt-0.5" style={{color: "var(--sidebar-muted)"}}>Student</p>
            </div>
            <div className="py-1">
              <button onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors">
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
        )}
        <button type="button" onClick={() => setOpen(!open)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors group"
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
            <p className="text-[11px] truncate" style={{color: "var(--sidebar-group-txt)"}}>Student</p>
          </div>
          <ChevronUp className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${open ? "rotate-0" : "rotate-180"}`} style={{color: "var(--sidebar-group-txt)"}} />
        </button>
      </div>
    </aside>
  );
}
