"use client";

import { useMemo, useState } from "react";
import { Bell, ChevronDown, Menu, RefreshCw } from "lucide-react";
import ThemeToggle            from "./ThemeToggle";
import { useTeacherFilter }   from "@/context/TeacherFilterContext";
import TeacherSearchOverlay   from "./TeacherSearchOverlay";
import { useNotifications }   from "@/hooks/useNotifications";

interface TeacherHeaderProps {
  onMenuToggle: () => void;
}

export default function TeacherHeader({ onMenuToggle }: TeacherHeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);

  const { notifications, unreadCount, loading: notifLoading, markRead, refresh } =
    useNotifications();

  function handleNotifToggle() {
    setNotifOpen(v => !v);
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
    if (action.includes("announcement")) return "📢";
    if (action.includes("grade"))        return "📝";
    if (action.includes("assignment"))   return "📋";
    if (action.includes("material"))     return "📁";
    return "🔔";
  }

  // ── Shared filter context ──────────────────────────────────────────────────
  const { courses, selectedClassId, filterLabel, setSelectedClassId } =
    useTeacherFilter();

  // ── Unique sorted grade names derived directly from courses ───────────────
  // No local state — this is always in sync with what the server provided.
  const uniqueGrades = useMemo(
    () => Array.from(new Set(courses.map(c => c.name))).sort(),
    [courses]
  );

  // The "active" grade is whichever grade the currently-selected class belongs
  // to. Falls back to the first grade only for the dropdown display value —
  // selectedClassId in context remains the authoritative filter state.
  const activeGrade = useMemo(() => {
    if (selectedClassId !== "all") {
      const match = courses.find(c => String(c.id) === selectedClassId);
      if (match) return match.name;
    }
    return uniqueGrades[0] ?? "";
  }, [selectedClassId, courses, uniqueGrades]);

  // Sections available for the active grade
  const sectionsForGrade = useMemo(
    () => courses.filter(c => c.name === activeGrade).map(c => c.section).sort(),
    [courses, activeGrade]
  );

  // Active section — only set when a specific class is selected.
  // When selectedClassId === "all" we return "" so the section dropdown
  // shows a neutral placeholder and onChange fires on the first real pick.
  const activeSection = useMemo(() => {
    if (selectedClassId !== "all") {
      const match = courses.find(c => String(c.id) === selectedClassId);
      if (match && match.name === activeGrade) return match.section;
    }
    return ""; // no pre-selection when viewing all classes
  }, [selectedClassId, courses, activeGrade]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  function handleGradeChange(grade: string) {
    // Pick the first section's class for the chosen grade
    const firstCourse = courses.find(c => c.name === grade);
    if (firstCourse) setSelectedClassId(String(firstCourse.id));
  }

  function handleSectionChange(section: string) {
    const course = courses.find(c => c.name === activeGrade && c.section === section);
    if (course) setSelectedClassId(String(course.id));
  }

  // ── Shared dropdown styles are applied inline per-element (see JSX below) ──

  return (
    <header className="h-16 portal-header flex items-center gap-4 px-4 sm:px-6 shrink-0 z-30">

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

      {/* ── Filter toolbar: [ All ] [ Grade ▾ ] [ Section ▾ ] ─────────────── */}
      <div className="flex items-center gap-1.5 flex-shrink-0">

        {/* ── "All" button — always visible, active when no specific class ── */}
        <button
          onClick={() => setSelectedClassId("all")}
          aria-pressed={selectedClassId === "all"}
          className="inline-flex items-center text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all duration-150"
          style={
            selectedClassId === "all"
              ? {
                  backgroundColor: "rgba(16,185,129,0.12)",
                  borderColor:     "rgba(16,185,129,0.55)",
                  color:           "#059669",
                  boxShadow:       "0 0 0 1px rgba(16,185,129,0.25)",
                }
              : {
                  backgroundColor: "var(--hover-bg)",
                  borderColor:     "var(--card-border)",
                  color:           "var(--card-muted)",
                }
          }
        >
          All
        </button>

        {/* Separator */}
        <div className="w-px h-5 flex-shrink-0 bg-gray-200 dark:bg-white/10" />

        {/* ── Grade dropdown — highlighted when a specific class is active ── */}
        {courses.length > 0 && (
          <>
            <div className="relative">
              <select
                value={activeGrade}
                onChange={e => handleGradeChange(e.target.value)}
                aria-label="Select grade"
                className={
                  "appearance-none pl-3 pr-8 py-1.5 text-sm font-medium rounded-lg border cursor-pointer " +
                  "focus:outline-none transition-all duration-150 " +
                  (selectedClassId !== "all"
                    ? "ring-1 ring-emerald-500/40 focus:ring-2 focus:ring-emerald-500"
                    : "focus:ring-2 focus:ring-emerald-500")
                }
                style={
                  selectedClassId !== "all"
                    ? {
                        backgroundColor: "rgba(16,185,129,0.08)",
                        borderColor:     "rgba(16,185,129,0.45)",
                        color:           "var(--card-text)",
                      }
                    : {
                        backgroundColor: "var(--header-bg)",
                        borderColor:     "var(--card-border)",
                        color:           "var(--card-text)",
                      }
                }
              >
                {/* Neutral placeholder shown when viewing all classes */}
                {selectedClassId === "all" && (
                  <option value="" disabled>Grade</option>
                )}
                {uniqueGrades.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <ChevronDown
                className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none"
                style={{
                  color: selectedClassId !== "all" ? "#059669" : "var(--card-muted)",
                }}
              />
            </div>

            {/* ── Section dropdown ── */}
            {sectionsForGrade.length > 0 && (
              <div className="relative">
                <select
                  value={activeSection}
                  onChange={e => handleSectionChange(e.target.value)}
                  aria-label="Select section"
                  className={
                    "appearance-none pl-3 pr-8 py-1.5 text-sm font-medium rounded-lg border cursor-pointer " +
                    "focus:outline-none transition-all duration-150 " +
                    (selectedClassId !== "all"
                      ? "ring-1 ring-emerald-500/40 focus:ring-2 focus:ring-emerald-500"
                      : "focus:ring-2 focus:ring-emerald-500")
                  }
                  style={
                    selectedClassId !== "all"
                      ? {
                          backgroundColor: "rgba(16,185,129,0.08)",
                          borderColor:     "rgba(16,185,129,0.45)",
                          color:           "var(--card-text)",
                        }
                      : {
                          backgroundColor: "var(--header-bg)",
                          borderColor:     "var(--card-border)",
                          color:           "var(--card-text)",
                        }
                  }
                >
                  {/* Neutral placeholder shown when no section is actively selected */}
                  {selectedClassId === "all" && (
                    <option value="" disabled>Section</option>
                  )}
                  {sectionsForGrade.map(s => (
                    <option key={s} value={s}>Sec {s}</option>
                  ))}
                </select>
                <ChevronDown
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none"
                  style={{
                    color: selectedClassId !== "all" ? "#059669" : "var(--card-muted)",
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* ── SHOWING STATS FOR badge ────────────────────────────────────────── */}
      <div className="hidden md:flex items-center gap-1.5 flex-shrink-0">
        <span
          className="text-[11px] font-semibold uppercase tracking-widest"
          style={{ color: "var(--card-muted)" }}
        >
          Showing stats for:
        </span>
        <span
          className="text-xs font-bold px-2.5 py-1 rounded-full border transition-all duration-150"
          style={
            selectedClassId === "all"
              ? {
                  backgroundColor: "var(--hover-bg)",
                  borderColor:     "var(--card-border)",
                  color:           "var(--card-muted)",
                }
              : {
                  backgroundColor: "rgba(16,185,129,0.1)",
                  borderColor:     "rgba(16,185,129,0.35)",
                  color:           "#059669",
                }
          }
        >
          {filterLabel}
        </span>
      </div>

      {/* Divider */}
      <div className="hidden sm:block w-px h-6 bg-gray-200 dark:bg-white/10 flex-shrink-0" />

      {/* ── Search ────────────────────────────────────────────────────────── */}
      <TeacherSearchOverlay />

      <div className="flex-1" />

      {/* ── Right controls ────────────────────────────────────────────────── */}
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
                <div className="px-4 py-3 flex items-center justify-between flex-shrink-0"
                     style={{ borderBottom: "1px solid var(--card-border)" }}>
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
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path  className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      <span className="text-xs">Loading…</span>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 gap-2 text-center px-4"
                         style={{ color: "var(--card-muted)" }}>
                      <span className="text-3xl select-none">🔕</span>
                      <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>
                        No recent activity
                      </p>
                      <p className="text-xs">
                        System events will appear here once actions are taken.
                      </p>
                    </div>
                  ) : (
                    notifications.map((n, i) => (
                      <div
                        key={n.id}
                        className="flex items-start gap-3 px-4 py-3 cursor-default transition-colors"
                        style={i < notifications.length - 1 ? { borderBottom: "1px solid var(--card-border)" } : undefined}
                        onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                        onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
                      >
                        <span className="text-base mt-0.5 flex-shrink-0 select-none">{actionIcon(n.action)}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium leading-snug truncate" style={{ color: "var(--card-text)" }}>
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
                  <div className="px-4 py-2.5 text-center flex-shrink-0"
                       style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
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
