"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Users, BookOpen, ClipboardList, TrendingUp,
  BookMarked, FolderOpen, ChevronRight, ArrowUpRight,
  Loader2,
} from "lucide-react";
import { useTeacherFilter } from "@/context/TeacherFilterContext";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AssignmentRow {
  class_id:     number;
  subject_id:   number;
  class_name:   string;
  section:      string;
  subject_name: string;
  student_count: number;
}
interface GradeRow {
  student_name: string;
  subject_name: string;
  average:      number;
  class_name:   string;
}
interface Stats {
  classAvg:      number;
  testAvg:       number;
  examAvg:       number;
  totalStudents: number;
  pendingGrades: number;
  distMap:       Record<string, number>;
  atRiskCount:   number;
  recentGrades:  GradeRow[];
}
interface Props {
  userName:        string;
  assignmentCount: number;
  materialsCount:  number;
  assignments:     AssignmentRow[];
  initialStats:    Stats;
  greeting:        string;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function GradeDistBar({ label, count, total, color, range }: {
  label: string; count: number; total: number; color: string; range: string;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex flex-col items-center flex-1 gap-1" title={`${label}: ${range} — ${count} student${count !== 1 ? "s" : ""} (${pct}%)`}>
      {/* Count above bar */}
      <span className="text-[11px] font-bold min-h-[16px]" style={{ color: "var(--card-text)" }}>
        {count > 0 ? count : ""}
      </span>
      {/* Bar track */}
      <div
        className="w-full rounded-t-md overflow-hidden relative"
        style={{ height: 80, backgroundColor: "var(--hover-bg)" }}
      >
        <div
          className={`w-full ${color} rounded-t-md transition-all duration-700`}
          style={{ height: `${pct}%`, marginTop: `${100 - pct}%` }}
        />
      </div>
      {/* Grade letter */}
      <span className="text-xs font-bold" style={{ color: "var(--card-muted)" }}>{label}</span>
      {/* Percentage below */}
      <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>{pct}%</span>
      {/* Score range */}
      <span className="text-[9px] opacity-60 whitespace-nowrap" style={{ color: "var(--card-muted)" }}>{range}</span>
    </div>
  );
}

function ProgressBar({ label, value, max, color, sublabel }: {
  label: string; value: number; max: number; color: string; sublabel: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium" style={{ color: "var(--card-text)" }}>{label}</span>
        <span className="text-xs" style={{ color: "var(--card-muted)" }}>{sublabel}</span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--hover-bg-strong)" }}>
        <div
          className={`h-full ${color} rounded-full transition-all duration-700`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[11px]" style={{ color: "var(--card-muted)" }}>{pct}% complete</p>
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function TeacherDashboardClient({
  userName, assignmentCount, materialsCount,
  assignments, initialStats, greeting,
}: Props) {

  // ── Shared filter from header ────────────────────────────────────────────
  // selectedClassId and filterLabel are driven by the header's Grade/Section
  // dropdowns via TeacherFilterContext — no local filter state needed here.
  const { selectedClassId, filterLabel } = useTeacherFilter();

  // ── Stats state ─────────────────────────────────────────────────────────
  const [stats,        setStats]        = useState<Stats>(initialStats);
  const [loading,      setLoading]      = useState(false);
  const [lastUpdate,   setLastUpdate]   = useState(Date.now());
  const [error,        setError]        = useState<string | null>(null);

  const fetchStats = useCallback(async (classId: string, forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res  = await fetch(`/api/teacher/dashboard-stats?class_id=${classId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: Failed to fetch stats`);
      const data = await res.json() as Stats;
      setStats(data);
      if (forceRefresh) setLastUpdate(Date.now());
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load dashboard statistics";
      setError(message);
      console.error("[TeacherDashboard] Stats fetch error:", message);
      // Keep previous stats on error — don't clear the UI
    }
    setLoading(false);
  }, []);

  // Re-fetch on every filter change.
  // The very first effect run is skipped for "all" because initialStats from
  // SSR already carries that data — avoids a redundant network round-trip on
  // page load without blocking any subsequent changes.
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current && selectedClassId === "all") {
      isFirstRender.current = false;
      return; // SSR data is already correct for the aggregate view
    }
    isFirstRender.current = false;
    fetchStats(selectedClassId);
  }, [selectedClassId, fetchStats]);

  // ── Real-time invalidation polling ──────────────────────────────────────
  // Poll every 30 seconds to check if another session has modified grades
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/teacher/dashboard-invalidate?last_check=${lastUpdate}`);
        if (res.ok) {
          const data = await res.json();
          if (data.should_refresh) {
            console.log("[TeacherDashboard] Auto-refreshing due to external grade changes");
            await fetchStats(selectedClassId, true);
          }
        }
      } catch {
        // Silent fail — polling is best-effort
      }
    }, 30_000); // 30 second intervals

    return () => clearInterval(interval);
  }, [selectedClassId, lastUpdate, fetchStats]);

  // ── Derived values ───────────────────────────────────────────────────────
  const visibleAssignments = selectedClassId === "all"
    ? assignments
    : assignments.filter(a => String(a.class_id) === selectedClassId);

  // Unique classes (for the schedule preview) — always the full list
  const uniqueClasses = Array.from(
    new Map(assignments.map(a => [String(a.class_id), a])).values()
  );

  const {
    classAvg, testAvg, examAvg,
    totalStudents, pendingGrades, distMap, atRiskCount, recentGrades,
  } = stats;

  const distTotal = Object.values(distMap).reduce((a, b) => a + b, 0);

  const gradeBadge = (avg: number) =>
    avg >= 80 ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300" :
    avg >= 70 ? "bg-blue-100   dark:bg-blue-500/20   text-blue-800   dark:text-blue-300"       :
    avg >= 60 ? "bg-amber-100  dark:bg-amber-500/20  text-amber-800  dark:text-amber-300"      :
    avg >= 50 ? "bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300"     :
                "bg-red-100    dark:bg-red-500/20    text-red-800    dark:text-red-300";

  const gradeLabel = (avg: number) =>
    avg >= 80 ? "A" : avg >= 70 ? "B" : avg >= 60 ? "C" : avg >= 50 ? "D" : "F";

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="space-y-7">

      {/* ── Welcome Banner ──────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f1729] via-[#1a2d4f] to-[#0f2b3d] text-white p-6 sm:p-8 shadow-lg">
        <div className="absolute -top-12 -right-12 w-56 h-56 rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-48 h-48 rounded-full bg-teal-400/10 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-emerald-400 text-xs font-semibold uppercase tracking-widest mb-1">
              {greeting}, Instructor 👋
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Welcome back, {userName}!</h1>
            <p className="text-white/60 text-sm mt-2 max-w-md">
              You have{" "}
              <strong className="text-white">{assignmentCount}</strong>{" "}
              class{assignmentCount !== 1 ? "es" : ""} assigned.
              {pendingGrades > 0 && (
                <>
                  {" "}<strong className="text-amber-400">{pendingGrades}</strong>{" "}
                  subject{pendingGrades !== 1 ? "s" : ""} need grading.
                </>
              )}
            </p>
            <div className="flex flex-wrap gap-3 mt-5">
              <Link
                href="/teacher/marks"
                className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors"
              >
                <BookMarked className="w-4 h-4" />Enter Grades
              </Link>
            </div>
          </div>
          {classAvg > 0 && (
            <div className="flex-shrink-0 hidden sm:flex flex-col items-center justify-center w-28 h-28 rounded-full border-4 border-emerald-500/40 bg-emerald-500/10">
              <p className="text-3xl font-bold text-emerald-400">{classAvg}%</p>
              <p className="text-[10px] text-white/50 mt-0.5 text-center leading-tight">Class<br/>Average</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Active filter indicator (body) ──────────────────────────────── */}
      {/* Slim status bar — shows what the header filter is set to, plus a
          loading spinner. No duplicate dropdown here. */}
      <div className="flex items-center gap-2 min-h-[28px]">
        {loading && <Loader2 className="w-4 h-4 animate-spin text-emerald-500 flex-shrink-0" />}
        {!loading && (
          <span
            className="text-xs font-semibold px-3 py-1 rounded-full border transition-colors"
            style={{
              backgroundColor: selectedClassId === "all"
                ? "var(--hover-bg)"
                : "rgba(16,185,129,0.1)",
              borderColor: selectedClassId === "all"
                ? "var(--card-border)"
                : "rgba(16,185,129,0.35)",
              color: selectedClassId === "all"
                ? "var(--card-muted)"
                : "#059669",
            }}
          >
            {selectedClassId === "all" ? "All Classes — aggregate view" : filterLabel}
          </span>
        )}
      </div>

      {/* ── Stat cards ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Students",   value: totalStudents,   icon: Users,         iconBg: "dk-blue",    iconColor: "text-blue-600   dark:text-blue-400"    },
          { label: "Active Courses",   value: assignmentCount, icon: BookOpen,      iconBg: "dk-emerald", iconColor: "text-emerald-600 dark:text-emerald-400" },
          { label: "Pending Grading",  value: pendingGrades,   icon: ClipboardList, iconBg: "dk-amber",   iconColor: "text-amber-600  dark:text-amber-400"   },
          { label: "Materials Shared", value: materialsCount,  icon: FolderOpen,    iconBg: "dk-purple",  iconColor: "text-purple-600 dark:text-purple-400"  },
        ].map(({ label, value, icon: Icon, iconBg, iconColor }) => (
          <div
            key={label}
            className={`dk-card p-5 flex items-center gap-4 hover:shadow-md transition-shadow ${loading ? "opacity-60" : ""}`}
          >
            <div className={`w-11 h-11 rounded-xl ${iconBg} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-5 h-5 ${iconColor}`} />
            </div>
            <div>
              <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{value}</p>
              <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Analytics row ───────────────────────────────────────────────── */}
      <div className={`grid grid-cols-1 lg:grid-cols-3 gap-5 transition-opacity ${loading ? "opacity-60 pointer-events-none" : ""}`}>

        {/* Grade Distribution */}
        <div className="lg:col-span-2 dk-card p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-semibold" style={{ color: "var(--card-text)" }}>Grade Distribution</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                {distTotal > 0 ? `${distTotal} grades · ${filterLabel}` : "No grades entered yet"}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs" style={{ color: "var(--card-muted)" }}>
              <TrendingUp className="w-4 h-4" />
              <span>{filterLabel}</span>
            </div>
          </div>

          {distTotal === 0 ? (
            <div className="flex items-center justify-center h-32" style={{ color: "var(--card-muted)" }}>
              <div className="text-center">
                <svg className="w-10 h-10 mx-auto mb-2 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 13h4v7H3zM10 9h4v11h-4zM17 5h4v15h-4z" />
                </svg>
                <p className="text-sm">No grade data yet</p>
              </div>
            </div>
          ) : (
            <div className="flex items-end gap-3 h-32 px-2">
              {[
                { label: "A", color: "bg-emerald-500", range: "80–100%" },
                { label: "B", color: "bg-blue-500",    range: "70–79%"  },
                { label: "C", color: "bg-amber-400",   range: "60–69%"  },
                { label: "D", color: "bg-orange-400",  range: "50–59%"  },
                { label: "F", color: "bg-red-500",     range: "<50%"    },
              ].map(({ label, color, range }) => (
                <GradeDistBar
                  key={label}
                  label={label}
                  count={distMap[label] ?? 0}
                  total={distTotal}
                  color={color}
                  range={range}
                />
              ))}
            </div>
          )}

          {distTotal > 0 && (
            <div className="flex flex-wrap gap-3 mt-5 pt-4" style={{ borderTop: "1px solid var(--card-border)" }}>
              {[
                { label: "A (80–100%)", color: "bg-emerald-500", count: distMap["A"] ?? 0 },
                { label: "B (70–79%)",  color: "bg-blue-500",    count: distMap["B"] ?? 0 },
                { label: "C (60–69%)",  color: "bg-amber-400",   count: distMap["C"] ?? 0 },
                { label: "D (50–59%)",  color: "bg-orange-400",  count: distMap["D"] ?? 0 },
                { label: "F (<50%)",    color: "bg-red-500",     count: distMap["F"] ?? 0 },
              ].map(({ label, color, count }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <div className={`w-2.5 h-2.5 rounded-sm ${color}`} />
                  <span className="text-xs" style={{ color: "var(--card-muted)" }}>{label}</span>
                  <span className="text-xs font-semibold" style={{ color: "var(--card-text)" }}>({count})</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Assessment Breakdown + Class Average */}
        <div className="space-y-5">
          <div className="dk-card p-6">
            <h2 className="font-semibold mb-4" style={{ color: "var(--card-text)" }}>Assessment Breakdown</h2>
            {distTotal === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center gap-2"
                style={{ color: "var(--card-muted)" }}>
                <svg className="w-8 h-8 mx-auto mb-1 opacity-30" fill="none" viewBox="0 0 24 24"
                  stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round"
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>No grades entered yet</p>
                <p className="text-xs opacity-70">Assessment averages will appear here once marks are saved.</p>
              </div>
            ) : (
              <div className="space-y-5">
                <ProgressBar label="Test / Quiz" value={testAvg}  max={50}  color="bg-blue-500"    sublabel={`Avg ${testAvg} / 50`}  />
                <ProgressBar label="Final Exam"  value={examAvg}  max={50}  color="bg-emerald-500" sublabel={`Avg ${examAvg} / 50`}  />
                <ProgressBar label="Overall"     value={classAvg} max={100} color="bg-indigo-500"  sublabel={`${classAvg}%`}          />
              </div>
            )}
          </div>

          <div className="bg-gradient-to-br from-[#0f1729] to-[#1a2d4f] rounded-2xl p-5 text-white">
            <p className="text-xs text-white/50 uppercase tracking-widest font-semibold mb-3">
              Class Average ·{" "}
              <span className="normal-case text-white/40">{filterLabel}</span>
            </p>
            <div className="flex items-end gap-3">
              <p className="text-5xl font-bold text-emerald-400">
                {classAvg > 0 ? classAvg : "—"}
              </p>
              {classAvg > 0 && <p className="text-white/60 text-lg mb-1">%</p>}
            </div>
            <div className="mt-3 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-700"
                style={{ width: `${classAvg}%` }}
              />
            </div>
            <p className="text-[11px] text-white/40 mt-2">
              {classAvg >= 80 ? "🏆 Excellent performance"
               : classAvg >= 70 ? "📈 Good standing"
               : classAvg >= 60 ? "🎯 Average standing"
               : classAvg >= 50 ? "⚠️ Needs attention"
               : classAvg > 0   ? "🚨 Below passing"
               : distTotal === 0 ? "No grades entered yet"
               : "No grades entered yet"}
            </p>
          </div>
        </div>
      </div>

      {/* ── My Classes + Recent Grades + Quick Actions ──────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">

        {/* My Classes */}
        <div className="xl:col-span-2 dk-card overflow-hidden p-0">
          <div
            className="flex items-center justify-between px-6 py-4"
            style={{ borderBottom: "1px solid var(--card-border)" }}
          >
            <div>
              <h2 className="font-semibold" style={{ color: "var(--card-text)" }}>My Classes</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                {selectedClassId === "all" ? "All assigned subjects" : filterLabel} · Semester II
              </p>
            </div>
            <Link
              href="/teacher/marks"
              className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline"
            >
              Gradebook <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {visibleAssignments.length === 0 ? (
            <div className="text-center py-16" style={{ color: "var(--card-muted)" }}>
              <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">No classes assigned yet</p>
            </div>
          ) : (
            <div className="dk-divide">
              {visibleAssignments.map((a, i) => (
                <div key={i} className="dk-hover flex items-center justify-between px-6 py-4 group">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-sm flex-shrink-0">
                      <span className="text-white text-xs font-bold">{a.section}</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>{a.subject_name}</span>
                        <span
                          className="text-[11px] font-medium px-2 py-0.5 rounded-full dk-inner"
                          style={{ color: "var(--card-muted)" }}
                        >
                          {a.class_name} – {a.section}
                        </span>
                      </div>
                      <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                        {a.student_count} student{a.student_count !== 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/teacher/marks?class_id=${a.class_id}&subject_id=${a.subject_id}`}
                    className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors opacity-0 group-hover:opacity-100"
                  >
                    Grade <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">

          {/* Recent Grades */}
          <div className="dk-card overflow-hidden p-0">
            <div
              className="flex items-center justify-between px-5 py-4"
              style={{ borderBottom: "1px solid var(--card-border)" }}
            >
              <h2 className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>Recent Grades</h2>
              <Link href="/teacher/marks" className="text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline">
                All →
              </Link>
            </div>
            {recentGrades.length === 0 ? (
              <div className="text-center py-8" style={{ color: "var(--card-muted)" }}>
                <p className="text-xs">No grades yet</p>
              </div>
            ) : (
              <div className="dk-divide">
                {recentGrades.map((g, i) => (
                  <div key={i} className="dk-hover flex items-center justify-between px-5 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: "var(--card-text)" }}>
                        {g.student_name}
                      </p>
                      <p className="text-xs truncate" style={{ color: "var(--card-muted)" }}>
                        {g.subject_name} · {g.class_name}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${gradeBadge(Number(g.average))}`}>
                        {Number(g.average).toFixed(1)}%
                      </span>
                      <span className="text-xs w-4" style={{ color: "var(--card-muted)" }}>
                        {gradeLabel(Number(g.average))}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Schedule preview */}
          {uniqueClasses.length > 0 && (
            <div className="dk-card overflow-hidden p-0">
              <div
                className="flex items-center justify-between px-5 py-3.5"
                style={{ borderBottom: "1px solid var(--card-border)" }}
              >
                <h2 className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>Schedule</h2>
                <Link href="/teacher/schedule" className="text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline">
                  View all
                </Link>
              </div>
              <div className="dk-divide">
                {uniqueClasses.slice(0, 4).map((a, i) => (
                  <div key={i} className="dk-hover flex items-center gap-3 px-5 py-3">
                    <div className="w-7 h-7 rounded-lg dk-emerald flex items-center justify-center flex-shrink-0">
                      <span className="text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">{a.section}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate" style={{ color: "var(--card-text)" }}>
                        {a.class_name} – {a.section}
                      </p>
                      <p className="text-[10px]" style={{ color: "var(--card-muted)" }}>{a.student_count} students</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
