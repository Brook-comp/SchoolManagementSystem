import { getAuthUser } from "@/lib/auth";
import { query }       from "@/lib/db";
import Link            from "next/link";

export const dynamic = "force-dynamic";

import {
  BarChart2, FileText, FolderOpen, Megaphone,
  Trophy, TrendingUp, BookOpen, ArrowUpRight,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GradeRow {
  total: number; average: number; rank: number;
  subject_name: string; semester: string;
}
interface ProfileRow {
  class_name: string | null; class_section: string | null;
  first_name: string; last_name: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function gradeLetter(avg: number) {
  if (avg >= 90) return "A+";
  if (avg >= 80) return "A";
  if (avg >= 70) return "B";
  if (avg >= 60) return "C";
  if (avg >= 50) return "D";
  return "F";
}
function gradeBadge(avg: number) {
  if (avg >= 80) return "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-400";
  if (avg >= 60) return "bg-amber-100   dark:bg-amber-500/20  text-amber-800   dark:text-amber-400";
  return              "bg-red-100    dark:bg-red-500/20    text-red-800     dark:text-red-400";
}
function calcAvg(arr: GradeRow[]) {
  return arr.length
    ? (arr.reduce((s, g) => s + Number(g.average), 0) / arr.length).toFixed(1)
    : null;
}

// ─── Progress bar ─────────────────────────────────────────────────────────────

function ProgressBar({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-sm">
        <span className="font-medium text-gray-700 dark:text-gray-300">{label}</span>
        <span className="text-gray-500 dark:text-gray-400 text-xs">{pct.toFixed(1)}%</span>
      </div>
      <div className="h-2 bg-gray-100 dark:bg-white/10 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all duration-700`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function StudentDashboard() {
  const user = getAuthUser();
  if (!user) return null;

  const [grades, announcementCountRows, materialsCountRows, profileRows] =
    await (async () => {
      try {
        return await Promise.all([
          query<GradeRow[]>(`
            SELECT g.total, g.average, g.rank, s.subject_name, g.semester
            FROM grades g JOIN subjects s ON g.subject_id = s.id
            WHERE g.student_id = ? AND g.total > 0 ORDER BY g.semester, s.subject_name
          `, [user.id]),
          query<{ count: number }[]>(
            "SELECT COUNT(*) as count FROM announcements WHERE target_role IN ('all','student')"
          ),
          query<{ count: number }[]>(`
            SELECT COUNT(*) as count
            FROM materials m
            JOIN student_profiles sp ON sp.user_id = ?
            WHERE COALESCE(m.target_audience, 'all') = 'all'
               OR (
                 COALESCE(m.target_audience, 'all') = 'students'
                 AND (
                   (m.target_grade IS NULL AND m.target_class_id IS NULL)
                   OR (m.target_class_id = sp.class_id)
                 )
               )
          `, [user.id]),
          query<ProfileRow[]>(`
            SELECT sp.first_name, sp.last_name, c.name AS class_name, c.section AS class_section
            FROM student_profiles sp LEFT JOIN classes c ON sp.class_id = c.id
            WHERE sp.user_id = ?
          `, [user.id]),
        ]);
      } catch (err) {
        console.error("[student/page] DB error — rendering with empty data:", (err as Error).message);
        return [[], [{ count: 0 }], [{ count: 0 }], []];
      }
    })();

  const profile       = profileRows[0] ?? null;
  const sem1Grades    = grades.filter(g => g.semester === "1");
  const sem2Grades    = grades.filter(g => g.semester === "2");
  const overallAvg    = calcAvg(grades);
  const sem1Avg       = calcAvg(sem1Grades);
  const sem2Avg       = calcAvg(sem2Grades);
  const announcementCount = announcementCountRows[0]?.count ?? 0;
  const materialsCount    = materialsCountRows[0]?.count   ?? 0;
  const bestSubject   = grades.length
    ? grades.reduce((b, g) => Number(g.average) > Number(b.average) ? g : b)
    : null;

  const now  = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const displayName = profile?.first_name ?? user.name;

  return (
    <div className="space-y-7">

      {/* ── Welcome banner ───────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f1729] via-[#1a2d4f] to-[#0f2044] text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -top-10 -right-10 w-56 h-56 rounded-full bg-blue-500/10 blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3   w-48 h-48 rounded-full bg-indigo-400/10 blur-2xl pointer-events-none" />

        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-blue-400 text-xs font-semibold uppercase tracking-widest mb-1">
              {greeting} 👋
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Welcome back, {displayName}!
            </h1>
            {profile?.class_name && (
              <p className="text-white/60 text-sm mt-1">
                {profile.class_name} — Section {profile.class_section}
              </p>
            )}
            <p className="text-white/60 text-sm mt-2 max-w-md">
              You have <strong className="text-white">{grades.length}</strong> grade
              {grades.length !== 1 ? "s" : ""} on record
              {overallAvg ? <> · overall average <strong className="text-blue-400">{overallAvg}%</strong></> : ""}.
            </p>
            <div className="flex flex-wrap gap-3 mt-5">
              <Link
                href="/student/grades"
                className="inline-flex items-center gap-2 bg-blue-500 hover:bg-blue-400 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors shadow-sm"
              >
                <BarChart2 className="w-4 h-4" /> View Grades
              </Link>
              <Link
                href="/student/report"
                className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors border border-white/15"
              >
                <FileText className="w-4 h-4" /> Report Card
              </Link>
            </div>
          </div>

          {/* Overall avg ring */}
          {overallAvg && (
            <div className="hidden sm:flex flex-col items-center justify-center w-28 h-28 rounded-full border-4 border-blue-500/40 bg-blue-500/10 flex-shrink-0">
              <p className="text-3xl font-bold text-blue-400">{overallAvg}</p>
              <p className="text-[10px] text-white/50 mt-0.5 text-center leading-tight">Overall<br/>Average</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Stat cards ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Grades on Record", value: grades.length,      icon: BarChart2,  iconBg: "bg-blue-50   dark:bg-blue-500/10",   iconColor: "text-blue-600   dark:text-blue-400",   border: "border-blue-100   dark:border-blue-500/20"   },
          { label: "Overall Average",  value: overallAvg ?? "—",  icon: TrendingUp, iconBg: "bg-emerald-50 dark:bg-emerald-500/10",iconColor: "text-emerald-600 dark:text-emerald-400",border: "border-emerald-100 dark:border-emerald-500/20"},
          { label: "Announcements",    value: announcementCount,  icon: Megaphone,  iconBg: "bg-amber-50  dark:bg-amber-500/10",  iconColor: "text-amber-600  dark:text-amber-400",  border: "border-amber-100  dark:border-amber-500/20"  },
          { label: "Study Materials",  value: materialsCount,     icon: FolderOpen, iconBg: "bg-purple-50 dark:bg-purple-500/10", iconColor: "text-purple-600 dark:text-purple-400", border: "border-purple-100 dark:border-purple-500/20" },
        ].map(({ label, value, icon: Icon, iconBg, iconColor, border }) => (
          <div key={label} className={`bg-white dark:bg-[#161b27] rounded-2xl border ${border} shadow-sm p-5 flex items-center gap-4 hover:shadow-md transition-shadow`}>
            <div className={`w-11 h-11 rounded-xl ${iconBg} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-5 h-5 ${iconColor}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Main grid ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* Semester performance */}
        <div className="xl:col-span-2 space-y-5">

          <div className="bg-white dark:bg-[#161b27] rounded-2xl border border-gray-200 dark:border-white/10 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-semibold text-gray-900 dark:text-white">Semester Performance</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Grade averages by semester</p>
              </div>
              <Link href="/student/grades" className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 font-medium hover:underline">
                Full report <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {grades.length === 0 ? (
              <div className="text-center py-12 text-gray-400 dark:text-gray-500">
                <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm font-medium">No grades recorded yet</p>
                <p className="text-xs mt-1">Your teacher hasn&apos;t entered marks yet</p>
              </div>
            ) : (
              <div className="space-y-4">
                {[
                  { label: "Semester 1", avg: sem1Avg, count: sem1Grades.length, color: "bg-blue-500" },
                  { label: "Semester 2", avg: sem2Avg, count: sem2Grades.length, color: "bg-indigo-500" },
                ].map(sem => (
                  <div key={sem.label} className="bg-gray-50 dark:bg-white/5 rounded-xl border border-gray-100 dark:border-white/10 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <p className="font-semibold text-sm text-gray-900 dark:text-white">{sem.label}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{sem.count} subject{sem.count !== 1 ? "s" : ""}</p>
                      </div>
                      {sem.avg ? (
                        <div className="text-right">
                          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{sem.avg}%</p>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${gradeBadge(Number(sem.avg))}`}>
                            {gradeLetter(Number(sem.avg))}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400 italic">No grades yet</span>
                      )}
                    </div>
                    {sem.avg && (
                      <ProgressBar label="" pct={Number(sem.avg)} color={sem.color} />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Subject grades table */}
          {grades.length > 0 && (
            <div className="bg-white dark:bg-[#161b27] rounded-2xl border border-gray-200 dark:border-white/10 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-white/10">
                <h2 className="font-semibold text-gray-900 dark:text-white">All Subjects</h2>
                <Link href="/student/grades" className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 font-medium hover:underline">
                  Details <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
                    <tr>
                      {["Subject", "Sem", "Total", "Average", "Grade", "Rank"].map(h => (
                        <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 dark:divide-white/5">
                    {grades.map((g, i) => (
                      <tr key={i} className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors">
                        <td className="px-5 py-3 font-medium text-gray-900 dark:text-white">{g.subject_name}</td>
                        <td className="px-5 py-3 text-gray-500 dark:text-gray-400">{g.semester}</td>
                        <td className="px-5 py-3 text-gray-600 dark:text-gray-300">{Number(g.total).toFixed(1)}</td>
                        <td className="px-5 py-3 font-semibold text-gray-900 dark:text-white">{Number(g.average).toFixed(1)}%</td>
                        <td className="px-5 py-3">
                          <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${gradeBadge(Number(g.average))}`}>
                            {gradeLetter(Number(g.average))}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-gray-500 dark:text-gray-400">#{g.rank || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">

          {/* Best subject */}
          {bestSubject && (
            <div className="bg-gradient-to-br from-[#0f1729] to-[#1a2d4f] rounded-2xl p-5 text-white">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
                  <Trophy className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <p className="text-xs text-white/50 uppercase tracking-wider font-semibold">Best Subject</p>
                  <p className="text-sm font-bold text-white">{bestSubject.subject_name}</p>
                </div>
              </div>
              <div className="flex items-end gap-3">
                <p className="text-4xl font-bold text-blue-400">{Number(bestSubject.average).toFixed(1)}%</p>
                <div className="mb-1">
                  <span className="text-xs font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">
                    {gradeLetter(Number(bestSubject.average))}
                  </span>
                </div>
              </div>
              <div className="mt-3 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${Math.min(100, Number(bestSubject.average))}%` }} />
              </div>
              <p className="text-xs text-white/40 mt-2">Rank #{bestSubject.rank || "—"} in class</p>
            </div>
          )}

          {/* Quick actions */}
          <div className="bg-white dark:bg-[#161b27] rounded-2xl border border-gray-200 dark:border-white/10 shadow-sm p-5">
            <h2 className="font-semibold text-gray-900 dark:text-white text-sm mb-3">Quick Access</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { href: "/student/grades",        icon: BarChart2,  label: "My Grades",   bg: "bg-blue-50   dark:bg-blue-500/10",   text: "text-blue-700   dark:text-blue-400",   iconC: "text-blue-600   dark:text-blue-400"   },
                { href: "/student/report",         icon: FileText,   label: "Report",      bg: "bg-purple-50 dark:bg-purple-500/10", text: "text-purple-700 dark:text-purple-400", iconC: "text-purple-600 dark:text-purple-400" },
                { href: "/student/materials",      icon: FolderOpen, label: "Materials",   bg: "bg-emerald-50 dark:bg-emerald-500/10",text: "text-emerald-700 dark:text-emerald-400",iconC: "text-emerald-600 dark:text-emerald-400"},
                { href: "/student/announcements",  icon: Megaphone,  label: "Notices",     bg: "bg-amber-50  dark:bg-amber-500/10",  text: "text-amber-700  dark:text-amber-400",  iconC: "text-amber-600  dark:text-amber-400"  },
              ].map(({ href, icon: Icon, label, bg, text, iconC }) => (
                <Link
                  key={href}
                  href={href}
                  className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-gray-100 dark:border-white/10 hover:shadow-sm transition-all hover:-translate-y-0.5 ${bg}`}
                >
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-white/10 flex items-center justify-center shadow-sm">
                    <Icon className={`w-4 h-4 ${iconC}`} />
                  </div>
                  <span className={`text-xs font-semibold ${text}`}>{label}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Semester comparison */}
          {(sem1Avg || sem2Avg) && (
            <div className="bg-white dark:bg-[#161b27] rounded-2xl border border-gray-200 dark:border-white/10 shadow-sm p-5">
              <h2 className="font-semibold text-gray-900 dark:text-white text-sm mb-4">Semester Comparison</h2>
              <div className="space-y-4">
                {sem1Avg && <ProgressBar label="Semester 1" pct={Number(sem1Avg)} color="bg-blue-500" />}
                {sem2Avg && <ProgressBar label="Semester 2" pct={Number(sem2Avg)} color="bg-indigo-500" />}
                {overallAvg && <ProgressBar label="Overall" pct={Number(overallAvg)} color="bg-emerald-500" />}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
