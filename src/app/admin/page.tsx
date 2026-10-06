import Link from "next/link";
import { query }       from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import {
  Users, School, BookOpen, ClipboardList,
  Megaphone, GraduationCap, UserCheck, ArrowUpRight, ShieldCheck,
} from "lucide-react";

export const dynamic = "force-dynamic";

interface CountRow          { count: number }
interface EnrollmentRow     { total_classes: number; total_enrolled: number }
interface RecentUser        { name: string; username: string; role: string; created_at: string }
interface RecentAnnouncement{ title: string; target_role: string; created_at: string }

function timeAgo(d: string) {
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7)  return `${days}d ago`;
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default async function AdminDashboard() {
  const authUser = getAuthUser();

  const [
    totalUsers, students, teachers, classes, subjects,
    assignments, announcements,
    recentUsers, recentAnnouncements, enrollmentStats,
  ] = await (async () => {
    try {
      return await Promise.all([
        query<CountRow[]>("SELECT COUNT(*) as count FROM users"),
        query<CountRow[]>("SELECT COUNT(*) as count FROM users WHERE role='student'"),
        query<CountRow[]>("SELECT COUNT(*) as count FROM users WHERE role='teacher'"),
        query<CountRow[]>("SELECT COUNT(*) as count FROM classes"),
        query<CountRow[]>("SELECT COUNT(*) as count FROM subjects"),
        query<CountRow[]>("SELECT COUNT(*) as count FROM teacher_assignments"),
        query<CountRow[]>("SELECT COUNT(*) as count FROM announcements"),
        query<RecentUser[]>("SELECT name, username, role, created_at FROM users ORDER BY created_at DESC LIMIT 5"),
        query<RecentAnnouncement[]>("SELECT title, target_role, created_at FROM announcements ORDER BY created_at DESC LIMIT 4"),
        query<EnrollmentRow[]>(`SELECT COUNT(*) AS total_classes, COALESCE(SUM(enrolled_count),0) AS total_enrolled FROM (SELECT c.id, COUNT(sp.user_id) AS enrolled_count FROM classes c LEFT JOIN student_profiles sp ON sp.class_id = c.id GROUP BY c.id) sub`),
      ]);
    } catch (err) {
      console.error("[admin/page] DB error — rendering with empty data:", (err as Error).message);
      const zero: CountRow[] = [{ count: 0 }];
      return [zero, zero, zero, zero, zero, zero, zero, [], [], [{ total_classes: 0, total_enrolled: 0 }]] as const;
    }
  })();

  const totalEnrolled = Number(enrollmentStats[0]?.total_enrolled ?? 0);

  const statCards = [
    { label: "Students",      value: students[0].count,     icon: GraduationCap, iconCls: "dk-blue",    textCls: "text-blue-600    dark:text-blue-400",   href: "/admin/users?tab=student",  trend: null              },
    { label: "Teachers",      value: teachers[0].count,     icon: UserCheck,     iconCls: "dk-emerald", textCls: "text-emerald-600 dark:text-emerald-400", href: "/admin/users?tab=teacher",  trend: null              },
    { label: "Classes",       value: classes[0].count,      icon: School,        iconCls: "dk-teal",    textCls: "text-teal-600    dark:text-teal-400",    href: "/admin/classes",            trend: `${totalEnrolled} enrolled` },
    { label: "Subjects",      value: subjects[0].count,     icon: BookOpen,      iconCls: "dk-amber",   textCls: "text-amber-600   dark:text-amber-400",   href: "/admin/subjects",           trend: null              },
    { label: "Assignments",   value: assignments[0].count,  icon: ClipboardList, iconCls: "dk-rose",    textCls: "text-rose-600    dark:text-rose-400",    href: "/admin/assignments",        trend: null              },
    { label: "Announcements", value: announcements[0].count,icon: Megaphone,     iconCls: "dk-slate",   textCls: "text-slate-600   dark:text-slate-400",   href: "/admin/announcements",      trend: null              },
    { label: "Total Users",   value: totalUsers[0].count,   icon: Users,         iconCls: "dk-blue",    textCls: "text-blue-600    dark:text-blue-400",    href: "/admin/users",              trend: null              },
  ];

  const roleChip: Record<string, string> = {
    admin:   "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800",
    teacher: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800",
    student: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800",
  };
  const targetChip: Record<string, string> = {
    all:     "bg-slate-100 dark:bg-slate-900/30 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800",
    teacher: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800",
    student: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800",
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-7">

      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-primary/5 to-accent/10 border border-border p-6 sm:p-8 shadow-lg dk-card">
        <div className="absolute -top-10 -right-10 w-56 h-56 rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3   w-48 h-48 rounded-full bg-teal-400/10 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div>
            <p className="text-emerald-600 dark:text-emerald-400 text-xs font-semibold uppercase tracking-widest mb-1">{greeting}, Admin 👋</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-surface-text">{authUser?.name ? `Welcome back, ${authUser.name}!` : "Welcome back, Administrator!"}</h1>
            <p className="text-surface-muted text-sm mt-2 max-w-md">
              Managing <strong className="text-surface-text">{totalUsers[0].count}</strong> users · <strong className="text-surface-text">{classes[0].count}</strong> classes · <strong className="text-surface-text">{subjects[0].count}</strong> subjects
            </p>
            <div className="flex flex-wrap gap-3 mt-5">
              <Link href="/admin/users" className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors shadow-sm">
                <Users className="w-4 h-4" />Manage Users
              </Link>
              <Link href="/admin/announcements" className="inline-flex items-center gap-2 bg-surface border border-surface-border hover:bg-accent text-surface-text text-sm font-semibold px-4 py-2 rounded-xl transition-colors">
                <Megaphone className="w-4 h-4" />New Announcement
              </Link>
            </div>
          </div>
          <div className="hidden sm:flex flex-col items-center justify-center w-28 h-28 rounded-full border-4 border-emerald-500/40 bg-emerald-500/10 flex-shrink-0">
            <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">{totalUsers[0].count}</p>
            <p className="text-[10px] text-surface-muted mt-0.5 text-center leading-tight">Total<br/>Users</p>
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, iconCls, textCls, href, trend }) => (
          <Link key={label} href={href}
            className="dk-card p-5 flex items-center gap-4 hover:shadow-md hover:-translate-y-0.5 transition-all group">
            <div className={`w-11 h-11 rounded-xl ${iconCls} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-5 h-5 ${textCls}`} />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{value}</p>
              <p className="text-xs mt-0.5 truncate" style={{ color: "var(--card-muted)" }}>{label}</p>
              {trend && <p className="text-[11px] mt-0.5" style={{ color: "var(--card-muted)" }}>{trend}</p>}
            </div>
            <ArrowUpRight className="w-3.5 h-3.5 ml-auto flex-shrink-0 transition-colors" style={{ color: "var(--card-muted)" }} />
          </Link>
        ))}
      </div>

      {/* Activity section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* Recent Users */}
        <div className="lg:col-span-2 dk-card overflow-hidden p-0">
          <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
            <div>
              <h2 className="font-semibold" style={{ color: "var(--card-text)" }}>Recently Added Users</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>Latest registrations in the system</p>
            </div>
            <Link href="/admin/users" className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline">
              View all <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {recentUsers.length === 0 ? (
            <div className="text-center py-14" style={{ color: "var(--card-muted)" }}>
              <Users className="w-10 h-10 mx-auto mb-3 opacity-30" /><p className="text-sm">No users yet</p>
            </div>
          ) : (
            <div className="dk-divide">
              {recentUsers.map((u, i) => (
                <div key={i} className="dk-hover flex items-center justify-between px-6 py-4">
                  <div className="flex items-center gap-4">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${roleChip[u.role]}`}>
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>{u.name}</p>
                      <p className="text-xs font-mono" style={{ color: "var(--card-muted)" }}>@{u.username}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className={`text-xs px-2.5 py-1 rounded-full font-semibold capitalize ${roleChip[u.role]}`}>{u.role}</span>
                    <span className="text-xs hidden sm:block" style={{ color: "var(--card-muted)" }}>{timeAgo(u.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">

          {/* Announcements */}
          <div className="dk-card overflow-hidden p-0">
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
              <h2 className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>Announcements</h2>
              <Link href="/admin/announcements" className="text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline">View all</Link>
            </div>
            {recentAnnouncements.length === 0 ? (
              <div className="text-center py-8" style={{ color: "var(--card-muted)" }}>
                <Megaphone className="w-7 h-7 mx-auto mb-2 opacity-30" /><p className="text-xs">No announcements yet</p>
              </div>
            ) : (
              <div className="dk-divide">
                {recentAnnouncements.map((a, i) => (
                  <div key={i} className="dk-hover px-5 py-3.5">
                    <p className="text-sm font-medium truncate" style={{ color: "var(--card-text)" }}>{a.title}</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold capitalize ${targetChip[a.target_role]}`}>
                        {a.target_role === "all" ? "Everyone" : a.target_role === "teacher" ? "Teachers" : "Students"}
                      </span>
                      <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>{timeAgo(a.created_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="px-5 py-3" style={{ borderTop: "1px solid var(--card-border)" }}>
              <Link href="/admin/announcements"
                className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded-xl transition-colors">
                <Megaphone className="w-3.5 h-3.5" /> Publish Announcement
              </Link>
            </div>
          </div>

          {/* System Health */}
          <div className="dk-card p-5 bg-gradient-to-br from-emerald-50/50 to-teal-50/50 dark:from-emerald-950/20 dark:to-teal-950/20 border border-emerald-200/50 dark:border-emerald-800/30">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <div>
                <p className="text-xs text-surface-muted uppercase tracking-wider font-semibold">System Health</p>
                <p className="text-sm font-bold text-surface-text">All Services Active</p>
              </div>
            </div>
            <div className="space-y-2.5 mt-3">
              {[
                { label: "Users",    val: totalUsers[0].count, max: Math.max(totalUsers[0].count, 1), color: "bg-emerald-500" },
                { label: "Classes",  val: classes[0].count,    max: Math.max(classes[0].count, 1),    color: "bg-teal-500"   },
                { label: "Enrolled", val: totalEnrolled,       max: Math.max(students[0].count, 1),   color: "bg-blue-500"   },
              ].map(({ label, val, max, color }) => (
                <div key={label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-surface-muted">{label}</span>
                    <span className="text-surface-text font-medium">{val}</span>
                  </div>
                  <div className="h-1.5 bg-surface-muted/20 rounded-full overflow-hidden">
                    <div className={`h-full ${color} rounded-full transition-all duration-700`}
                         style={{ width: `${Math.min(100, Math.round((val / max) * 100))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
