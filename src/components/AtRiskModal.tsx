"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import {
  X, AlertTriangle, Loader2, BookMarked, ChevronRight, 
  Users, TrendingDown, Target, Clock,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AtRiskStudent {
  student_id:    number;
  student_name:  string;
  roll_number:   number | null;
  class_id:      number;
  class_name:    string;
  section:       string;
  subject_id:    number;
  subject_name:  string;
  semester:      string;
  average:       number;
  total:         number;
  test_mark:     number;
  exam_mark:     number;
  rank:          number;
  severity:      "critical" | "high" | "moderate";
}

interface Props {
  /** "all" or a specific numeric class_id string */
  classId:     string;
  filterLabel: string;
  onClose:     () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function severityBg(severity: AtRiskStudent["severity"]) {
  switch (severity) {
    case "critical": return "bg-red-100    dark:bg-red-500/20    text-red-800    dark:text-red-300";
    case "high":     return "bg-orange-100 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300";
    case "moderate": return "bg-amber-100  dark:bg-amber-500/20  text-amber-800  dark:text-amber-300";
  }
}

function severityLabel(severity: AtRiskStudent["severity"]) {
  switch (severity) {
    case "critical": return "Critical";
    case "high":     return "High Risk";
    case "moderate": return "At Risk";
  }
}

function severityIcon(severity: AtRiskStudent["severity"]) {
  switch (severity) {
    case "critical": return "🚨";
    case "high":     return "⚠️";
    case "moderate": return "📉";
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AtRiskModal({ classId, filterLabel, onClose }: Props) {
  const [students, setStudents] = useState<AtRiskStudent[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  // ── Load at-risk students ──────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/teacher/at-risk?class_id=${classId}`);
      if (!res.ok) throw new Error(`Failed to load at-risk students (${res.status})`);
      const data = await res.json();
      setStudents(Array.isArray(data) ? data : []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(msg);
      console.error("[AtRiskModal] Load error:", msg);
    }
    setLoading(false);
  }, [classId]);

  useEffect(() => { load(); }, [load]);

  // ── Keyboard & click-outside handlers ──────────────────────────────────────
  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    function handleClick(e: MouseEvent) {
      if (e.target === backdropRef.current) onClose();
    }
    document.addEventListener("keydown", handleEsc);
    document.addEventListener("click", handleClick);
    return () => {
      document.removeEventListener("keydown", handleEsc);
      document.removeEventListener("click", handleClick);
    };
  }, [onClose]);

  // ── Analytics ───────────────────────────────────────────────────────────────
  const totalCount = students.length;
  const bySeverity = {
    critical: students.filter(s => s.severity === "critical").length,
    high:     students.filter(s => s.severity === "high").length,
    moderate: students.filter(s => s.severity === "moderate").length,
  };

  // Group by student (since one student can be at-risk in multiple subjects)
  const studentGroups = students.reduce((acc, curr) => {
    const key = curr.student_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push(curr);
    return acc;
  }, {} as Record<number, AtRiskStudent[]>);

  const uniqueStudents = Object.keys(studentGroups).length;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl shadow-2xl border"
        style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)" }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-5 sticky top-0 z-10"
          style={{ backgroundColor: "var(--card-bg)", borderBottom: "1px solid var(--card-border)" }}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-500/15 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>
                At-Risk Students ({totalCount})
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                Students scoring below 50% · {filterLabel}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
            style={{ 
              backgroundColor: "var(--hover-bg)", 
              color: "var(--card-muted)"
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Loading state */}
        {loading && (
          <div className="flex items-center justify-center py-12 gap-3" style={{ color: "var(--card-muted)" }}>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading at-risk student data...</span>
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="p-6 text-center">
            <AlertTriangle className="w-8 h-8 mx-auto mb-3 text-red-500" />
            <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>Failed to load data</p>
            <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>{error}</p>
            <button
              onClick={load}
              className="inline-flex items-center gap-2 mt-3 text-xs px-3 py-1.5 rounded-lg transition-colors"
              style={{
                backgroundColor: "var(--hover-bg)",
                border: "1px solid var(--card-border)",
                color: "var(--card-text)",
              }}
            >
              Try Again
            </button>
          </div>
        )}

        {/* Content */}
        {!loading && !error && (
          <>
            {totalCount === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-6 text-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center">
                  <Target className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    All students are performing well! ✨
                  </p>
                  <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
                    No students scoring below 50% in {filterLabel.toLowerCase()}
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-y-auto" style={{ maxHeight: "calc(90vh - 120px)" }}>
                
                {/* Summary stats */}
                <div className="px-6 py-4" style={{ backgroundColor: "var(--hover-bg-light)", borderBottom: "1px solid var(--card-border)" }}>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="text-center">
                      <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{uniqueStudents}</p>
                      <p className="text-xs" style={{ color: "var(--card-muted)" }}>Unique Students</p>
                    </div>
                    <div className="text-center">
                      <p className="text-2xl font-bold text-red-600 dark:text-red-400">{bySeverity.critical}</p>
                      <p className="text-xs" style={{ color: "var(--card-muted)" }}>Critical (&lt;25%)</p>
                    </div>
                    <div className="text-center">
                      <p className="text-2xl font-bold text-orange-600 dark:text-orange-400">{bySeverity.high}</p>
                      <p className="text-xs" style={{ color: "var(--card-muted)" }}>High Risk (25-39%)</p>
                    </div>
                    <div className="text-center">
                      <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{bySeverity.moderate}</p>
                      <p className="text-xs" style={{ color: "var(--card-muted)" }}>At Risk (40-49%)</p>
                    </div>
                  </div>
                </div>

                {/* Student list grouped by individual */}
                <div className="p-6 space-y-4">
                  {Object.entries(studentGroups).map(([studentId, studentData]) => {
                    const student = studentData[0]; // First entry for student info
                    const subjects = studentData;
                    const worstScore = Math.min(...subjects.map(s => s.average));
                    const worstSeverity = subjects.reduce((worst: AtRiskStudent["severity"], curr) => {
                      if (curr.severity === "critical" || worst === "critical") return "critical";
                      if (curr.severity === "high" || worst === "high") return "high";
                      return "moderate";
                    }, "moderate");

                    return (
                      <div
                        key={studentId}
                        className="rounded-xl border p-4 hover:shadow-sm transition-all"
                        style={{ 
                          backgroundColor: "var(--card-bg)", 
                          borderColor: "var(--card-border)",
                        }}
                      >
                        {/* Student header */}
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-gray-400 to-gray-600 flex items-center justify-center text-white text-sm font-bold">
                              {student.roll_number ?? "?"}
                            </div>
                            <div>
                              <p className="font-semibold" style={{ color: "var(--card-text)" }}>
                                {student.student_name}
                              </p>
                              <p className="text-xs" style={{ color: "var(--card-muted)" }}>
                                {student.class_name} – Section {student.section}
                                {student.roll_number && ` · Roll ${student.roll_number}`}
                              </p>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${severityBg(worstSeverity)}`}>
                              {severityIcon(worstSeverity)} {severityLabel(worstSeverity)}
                            </span>
                            <Link
                              href={`/teacher/marks?class_id=${student.class_id}&highlight_student=${student.student_id}`}
                              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                              style={{
                                backgroundColor: "rgba(16,185,129,0.1)",
                                border: "1px solid rgba(16,185,129,0.3)",
                                color: "#059669",
                              }}
                            >
                              <BookMarked className="w-3.5 h-3.5" />
                              Grade
                            </Link>
                          </div>
                        </div>

                        {/* Failing subjects */}
                        <div className="space-y-2">
                          {subjects.map((subject, idx) => (
                            <div
                              key={`${subject.subject_id}-${subject.semester}`}
                              className="flex items-center justify-between py-2 px-3 rounded-lg"
                              style={{ backgroundColor: "var(--hover-bg)" }}
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-red-400 to-red-600 flex items-center justify-center">
                                  <TrendingDown className="w-3 h-3 text-white" />
                                </div>
                                <div>
                                  <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>
                                    {subject.subject_name}
                                  </p>
                                  <p className="text-xs" style={{ color: "var(--card-muted)" }}>
                                    Semester {subject.semester} · Rank #{subject.rank}
                                  </p>
                                </div>
                              </div>
                              
                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <p className={`text-sm font-bold px-2 py-0.5 rounded-md ${severityBg(subject.severity)}`}>
                                    {subject.average.toFixed(1)}%
                                  </p>
                                  <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                                    CA: {subject.test_mark} · Exam: {subject.exam_mark}
                                  </p>
                                </div>
                                <ChevronRight className="w-4 h-4" style={{ color: "var(--card-muted)" }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Action footer */}
                <div 
                  className="sticky bottom-0 px-6 py-4 flex items-center justify-between gap-4"
                  style={{ 
                    backgroundColor: "var(--card-bg)", 
                    borderTop: "1px solid var(--card-border)",
                  }}
                >
                  <div className="flex items-center gap-2 text-xs" style={{ color: "var(--card-muted)" }}>
                    <Clock className="w-4 h-4" />
                    <span>Updated in real-time as grades are entered</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Link
                      href="/teacher/marks"
                      className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl transition-colors"
                      style={{
                        backgroundColor: "rgba(16,185,129,0.1)",
                        border: "1px solid rgba(16,185,129,0.3)",
                        color: "#059669",
                      }}
                    >
                      <BookMarked className="w-4 h-4" />
                      Open Gradebook
                    </Link>
                    <button
                      onClick={onClose}
                      className="text-sm font-medium px-4 py-2 rounded-xl transition-colors"
                      style={{
                        backgroundColor: "var(--hover-bg)",
                        border: "1px solid var(--card-border)",
                        color: "var(--card-text)",
                      }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}