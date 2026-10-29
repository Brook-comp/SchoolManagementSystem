"use client";
import { useEffect, useState } from "react";
import {
  FileText, Lock, Trophy, CheckCircle2,
  AlertCircle, RefreshCw,
} from "lucide-react";
import type { GradeScale } from "@/lib/gradingScale";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StudentGrade {
  id:           number;
  test_mark:    number;
  exam_mark:    number;
  total:        number;
  average:      number | null;   // null until published
  rank:         number | null;   // null until published
  semester:     string;
  subject_name: string;
  subject_code: string;
  class_name:   string;
  section:      string;
}

interface GradesResponse {
  published:    boolean;
  published_at: string | null;
  grades:       StudentGrade[];
  yearly?:      YearlyCumulative | null;
}

interface YearlySubject {
  subject_id:   number;
  subject_name: string;
  subject_code: string;
  sem1_total:   number | null;
  sem2_total:   number | null;
  annual_avg:   number | null;
}

interface YearlySummary {
  sem1_avg:       number;
  sem1_rank:      number | null;
  sem2_avg:       number;
  sem2_rank:      number | null;
  yearly_avg:     number;
  yearly_rank:    number | null;
  total_students: number;
}

interface YearlyCumulative {
  subjects: YearlySubject[];
  summary:  YearlySummary | null;
}

interface ProfileInfo {
  name:          string;
  username:      string;
  class_name:    string | null;
  class_section: string | null;
}

// ─── Grade helpers ────────────────────────────────────────────────────────────

function getGradeLetter(avg: number, scales: GradeScale[]): string {
  if (scales.length > 0) {
    const sorted = [...scales].sort((a, b) => b.min_percent - a.min_percent);
    for (const s of sorted) if (avg >= s.min_percent) return s.letter;
    return "F";
  }
  if (avg >= 90) return "A+";
  if (avg >= 85) return "A";
  if (avg >= 80) return "A-";
  if (avg >= 75) return "B+";
  if (avg >= 70) return "B";
  if (avg >= 65) return "B-";
  if (avg >= 60) return "C+";
  if (avg >= 55) return "C";
  if (avg >= 50) return "C-";
  if (avg >= 40) return "D";
  return "F";
}

function gradeStyle(avg: number): React.CSSProperties {
  if (avg >= 80) return { color: "#4ade80", background: "rgba(34,197,94,0.12)",  border: "1px solid rgba(34,197,94,0.25)"  };
  if (avg >= 60) return { color: "#fbbf24", background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.25)" };
  return              { color: "#f87171", background: "rgba(239,68,68,0.12)",  border: "1px solid rgba(239,68,68,0.25)"  };
}

function rankColors(rank: number): React.CSSProperties {
  if (rank === 1) return { color: "#fbbf24", background: "rgba(245,158,11,0.15)", border: "1px solid rgba(245,158,11,0.35)" };
  if (rank === 2) return { color: "#94a3b8", background: "rgba(148,163,184,0.12)", border: "1px solid rgba(148,163,184,0.30)" };
  if (rank === 3) return { color: "#fb923c", background: "rgba(251,146,60,0.12)", border: "1px solid rgba(251,146,60,0.30)" };
  return               { color: "#10b981", background: "rgba(16,185,129,0.12)",  border: "1px solid rgba(16,185,129,0.25)" };
}

function formatPublishedAt(raw: string | null): string {
  if (!raw) return "";
  try {
    return new Date(raw).toLocaleDateString("en-US", {
      year: "numeric", month: "long", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return raw;
  }
}

// ─── Not-published locked state ───────────────────────────────────────────────

function LockedState() {
  return (
    <div
      className="rounded-2xl border flex flex-col items-center justify-center py-20 px-6 text-center gap-5"
      style={{ backgroundColor: "#1E293B", borderColor: "rgba(251,146,60,0.35)" }}
    >
      <div className="w-16 h-16 rounded-2xl bg-amber-500/15 flex items-center justify-center">
        <Lock className="w-8 h-8 text-amber-400" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>
          Report Cards Not Yet Published
        </h2>
        <p className="text-sm max-w-md" style={{ color: "var(--card-muted)" }}>
          Your homeroom teacher hasn&apos;t published the final report cards yet.
          Once published, your section rank and final averages will appear here.
        </p>
      </div>
      <div
        className="inline-flex items-center gap-2 text-xs font-semibold px-4 py-2 rounded-full border"
        style={{ background: "rgba(251,146,60,0.10)", color: "#fb923c", borderColor: "rgba(251,146,60,0.30)" }}
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Check back after your teacher finalises grades
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ReportCardPage() {
  const [resp,      setResp]      = useState<GradesResponse | null>(null);
  const [semester,  setSemester]  = useState("1");
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [profile,   setProfile]   = useState<ProfileInfo | null>(null);
  const [gradingScales, setGradingScales] = useState<GradeScale[]>([]);

  useEffect(() => {
    fetch("/api/admin/grading-scales")
      .then(r => r.ok ? r.json() : [])
      .then((d: GradeScale[]) => { if (Array.isArray(d)) setGradingScales(d); })
      .catch(() => {});
  }, []);

  // Fetch grades (structured response now includes published flag)
  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/student/grades?semester=${semester}`)
      .then(async r => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Failed to load grades.");
        return d as GradesResponse;
      })
      .then(d => setResp(d))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [semester]);

  useEffect(() => {
    fetch("/api/student/profile")
      .then(r => r.json())
      .then(d => { if (d && !d.error) setProfile(d); })
      .catch(() => {});
  }, []);

  const published   = resp?.published    ?? false;
  const publishedAt = resp?.published_at ?? null;
  const grades      = resp?.grades       ?? [];

  const overallAvg = published && grades.length
    ? (grades.reduce((s, g) => s + Number(g.average ?? 0), 0) / grades.length).toFixed(1)
    : null;

  const passCount = published ? grades.filter(g => Number(g.average ?? 0) >= 50).length : 0;
  const failCount = published ? grades.length - passCount : 0;

  // Section rank = the student's rank field (all rows share the same rank value
  // since /calculate writes the same dense rank to every grade row for that student)
  const sectionRank = published && grades.length
    ? (grades[0]?.rank ?? null)
    : null;

  // ── PDF export ──────────────────────────────────────────────────────────────
  async function handleExportPDF() {
    if (!published || grades.length === 0) return;
    setExporting(true);
    try {
      const { jsPDF }  = await import("jspdf");
      const autoTable  = (await import("jspdf-autotable")).default;
      const doc        = new jsPDF();
      const studentName = profile?.name ?? "Student";
      const className   = profile?.class_name
        ? `${profile.class_name} — Section ${profile.class_section}`
        : (grades[0]?.class_name ? `${grades[0].class_name} — Section ${grades[0].section}` : "—");

      // Header banner
      doc.setFillColor(29, 78, 216);
      doc.rect(0, 0, 210, 38, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18); doc.setFont("helvetica", "bold");
      doc.text("SCHOOL MANAGEMENT SYSTEM", 105, 14, { align: "center" });
      doc.setFontSize(11); doc.setFont("helvetica", "normal");
      doc.text("Official Student Report Card", 105, 23, { align: "center" });
      doc.setFontSize(9);
      doc.text(`Semester ${semester}  •  Academic Year ${new Date().getFullYear()}`, 105, 31, { align: "center" });

      // Student info block
      doc.setTextColor(0, 0, 0);
      doc.setFillColor(245, 247, 250);
      doc.roundedRect(14, 43, 182, 34, 3, 3, "F");
      doc.setFontSize(10); doc.setFont("helvetica", "bold");
      doc.text("Student Name:", 20, 52); doc.text("Class:", 20, 62);
      doc.text("Published:", 20, 71);
      doc.setFont("helvetica", "normal");
      doc.text(studentName, 60, 52); doc.text(className, 60, 62);
      doc.text(formatPublishedAt(publishedAt) || "—", 60, 71);
      doc.setFont("helvetica", "bold");
      doc.text("Overall Average:", 120, 52); doc.text("Section Rank:", 120, 62);
      doc.setFont("helvetica", "normal");
      doc.text(
        overallAvg ? `${overallAvg}  (${getGradeLetter(Number(overallAvg), gradingScales)})` : "—",
        165, 52
      );
      doc.text(sectionRank ? `#${sectionRank}` : "—", 165, 62);

      const tableData = grades.map((g, i) => [
        (i + 1).toString(),
        g.subject_name,
        g.subject_code,
        g.test_mark.toFixed(1),
        g.exam_mark.toFixed(1),
        g.total.toFixed(1),
        g.average != null ? g.average.toFixed(1) : "—",
        g.average != null ? getGradeLetter(Number(g.average), gradingScales) : "—",
        g.rank != null ? `#${g.rank}` : "—",
        g.average != null ? (Number(g.average) >= 50 ? "PASS" : "FAIL") : "—",
      ]);

      autoTable(doc, {
        startY: 83,
        head: [["#", "Subject", "Code", "Test", "Exam", "Total", "Avg", "Grade", "Rank", "Status"]],
        body: tableData,
        theme: "striped",
        headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: "bold", fontSize: 9 },
        alternateRowStyles: { fillColor: [240, 245, 255] },
        styles: { fontSize: 9, cellPadding: 2.5 },
        columnStyles: {
          0: { cellWidth: 8,  halign: "center" },
          1: { cellWidth: 42 },
          2: { cellWidth: 18, halign: "center", font: "courier" },
          3: { cellWidth: 14, halign: "center" }, 4: { cellWidth: 14, halign: "center" },
          5: { cellWidth: 14, halign: "center" }, 6: { cellWidth: 14, halign: "center", fontStyle: "bold" },
          7: { cellWidth: 14, halign: "center", fontStyle: "bold" },
          8: { cellWidth: 14, halign: "center" }, 9: { cellWidth: 18, halign: "center" },
        },
        didParseCell: (data) => {
          if (data.column.index === 9 && data.section === "body") {
            data.cell.styles.textColor =
              data.cell.text[0] === "PASS" ? [22, 163, 74] : [220, 38, 38];
            data.cell.styles.fontStyle = "bold";
          }
        },
      });

      const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

      // Summary footer bar
      doc.setFillColor(29, 78, 216); doc.setTextColor(255, 255, 255);
      doc.setFontSize(9); doc.setFont("helvetica", "bold");
      doc.roundedRect(14, finalY, 182, 12, 2, 2, "F");
      doc.text(
        `Total: ${grades.length}   |   Passed: ${passCount}   |   Failed: ${failCount}   |   Avg: ${overallAvg ?? "—"}   |   Section Rank: ${sectionRank != null ? "#" + sectionRank : "—"}`,
        105, finalY + 8, { align: "center" }
      );

      // Signature lines
      const sigY = finalY + 28;
      doc.setTextColor(0, 0, 0); doc.setFont("helvetica", "normal");
      doc.setFontSize(9); doc.setDrawColor(100, 116, 139);
      doc.line(20, sigY, 80, sigY);   doc.text("Class Teacher",    50,  sigY + 5, { align: "center" });
      doc.line(90, sigY, 150, sigY);  doc.text("School Principal", 120, sigY + 5, { align: "center" });
      doc.line(160, sigY, 196, sigY); doc.text("Date",             178, sigY + 5, { align: "center" });
      doc.setFontSize(7); doc.setTextColor(150, 150, 150);
      doc.text(
        "This is an official school report card generated by School Management System.",
        105, 285, { align: "center" }
      );

      doc.save(`report-card-${studentName.replace(/\s+/g, "_")}-sem${semester}.pdf`);
    } finally {
      setExporting(false);
    }
  }

  const classLabel = profile?.class_name
    ? `${profile.class_name} — Section ${profile.class_section}`
    : (grades[0]?.class_name ? `${grades[0].class_name} — Section ${grades[0].section}` : null);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">

      {/* ── Header ────────────────────────────────────────────────────── */}
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div>
          <h1
            className="text-2xl font-bold flex items-center gap-2"
            style={{ color: "var(--card-text)" }}
          >
            <FileText className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            Report Card
          </h1>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {classLabel && (
              <p className="text-sm" style={{ color: "var(--card-muted)" }}>{classLabel}</p>
            )}
            {published && (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border"
                style={{
                  background:  "rgba(34,197,94,0.12)",
                  color:       "#4ade80",
                  borderColor: "rgba(34,197,94,0.30)",
                }}
              >
                <CheckCircle2 className="w-3 h-3" />
                Published
                {publishedAt && (
                  <span style={{ color: "rgba(74,222,128,0.70)", fontWeight: 400 }}>
                    &nbsp;·&nbsp;{new Date(publishedAt).toLocaleDateString()}
                  </span>
                )}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <select
            className="input-field w-40"
            value={semester}
            onChange={e => setSemester(e.target.value)}
          >
            <option value="1">Semester 1</option>
            <option value="2">Semester 2</option>
            <option value="yearly">Yearly / Cumulative</option>
          </select>
          {published && (
            <button
              className="btn-primary inline-flex items-center gap-2"
              onClick={handleExportPDF}
              disabled={grades.length === 0 || exporting}
            >
              <FileText className="w-4 h-4" />
              {exporting ? "Generating…" : "Export PDF"}
            </button>
          )}
        </div>
      </div>

      {/* ── Loading ────────────────────────────────────────────────────── */}
      {loading && (
        <div className="flex items-center justify-center gap-2 py-20" style={{ color: "var(--card-muted)" }}>
          <svg className="w-5 h-5 animate-spin text-purple-400" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
          </svg>
          <span className="text-sm">Loading report card…</span>
        </div>
      )}

      {/* ── Error ──────────────────────────────────────────────────────── */}
      {!loading && error && (
        <div
          className="flex items-center gap-2 px-4 py-3 rounded-xl border text-sm"
          style={{
            background:  "rgba(239,68,68,0.08)",
            borderColor: "rgba(239,68,68,0.30)",
            color:       "#f87171",
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* ── Not published yet ───────────────────────────────────────────── */}
      {!loading && !error && !published && <LockedState />}

      {/* ── Yearly / Cumulative view ────────────────────────────────────── */}
      {!loading && !error && published && semester === "yearly" && resp?.yearly && (() => {
        const y = resp.yearly!;
        const sum = y.summary;
        const rankOf = (r: number | null) => r !== null ? `#${r} / ${sum?.total_students ?? "—"}` : "—";
        const statusLabel = (avg: number) => avg >= 70 ? "Promoted" : avg >= 50 ? "Conditional" : "Retained";
        const statusColor = (avg: number) => avg >= 70
          ? { color: "#4ade80", bg: "rgba(34,197,94,0.10)", border: "rgba(34,197,94,0.30)" }
          : avg >= 50
            ? { color: "#60a5fa", bg: "rgba(59,130,246,0.10)", border: "rgba(59,130,246,0.30)" }
            : { color: "#f87171", bg: "rgba(239,68,68,0.10)", border: "rgba(239,68,68,0.30)" };

        return (
          <div className="dk-card overflow-hidden p-0">
            {/* Header */}
            <div className="text-center bg-gradient-to-br from-emerald-600 to-teal-700 py-5 px-4 text-white">
              <h2 className="text-xl font-bold tracking-wide">ANNUAL CUMULATIVE REPORT CARD</h2>
              <p className="text-emerald-200 text-sm mt-1">Yearly Performance Summary</p>
            </div>

            {/* Summary cards */}
            {sum && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-px"
                   style={{ background: "var(--card-border)", borderBottom: "1px solid var(--card-border)" }}>
                {[
                  { label: "Sem 1 Average", value: `${sum.sem1_avg.toFixed(1)}%`, sub: `Rank ${rankOf(sum.sem1_rank)}`, color: "#34d399" },
                  { label: "Sem 2 Average", value: `${sum.sem2_avg.toFixed(1)}%`, sub: `Rank ${rankOf(sum.sem2_rank)}`, color: "#6ee7b7" },
                  { label: "Yearly Average", value: `${sum.yearly_avg.toFixed(1)}%`, sub: `Overall Rank ${rankOf(sum.yearly_rank)}`, color: "#fcd34d" },
                ].map(c => (
                  <div key={c.label} className="text-center py-4 px-2" style={{ backgroundColor: "var(--card-bg)" }}>
                    <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>{c.label}</p>
                    <p className="text-2xl font-bold" style={{ color: c.color }}>{c.value}</p>
                    <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>{c.sub}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Academic Status */}
            {sum && (() => {
              const sc = statusColor(sum.yearly_avg);
              return (
                <div className="flex items-center justify-between px-6 py-3 text-sm font-bold"
                     style={{ background: sc.bg, borderBottom: `1px solid ${sc.border}`, color: sc.color }}>
                  <span className="uppercase tracking-wide text-xs">Academic Status</span>
                  <span className="text-base">{statusLabel(sum.yearly_avg)}</span>
                  <span className="text-xs font-normal">Yearly Avg: {sum.yearly_avg.toFixed(1)}% · Rank {rankOf(sum.yearly_rank)}</span>
                </div>
              );
            })()}

            {/* Subject table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[500px]">
                <thead style={{ borderBottom: "1px solid var(--card-border)" }}>
                  <tr style={{ background: "var(--hover-bg)" }}>
                    {["#", "Subject", "Code", "Sem 1 /100", "Sem 2 /100", "Annual Avg /100", "Grade", "Status"].map(h => (
                      <th key={h} className="text-center py-3 px-3 text-xs font-semibold uppercase tracking-wide first:text-left first:px-5"
                          style={{ color: "var(--card-muted)" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="dk-divide">
                  {y.subjects.map((s, i) => {
                    const pass = s.annual_avg !== null ? s.annual_avg >= 50 : null;
                    return (
                      <tr key={s.subject_id} className="dk-hover">
                        <td className="py-3 px-5 text-xs" style={{ color: "var(--card-muted)" }}>{i + 1}</td>
                        <td className="py-3 px-3 font-medium" style={{ color: "var(--card-text)" }}>{s.subject_name}</td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-mono text-xs px-2 py-0.5 rounded"
                                style={{ background: "var(--hover-bg)", color: "var(--card-muted)", border: "1px solid var(--card-border)" }}>
                            {s.subject_code}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-semibold" style={{ color: "#34d399" }}>
                          {s.sem1_total !== null ? s.sem1_total.toFixed(1) : "—"}
                        </td>
                        <td className="py-3 px-3 text-center font-semibold" style={{ color: "#6ee7b7" }}>
                          {s.sem2_total !== null ? s.sem2_total.toFixed(1) : "—"}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {s.annual_avg !== null ? (
                            <span className="font-bold text-sm px-2 py-0.5 rounded-full"
                                  style={s.annual_avg >= 80
                                    ? { color: "#4ade80", background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.25)" }
                                    : s.annual_avg >= 50
                                      ? { color: "#fbbf24", background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.25)" }
                                      : { color: "#f87171", background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)" }}>
                              {s.annual_avg.toFixed(1)}
                            </span>
                          ) : <span style={{ color: "var(--card-muted)" }}>—</span>}
                        </td>
                        <td className="py-3 px-3 text-center font-bold"
                            style={{ color: s.annual_avg !== null ? (s.annual_avg >= 50 ? "#4ade80" : "#f87171") : "var(--card-muted)" }}>
                          {s.annual_avg !== null ? getGradeLetter(s.annual_avg, gradingScales) : "—"}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {pass !== null ? (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full"
                                  style={pass
                                    ? { background: "rgba(34,197,94,0.12)", color: "#4ade80", border: "1px solid rgba(34,197,94,0.25)" }
                                    : { background: "rgba(239,68,68,0.12)", color: "#f87171", border: "1px solid rgba(239,68,68,0.25)" }}>
                              {pass ? "PASS" : "FAIL"}
                            </span>
                          ) : <span style={{ color: "var(--card-muted)" }}>—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Signature */}
            <div className="grid grid-cols-3 gap-8 text-center px-8 py-6"
                 style={{ borderTop: "1px solid var(--card-border)" }}>
              {["Class Teacher", "School Principal", "Date"].map(label => (
                <div key={label}>
                  <div className="mb-2 h-8" style={{ borderBottom: "1px solid var(--card-border)" }} />
                  <p className="text-xs" style={{ color: "var(--card-muted)" }}>{label}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ── Published semester report card ──────────────────────────────── */}
      {!loading && !error && published && semester !== "yearly" && (
        <div className="dk-card overflow-hidden p-0">

          {/* School banner */}
          <div className="text-center bg-gradient-to-br from-emerald-600 to-teal-700 py-5 px-4 text-white">
            <h2 className="text-xl font-bold tracking-wide">SCHOOL MANAGEMENT SYSTEM</h2>
            <p className="text-emerald-200 text-sm mt-1">Official Student Report Card</p>
            <p className="text-emerald-300 text-xs mt-0.5">
              Semester {semester}&nbsp;·&nbsp;Academic Year {new Date().getFullYear()}
            </p>
          </div>

          {/* Published timestamp banner */}
          {publishedAt && (
            <div
              className="flex items-center justify-center gap-1.5 py-2 text-xs font-semibold"
              style={{
                background:  "rgba(34,197,94,0.08)",
                borderBottom: "1px solid rgba(34,197,94,0.20)",
                color:       "#4ade80",
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Published on {formatPublishedAt(publishedAt)}
            </div>
          )}

          {/* Student info block */}
          {profile && (
            <div
              className="grid grid-cols-2 gap-x-8 gap-y-2.5 px-6 py-4 text-sm"
              style={{
                background:   "var(--hover-bg)",
                borderBottom: "1px solid var(--card-border)",
              }}
            >
              <div className="flex gap-2">
                <span className="font-medium flex-shrink-0" style={{ color: "var(--card-muted)" }}>Student Name:</span>
                <span className="font-semibold" style={{ color: "var(--card-text)" }}>{profile.name}</span>
              </div>
              <div className="flex gap-2">
                <span className="font-medium flex-shrink-0" style={{ color: "var(--card-muted)" }}>Username:</span>
                <span className="font-mono" style={{ color: "var(--card-text)" }}>@{profile.username}</span>
              </div>
              <div className="flex gap-2">
                <span className="font-medium flex-shrink-0" style={{ color: "var(--card-muted)" }}>Class:</span>
                <span className="font-semibold" style={{ color: "var(--card-text)" }}>{classLabel ?? "—"}</span>
              </div>
              <div className="flex gap-2">
                <span className="font-medium flex-shrink-0" style={{ color: "var(--card-muted)" }}>Date Issued:</span>
                <span style={{ color: "var(--card-text)" }}>
                  {publishedAt ? new Date(publishedAt).toLocaleDateString() : new Date().toLocaleDateString()}
                </span>
              </div>
            </div>
          )}

          {grades.length === 0 ? (
            <div className="text-center py-16" style={{ color: "var(--card-muted)" }}>
              <div className="text-5xl mb-3">📋</div>
              <p className="font-medium" style={{ color: "var(--card-text)" }}>
                No grades for Semester {semester}
              </p>
            </div>
          ) : (
            <>
              {/* Summary stats row */}
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-px"
                style={{ background: "var(--card-border)", borderTop: "1px solid var(--card-border)" }}
              >
                {[
                  {
                    label: "Overall Avg",
                    value: overallAvg ?? "—",
                    extra: overallAvg ? getGradeLetter(Number(overallAvg), gradingScales) : null,
                    style: { color: "#10b981", background: "rgba(16,185,129,0.06)" },
                  },
                  {
                    label: "Section Rank",
                    value: sectionRank != null ? `#${sectionRank}` : "—",
                    extra: null,
                    style: sectionRank === 1
                      ? { color: "#fbbf24", background: "rgba(245,158,11,0.06)" }
                      : { color: "var(--card-text)", background: "var(--card-bg)" },
                    icon: sectionRank === 1 ? <Trophy className="w-4 h-4 text-amber-400 inline-block mr-1" /> : null,
                  },
                  {
                    label: "Passed",
                    value: passCount,
                    extra: null,
                    style: { color: "#4ade80", background: "rgba(34,197,94,0.06)" },
                  },
                  {
                    label: "Failed",
                    value: failCount,
                    extra: null,
                    style: failCount > 0
                      ? { color: "#f87171", background: "rgba(239,68,68,0.06)" }
                      : { color: "var(--card-text)", background: "var(--card-bg)" },
                  },
                ].map(s => (
                  <div
                    key={s.label}
                    className="text-center py-4 px-2"
                    style={s.style as React.CSSProperties}
                  >
                    <p
                      className="text-xs font-semibold uppercase tracking-wide mb-1"
                      style={{ color: "var(--card-muted)" }}
                    >
                      {s.label}
                    </p>
                    <p className="text-2xl font-bold">
                      {"icon" in s && s.icon}{s.value}
                    </p>
                    {s.extra && (
                      <span
                        className="text-xs font-bold px-2 py-0.5 rounded-full mt-1 inline-block"
                        style={gradeStyle(Number(overallAvg))}
                      >
                        {s.extra}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* Grades table */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead style={{ borderBottom: "1px solid var(--card-border)" }}>
                    <tr style={{ background: "var(--hover-bg)" }}>
                      {["#","Subject","Code","Test","Exam","Total","Avg","Grade","Rank","Status"].map(h => (
                        <th
                          key={h}
                          className="text-center py-3 px-3 text-xs font-semibold uppercase tracking-wide first:text-left first:px-5"
                          style={{ color: "var(--card-muted)" }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="dk-divide">
                    {grades.map((g, i) => {
                      const avg  = g.average != null ? Number(g.average) : null;
                      const pass = avg != null ? avg >= 50 : null;
                      const gs   = avg != null ? gradeStyle(avg) : {};
                      return (
                        <tr key={g.id} className="dk-hover transition-colors">
                          {/* # */}
                          <td className="py-3 px-5 text-xs" style={{ color: "var(--card-muted)" }}>{i + 1}</td>
                          {/* Subject */}
                          <td className="py-3 px-3 font-medium" style={{ color: "var(--card-text)" }}>
                            {g.subject_name}
                          </td>
                          {/* Code */}
                          <td className="py-3 px-3 text-center">
                            <span
                              className="font-mono text-xs px-2 py-0.5 rounded"
                              style={{
                                background: "var(--hover-bg)",
                                color:      "var(--card-muted)",
                                border:     "1px solid var(--card-border)",
                              }}
                            >
                              {g.subject_code}
                            </span>
                          </td>
                          {/* Test */}
                          <td className="py-3 px-3 text-center" style={{ color: "var(--card-muted)" }}>
                            {Number(g.test_mark).toFixed(1)}
                          </td>
                          {/* Exam */}
                          <td className="py-3 px-3 text-center" style={{ color: "var(--card-muted)" }}>
                            {Number(g.exam_mark).toFixed(1)}
                          </td>
                          {/* Total */}
                          <td className="py-3 px-3 text-center font-semibold" style={{ color: "var(--card-text)" }}>
                            {Number(g.total).toFixed(1)}
                          </td>
                          {/* Avg */}
                          <td className="py-3 px-3 text-center">
                            {avg != null ? (
                              <span className="font-bold text-sm px-2 py-0.5 rounded-full" style={gs}>
                                {avg.toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>
                            )}
                          </td>
                          {/* Grade */}
                          <td className="py-3 px-3 text-center">
                            {avg != null ? (
                              <span className="font-bold text-sm px-2 py-1 rounded-md" style={gs}>
                                {getGradeLetter(avg, gradingScales)}
                              </span>
                            ) : (
                              <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>
                            )}
                          </td>
                          {/* Rank */}
                          <td className="py-3 px-3 text-center">
                            {g.rank != null ? (
                              <span
                                className="text-xs font-bold px-2 py-0.5 rounded-full"
                                style={rankColors(g.rank)}
                              >
                                {g.rank === 1 && "🏆 "}#{g.rank}
                              </span>
                            ) : (
                              <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>
                            )}
                          </td>
                          {/* Status */}
                          <td className="py-3 px-3 text-center">
                            {pass != null ? (
                              <span
                                className="text-xs font-bold px-2 py-0.5 rounded-full"
                                style={
                                  pass
                                    ? { background: "rgba(34,197,94,0.12)",  color: "#4ade80", border: "1px solid rgba(34,197,94,0.25)"  }
                                    : { background: "rgba(239,68,68,0.12)",  color: "#f87171", border: "1px solid rgba(239,68,68,0.25)"  }
                                }
                              >
                                {pass ? "PASS" : "FAIL"}
                              </span>
                            ) : (
                              <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Signature line */}
              <div
                className="grid grid-cols-3 gap-8 text-center px-8 py-6"
                style={{ borderTop: "1px solid var(--card-border)" }}
              >
                {["Class Teacher", "School Principal", "Date"].map(label => (
                  <div key={label}>
                    <div
                      className="mb-2 h-8"
                      style={{ borderBottom: "1px solid var(--card-border)" }}
                    />
                    <p className="text-xs" style={{ color: "var(--card-muted)" }}>{label}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
