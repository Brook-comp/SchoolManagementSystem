"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Users, Phone, MapPin, AlertCircle,
  Send, ChevronDown, ChevronUp, Search,
  ClipboardList, CheckCircle2, Clock, RefreshCw,
  Lock, LockOpen, BarChart2, ShieldAlert, Calculator,
  Loader2, Download,
  Trophy, BookOpen, Table2, Sigma, Star, TrendingUp,
} from "lucide-react";
import type { SubjectStatus }       from "@/app/api/teacher/homeroom/grades-status/route";
import type { RosterGradesPayload, RosterStudent, SubjectMarkEntry, PendingSubject }
  from "@/app/api/teacher/homeroom/roster-grades/route";
import type { ComputedResult, ClassSummary }
  from "@/app/api/teacher/homeroom/compute-ranks/route";

// ─── Local-only types (not shared with API) ───────────────────────────────────

interface HomeroomClass { id: number; name: string | null; section: string | null; }

interface Student {
  user_id:                  number;
  name:                     string;
  first_name:               string;
  middle_name:              string | null;
  last_name:                string;
  gender:                   string;
  roll_number:              number | null;
  guardian_name:            string;
  guardian_relationship:    string;
  guardian_phone_primary:   string;
  guardian_phone_secondary: string | null;
  subcity_address:          string | null;
  emergency_contact_phone:  string | null;
}

// ─── Pure helpers ─────────────────────────────────────────────────────────────

function initials(name: string): string {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}
function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function genderColor(g: string) {
  return g === "male" ? "bg-blue-500/15 text-blue-400" : "bg-pink-500/15 text-pink-400";
}
function fmtDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ─── Shared small components ──────────────────────────────────────────────────

function Spinner({ color = "text-emerald-500" }: { color?: string }) {
  return (
    <svg className={`w-5 h-5 animate-spin ${color}`} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path  className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
    </svg>
  );
}

/** Green "Submitted" / Amber "Pending" pill. */
function StatusPill({ submitted, label, ts }: { submitted: boolean; label: string; ts?: string | null }) {
  return submitted ? (
    <div className="flex flex-col items-start gap-0.5">
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border
                       bg-emerald-950/50 text-emerald-300 border-emerald-800">
        <CheckCircle2 className="w-3 h-3" />{label} Submitted
      </span>
      {ts && (
        <span className="text-[10px] pl-1" style={{ color: "var(--card-muted)" }}>
          {fmtDate(ts)}
        </span>
      )}
    </div>
  ) : (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border
                     bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800">
      <Clock className="w-3 h-3" />{label} Pending
    </span>
  );
}

function TeacherChip({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center
                      justify-center text-xs font-bold flex-shrink-0">
        {initials(name)}
      </div>
      <span className="text-sm truncate" style={{ color: "var(--card-text)" }}>{name}</span>
    </div>
  );
}

function RankBadge({ rank }: { rank: number | null }) {
  if (rank === null) return <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>;
  const cls =
    rank === 1 ? "bg-amber-100  dark:bg-amber-950/60 text-amber-700  dark:text-amber-300 border-amber-300  dark:border-amber-700"  :
    rank === 2 ? "bg-slate-100  dark:bg-slate-800    text-slate-700  dark:text-slate-300  border-slate-300  dark:border-slate-600"  :
    rank === 3 ? "bg-orange-100 dark:bg-orange-950   text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-700" :
                 "bg-gray-100   dark:bg-slate-900     text-gray-600   dark:text-slate-400  border-gray-300   dark:border-slate-700";
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${cls}`}>
      {rank === 1 && <Trophy className="w-2.5 h-2.5" />}#{rank}
    </span>
  );
}

function AvgBadge({ average }: { average: number | null }) {
  if (average === null) return <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>;
  const c = average >= 85 ? "text-emerald-600 dark:text-emerald-400" : average >= 70 ? "text-blue-600 dark:text-blue-400" : average >= 50 ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400";
  return <span className={`text-sm font-bold tabular-nums ${c}`}>{average.toFixed(2)}</span>;
}

// ─── Matrix Export Helper ─────────────────────────────────────────────────────

// Resolved dynamically at call-time via scales param; hardcoded fallback only.
function letterGrade(score: number, scales?: { min_percent: number; letter: string }[]): string {
  if (scales && scales.length > 0) {
    const sorted = [...scales].sort((a, b) => b.min_percent - a.min_percent);
    for (const s of sorted) if (score >= s.min_percent) return s.letter;
    return "F";
  }
  if (score >= 90) return "A+"; if (score >= 85) return "A";  if (score >= 80) return "A−";
  if (score >= 75) return "B+"; if (score >= 70) return "B";  if (score >= 65) return "B−";
  if (score >= 60) return "C+"; if (score >= 55) return "C";  if (score >= 50) return "C−";
  if (score >= 40) return "D";  return "F";
}

function exportMatrixMarkSheet(data: RosterGradesPayload, className: string, section: string, semester: "1" | "2", scales?: { min_percent: number; letter: string }[]) {
  // Get all subjects from students' subject_marks
  const subjectMap = new Map<number, { name: string; code: string }>();
  
  for (const student of data.students) {
    for (const [subId, mark] of Object.entries(student.subject_marks)) {
      const id = Number(subId);
      if (!subjectMap.has(id)) {
        subjectMap.set(id, { name: mark.subject_name, code: mark.subject_code });
      }
    }
  }
  
  // Sort subjects alphabetically
  const subjects = Array.from(subjectMap.entries())
    .sort((a, b) => a[1].name.localeCompare(b[1].name))
    .map(([id, info]) => ({ id, ...info }));

  // Build CSV header
  const headers = [
    "No.",
    "Student Name",
    ...subjects.map(s => s.name),
    "Total",
    "Average",
    "Rank",
    "Grade",
    "Status"
  ];

  // Sort students alphabetically
  const sortedStudents = [...data.students].sort((a, b) => 
    a.name.localeCompare(b.name)
  );

  // Build data rows
  const dataRows = sortedStudents.map((student, index) => {
    const row: string[] = [
      String(student.roll_number ?? index + 1),
      student.name,
    ];

    // Add subject scores
    let total = 0;
    let count = 0;
    
    for (const subject of subjects) {
      const mark = student.subject_marks[subject.id];
      let score: number | null = null;
      
      if (semester === "1" && mark?.sem1) {
        score = mark.sem1.subject_total;
      } else if (semester === "2" && mark?.sem2) {
        score = mark.sem2.subject_total;
      }
      
      if (score !== null && score > 0) {
        row.push(score.toFixed(2));
        total += score;
        count++;
      } else {
        row.push("-");
      }
    }

    // Calculate average for this semester
    const average = count > 0 ? total / count : 0;
    const rank = semester === "1" ? student.sem1_rank : student.sem2_rank;
    const grade = average > 0 ? letterGrade(average) : "-";
    const status = average >= 50 ? "Pass" : average > 0 ? "Fail" : "-";

    row.push(
      total > 0 ? total.toFixed(2) : "-",
      average > 0 ? average.toFixed(2) : "-",
      rank ? String(rank) : "-",
      grade,
      status
    );

    return row;
  });

  // Create CSV content
  const csvContent = [headers, ...dataRows]
    .map(row => row.map(cell => {
      const str = String(cell);
      if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    }).join(","))
    .join("\n");

  // Download
  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", `${className}_Sec${section}_Matrix_Sem${semester}_${new Date().toISOString().split("T")[0]}.csv`);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function exportAnnualMatrixMarkSheet(classId: number, className: string, section: string, scales?: { min_percent: number; letter: string }[]) {
  try {
    // Fetch both semesters with real database data
    const [sem1Res, sem2Res] = await Promise.all([
      fetch(`/api/teacher/homeroom/roster-grades?class_id=${classId}&semester=1`),
      fetch(`/api/teacher/homeroom/roster-grades?class_id=${classId}&semester=2`)
    ]);

    if (!sem1Res.ok || !sem2Res.ok) {
      alert("Failed to fetch semester data for annual export");
      return;
    }

    const sem1Data: RosterGradesPayload = await sem1Res.json();
    const sem2Data: RosterGradesPayload = await sem2Res.json();

    // Extract all unique subjects from both semesters
    const subjectMap = new Map<number, { name: string; code: string }>();
    
    for (const student of [...sem1Data.students, ...sem2Data.students]) {
      for (const [subId, mark] of Object.entries(student.subject_marks)) {
        const id = Number(subId);
        if (!subjectMap.has(id)) {
          subjectMap.set(id, { name: mark.subject_name, code: mark.subject_code });
        }
      }
    }
    
    // Sort subjects alphabetically by name
    const subjects = Array.from(subjectMap.entries())
      .sort((a, b) => a[1].name.localeCompare(b[1].name))
      .map(([id, info]) => ({ id, ...info }));

    // Build comprehensive student data structure with real scores
    const studentMap = new Map<number, {
      name: string;
      roll_number: number | null;
      subject_marks: Record<number, { sem1: number | null; sem2: number | null }>;
    }>();

    // Process Semester 1 data - extract real subject totals
    for (const student of sem1Data.students) {
      const subjectMarks: Record<number, { sem1: number | null; sem2: number | null }> = {};
      
      for (const subject of subjects) {
        subjectMarks[subject.id] = { sem1: null, sem2: null };
      }
      
      for (const [subId, mark] of Object.entries(student.subject_marks)) {
        const id = Number(subId);
        if (mark.sem1 && mark.sem1.subject_total !== null) {
          subjectMarks[id] = { sem1: mark.sem1.subject_total, sem2: null };
        }
      }
      
      studentMap.set(student.user_id, {
        name: student.name,
        roll_number: student.roll_number,
        subject_marks: subjectMarks
      });
    }

    // Process Semester 2 data - merge with Semester 1
    for (const student of sem2Data.students) {
      const existing = studentMap.get(student.user_id);
      
      if (existing) {
        // Student exists from Sem1, add Sem2 scores
        for (const [subId, mark] of Object.entries(student.subject_marks)) {
          const id = Number(subId);
          if (mark.sem2 && mark.sem2.subject_total !== null) {
            if (existing.subject_marks[id]) {
              existing.subject_marks[id].sem2 = mark.sem2.subject_total;
            } else {
              existing.subject_marks[id] = { sem1: null, sem2: mark.sem2.subject_total };
            }
          }
        }
      } else {
        // New student only in Sem2
        const subjectMarks: Record<number, { sem1: number | null; sem2: number | null }> = {};
        
        for (const subject of subjects) {
          subjectMarks[subject.id] = { sem1: null, sem2: null };
        }
        
        for (const [subId, mark] of Object.entries(student.subject_marks)) {
          const id = Number(subId);
          if (mark.sem2 && mark.sem2.subject_total !== null) {
            subjectMarks[id] = { sem1: null, sem2: mark.sem2.subject_total };
          }
        }
        
        studentMap.set(student.user_id, {
          name: student.name,
          roll_number: student.roll_number,
          subject_marks: subjectMarks
        });
      }
    }

    if (studentMap.size === 0) {
      alert("No student data found for annual export");
      return;
    }

    // Sort students alphabetically A-Z by name
    const sortedStudents = Array.from(studentMap.entries())
      .sort((a, b) => a[1].name.localeCompare(b[1].name));

    // Build CSV header with single subject columns
    const headers = [
      "No.",
      "Student Name",
      "Period",
      ...subjects.map(s => s.name),
      "Total",
      "Average",
      "Rank",
      "Grade",
      "Status"
    ];

    // Build data rows - 3 rows per student (Sem1, Sem2, Annual)
    const dataRows: string[][] = [];

    sortedStudents.forEach(([userId, student], studentIndex) => {
      const rollNo = String(student.roll_number ?? studentIndex + 1);
      const studentName = student.name;

      // Calculate totals and averages for each period
      let sem1Total = 0;
      let sem1Count = 0;
      let sem2Total = 0;
      let sem2Count = 0;

      const sem1Scores: (number | null)[] = [];
      const sem2Scores: (number | null)[] = [];
      const annualScores: (number | null)[] = [];

      subjects.forEach(subject => {
        const marks = student.subject_marks[subject.id];
        const s1 = marks?.sem1 ?? null;
        const s2 = marks?.sem2 ?? null;

        sem1Scores.push(s1);
        sem2Scores.push(s2);

        if (s1 !== null) {
          sem1Total += s1;
          sem1Count++;
        }
        if (s2 !== null) {
          sem2Total += s2;
          sem2Count++;
        }

        // Calculate annual average per subject
        if (s1 !== null && s2 !== null) {
          annualScores.push((s1 + s2) / 2);
        } else if (s1 !== null) {
          annualScores.push(s1);
        } else if (s2 !== null) {
          annualScores.push(s2);
        } else {
          annualScores.push(null);
        }
      });

      const sem1Avg = sem1Count > 0 ? sem1Total / sem1Count : 0;
      const sem2Avg = sem2Count > 0 ? sem2Total / sem2Count : 0;

      // Calculate annual total and average
      let annualTotal = 0;
      let annualCount = 0;
      annualScores.forEach(score => {
        if (score !== null) {
          annualTotal += score;
          annualCount++;
        }
      });
      const annualAvg = annualCount > 0 ? annualTotal / annualCount : 0;

      // Row 1: Semester 1
      const row1: string[] = [
        rollNo,
        studentName,
        "Sem 1",
        ...sem1Scores.map(s => s !== null ? s.toFixed(2) : "-"),
        sem1Total > 0 ? sem1Total.toFixed(2) : "-",
        sem1Avg > 0 ? sem1Avg.toFixed(2) : "-",
        "-",
        sem1Avg > 0 ? letterGrade(sem1Avg) : "-",
        "-"
      ];

      // Row 2: Semester 2
      const row2: string[] = [
        rollNo,
        studentName,
        "Sem 2",
        ...sem2Scores.map(s => s !== null ? s.toFixed(2) : "-"),
        sem2Total > 0 ? sem2Total.toFixed(2) : "-",
        sem2Avg > 0 ? sem2Avg.toFixed(2) : "-",
        "-",
        sem2Avg > 0 ? letterGrade(sem2Avg) : "-",
        "-"
      ];

      // Row 3: Annual (with rank and status)
      // Determine promotion status
      let status = "-";
      if (annualAvg >= 50) {
        status = "Promoted";
      } else if (annualAvg >= 40) {
        status = "Conditional";
      } else if (annualAvg > 0) {
        status = "Retained";
      }

      const row3: string[] = [
        rollNo,
        studentName,
        "Annual",
        ...annualScores.map(s => s !== null ? s.toFixed(2) : "-"),
        annualTotal > 0 ? annualTotal.toFixed(2) : "-",
        annualAvg > 0 ? annualAvg.toFixed(2) : "-",
        "-", // Rank will be calculated after all students are processed
        annualAvg > 0 ? letterGrade(annualAvg) : "-",
        status
      ];

      dataRows.push(row1, row2, row3);
    });

    // Calculate ranks based on annual averages (from every 3rd row)
    const annualRows = dataRows.filter((_, idx) => (idx + 1) % 3 === 0);
    const studentsWithAvg = annualRows.map((row, idx) => ({
      rowIndex: idx * 3 + 2, // Actual index in dataRows
      avg: row[4 + subjects.length] !== "-" ? parseFloat(row[4 + subjects.length]) : 0
    }));

    // Sort by average descending and assign ranks
    studentsWithAvg.sort((a, b) => b.avg - a.avg);
    studentsWithAvg.forEach((item, rank) => {
      if (item.avg > 0) {
        dataRows[item.rowIndex][5 + subjects.length] = String(rank + 1);
      }
    });

    // Create CSV content
    const csvContent = [headers, ...dataRows]
      .map(row => row.map(cell => {
        const str = String(cell);
        if (str.includes(",") || str.includes('"') || str.includes("\n")) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      }).join(","))
      .join("\n");

    // Download CSV with UTF-8 BOM for Excel compatibility
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `${className}_Sec${section}_Annual_3Row_${new Date().toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch (error) {
    console.error("Annual export error:", error);
    alert("Failed to export annual matrix. Please try again.");
  }
}

// ─── Component helpers continue ───────────────────────────────────────────────

function ProgressBar({ value, max, color = "bg-emerald-500" }: { value: number; max: number; color?: string }) {
  const pct = max === 0 ? 0 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--hover-bg)" }}>
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-[10px] tabular-nums w-8 text-right shrink-0" style={{ color: "var(--card-muted)" }}>
        {value}/{max}
      </span>
    </div>
  );
}

// ─── RankEngine (Phase 5 — replaces ComputeButton) ───────────────────────────
//
// Calls /api/teacher/homeroom/compute-ranks (not the old /calculate route).
// • 422 guard: shows pending-subjects list when not all marks are submitted.
// • On success: passes the ClassSummary back so the page can display it.

function RankEngine({
  classId,
  locked,
  ranksComputed,
  semester,
  academicYear,
  onComputed,
}: {
  classId:       number;
  locked:        boolean;
  ranksComputed: boolean;
  semester:      "1" | "2" | "yearly";
  academicYear:  string;
  onComputed:    (summary: ClassSummary, results: ComputedResult[]) => void;
}) {
  const [busy,    setBusy]    = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [msg,     setMsg]     = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<string[]>([]);

  async function doCompute() {
    setBusy(true); setMsg(null); setConfirm(false); setPending([]);
    try {
      const res = await fetch("/api/teacher/homeroom/compute-ranks", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ class_id: classId, academic_year: academicYear, semester: semester === "yearly" ? "1" : semester }),
      });
      const d = await res.json().catch(() => ({})) as {
        success?: boolean;
        error?:   string;
        message?: string;
        computed?: number;
        results?:  ComputedResult[];
        summary?:  ClassSummary;
        pending_subjects?: string[];
      };

      if (res.status === 422) {
        setPending(Array.isArray(d.pending_subjects) ? d.pending_subjects : []);
        setMsg({ ok: false, text: d.message ?? d.error ?? "Pending subjects exist." });
        return;
      }
      if (!res.ok) {
        setMsg({ ok: false, text: d.error ?? "Computation failed." });
        return;
      }
      setMsg({
        ok:   true,
        text: `3-tier ranks computed for ${d.computed ?? "?"} students. Summaries saved.`,
      });
      if (d.summary && Array.isArray(d.results)) {
        onComputed(d.summary, d.results);
      }
    } catch {
      setMsg({ ok: false, text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="rounded-2xl border"
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: locked ? "rgba(99,102,241,0.4)" : "var(--card-border)",
      }}
    >
      <div
        className="flex flex-col sm:flex-row sm:items-center gap-4 px-5 py-5"
        style={{ borderBottom: msg || confirm ? "1px solid var(--card-border)" : undefined }}
      >
        {/* Icon + description */}
        <div className="flex items-start gap-3 flex-1">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${(locked || ranksComputed) ? "bg-indigo-500/20" : "bg-gray-100 dark:bg-slate-700/50"}`}>
            <Sigma className={`w-5 h-5 ${(locked || ranksComputed) ? "text-indigo-400" : "text-gray-400 dark:text-slate-500"}`} />
          </div>
          <div>
            <p className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
              {semester === "yearly" ? "Calculate Yearly Cumulative Ranks" : "Calculate Semester / Yearly Ranks"}
            </p>
            <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
              {ranksComputed
                ? "Ranks already computed. Click to recalculate and overwrite with the latest data."
                : locked
                  ? "Compute Sem I, Sem II, and Yearly averages with dense tie-aware ranks."
                  : "Grades must be finalized and locked before computing ranks."}
            </p>
            {!locked && !ranksComputed && (
              <div className="flex items-center gap-1.5 mt-2 text-[11px] text-amber-600 dark:text-amber-400">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                Lock grades first to enable rank computation.
              </div>
            )}
          </div>
        </div>

        {/* Action */}
        <button
          onClick={() => setConfirm(true)}
          disabled={(!locked && !ranksComputed) || busy}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold
                      transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            (locked || ranksComputed)
              ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm"
              : "bg-gray-100 dark:bg-slate-700/60 border border-gray-300 dark:border-slate-700 text-gray-400 dark:text-slate-500"
          }`}
        >
          <Calculator className="w-4 h-4" />
          {busy ? "Computing…" : semester === "yearly" ? "Calculate Yearly Cumulative Ranks" : "Calculate Semester / Yearly Ranks"}
        </button>
      </div>

      {/* Inline confirmation */}
      {confirm && (
        <div
          className="px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3"
          style={{ borderBottom: msg ? "1px solid var(--card-border)" : undefined }}
        >
          <p className="text-sm flex-1" style={{ color: "var(--card-text)" }}>
            This will compute 3-tier averages and dense ranks for all students, then persist
            results to <code className="text-indigo-400 text-xs">student_summaries</code>.
            Previous values will be overwritten. Continue?
          </p>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setConfirm(false)} className="px-3 py-1.5 rounded-lg text-xs font-medium btn-secondary">
              Cancel
            </button>
            <button
              onClick={doCompute}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors disabled:opacity-40"
            >
              {busy ? "…" : "Confirm"}
            </button>
          </div>
        </div>
      )}

      {/* Result banner */}
      {msg && (
        <div
          className={`px-5 py-3.5 rounded-b-2xl ${
            msg.ok
              ? "bg-indigo-950/30 border-t border-indigo-900/40"
              : "bg-red-950/30 border-t border-red-900/40"
          }`}
        >
          <p className={`text-sm font-medium ${msg.ok ? "text-indigo-300" : "text-red-400"}`}>
            {msg.ok ? "✅" : "⚠️"} {msg.text}
          </p>
          {/* Pending subjects list (422) */}
          {!msg.ok && pending.length > 0 && (
            <ul className="mt-2 space-y-0.5">
              {pending.map((p, i) => (
                <li key={i} className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <Clock className="w-3 h-3 shrink-0" /> {p}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

// ─── ClassSummaryPanel (Phase 5) ──────────────────────────────────────────────
//
// Shows the top performer, class average, and pass/fail breakdown
// after ranks have been computed.

function ClassSummaryPanel({ summary }: { summary: ClassSummary }) {
  const passPct = summary.total_students > 0
    ? Math.round((summary.pass_count / summary.total_students) * 100)
    : 0;

  return (
    <section
      className="rounded-2xl border"
      style={{
        backgroundColor: "rgba(99,102,241,0.06)",
        borderColor:     "rgba(99,102,241,0.35)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center gap-2 px-5 py-3.5"
        style={{ borderBottom: "1px solid rgba(99,102,241,0.25)" }}
      >
        <TrendingUp className="w-4 h-4 text-indigo-400" />
        <h3 className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
          Class Performance Summary
        </h3>
        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-950/60 text-indigo-300 border border-indigo-800 ml-1">
          {summary.total_students} students
        </span>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4">

        {/* Top performer */}
        <div
          className="col-span-2 sm:col-span-1 rounded-xl p-4 flex items-center gap-3"
          style={{
            backgroundColor: "rgba(245,158,11,0.08)",
            border:          "1px solid rgba(245,158,11,0.30)",
          }}
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center flex-shrink-0">
            <Trophy className="w-5 h-5 text-amber-400" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-400 mb-0.5">
              Top Performer
            </p>
            <p className="text-sm font-bold truncate" style={{ color: "var(--card-text)" }}>
              {summary.top_student_name ?? "—"}
            </p>
            {summary.top_yearly_avg !== null && (
              <p className="text-xs text-amber-300 font-semibold tabular-nums">
                {summary.top_yearly_avg.toFixed(2)}% yearly avg
              </p>
            )}
          </div>
        </div>

        {/* Class average */}
        <div
          className="rounded-xl p-4 flex items-center gap-3"
          style={{
            backgroundColor: "rgba(99,102,241,0.08)",
            border:          "1px solid rgba(99,102,241,0.30)",
          }}
        >
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
            <BarChart2 className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-400 mb-0.5">
              Class Average
            </p>
            <p
              className={`text-2xl font-bold tabular-nums ${
                summary.class_avg === null
                  ? "text-slate-400"
                  : summary.class_avg >= 70
                    ? "text-emerald-400"
                    : summary.class_avg >= 50
                      ? "text-amber-400"
                      : "text-red-400"
              }`}
            >
              {summary.class_avg !== null ? `${summary.class_avg.toFixed(2)}%` : "—"}
            </p>
          </div>
        </div>

        {/* Passing */}
        <div
          className="rounded-xl p-4 flex items-center gap-3"
          style={{
            backgroundColor: "rgba(16,185,129,0.08)",
            border:          "1px solid rgba(16,185,129,0.30)",
          }}
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-400 mb-0.5">
              Passing (≥ 50%)
            </p>
            <p className="text-2xl font-bold text-emerald-400 tabular-nums">
              {summary.pass_count}
            </p>
            <p className="text-[10px] text-emerald-400/70 tabular-nums">
              {passPct}% pass rate
            </p>
          </div>
        </div>

        {/* Failing */}
        <div
          className="rounded-xl p-4 flex items-center gap-3"
          style={{
            backgroundColor: "rgba(239,68,68,0.07)",
            border:          "1px solid rgba(239,68,68,0.28)",
          }}
        >
          <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center flex-shrink-0">
            <AlertCircle className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-red-400 mb-0.5">
              At Risk ({"<"} 50%)
            </p>
            <p className="text-2xl font-bold text-red-400 tabular-nums">
              {summary.fail_count}
            </p>
            <p className="text-[10px] text-red-400/70 tabular-nums">
              {summary.total_students > 0 ? Math.round((summary.fail_count / summary.total_students) * 100) : 0}% of class
            </p>
          </div>
        </div>
      </div>

      {/* Pass rate progress bar */}
      <div className="px-4 pb-4">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "var(--card-muted)" }}>
            Pass Rate
          </span>
          <span className="text-xs font-bold tabular-nums text-indigo-300">{passPct}%</span>
        </div>
        <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--hover-bg)" }}>
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              passPct >= 80 ? "bg-emerald-500" :
              passPct >= 60 ? "bg-amber-400" :
              "bg-red-500"
            }`}
            style={{ width: `${passPct}%` }}
          />
        </div>
      </div>
    </section>
  );
}



function PublishButton({ classId, semester, locked, ranksComputed, published, onPublished }: { classId: number; semester: "1" | "2" | "yearly"; locked: boolean; ranksComputed: boolean; published: boolean; onPublished: () => void }) {
  const [busy, setBusy]       = useState(false);
  const [msg, setMsg]         = useState<{ ok: boolean; text: string } | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function doPublish() {
    setBusy(true); setMsg(null); setConfirm(false);
    try {
      const res = await fetch("/api/teacher/homeroom/publish", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body:   JSON.stringify({ class_id: classId, semester }),
      });
      const d = await res.json().catch(() => ({})) as { success?: boolean; error?: string };
      if (!res.ok) { setMsg({ ok: false, text: d.error ?? "Publication failed." }); return; }
      setMsg({ ok: true, text: semester === "yearly"
        ? "Yearly report cards published successfully to students & parents."
        : `Semester ${semester} report cards published successfully to students & parents.` });
      onPublished();
    } catch { setMsg({ ok: false, text: "Network error. Please try again." }); }
    finally { setBusy(false); }
  }

  const canPublish = locked && ranksComputed && !published;
  return (
    <section className="rounded-2xl border" style={{ backgroundColor: published ? "rgba(34,197,94,0.06)" : "var(--card-bg)", borderColor: published ? "rgb(34,194,102)" : canPublish ? "rgba(34,197,94,0.4)" : "var(--card-border)" }}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 px-5 py-5" style={{ borderBottom: msg || confirm ? "1px solid var(--card-border)" : undefined }}>
        <div className="flex items-start gap-3 flex-1">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${published ? "bg-emerald-500/20" : canPublish ? "bg-green-500/20" : "bg-slate-700/50"}`}>
            <CheckCircle2 className={`w-5 h-5 ${published ? "text-emerald-400" : canPublish ? "text-green-400" : "text-slate-500"}`} />
          </div>
          <div>
            <p className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
              {published
                ? semester === "yearly" ? "Yearly Report Cards Published" : `Semester ${semester} Report Cards Published`
                : semester === "yearly" ? "Publish Yearly Report Cards" : `Publish Semester ${semester} Report Cards`}
            </p>
            <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
              {published ? "Report cards have been shared with students and parents." : canPublish ? "All prerequisites met. Ready to publish report cards." : !locked ? "Finalize & lock grades first before publishing." : "Calculate ranks before publishing."}
            </p>
            {!canPublish && !published && <div className="flex items-center gap-1.5 mt-2 text-[11px] text-amber-600 dark:text-amber-400"><ShieldAlert className="w-3.5 h-3.5 shrink-0" />Compute grades and ranks first to enable publishing.</div>}
          </div>
        </div>
        <div className="flex-shrink-0">
          {published ? (
            <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-950/40 border border-emerald-700 text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />Published to Students/Parents
            </div>
          ) : (
            <button onClick={() => setConfirm(true)} disabled={!canPublish || busy}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                canPublish ? "bg-green-600 hover:bg-green-500 text-white shadow-sm" : "bg-gray-100 dark:bg-slate-700/60 border border-gray-300 dark:border-slate-700 text-gray-400 dark:text-slate-500"}`}>
              <CheckCircle2 className="w-4 h-4" />{busy ? "Publishing…" : "Publish Report Cards"}
            </button>
          )}
        </div>
      </div>
      {confirm && (
        <div className="px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3" style={{ borderBottom: msg ? "1px solid var(--card-border)" : undefined }}>
          <p className="text-sm flex-1" style={{ color: "var(--card-text)" }}>Publishing will make final report cards visible to all students and parents. This action cannot be undone. Continue?</p>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setConfirm(false)} className="px-3 py-1.5 rounded-lg text-xs font-medium btn-secondary">Cancel</button>
            <button onClick={doPublish} disabled={busy} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-600 hover:bg-green-500 text-white transition-colors disabled:opacity-40">{busy ? "…" : "Publish"}</button>
          </div>
        </div>
      )}
      {msg && (
        <div className={`px-5 py-3.5 rounded-b-2xl ${msg.ok ? "bg-green-950/30 border-t border-green-900/40" : "bg-red-950/30 border-t border-red-900/40"}`}>
          <p className={`text-sm font-medium ${msg.ok ? "text-green-400" : "text-red-400"}`}>{msg.ok ? "✅" : "⚠️"} {msg.text}</p>
        </div>
      )}
    </section>
  );
}

// ─── FinalizeLock ─────────────────────────────────────────────────────────────

function FinalizeLock({ classId, semester, allSubmitted, initialLocked, onLockChange }: { classId: number; semester: "1" | "2"; allSubmitted: boolean; initialLocked: boolean; onLockChange: (locked: boolean) => void }) {
  const [locked,  setLocked]  = useState(initialLocked);
  const [busy,    setBusy]    = useState(false);
  const [msg,     setMsg]     = useState<{ ok: boolean; text: string; pending?: string[] } | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => { setLocked(initialLocked); }, [initialLocked]);

  async function doToggle(lock: boolean) {
    setBusy(true); setMsg(null); setConfirm(false);
    try {
      const res = await fetch("/api/teacher/homeroom/finalize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body:   JSON.stringify({ class_id: classId, lock, semester }),
      });
      const d = await res.json().catch(() => ({})) as { success?: boolean; locked?: boolean; error?: string; pending?: string[] };
      if (!res.ok) { setMsg({ ok: false, text: d.error ?? "Operation failed.", pending: d.pending }); return; }
      const next = d.locked ?? lock;
      setLocked(next); onLockChange(next);
      setMsg({ ok: true, text: next ? "Grades finalized and locked." : "Grades unlocked." });
    } catch { setMsg({ ok: false, text: "Network error. Please try again." }); }
    finally { setBusy(false); }
  }

  const canLock = allSubmitted && !locked;
  return (
    <section className="rounded-2xl border" style={{ backgroundColor: locked ? "rgba(5,150,105,0.06)" : "var(--card-bg)", borderColor: locked ? "rgb(6,78,59)" : "var(--card-border)" }}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 px-5 py-5" style={{ borderBottom: msg || confirm ? "1px solid var(--card-border)" : undefined }}>
        <div className="flex items-start gap-3 flex-1">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${locked ? "bg-emerald-500/20" : "bg-slate-700/60"}`}>
            {locked ? <Lock className="w-5 h-5 text-emerald-400" /> : <LockOpen className="w-5 h-5 text-slate-400" />}
          </div>
          <div>
            <p className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>{locked ? "Grades Finalized & Locked" : "Finalize & Lock Grades"}</p>
            <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
              {locked ? "All subject grades are locked. Unlock to allow further edits." : allSubmitted ? "All subjects submitted. Ready to finalize." : "Waiting for all subjects to be submitted before locking."}
            </p>
            {!allSubmitted && !locked && <div className="flex items-center gap-1.5 mt-2 text-[11px] text-amber-600 dark:text-amber-400"><ShieldAlert className="w-3.5 h-3.5 shrink-0" />All subjects must have Semester {semester} marks submitted to enable locking.</div>}
          </div>
        </div>
        <div className="flex-shrink-0">
          {locked ? (
            <button onClick={() => setConfirm(true)} disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-gray-100 dark:bg-slate-700/60 border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50">
              <LockOpen className="w-4 h-4" />Unlock Grades
            </button>
          ) : (
            <button onClick={() => setConfirm(true)} disabled={!canLock || busy}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${canLock ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm" : "bg-gray-100 dark:bg-slate-700/60 border border-gray-300 dark:border-slate-700 text-gray-400 dark:text-slate-500"}`}>
              <Lock className="w-4 h-4" />{busy ? "Processing…" : "Finalize & Lock"}
            </button>
          )}
        </div>
      </div>
      {confirm && (
        <div className="px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3" style={{ borderBottom: msg ? "1px solid var(--card-border)" : undefined }}>
          <p className="text-sm flex-1" style={{ color: "var(--card-text)" }}>
            {locked ? "Unlock grades? Subject teachers will be able to edit marks again." : "Lock grades? This prevents further editing. You can unlock later if needed."}
          </p>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setConfirm(false)} className="px-3 py-1.5 rounded-lg text-xs font-medium btn-secondary">Cancel</button>
            <button onClick={() => doToggle(!locked)} disabled={busy}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${locked ? "bg-slate-600 hover:bg-slate-500 text-white" : "bg-emerald-600 hover:bg-emerald-500 text-white"}`}>
              {busy ? "…" : "Confirm"}
            </button>
          </div>
        </div>
      )}
      {msg && (
        <div className={`px-5 py-3.5 ${msg.ok ? "bg-emerald-950/30 border-t border-emerald-900/40" : "bg-red-950/30 border-t border-red-900/40"}`}>
          <p className={`text-sm font-medium ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.ok ? "✅" : "⚠️"} {msg.text}</p>
          {!msg.ok && msg.pending && msg.pending.length > 0 && (
            <ul className="mt-2 space-y-0.5">
              {msg.pending.map((p, i) => (
                <li key={i} className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <Clock className="w-3 h-3 shrink-0" />{p}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 4 — SubjectTracker (upgraded)
// Uses the richer SubjectStatus type from grades-status route.
// Shows submission timestamp + student count per semester.
// ─────────────────────────────────────────────────────────────────────────────

function SubjectTracker({
  classId, classLabel, semester, onStatusChange,
}: {
  classId:        number;
  classLabel:     string;
  semester:       "1" | "2";
  onStatusChange: (allSubmitted: boolean, subjects: SubjectStatus[]) => void;
}) {
  const [subjects,   setSubjects]   = useState<SubjectStatus[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState<string | null>(null);
  const [unlocking,  setUnlocking]  = useState<string | null>(null); // "subjectId_semester"
  const cbRef = useRef(onStatusChange);
  cbRef.current = onStatusChange;

  const load = useCallback(() => {
    setLoading(true); setError(null);
    fetch(`/api/teacher/homeroom/grades-status?class_id=${classId}`)
      .then(async res => {
        if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error ?? "Failed to load grade status."); }
        return res.json() as Promise<SubjectStatus[]>;
      })
      .then(data => {
        const safe = Array.isArray(data) ? data : [];
        setSubjects(safe);
        const allDone = safe.length > 0 && safe.every(s =>
          semester === "1" ? s.sem1_submitted : s.sem2_submitted
        );
        cbRef.current(allDone, safe);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [classId, semester]);

  useEffect(() => { load(); }, [load]);

  async function handleUnlock(subjectId: number, semester: "1" | "2") {
    const key = `${subjectId}_${semester}`;
    setUnlocking(key);
    try {
      const res = await fetch("/api/teacher/homeroom/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ class_id: classId, subject_id: subjectId, semester }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({})) as { error?: string };
        alert(d.error ?? "Failed to unlock grades.");
        return;
      }
      load(); // refresh the tracker
    } catch {
      alert("Network error — could not unlock grades.");
    } finally {
      setUnlocking(null);
    }
  }

  const sem1Done = subjects.filter(s => s.sem1_submitted).length;
  const sem2Done = subjects.filter(s => s.sem2_submitted).length;
  const total    = subjects.length;
  const allDone  = total > 0 && sem1Done === total && sem2Done === total;

  return (
    <section className="rounded-2xl border" style={{ backgroundColor: "var(--card-bg)", borderColor: allDone ? "rgba(16,185,129,0.35)" : "var(--card-border)" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
        <div className="flex items-center gap-2 flex-wrap">
          <ClipboardList className="w-4 h-4 text-indigo-400" />
          <h2 className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
            Subject Submission Tracker — {classLabel}
          </h2>
          {allDone && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-800">
              <CheckCircle2 className="w-2.5 h-2.5" /> All Submitted
            </span>
          )}
        </div>
        <button onClick={load} disabled={loading}
          className="w-7 h-7 flex items-center justify-center rounded-lg transition-colors disabled:opacity-40"
          style={{ color: "var(--card-muted)" }}
          onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
          onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
          title="Refresh" aria-label="Refresh grade status">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Summary strip */}
      {!loading && !error && total > 0 && (
        <div className="grid grid-cols-3 text-center text-xs" style={{ borderBottom: "1px solid var(--card-border)" }}>
          {[
            { label: "Subjects",    value: String(total),           color: "" },
            { label: "Sem I Done",  value: `${sem1Done}/${total}`,  color: sem1Done === total ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400" },
            { label: "Sem II Done", value: `${sem2Done}/${total}`,  color: sem2Done === total ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400" },
          ].map(({ label, value, color }, i) => (
            <div key={label} className="px-4 py-3" style={i < 2 ? { borderRight: "1px solid var(--card-border)" } : undefined}>
              <p className={`text-base font-bold ${color}`}>{value}</p>
              <p className="mt-0.5" style={{ color: "var(--card-muted)" }}>{label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="p-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10" style={{ color: "var(--card-muted)" }}>
            <Spinner color="text-indigo-400" /><span className="text-sm">Loading submission status…</span>
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 py-6 px-2 text-sm bg-red-950/30 border border-red-800/50 text-red-400 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />{error}
          </div>
        ) : subjects.length === 0 ? (
          <div className="text-center py-10" style={{ color: "var(--card-muted)" }}>
            <ClipboardList className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>No subjects assigned to this class yet.</p>
            <p className="text-xs mt-1">Assign subjects in the admin panel first.</p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-widest font-semibold"
                      style={{ color: "var(--card-muted)", backgroundColor: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}>
                    <th className="text-left px-4 py-2.5">Subject</th>
                    <th className="text-left px-4 py-2.5">Teacher</th>
                    <th className="text-left px-4 py-2.5">Semester I</th>
                    <th className="text-left px-4 py-2.5">Semester II</th>
                    <th className="text-center px-4 py-2.5">Students</th>
                    <th className="text-center px-4 py-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.map((s, i) => (
                    <tr key={s.subject_id}
                        style={i < subjects.length - 1 ? { borderBottom: "1px solid var(--card-border)" } : undefined}
                        onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                        onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>
                      <td className="px-4 py-3">
                        <p className="font-semibold" style={{ color: "var(--card-text)" }}>{s.subject_name}</p>
                        <p className="text-[11px] font-mono mt-0.5" style={{ color: "var(--card-muted)" }}>{s.subject_code}</p>
                      </td>
                      <td className="px-4 py-3"><TeacherChip name={s.teacher_name} /></td>
                      <td className="px-4 py-3"><StatusPill submitted={s.sem1_submitted} label="Sem I"  ts={s.sem1_submitted_at} /></td>
                      <td className="px-4 py-3"><StatusPill submitted={s.sem2_submitted} label="Sem II" ts={s.sem2_submitted_at} /></td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex flex-col items-center gap-0.5 text-[11px]">
                          {s.sem1_submitted && <span style={{ color: "var(--card-muted)" }}>I: <strong style={{ color: "var(--card-text)" }}>{s.sem1_student_count}</strong></span>}
                          {s.sem2_submitted && <span style={{ color: "var(--card-muted)" }}>II: <strong style={{ color: "var(--card-text)" }}>{s.sem2_student_count}</strong></span>}
                          {!s.sem1_submitted && !s.sem2_submitted && <span style={{ color: "var(--card-muted)" }}>—</span>}
                        </div>
                      </td>
                      {/* ── Unlock actions ── */}
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-center gap-1.5">
                          {s.sem1_submitted && (
                            <button
                              onClick={() => handleUnlock(s.subject_id, "1")}
                              disabled={unlocking === `${s.subject_id}_1`}
                              title="Reopen Sem I for revision"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-lg border transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                                         bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30
                                         hover:bg-amber-100 dark:hover:bg-amber-500/20"
                            >
                              {unlocking === `${s.subject_id}_1`
                                ? <><Loader2 className="w-3 h-3 animate-spin" />Unlocking…</>
                                : <><LockOpen className="w-3 h-3" />Unlock Sem I</>}
                            </button>
                          )}
                          {s.sem2_submitted && (
                            <button
                              onClick={() => handleUnlock(s.subject_id, "2")}
                              disabled={unlocking === `${s.subject_id}_2`}
                              title="Reopen Sem II for revision"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-lg border transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                                         bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30
                                         hover:bg-amber-100 dark:hover:bg-amber-500/20"
                            >
                              {unlocking === `${s.subject_id}_2`
                                ? <><Loader2 className="w-3 h-3 animate-spin" />Unlocking…</>
                                : <><LockOpen className="w-3 h-3" />Unlock Sem II</>}
                            </button>
                          )}
                          {!s.sem1_submitted && !s.sem2_submitted && (
                            <span className="text-[11px]" style={{ color: "var(--card-muted)" }}>—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <div className="sm:hidden space-y-2.5">
              {subjects.map(s => (
                <div key={s.subject_id} className="rounded-xl border p-4 space-y-3"
                     style={{ backgroundColor: "var(--hover-bg)", borderColor: "var(--card-border)" }}>
                  <div>
                    <p className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>{s.subject_name}</p>
                    <p className="text-[11px] font-mono mt-0.5" style={{ color: "var(--card-muted)" }}>{s.subject_code}</p>
                  </div>
                  <TeacherChip name={s.teacher_name} />
                  <div className="flex flex-wrap gap-2">
                    <StatusPill submitted={s.sem1_submitted} label="Sem I"  ts={s.sem1_submitted_at} />
                    <StatusPill submitted={s.sem2_submitted} label="Sem II" ts={s.sem2_submitted_at} />
                  </div>
                  {(s.sem1_submitted || s.sem2_submitted) && (
                    <p className="text-[11px]" style={{ color: "var(--card-muted)" }}>
                      {s.sem1_submitted && <>Sem I: <strong style={{ color: "var(--card-text)" }}>{s.sem1_student_count}</strong> students &nbsp;</>}
                      {s.sem2_submitted && <>Sem II: <strong style={{ color: "var(--card-text)" }}>{s.sem2_student_count}</strong> students</>}
                    </p>
                  )}
                  {/* Unlock buttons — mobile */}
                  {(s.sem1_submitted || s.sem2_submitted) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {s.sem1_submitted && (
                        <button
                          onClick={() => handleUnlock(s.subject_id, "1")}
                          disabled={unlocking === `${s.subject_id}_1`}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-lg border transition-colors disabled:opacity-50
                                     bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30"
                        >
                          {unlocking === `${s.subject_id}_1` ? <><Loader2 className="w-3 h-3 animate-spin" />…</> : <><LockOpen className="w-3 h-3" />Unlock Sem I</>}
                        </button>
                      )}
                      {s.sem2_submitted && (
                        <button
                          onClick={() => handleUnlock(s.subject_id, "2")}
                          disabled={unlocking === `${s.subject_id}_2`}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-lg border transition-colors disabled:opacity-50
                                     bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30"
                        >
                          {unlocking === `${s.subject_id}_2` ? <><Loader2 className="w-3 h-3 animate-spin" />…</> : <><LockOpen className="w-3 h-3" />Unlock Sem II</>}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 4 — Subject Mark Matrix
// Per-student × per-subject table (CA / Final / Total) for submitted marks.
// ─────────────────────────────────────────────────────────────────────────────

function SubjectMarkMatrix({
  students,
  subjects,
  semester,
}: {
  students:  RosterStudent[];
  subjects:  { id: number; name: string; code: string }[];
  semester:  "1" | "2" | "both";
}) {
  const [search, setSearch] = useState("");
  const filtered = search.trim()
    ? students.filter(s => s.name.toLowerCase().includes(search.toLowerCase()))
    : students;

  if (subjects.length === 0) return null;

  // Mark columns: for each subject, show CA / Final / Total
  const semLabel = (sem: "1" | "2") => (sem === "1" ? "Sem I" : "Sem II");
  const sems: ("1" | "2")[] = semester === "both" ? ["1", "2"] : [semester];

  function getEntry(row: RosterStudent, subjectId: number, sem: "1" | "2"): { ca: number | null; fin: number | null; tot: number | null } {
    const entry: SubjectMarkEntry | undefined = row.subject_marks?.[subjectId];
    if (!entry) return { ca: null, fin: null, tot: null };
    const s = sem === "1" ? entry.sem1 : entry.sem2;
    if (!s) return { ca: null, fin: null, tot: null };
    return { ca: s.ca_total, fin: s.final_exam, tot: s.subject_total };
  }

  function markCell(val: number | null, type: "ca" | "fin" | "tot") {
    if (val === null) return <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>—</span>;
    const cls = type === "tot"
      ? (val >= 80 ? "text-emerald-600 dark:text-emerald-400" : val >= 65 ? "text-blue-600 dark:text-blue-400" : val >= 50 ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400")
      : "";
    return <span className={`text-xs font-bold tabular-nums ${cls}`}>{val.toFixed(1)}</span>;
  }

  return (
    <div className="space-y-3">
      {/* Search */}
      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: "var(--card-muted)" }} />
        <input className="input-field pl-8 text-sm py-1.5" placeholder="Filter students…"
               value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {sems.map(sem => (
        <div key={sem}>
          {semester === "both" && (
            <p className="text-xs font-bold uppercase tracking-widest mb-2"
               style={{ color: sem === "1" ? "#a5b4fc" : "#6ee7b7" }}>
              {semLabel(sem)}
            </p>
          )}
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
            <table className="text-xs" style={{ minWidth: `${300 + subjects.length * 180}px` }}>
              <thead>
                {/* Group header: subject name spanning 3 sub-cols */}
                <tr style={{ backgroundColor: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}>
                  <th className="px-4 py-2 text-left font-semibold uppercase tracking-wider text-[10px]" rowSpan={2}
                      style={{ color: "var(--card-muted)", borderRight: "1px solid var(--card-border)" }}>
                    Student
                  </th>
                  {subjects.map((sub, si) => (
                    <th key={sub.id} colSpan={3}
                        className="px-3 py-2 text-center font-bold uppercase tracking-wider text-[10px]"
                        style={{
                          color:       sem === "1" ? "#a5b4fc" : "#6ee7b7",
                          borderLeft:  si > 0 ? "1px solid var(--card-border)" : undefined,
                          whiteSpace: "nowrap",
                        }}>
                      {sub.name}
                    </th>
                  ))}
                </tr>
                {/* Sub-column header: CA / Final / Total */}
                <tr style={{ backgroundColor: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}>
                  {subjects.map((sub, si) => (
                    [
                      { key: `${sub.id}_ca`,  label: "CA"    },
                      { key: `${sub.id}_fin`, label: "Final" },
                      { key: `${sub.id}_tot`, label: "Total" },
                    ].map(({ key, label }, ci) => (
                      <th key={key}
                          className="px-2 py-1.5 text-center font-semibold w-14"
                          style={{
                            color:       "var(--card-muted)",
                            borderLeft:  ci === 0 && si > 0 ? "1px solid var(--card-border)" : undefined,
                            fontWeight:  label === "Total" ? 700 : undefined,
                          }}>
                        {label}
                      </th>
                    ))
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, idx) => (
                  <tr key={row.user_id}
                      style={{ borderBottom: idx < filtered.length - 1 ? "1px solid var(--card-border)" : undefined }}
                      onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                      onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>
                    {/* Student name */}
                    <td className="px-4 py-2.5 font-medium whitespace-nowrap"
                        style={{ color: "var(--card-text)", borderRight: "1px solid var(--card-border)" }}>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] w-5 h-5 rounded-full bg-slate-700 text-slate-300
                                         flex items-center justify-center font-bold flex-shrink-0">
                          {row.roll_number ?? "—"}
                        </span>
                        <span className="truncate max-w-[140px]">{row.name}</span>
                      </div>
                    </td>
                    {/* Per-subject cells */}
                    {subjects.map((sub, si) => {
                      const { ca, fin, tot } = getEntry(row, sub.id, sem);
                      return (
                        <>
                          <td key={`${row.user_id}_${sub.id}_ca`}  className="px-2 py-2.5 text-center"
                              style={{ borderLeft: si > 0 ? "1px solid var(--card-border)" : undefined }}>
                            {markCell(ca, "ca")}
                          </td>
                          <td key={`${row.user_id}_${sub.id}_fin`} className="px-2 py-2.5 text-center">
                            {markCell(fin, "fin")}
                          </td>
                          <td key={`${row.user_id}_${sub.id}_tot`} className="px-2 py-2.5 text-center">
                            {markCell(tot, "tot")}
                          </td>
                        </>
                      );
                    })}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={1 + subjects.length * 3} className="text-center py-8 text-sm" style={{ color: "var(--card-muted)" }}>
                      No students match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="text-right">
        <span className="text-xs" style={{ color: "var(--card-muted)" }}>
          {filtered.length} of {students.length} student{students.length !== 1 ? "s" : ""}
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 4 — RosterAggregator (upgraded)
// Adds: pending warning notice, Subject Mark Matrix tab, semester selector.
// ─────────────────────────────────────────────────────────────────────────────

type RosterTab = "aggregated" | "matrix";

function RosterAggregator({ classId, locked, semester, onStatusChange }: {
  classId:         number;
  locked:          boolean;
  semester:        "1" | "2";
  onStatusChange?: (ranksComputed: boolean, published: boolean, publishedAt: string | null) => void;
}) {
  const [data,    setData]    = useState<RosterGradesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [search,  setSearch]  = useState("");
  const [tab,     setTab]     = useState<RosterTab>("aggregated");
  const [matrixSem, setMatrixSem] = useState<"1" | "2" | "both">("both");
  const cbRef = useRef(onStatusChange);
  cbRef.current = onStatusChange;

  const load = useCallback(() => {
    setLoading(true); setError(null);
    fetch(`/api/teacher/homeroom/roster-grades?class_id=${classId}&semester=${semester}`)
      .then(async res => {
        if (!res.ok) { const d = await res.json().catch(() => ({})) as { error?: string }; throw new Error(d.error ?? "Failed to load roster."); }
        return res.json() as Promise<RosterGradesPayload>;
      })
      .then(d => { setData(d); cbRef.current?.(d.ranks_computed, d.published, d.published_at ?? null); })
      .catch(e => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [classId, semester]);

  useEffect(() => { load(); }, [load]);
  // Re-fetch on lock change
  useEffect(() => { if (!loading) load(); }, [locked]); // eslint-disable-line react-hooks/exhaustive-deps

  const students        = data?.students        ?? [];
  const totalSubjects   = data?.total_subjects  ?? 0;
  const ranksComputed   = data?.ranks_computed  ?? false;
  const published       = data?.published       ?? false;
  const pendingSubjects = data?.pending_subjects ?? [];

  const filtered = search.trim()
    ? students.filter(s => s.name.toLowerCase().includes(search.toLowerCase()))
    : students;

  const fullyGraded   = students.filter(s => s.subjects_graded === totalSubjects && totalSubjects > 0).length;
  const partialGraded = students.filter(s => s.subjects_graded > 0 && s.subjects_graded < totalSubjects).length;
  const notGraded     = students.filter(s => s.subjects_graded === 0).length;

  // Build subject list for the matrix from actual data
  const matrixSubjects = (() => {
    const seen = new Map<number, { id: number; name: string; code: string }>();
    for (const s of students) {
      for (const [idStr, entry] of Object.entries(s.subject_marks ?? {})) {
        const id = Number(idStr);
        if (!seen.has(id)) seen.set(id, { id, name: entry.subject_name, code: entry.subject_code });
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  })();

  return (
    <section className="rounded-2xl border" style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
        <div className="flex items-center gap-2 flex-wrap">
          <BarChart2 className="w-4 h-4 text-emerald-400" />
          <h2 className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
            Student Roster &amp; Grade Aggregator
          </h2>
          {locked && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-800">
              <Lock className="w-2.5 h-2.5" /> Locked
            </span>
          )}
          {ranksComputed && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-950/60 text-indigo-300 border border-indigo-800">
              <Trophy className="w-2.5 h-2.5" /> Ranked
            </span>
          )}
        </div>
        <button onClick={load} disabled={loading}
          className="w-7 h-7 flex items-center justify-center rounded-lg transition-colors disabled:opacity-40"
          style={{ color: "var(--card-muted)" }}
          onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
          onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
          title="Refresh" aria-label="Refresh roster">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* ── Phase 4: Pending subjects warning ──────────────────────────────── */}
      {!loading && !error && pendingSubjects.length > 0 && (
        <div className="px-5 py-4 flex items-start gap-3 bg-amber-50 dark:bg-amber-950/30 border-b"
             style={{ borderColor: "rgba(217,119,6,0.35)" }}>
          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
              {pendingSubjects.length} subject{pendingSubjects.length !== 1 ? "s have" : " has"} not submitted marks yet
            </p>
            <p className="text-xs mt-0.5 text-amber-700 dark:text-amber-400/80">
              The following subjects still have pending marks — roster averages will exclude them until submitted.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {pendingSubjects.map((p: PendingSubject) => (
                <div key={p.subject_id}
                     className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full border bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700/60">
                  <BookOpen className="w-3 h-3 flex-shrink-0" />
                  <span className="font-semibold">{p.subject_name}</span>
                  <span className="opacity-70">({p.teacher_name})</span>
                  <span className="font-mono opacity-60">
                    Sem {p.missing_sems.join(" & ")} pending
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Completion strip */}
      {!loading && !error && students.length > 0 && totalSubjects > 0 && (
        <div className="grid grid-cols-3 text-center text-xs" style={{ borderBottom: "1px solid var(--card-border)" }}>
          {[
            { label: "Fully Graded",  value: fullyGraded,   color: "text-emerald-400" },
            { label: "Partial",       value: partialGraded, color: "text-amber-400"   },
            { label: "No Grades Yet", value: notGraded,     color: "text-slate-400"   },
          ].map(({ label, value, color }, i) => (
            <div key={label} className="px-4 py-3" style={i < 2 ? { borderRight: "1px solid var(--card-border)" } : undefined}>
              <p className={`text-base font-bold ${color}`}>{value}</p>
              <p className="mt-0.5" style={{ color: "var(--card-muted)" }}>{label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab bar */}
      {!loading && !error && students.length > 0 && (
        <div className="flex items-center gap-1 px-4 pt-4 pb-0">
          {([
            { key: "aggregated" as RosterTab, label: "Aggregated Grades", icon: BarChart2 },
            { key: "matrix"     as RosterTab, label: "Subject Mark Matrix", icon: Table2  },
          ] as { key: RosterTab; label: string; icon: React.ElementType }[]).map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === key
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              style={tab !== key ? { backgroundColor: "var(--hover-bg)" } : undefined}>
              <Icon className="w-3.5 h-3.5" />{label}
            </button>
          ))}

          {/* Matrix semester selector */}
          {tab === "matrix" && (
            <div className="ml-auto flex items-center gap-1">
              {(["1", "2", "both"] as const).map(s => (
                <button key={s} onClick={() => setMatrixSem(s)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    matrixSem === s ? "bg-emerald-600 text-white" : "text-slate-400"
                  }`}
                  style={matrixSem !== s ? { backgroundColor: "var(--hover-bg)" } : undefined}>
                  {s === "both" ? "Both" : `Sem ${s}`}
                </button>
              ))}
            </div>
          )}

          {/* Search (aggregated tab only) */}
          {tab === "aggregated" && (
            <div className="ml-auto relative max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: "var(--card-muted)" }} />
              <input className="input-field pl-8 text-sm py-1.5" placeholder="Search students…"
                     value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          )}
        </div>
      )}

      <div className="p-4 pt-3">
        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center gap-2 py-10" style={{ color: "var(--card-muted)" }}>
            <Spinner /><span className="text-sm">Loading roster…</span>
          </div>
        )}
        {/* Error */}
        {!loading && error && (
          <div className="flex items-center gap-2 py-6 px-3 text-sm rounded-xl bg-red-950/30 border border-red-800/50 text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />{error}
          </div>
        )}
        {/* Empty */}
        {!loading && !error && students.length === 0 && (
          <div className="text-center py-10" style={{ color: "var(--card-muted)" }}>
            <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>No students enrolled in this class yet.</p>
          </div>
        )}

        {/* ── Aggregated Grades tab ──────────────────────────────────────── */}
        {!loading && !error && students.length > 0 && tab === "aggregated" && (
          <>
            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
              <table className="w-full text-sm" style={{ minWidth: 860 }}>
                <thead>
                  <tr className="text-[10px] uppercase tracking-widest font-bold"
                      style={{ color: "var(--card-muted)", backgroundColor: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}>
                    <th className="px-4 py-2 text-left w-10" rowSpan={2}>#</th>
                    <th className="px-4 py-2 text-left" rowSpan={2}>Student</th>
                    <th className="px-4 py-2 text-left w-16" rowSpan={2}>Gender</th>
                    <th colSpan={2} className="px-4 py-2 text-center" style={{ borderLeft: "1px solid var(--card-border)", borderRight: "1px solid var(--card-border)", color: "#a5b4fc" }}>Semester I</th>
                    <th colSpan={2} className="px-4 py-2 text-center" style={{ borderRight: "1px solid var(--card-border)", color: "#6ee7b7" }}>Semester II</th>
                    <th colSpan={2} className="px-4 py-2 text-center" style={{ color: "#fcd34d" }}>Annual</th>
                  </tr>
                  <tr className="text-[10px] uppercase tracking-widest font-semibold"
                      style={{ color: "var(--card-muted)", backgroundColor: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}>
                    <th className="px-4 py-2 text-center w-28" style={{ borderLeft: "1px solid var(--card-border)" }}>Avg</th>
                    <th className="px-4 py-2 text-center w-20" style={{ borderRight: "1px solid var(--card-border)" }}>Rank</th>
                    <th className="px-4 py-2 text-center w-28">Avg</th>
                    <th className="px-4 py-2 text-center w-20" style={{ borderRight: "1px solid var(--card-border)" }}>Rank</th>
                    <th className="px-4 py-2 text-center w-28">Avg</th>
                    <th className="px-4 py-2 text-center w-20">Rank</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s, i) => {
                    const allDone = totalSubjects > 0 && s.subjects_graded === totalSubjects;
                    // Phase 5 — gold/silver/bronze row tints for top 3 yearly ranks
                    const yr = s.annual_rank;
                    const podiumBg =
                      yr === 1 ? "rgba(245,158,11,0.08)"  :   // gold
                      yr === 2 ? "rgba(148,163,184,0.08)" :   // silver
                      yr === 3 ? "rgba(234,88,12,0.08)"   :   // bronze
                      undefined;
                    const podiumBorder =
                      yr === 1 ? "rgba(245,158,11,0.30)"  :
                      yr === 2 ? "rgba(148,163,184,0.25)" :
                      yr === 3 ? "rgba(234,88,12,0.30)"   :
                      undefined;
                    const rowBg = podiumBg ??
                      (allDone ? "rgba(5,150,105,0.04)" : s.subjects_graded === 0 ? "rgba(239,68,68,0.03)" : undefined);
                    return (
                      <tr key={s.user_id}
                          style={{ borderBottom: i < filtered.length - 1 ? "1px solid var(--card-border)" : undefined, backgroundColor: rowBg, outline: podiumBorder ? `1px solid ${podiumBorder}` : undefined }}
                          onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                          onMouseLeave={e => (e.currentTarget.style.backgroundColor = rowBg ?? "")}>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold bg-slate-700 text-slate-300">{s.roll_number ?? "—"}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 bg-indigo-500/15 text-indigo-300">{initials(s.name)}</div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-medium truncate" style={{ color: "var(--card-text)" }}>{s.name}</p>
                                {yr === 1 && <Star className="w-3 h-3 text-amber-400 flex-shrink-0" />}
                                {yr === 2 && <Trophy className="w-3 h-3 text-slate-400 flex-shrink-0" />}
                                {yr === 3 && <Trophy className="w-3 h-3 text-orange-500 flex-shrink-0" />}
                              </div>
                              <div className="flex items-center gap-3 mt-0.5">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>I</span>
                                  <ProgressBar value={s.sem1_graded} max={totalSubjects} color={s.sem1_graded === totalSubjects ? "bg-indigo-500" : "bg-amber-500"} />
                                </div>
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>II</span>
                                  <ProgressBar value={s.sem2_graded} max={totalSubjects} color={s.sem2_graded === totalSubjects ? "bg-emerald-500" : "bg-blue-500"} />
                                </div>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize ${genderColor(s.gender)}`}>{s.gender}</span>
                        </td>
                        <td className="px-4 py-3 text-center" style={{ borderLeft: "1px solid var(--card-border)" }}><AvgBadge average={s.sem1_avg} /></td>
                        <td className="px-4 py-3 text-center" style={{ borderRight: "1px solid var(--card-border)" }}><RankBadge rank={s.sem1_rank} /></td>
                        <td className="px-4 py-3 text-center"><AvgBadge average={s.sem2_avg} /></td>
                        <td className="px-4 py-3 text-center" style={{ borderRight: "1px solid var(--card-border)" }}><RankBadge rank={s.sem2_rank} /></td>
                        <td className="px-4 py-3 text-center"><AvgBadge average={s.annual_avg} /></td>
                        <td className="px-4 py-3 text-center"><RankBadge rank={s.annual_rank} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="sm:hidden space-y-3 mt-2">
              {filtered.map(s => {
                const allDone = totalSubjects > 0 && s.subjects_graded === totalSubjects;
                return (
                  <div key={s.user_id} className="rounded-xl border p-4 space-y-3" style={{ backgroundColor: "var(--hover-bg)", borderColor: "var(--card-border)" }}>
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full text-[11px] font-bold bg-slate-700 text-slate-300 flex-shrink-0">{s.roll_number ?? "—"}</span>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate" style={{ color: "var(--card-text)" }}>{s.name}</p>
                        <span className={`text-[10px] font-semibold capitalize ${genderColor(s.gender)}`}>{s.gender}</span>
                      </div>
                      {allDone ? <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" /> : <Clock className="w-4 h-4 text-amber-400 flex-shrink-0" />}
                    </div>
                    <div className="grid grid-cols-3 gap-px rounded-xl overflow-hidden text-center text-xs" style={{ background: "var(--card-border)" }}>
                      {[{ label: "Semester I", color: "#a5b4fc" }, { label: "Semester II", color: "#6ee7b7" }, { label: "Annual", color: "#fcd34d" }].map(h => (
                        <div key={h.label} className="py-1.5 font-bold uppercase tracking-wider text-[9px]" style={{ backgroundColor: "var(--hover-bg)", color: h.color }}>{h.label}</div>
                      ))}
                      {[s.sem1_avg, s.sem2_avg, s.annual_avg].map((avg, idx) => (
                        <div key={idx} className="py-2" style={{ backgroundColor: "var(--card-bg)" }}><AvgBadge average={avg} /></div>
                      ))}
                      {[s.sem1_rank, s.sem2_rank, s.annual_rank].map((rank, idx) => (
                        <div key={idx} className="py-2" style={{ backgroundColor: "var(--card-bg)" }}><RankBadge rank={rank} /></div>
                      ))}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] w-14 shrink-0" style={{ color: "var(--card-muted)" }}>Sem I</span>
                        <ProgressBar value={s.sem1_graded} max={totalSubjects} color={s.sem1_graded === totalSubjects ? "bg-indigo-500" : "bg-amber-500"} />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] w-14 shrink-0" style={{ color: "var(--card-muted)" }}>Sem II</span>
                        <ProgressBar value={s.sem2_graded} max={totalSubjects} color={s.sem2_graded === totalSubjects ? "bg-emerald-500" : "bg-blue-500"} />
                      </div>
                    </div>
                    <p className="text-[11px]" style={{ color: "var(--card-muted)" }}>
                      Subjects graded: <strong style={{ color: "var(--card-text)" }}>{s.subjects_graded}/{totalSubjects}</strong>
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 text-right">
              <span className="text-xs" style={{ color: "var(--card-muted)" }}>
                {filtered.length} of {students.length} student{students.length !== 1 ? "s" : ""}
              </span>
            </div>
          </>
        )}

        {/* ── Subject Mark Matrix tab ────────────────────────────────────── */}
        {!loading && !error && students.length > 0 && tab === "matrix" && (
          matrixSubjects.length === 0 ? (
            <div className="text-center py-12" style={{ color: "var(--card-muted)" }}>
              <Table2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm font-medium" style={{ color: "var(--card-text)" }}>No submitted marks available yet.</p>
              <p className="text-xs mt-1">Marks appear here once subject teachers submit them.</p>
            </div>
          ) : (
            <SubjectMarkMatrix
              students={students}
              subjects={matrixSubjects}
              semester={matrixSem}
            />
          )
        )}
      </div>
    </section>
  );
}

// ─── StudentCard ──────────────────────────────────────────────────────────────

function StudentCard({ s }: { s: Student }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border transition-all duration-200" style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)" }}>
      <button type="button" onClick={() => setExpanded(v => !v)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left" style={{ color: "var(--card-text)" }}>
        <div className="w-9 h-9 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center text-sm font-bold flex-shrink-0">
          {s.roll_number ?? initials(s.name)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: "var(--card-text)" }}>{s.name}</p>
          <p className="text-xs truncate" style={{ color: "var(--card-muted)" }}>
            {capitalize(s.gender)} · Guardian: {s.guardian_name}
          </p>
        </div>
        <a href={`tel:${s.guardian_phone_primary}`} onClick={e => e.stopPropagation()}
           className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-emerald-500 hover:text-emerald-400 transition-colors px-2 py-1 rounded-lg shrink-0"
           style={{ backgroundColor: "var(--hover-bg)" }} title="Call guardian">
          <Phone className="w-3.5 h-3.5" />{s.guardian_phone_primary}
        </a>
        <span className="ml-1 flex-shrink-0" style={{ color: "var(--card-muted)" }}>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>
      {expanded && (
        <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs"
             style={{ borderTop: "1px solid var(--card-border)", color: "var(--card-muted)" }}>
          <Detail label="Relationship"    value={capitalize(s.guardian_relationship)} />
          <Detail label="Primary Phone"   value={s.guardian_phone_primary}   href={`tel:${s.guardian_phone_primary}`} />
          {s.guardian_phone_secondary && <Detail label="Secondary Phone" value={s.guardian_phone_secondary} href={`tel:${s.guardian_phone_secondary}`} />}
          {s.emergency_contact_phone   && <Detail label="Emergency"       value={s.emergency_contact_phone}  href={`tel:${s.emergency_contact_phone}`} />}
          {s.subcity_address           && <Detail label="Address"         value={s.subcity_address} icon={<MapPin className="w-3 h-3" />} />}
        </div>
      )}
    </div>
  );
}

function Detail({ label, value, href, icon }: { label: string; value: string; href?: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-1.5">
      {icon && <span className="mt-0.5 flex-shrink-0">{icon}</span>}
      <span className="font-semibold min-w-[110px]" style={{ color: "var(--card-muted)" }}>{label}:</span>
      {href
        ? <a href={href} className="text-emerald-400 hover:underline truncate">{value}</a>
        : <span style={{ color: "var(--card-text)" }}>{value}</span>
      }
    </div>
  );
}

// ─── AnnounceForm ─────────────────────────────────────────────────────────────

function AnnounceForm({ className }: { className: string }) {
  const [title,   setTitle]   = useState("");
  const [content, setContent] = useState("");
  const [saving,  setSaving]  = useState(false);
  const [msg,     setMsg]     = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setMsg(null);
    try {
      const res = await fetch("/api/teacher/homeroom/announce", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body:   JSON.stringify({ title, content }),
      });
      if (res.ok) { setMsg({ ok: true, text: "Announcement published successfully." }); setTitle(""); setContent(""); }
      else { const d = await res.json().catch(() => ({})); setMsg({ ok: false, text: d.error ?? "Failed to publish." }); }
    } catch { setMsg({ ok: false, text: "Network error. Please try again." }); }
    finally { setSaving(false); }
  }

  return (
    <div className="dk-card p-5">
      <div className="flex items-center gap-2 mb-4">
        <Send className="w-4 h-4 text-emerald-400" />
        <h2 className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>Post Announcement to {className}</h2>
      </div>
      {msg && (
        <div className={`mb-4 px-4 py-2.5 rounded-lg text-sm flex items-center gap-2 ${msg.ok ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400" : "bg-red-500/10 border border-red-500/20 text-red-400"}`}>
          {msg.ok ? "✅" : "⚠️"} {msg.text}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>
            Title <span className="text-red-400">*</span>
          </label>
          <input className="input-field" placeholder="e.g. Parent-Teacher Meeting — Wednesday"
                 value={title} onChange={e => setTitle(e.target.value)} required maxLength={255} />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>
            Message <span className="text-red-400">*</span>
          </label>
          <textarea className="input-field resize-none" rows={4}
                    placeholder="Write your message to parents and students…"
                    value={content} onChange={e => setContent(e.target.value)} required />
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn-primary text-sm" disabled={saving}>
            {saving ? "Publishing…" : "Publish Announcement"}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function HomeroomPage() {
  const [homeroomClass, setHomeroomClass] = useState<HomeroomClass | null>(null);
  const [students,      setStudents]      = useState<Student[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [error,         setError]         = useState<string | null>(null);

  // Shared lift-state
  const [allSubmitted,  setAllSubmitted]  = useState(false);
  const [lockSemester,  setLockSemester]  = useState<"1" | "2" | "yearly">("1");
  const [locked,        setLocked]        = useState(false);
  const [published,     setPublished]     = useState(false);
  const [publishedAt,   setPublishedAt]   = useState<string | null>(null);
  const [ranksComputed, setRanksComputed] = useState(false);
  const [rosterKey,     setRosterKey]     = useState(0);
  // Phase 5 — summary panel state
  const [classSummary,  setClassSummary]  = useState<ClassSummary | null>(null);
  // rankResults kept for future per-student detail panel; assigned but read via rosterKey refresh
  const [, setRankResults] = useState<ComputedResult[]>([]);

  // Export state
  const [exporting, setExporting] = useState(false);
  const [rosterData, setRosterData] = useState<RosterGradesPayload | null>(null);

  // Handle matrix export
  async function handleExportMatrix() {
    if (!homeroomClass || exporting) return;
    
    setExporting(true);
    try {
      // Fetch dynamic grading scales before export
      let scales: { min_percent: number; letter: string }[] = [];
      try {
        const sr = await fetch("/api/admin/grading-scales");
        if (sr.ok) scales = await sr.json();
      } catch { /* use fallback */ }

      if (lockSemester === "yearly") {
        await exportAnnualMatrixMarkSheet(
          homeroomClass.id,
          homeroomClass.name ?? "Class",
          homeroomClass.section ?? "",
          scales
        );
      } else {
        const res = await fetch(`/api/teacher/homeroom/roster-grades?class_id=${homeroomClass.id}&semester=${lockSemester}`);
        if (!res.ok) { alert("Failed to fetch roster data for export"); return; }
        
        const data: RosterGradesPayload = await res.json();
        if (data.students.length === 0) { alert("No students with grades found to export"); return; }
        
        exportMatrixMarkSheet(
          data,
          homeroomClass.name ?? "Class",
          homeroomClass.section ?? "",
          lockSemester,
          scales
        );
      }
    } catch (error) {
      console.error("Export error:", error);
      alert("Failed to export matrix mark sheet. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    fetch("/api/teacher/homeroom")
      .then(async res => {
        if (res.status === 403) { const d = await res.json().catch(() => ({})); setError(d.error ?? "No homeroom class assigned."); return; }
        if (!res.ok) throw new Error("Failed to load homeroom data.");
        const d = await res.json();
        setHomeroomClass(d.class);
        setStudents(Array.isArray(d.students) ? d.students : []);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!homeroomClass) return;
    fetch(`/api/teacher/homeroom/roster-grades?class_id=${homeroomClass.id}&semester=${lockSemester}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) {
          setLocked(Boolean(d.locked));
          setPublished(Boolean(d.published));
          setPublishedAt(d.published_at ?? null);
          setRanksComputed(Boolean(d.ranks_computed));
        }
      })
      .catch(() => {});
  }, [homeroomClass, lockSemester]);

  // Shared lift-state continues below

  const classLabel = homeroomClass ? `${homeroomClass.name ?? ""} – Section ${homeroomClass.section ?? ""}` : "";

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3" style={{ color: "var(--card-muted)" }}>
        <Spinner /><span className="text-sm">Loading homeroom data…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-lg mx-auto mt-16">
        <div className="dk-card p-8 text-center space-y-3">
          <AlertCircle className="w-12 h-12 mx-auto text-amber-400" />
          <h2 className="text-lg font-semibold" style={{ color: "var(--card-text)" }}>No Homeroom Class Assigned</h2>
          <p className="text-sm" style={{ color: "var(--card-muted)" }}>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <Users className="w-5 h-5 text-emerald-400" />
            <h1 className="text-xl font-bold" style={{ color: "var(--card-text)" }}>Homeroom — {classLabel}</h1>
            {locked && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-300 border border-emerald-800">
                <Lock className="w-2.5 h-2.5" /> Grades Locked
              </span>
            )}
            {published && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-950/60 text-green-300 border border-green-700">
                <CheckCircle2 className="w-2.5 h-2.5" /> Published
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm" style={{ color: "var(--card-muted)" }}>
              {students.length} student{students.length !== 1 ? "s" : ""} · grade tracking · parent contacts
            </p>
            {published && publishedAt && (
              <p className="text-xs" style={{ color: "var(--card-muted)" }}>
                · Report cards published{" "}
                <span style={{ color: "var(--card-text)" }}>{fmtDate(publishedAt)}</span>
              </p>
            )}
          </div>
        </div>

        {/* Export Matrix Button */}
        {homeroomClass && (
          <button
            onClick={handleExportMatrix}
            disabled={exporting}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm"
            title={lockSemester === "yearly" ? "Export Annual Matrix Mark Sheet (A4 Landscape Format)" : `Export Semester ${lockSemester} Matrix Mark Sheet (A4 Landscape Format)`}
          >
            {exporting ? (
              <><Loader2 className="w-4 h-4 animate-spin" />Exporting…</>
            ) : (
              <><Download className="w-4 h-4" />Export Matrix Mark Sheet</>
            )}
          </button>
        )}
      </div>

      {/* Stats strip */}
      <div className={`grid gap-3 ${published ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4"}`}>
        {[
          { label: "Students",     value: students.length,                                       color: "text-emerald-400" },
          { label: "Male",         value: students.filter(s => s.gender === "male").length,      color: "text-blue-400"    },
          { label: "Female",       value: students.filter(s => s.gender === "female").length,    color: "text-pink-400"    },
          { label: "With Contact", value: students.filter(s => s.guardian_phone_primary).length, color: "text-amber-400"   },
        ].map(({ label, value, color }) => (
          <div key={label} className="dk-card p-4 text-center">
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>{label}</p>
          </div>
        ))}
        {published && (
          <div className="dk-card p-4 text-center" style={{ background: "rgba(34,197,94,0.06)", borderColor: "rgba(34,197,94,0.35)" }}>
            <CheckCircle2 className="w-5 h-5 text-green-400 mx-auto mb-1" />
            <p className="text-[11px] font-bold text-green-400 leading-tight">Published</p>
            {publishedAt && (
              <p className="text-[10px] mt-0.5" style={{ color: "var(--card-muted)" }}>
                {new Date(publishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Step 1: Subject Tracker */}
      {homeroomClass && (
        <>
          {/* Semester selector for locking */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--card-muted)" }}>
              Lock for:
            </span>
            {(["1", "2", "yearly"] as const).map(s => (
              <button key={s} onClick={() => { setLockSemester(s); setAllSubmitted(false); }}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-colors ${
                  lockSemester === s
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "border-gray-200 dark:border-white/10 hover:bg-[--hover-bg]"
                }`}
                style={lockSemester !== s ? { color: "var(--card-muted)" } : undefined}>
                {s === "yearly" ? "Yearly" : `Sem ${s}`}
              </button>
            ))}
          </div>
          <SubjectTracker
            classId={homeroomClass.id}
            classLabel={classLabel}
            semester={lockSemester === "yearly" ? "1" : lockSemester}
            onStatusChange={(allDone) => setAllSubmitted(allDone)}
          />
        </>
      )}

      {/* Step 2a: Roster Aggregator (with Subject Mark Matrix tab) */}
      {homeroomClass && (
        <RosterAggregator
          key={rosterKey}
          classId={homeroomClass.id}
          locked={locked}
          semester={lockSemester === "yearly" ? "1" : lockSemester}
          onStatusChange={(ranks, pub, pubAt) => { setRanksComputed(ranks); setPublished(pub); setPublishedAt(pubAt); }}
        />
      )}

      {/* Step 2b: Finalize & Lock — only shown for Sem 1 / Sem 2 */}
      {homeroomClass && lockSemester !== "yearly" && (
        <FinalizeLock
          classId={homeroomClass.id}
          semester={lockSemester}
          allSubmitted={allSubmitted}
          initialLocked={locked}
          onLockChange={next => { setLocked(next); setRosterKey(k => k + 1); }}
        />
      )}

      {/* Step 3: Calculate Semester / Yearly Ranks (Phase 5) */}
      {homeroomClass && (
        <RankEngine
          classId={homeroomClass.id}
          locked={locked}
          ranksComputed={ranksComputed}
          semester={lockSemester}
          academicYear={
            (() => {
              const now   = new Date();
              const month = now.getMonth() + 1;
              const year  = now.getFullYear();
              return month >= 9 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
            })()
          }
          onComputed={(summary, results) => {
            setClassSummary(summary);
            setRankResults(results);
            setRanksComputed(true);
            setRosterKey(k => k + 1);
          }}
        />
      )}

      {/* Phase 5 — Class Performance Summary (shown after computation) */}
      {classSummary && (
        <ClassSummaryPanel summary={classSummary} />
      )}

      {/* Step 4: Publish Report Cards */}
      {homeroomClass && (
        <PublishButton classId={homeroomClass.id} semester={lockSemester} locked={locked} ranksComputed={ranksComputed} published={published} onPublished={() => setRosterKey(k => k + 1)} />
      )}

      {/* Announce form */}
      <AnnounceForm className={classLabel} />

    </div>
  );
}
