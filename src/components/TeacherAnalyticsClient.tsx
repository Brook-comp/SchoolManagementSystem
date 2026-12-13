"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useTeacherFilter } from "@/context/TeacherFilterContext";
import { Download, Loader2 } from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  Tooltip, CartesianGrid, Cell, Legend,
} from "recharts";

// ─── API types ────────────────────────────────────────────────────────────────

interface SubjectFilter  { id: number; subject_name: string; subject_code: string }
interface SectionFilter  { id: number; name: string; section: string }

interface AnalyticsSummary {
  overallAverage: number;
  passRate:       number;
  atRiskCount:    number;
  totalStudents:  number;
}

interface GenderStats {
  totalMale:     number; totalFemale:   number;
  malePassing:   number; femalePassing: number;
  maleAtRisk:    number; femaleAtRisk:  number;
}

interface SubjectComparisonRow   { subjectName:  string; averageScore: number }
interface SectionComparisonRow   { sectionName:  string; averageScore: number }
interface AssessmentBreakdownRow { type: string; score: number }
interface GradeDistributionRow   { grade: "A" | "B" | "C" | "D" | "F"; count: number; male: number; female: number }

interface AnalyticsCharts {
  subjectComparison:   SubjectComparisonRow[];
  sectionComparison:   SectionComparisonRow[];
  assessmentBreakdown: AssessmentBreakdownRow[];
  gradeDistribution:   GradeDistributionRow[];
}

interface AnalyticsData {
  thresholdUsed: number;
  semesterUsed:  string;
  filters: { subjects: SubjectFilter[]; sections: SectionFilter[] };
  summary: AnalyticsSummary;
  genderStats: GenderStats;
  charts: AnalyticsCharts;
}

// ─── Theme constants ──────────────────────────────────────────────────────────

const GRADE_COLORS: Record<string, string> = {
  A: "#22c55e", B: "#06b6d4", C: "#eab308", D: "#f97316", F: "#ef4444",
};

const ASSESSMENT_COLORS: Record<string, string> = {
  "Quiz": "#818cf8", "Assignment": "#a78bfa", "Mid-Exam": "#f59e0b", "Final Exam": "#3b82f6",
};

const MALE_COLOR    = "#38bdf8";
const FEMALE_COLOR  = "#f472b6";
const PASSING_COLOR = "#22c55e";
const RISK_COLOR    = "#ef4444";

// ─── PDF Export ───────────────────────────────────────────────────────────────

async function exportAnalyticsPDF(
  printRef: React.RefObject<HTMLDivElement>,
  data: AnalyticsData,
  sectionLabel: string
) {
  const element = printRef.current;
  if (!element) return;

  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  // The element is off-screen (left:-9999px) in the real DOM.
  // We reveal it only inside html2canvas's internal clone so it
  // gets fully laid out and painted there, while the page stays unaffected.
  const PRINT_W = 1050;
  const PRINT_H = 660;

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    width:  PRINT_W,
    height: PRINT_H,
    onclone: (_doc, clonedEl) => {
      // Make the element visible and positioned at the origin inside the clone
      clonedEl.style.position = "absolute";
      clonedEl.style.left     = "0";
      clonedEl.style.top      = "0";
      clonedEl.style.width    = `${PRINT_W}px`;
      clonedEl.style.height   = `${PRINT_H}px`;
      clonedEl.style.maxHeight = `${PRINT_H}px`;
      clonedEl.style.overflow  = "hidden";
      clonedEl.style.zIndex    = "1";
    },
  });

  // A4 landscape: 297 × 210 mm
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();  // 297
  const pageH = pdf.internal.pageSize.getHeight(); // 210
  const margin = 8;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;

  // Scale image to fit exactly within one page — never overflow
  const imgAspect = canvas.width / canvas.height;
  let drawW = usableW;
  let drawH = drawW / imgAspect;
  if (drawH > usableH) {
    drawH = usableH;
    drawW = drawH * imgAspect;
  }

  // Centre horizontally
  const offsetX = margin + (usableW - drawW) / 2;

  pdf.addImage(canvas.toDataURL("image/png"), "PNG", offsetX, margin, drawW, drawH);

  const semLabel = data.semesterUsed === "yearly" ? "Yearly" : `Sem${data.semesterUsed}`;
  pdf.save(`Analytics_${sectionLabel.replace(/[^a-zA-Z0-9]/g, "_")}_${semLabel}_${new Date().toISOString().split("T")[0]}.pdf`);
}

// ─── Shared sub-components ────────────────────────────────────────────────────

interface TooltipPayloadItem { name: string; value: number; color?: string }
function ChartTooltip({ active, payload, label, unit = "" }:
  { active?: boolean; payload?: TooltipPayloadItem[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="dk-card rounded-lg px-3 py-2 text-sm shadow-xl" style={{ minWidth: 130 }}>
      <p className="font-semibold mb-1.5 truncate max-w-[200px]" style={{ color: "var(--card-muted)" }}>{label}</p>
      {payload.map((item, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span className="text-xs" style={{ color: item.color ?? "var(--card-muted)" }}>{item.name}</span>
          <span className="font-bold" style={{ color: item.color ?? "var(--card-text)" }}>
            {Number(item.value).toFixed(1)}
            {unit && <span className="font-normal text-xs ml-1" style={{ color: "var(--card-muted)" }}>{unit}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="dk-card rounded-xl p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>{title}</h2>
        {subtitle && <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="dk-card rounded-xl p-6 animate-pulse">
      <div className="flex items-start justify-between mb-4">
        <div className="h-4 w-28 rounded" style={{ background: "var(--card-border)" }} />
        <div className="h-9 w-9 rounded-lg" style={{ background: "var(--card-border)" }} />
      </div>
      <div className="h-9 w-24 rounded mb-2" style={{ background: "var(--card-border)" }} />
      <div className="h-3 w-20 rounded" style={{ background: "var(--card-border)" }} />
    </div>
  );
}

function SkeletonChart({ height = 220 }: { height?: number }) {
  return (
    <div className="dk-card rounded-xl p-5 animate-pulse">
      <div className="h-4 w-36 rounded mb-4" style={{ background: "var(--card-border)" }} />
      <div className="w-full rounded-lg" style={{ height, background: "var(--hover-bg)" }} />
    </div>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center h-40 text-sm" style={{ color: "var(--card-muted)" }}>{label}</div>
  );
}

function MetricCard({ label, value, sublabel, icon, accentBg, accentText }: {
  label: string; value: string; sublabel: string; icon: string; accentBg: string; accentText: string;
}) {
  return (
    <div className="dk-card rounded-xl p-6 flex flex-col gap-3 transition-all duration-200 hover:-translate-y-0.5 shadow-sm">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium" style={{ color: "var(--card-muted)" }}>{label}</p>
        <div className="flex items-center justify-center h-9 w-9 rounded-lg text-lg" style={{ background: accentBg }}>
          {icon}
        </div>
      </div>
      <p className="text-4xl font-bold tracking-tight" style={{ color: accentText }}>{value}</p>
      <p className="text-xs" style={{ color: "var(--card-muted)" }}>{sublabel}</p>
    </div>
  );
}

function GenderDemoCard({ label, total, icon, accentColor, accentBg }: {
  label: string; total: number; icon: string; accentColor: string; accentBg: string;
}) {
  return (
    <div className="dk-card rounded-xl p-5 flex items-center gap-4">
      <div className="flex-shrink-0 flex items-center justify-center w-12 h-12 rounded-xl text-2xl"
        style={{ background: accentBg }}>{icon}</div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--card-muted)" }}>{label}</p>
        <p className="text-3xl font-bold mt-0.5 leading-none" style={{ color: accentColor }}>{total}</p>
        <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>students enrolled</p>
      </div>
    </div>
  );
}

// ─── Chart components ─────────────────────────────────────────────────────────

function GenderPerformanceChart({ genderStats, threshold }: { genderStats: GenderStats; threshold: number }) {
  const data = [
    { category: "Male",   passing: genderStats.malePassing,   atRisk: genderStats.maleAtRisk   },
    { category: "Female", passing: genderStats.femalePassing, atRisk: genderStats.femaleAtRisk },
  ];
  const maxVal = Math.max(genderStats.malePassing, genderStats.maleAtRisk, genderStats.femalePassing, genderStats.femaleAtRisk, 1);
  const yMax = Math.ceil(maxVal / 5) * 5 || 5;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} barGap={4} margin={{ top: 4, right: 16, left: -10, bottom: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--card-border)" strokeDasharray="3 3" />
        <XAxis dataKey="category" tick={{ fill: "var(--card-muted)", fontSize: 12, fontWeight: 600 }}
          tickLine={false} axisLine={{ stroke: "var(--card-border)" }} />
        <YAxis allowDecimals={false} domain={[0, yMax]}
          tick={{ fill: "var(--card-muted)", fontSize: 11 }} tickLine={false} axisLine={false} />
        <Tooltip content={<ChartTooltip unit="students" />} cursor={{ fill: "var(--hover-bg)" }} />
        <Legend iconType="square" iconSize={10}
          formatter={(value: string) => (
            <span style={{ color: "var(--card-muted)", fontSize: 11 }}>
              {value === "passing" ? `≥ ${threshold}%` : `< ${threshold}%`}
            </span>
          )} wrapperStyle={{ paddingTop: 8 }} />
        <Bar dataKey="passing" name="passing" fill={PASSING_COLOR} radius={[4, 4, 0, 0]} maxBarSize={48} />
        <Bar dataKey="atRisk"  name="atRisk"  fill={RISK_COLOR}    radius={[4, 4, 0, 0]} maxBarSize={48} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function SubjectComparisonChart({ data }: { data: SubjectComparisonRow[] }) {
  if (!data.length) return <EmptyChart label="No subject data available" />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 40 }}>
        <CartesianGrid vertical={false} stroke="var(--card-border)" strokeDasharray="3 3" />
        <XAxis dataKey="subjectName" tick={{ fill: "var(--card-muted)", fontSize: 11 }}
          tickLine={false} axisLine={{ stroke: "var(--card-border)" }} angle={-30} textAnchor="end" interval={0} />
        <YAxis domain={[0, 100]} tick={{ fill: "var(--card-muted)", fontSize: 11 }}
          tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}`} />
        <Tooltip content={<ChartTooltip unit="pts" />} cursor={{ fill: "var(--hover-bg)" }} />
        <Bar dataKey="averageScore" name="Avg Score" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={52} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function SectionComparisonChart({ data }: { data: SectionComparisonRow[] }) {
  if (!data.length) return <EmptyChart label="No section data available" />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 40 }}>
        <CartesianGrid vertical={false} stroke="var(--card-border)" strokeDasharray="3 3" />
        <XAxis dataKey="sectionName" tick={{ fill: "var(--card-muted)", fontSize: 11 }}
          tickLine={false} axisLine={{ stroke: "var(--card-border)" }} angle={-30} textAnchor="end" interval={0} />
        <YAxis domain={[0, 100]} tick={{ fill: "var(--card-muted)", fontSize: 11 }}
          tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}`} />
        <Tooltip content={<ChartTooltip unit="pts" />} cursor={{ fill: "var(--hover-bg)" }} />
        <Bar dataKey="averageScore" name="Avg Score" fill="#06b6d4" radius={[4, 4, 0, 0]} maxBarSize={52} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function AssessmentBreakdownChart({ data }: { data: AssessmentBreakdownRow[] }) {
  if (!data.length) return <EmptyChart label="No assessment data available" />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--card-border)" strokeDasharray="3 3" />
        <XAxis dataKey="type" tick={{ fill: "var(--card-muted)", fontSize: 11 }}
          tickLine={false} axisLine={{ stroke: "var(--card-border)" }} />
        <YAxis tick={{ fill: "var(--card-muted)", fontSize: 11 }}
          tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}`} />
        <Tooltip content={<ChartTooltip unit="pts" />} cursor={{ fill: "var(--hover-bg)" }} />
        <Bar dataKey="score" name="Score" radius={[4, 4, 0, 0]} maxBarSize={60}>
          {data.map((entry) => (
            <Cell key={entry.type} fill={ASSESSMENT_COLORS[entry.type] ?? "#64748b"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function GradeDistributionChart({ data }: { data: GradeDistributionRow[] }) {
  if (!data.length) return <EmptyChart label="No grade data available" />;
  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const yMax = Math.ceil(maxCount / 5) * 5 || 5;
  const total = data.reduce((s, d) => s + d.count, 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Bar chart */}
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--card-border)" strokeDasharray="3 3" />
          <XAxis dataKey="grade" tick={{ fill: "var(--card-muted)", fontSize: 13, fontWeight: 600 }}
            tickLine={false} axisLine={{ stroke: "var(--card-border)" }} />
          <YAxis allowDecimals={false} domain={[0, yMax]}
            tick={{ fill: "var(--card-muted)", fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip unit="students" />} cursor={{ fill: "var(--hover-bg)" }} />
          <Bar dataKey="count" name="Students" radius={[4, 4, 0, 0]} maxBarSize={64}>
            {data.map((entry) => (
              <Cell key={entry.grade} fill={GRADE_COLORS[entry.grade] ?? "#64748b"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      {/* Numerical counts breakdown */}
      <div className="grid grid-cols-5 gap-2 pt-3" style={{ borderTop: "1px solid var(--card-border)" }}>
        {data.map((d) => {
          const pct = total > 0 ? Math.round((d.count / total) * 100) : 0;
          const color = GRADE_COLORS[d.grade] ?? "#64748b";
          return (
            <div key={d.grade} className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl"
              style={{ background: `${color}12`, border: `1px solid ${color}30` }}>
              <span className="text-base font-extrabold" style={{ color }}>{d.grade}</span>
              <span className="text-xl font-bold leading-none" style={{ color: "var(--card-text)" }}>{d.count}</span>
              <span className="text-[10px] font-semibold" style={{ color: "var(--card-muted)" }}>
                {d.count === 1 ? "student" : "students"}
              </span>
              <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>{pct}%</span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-right" style={{ color: "var(--card-muted)" }}>
        Total: <strong style={{ color: "var(--card-text)" }}>{total} student{total !== 1 ? "s" : ""}</strong>
        {" "}(one count per student across all subjects)
      </p>
    </div>
  );
}

// ─── Printable Report (hidden, PDF-only) ──────────────────────────────────────

const PrintableReport = React.forwardRef<HTMLDivElement, {
  data: AnalyticsData;
  sectionLabel: string;
  isHomeroomMode: boolean;
}>(function PrintableReport({ data, sectionLabel, isHomeroomMode }, ref) {
  const { summary, charts, thresholdUsed } = data;
  const dist = charts.gradeDistribution;
  const total = dist.reduce((s, d) => s + d.count, 0);

  const GRADE_BG: Record<string, string> = {
    A: "#dcfce7", B: "#cffafe", C: "#fef9c3", D: "#ffedd5", F: "#fee2e2",
  };
  const GRADE_BORDER: Record<string, string> = {
    A: "#86efac", B: "#67e8f9", C: "#fde047", D: "#fdba74", F: "#fca5a5",
  };
  const GRADE_TEXT: Record<string, string> = {
    A: "#15803d", B: "#0e7490", C: "#a16207", D: "#c2410c", F: "#b91c1c",
  };

  const passCount = summary.totalStudents - summary.atRiskCount;

  return (
    <div
      ref={ref}
      style={{
        position: "fixed",
        left: "-9999px",
        top: "0",
        width: "1050px",
        minHeight: "640px",
        maxHeight: "660px",
        fontFamily: "'Segoe UI', Arial, sans-serif",
        background: "#ffffff",
        padding: "24px 28px 18px",
        boxSizing: "border-box",
        overflow: "hidden",
        zIndex: -1,
        pointerEvents: "none",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "18px", fontWeight: 700, color: "#111827" }}>
            {isHomeroomMode ? "Homeroom Class Analytics Report" : "Analytics Report"} — {sectionLabel}
          </h1>
          <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#6b7280" }}>
            {data.semesterUsed === "yearly" ? "Yearly / Cumulative" : `Semester ${data.semesterUsed}`}
            {" · "}Passing threshold: <strong style={{ color: "#d97706" }}>{thresholdUsed}%</strong>
            {" · "}Generated {new Date().toLocaleDateString()}
          </p>
        </div>
        <div style={{ fontSize: "11px", color: "#6b7280", textAlign: "right" }}>
          <span style={{
            background: isHomeroomMode ? "#f0fdf4" : "#eff6ff",
            border: isHomeroomMode ? "1px solid #86efac" : "1px solid #bfdbfe",
            color: isHomeroomMode ? "#15803d" : "#1d4ed8",
            padding: "3px 10px", borderRadius: "999px", fontWeight: 600,
          }}>
            {isHomeroomMode ? "🏠 Homeroom" : "📍"} {sectionLabel}
          </span>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px", marginBottom: "10px" }}>
        {[
          { label: "Total Active Students", value: summary.totalStudents, icon: "👥", bg: "#f5f3ff", border: "#c4b5fd", text: "#7c3aed" },
          { label: "Class Mean Average",    value: `${summary.overallAverage}%`, icon: "📊", bg: "#eff6ff", border: "#93c5fd", text: "#1d4ed8" },
          { label: "Passing",               value: passCount, icon: "✅", bg: "#f0fdf4", border: "#86efac", text: "#15803d" },
          { label: "At-Risk",               value: summary.atRiskCount, icon: "🚨", bg: "#fff1f2", border: "#fca5a5", text: "#be123c" },
        ].map(({ label, value, icon, bg, border, text }) => (
          <div key={label} style={{ background: bg, border: `2px solid ${border}`, borderRadius: "10px", padding: "12px 14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <p style={{ margin: 0, fontSize: "10px", fontWeight: 600, color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.05em" }}>{label}</p>
              <span style={{ fontSize: "16px" }}>{icon}</span>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: "28px", fontWeight: 800, color: text, lineHeight: 1 }}>{value}</p>
          </div>
        ))}
      </div>

      {/* Grade Distribution */}
      <div style={{ border: "2px solid #e5e7eb", borderRadius: "10px", padding: "10px 14px", marginBottom: "10px" }}>
        <p style={{ margin: "0 0 10px", fontSize: "12px", fontWeight: 700, color: "#111827" }}>
          Grade Distribution — Numerical Breakdown
          <span style={{ fontWeight: 400, color: "#6b7280", marginLeft: "6px", fontSize: "11px" }}>
            ({total} student{total !== 1 ? "s" : ""}, one count per student · zero duplicates)
          </span>
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "8px" }}>
          {["A", "B", "C", "D", "F"].map((g) => {
            const row = dist.find((d) => d.grade === g);
            const count = row?.count ?? 0;
            const male   = row?.male   ?? 0;
            const female = row?.female ?? 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={g} style={{
                background: GRADE_BG[g], border: `2px solid ${GRADE_BORDER[g]}`,
                borderRadius: "8px", padding: "8px 6px", textAlign: "center",
              }}>
                <p style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: GRADE_TEXT[g] }}>{g}</p>
                <p style={{ margin: "3px 0 0", fontSize: "22px", fontWeight: 800, color: "#111827", lineHeight: 1 }}>{count}</p>
                <p style={{ margin: "2px 0 0", fontSize: "11px", fontWeight: 700, color: GRADE_TEXT[g] }}>{pct}%</p>
                {/* Gender breakdown per grade — always shown for homeroom clarity */}
                <div style={{ margin: "4px 0 0", display: "flex", justifyContent: "center", gap: "4px" }}>
                  <span style={{ fontSize: "10px", fontWeight: 700, color: "#0369a1", background: "#e0f2fe", borderRadius: "4px", padding: "1px 5px" }}>
                    M: {male}
                  </span>
                  <span style={{ fontSize: "10px", fontWeight: 700, color: "#be185d", background: "#fce7f3", borderRadius: "4px", padding: "1px 5px" }}>
                    F: {female}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Performance Summary Table */}
      <div style={{ border: "2px solid #e5e7eb", borderRadius: "10px", padding: "10px 14px" }}>
        <p style={{ margin: "0 0 10px", fontSize: "12px", fontWeight: 700, color: "#111827" }}>Performance Summary</p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
          <thead>
            <tr style={{ background: "#f9fafb" }}>
              {["Metric", "Value", "Details"].map((h) => (
                <th key={h} style={{ padding: "7px 12px", textAlign: "left", fontWeight: 700, color: "#374151", border: "1px solid #e5e7eb" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              { metric: "Overall Average",  value: `${summary.overallAverage}%`,  detail: "Mean score across all grades in scope" },
              { metric: "Pass Rate",        value: `${summary.passRate}%`,         detail: `Students scoring ≥ ${thresholdUsed}%` },
              { metric: "Passing Students", value: passCount,                      detail: `Above ${thresholdUsed}% threshold` },
              { metric: "At-Risk Students", value: summary.atRiskCount,            detail: `Below ${thresholdUsed}% threshold` },
              { metric: "Total Students",   value: summary.totalStudents,          detail: "Distinct students in section" },
              ...(isHomeroomMode ? [
                { metric: "Male Students",   value: data.genderStats.totalMale,   detail: `Passing: ${data.genderStats.malePassing} · At-Risk: ${data.genderStats.maleAtRisk}` },
                { metric: "Female Students", value: data.genderStats.totalFemale, detail: `Passing: ${data.genderStats.femalePassing} · At-Risk: ${data.genderStats.femaleAtRisk}` },
              ] : []),
            ].map(({ metric, value, detail }, i) => (
              <tr key={metric} style={{ background: i % 2 === 0 ? "#ffffff" : "#f9fafb" }}>
                <td style={{ padding: "7px 12px", fontWeight: 600, color: "#374151", border: "1px solid #e5e7eb" }}>{metric}</td>
                <td style={{ padding: "7px 12px", fontWeight: 800, color: "#111827", border: "1px solid #e5e7eb" }}>{value}</td>
                <td style={{ padding: "7px 12px", color: "#6b7280", border: "1px solid #e5e7eb" }}>{detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

// ─── Main component ───────────────────────────────────────────────────────────

interface Props {
  teacherId: number;
  /**
   * When non-null the teacher is a homeroom teacher.
   * The analytics view locks to this class only and hides cross-section charts.
   */
  homeroomClassId: number | null;
}
const THRESHOLD_DEBOUNCE_MS = 600;

export default function TeacherAnalyticsClient({ teacherId, homeroomClassId }: Props) {
  const { selectedClassId, setSelectedClassId } = useTeacherFilter();

  // ── Homeroom mode: lock the section filter to the homeroom class ──────────
  const isHomeroomMode = homeroomClassId !== null;
  const homeroomClassIdStr = homeroomClassId !== null ? String(homeroomClassId) : null;

  // On first mount (or when homeroomClassId changes), lock to homeroom class.
  const didInitRef = React.useRef(false);
  React.useEffect(() => {
    if (isHomeroomMode && homeroomClassIdStr && !didInitRef.current) {
      didInitRef.current = true;
      setSelectedClassId(homeroomClassIdStr);
    }
  }, [isHomeroomMode, homeroomClassIdStr, setSelectedClassId]);

  const [selectedSubject,  setSelectedSubject]  = useState<string>("ALL");
  const [selectedSemester, setSelectedSemester] = useState<string>("yearly");
  const [threshold,        setThreshold]        = useState<number>(50);
  const [thresholdInput,   setThresholdInput]   = useState<string>("50");
  const [analyticsData,    setAnalyticsData]    = useState<AnalyticsData | null>(null);
  const [loading,          setLoading]          = useState(true);
  const [error,            setError]            = useState<string | null>(null);
  const [exporting,        setExporting]        = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);
  // Ref for the compact hidden print layout — captured by html2canvas for PDF
  const printRef = useRef<HTMLDivElement>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchAnalytics = useCallback(async (committedThreshold: number) => {
    setLoading(true); setError(null);
    try {
      const params = new URLSearchParams({
        teacherId: String(teacherId),
        threshold: String(committedThreshold),
        semester:  selectedSemester,
      });
      // In homeroom mode, allow subject filtering (or aggregate all if "ALL")
      if (selectedSubject !== "ALL") {
        params.set("subjectId", selectedSubject);
      }

      // In homeroom mode always scope to the homeroom class;
      // otherwise respect the header dropdown selection.
      const effectiveSectionId = isHomeroomMode
        ? homeroomClassIdStr ?? selectedClassId
        : selectedClassId;
      if (effectiveSectionId !== "all") params.set("sectionId", effectiveSectionId);
      if (isHomeroomMode) params.set("homeroomMode", "1");

      const res = await fetch(`/api/teacher/analytics?${params.toString()}`);
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setAnalyticsData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  }, [teacherId, selectedSubject, selectedClassId, selectedSemester, isHomeroomMode, homeroomClassIdStr]);

  useEffect(() => { fetchAnalytics(threshold); }, [fetchAnalytics, threshold]);

  const handleThresholdChange = (raw: string) => {
    setThresholdInput(raw);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) setThreshold(parsed);
    }, THRESHOLD_DEBOUNCE_MS);
  };
  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  const subjects        = analyticsData?.filters.subjects ?? [];
  const sections        = analyticsData?.filters.sections ?? [];
  const summary         = analyticsData?.summary;
  const genderStats     = analyticsData?.genderStats;
  const charts          = analyticsData?.charts;
  const activeThreshold = analyticsData?.thresholdUsed ?? threshold;

  const matchedSection = sections.find((s) => String(s.id) === selectedClassId);
  const sectionLabel   = matchedSection
    ? `${matchedSection.name} – Sec ${matchedSection.section}` : "All Sections";

  // In homeroom mode also try to match against the homeroom class ID directly
  // in case the header dropdown hasn't been set yet on first render.
  const homeroomSection = homeroomClassIdStr
    ? sections.find((s) => String(s.id) === homeroomClassIdStr)
    : null;
  const displaySectionLabel = isHomeroomMode && homeroomSection
    ? `${homeroomSection.name} – Sec ${homeroomSection.section}`
    : sectionLabel;

  return (
    <div ref={reportRef} className="space-y-7" style={{ background: "var(--workspace-bg)" }}>

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: "var(--card-text)" }}>
            {isHomeroomMode ? "Homeroom Class Analytics" : "Analytics & Statistics Engine"}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
            {isHomeroomMode
              ? `Section performance insights for ${displaySectionLabel}`
              : "Performance insights across your assigned classes and subjects"}
            {" · "}
            <span className="text-blue-600 dark:text-blue-400">
              {selectedSemester === "yearly" ? "Yearly / Cumulative" : `Semester ${selectedSemester}`}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0 flex-wrap">
          {!loading && (
            <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
              📍 {displaySectionLabel}
            </span>
          )}
          {/* ── Export PDF button ─────────────────────────────────────── */}
          {!loading && analyticsData && (
            <button
              onClick={async () => {
                setExporting(true);
                try { await exportAnalyticsPDF(printRef, analyticsData, displaySectionLabel); }
                finally { setExporting(false); }
              }}
              disabled={exporting}
              className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl transition-colors bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-500/30 hover:bg-red-100 dark:hover:bg-red-500/20 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {exporting
                ? <><Loader2 className="w-4 h-4 animate-spin" />Generating PDF…</>
                : <><Download className="w-4 h-4" />Export PDF</>
              }
            </button>
          )}
        </div>
      </div>

      {/* ── Filter bar ───────────────────────────────────────────────────── */}
      <div className="dk-card rounded-xl p-4 sm:p-5 flex flex-wrap gap-5 items-end">
        <div className="flex flex-col gap-1.5 min-w-[180px]">
          <label htmlFor="subject-filter" className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--card-muted)" }}>Subject</label>
          <select id="subject-filter" value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            disabled={loading || subjects.length === 0}
            className="input-field rounded-lg px-3 py-2 text-sm font-medium">
            <option value="ALL">All Subjects (Section-wide)</option>
            {subjects.map((s) => <option key={s.id} value={String(s.id)}>{s.subject_name}</option>)}
          </select>
          {isHomeroomMode && (
            <p className="text-xs" style={{ color: "var(--card-muted)" }}>
              Filter by subject or view all subjects aggregated
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5 min-w-[180px]">
          <label htmlFor="semester-filter" className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--card-muted)" }}>Semester</label>
          <select id="semester-filter" value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
            disabled={loading}
            className="input-field rounded-lg px-3 py-2 text-sm font-medium">
            <option value="yearly">Yearly / Cumulative</option>
            <option value="1">Semester 1</option>
            <option value="2">Semester 2</option>
          </select>
        </div>

        <div className="flex flex-col gap-1.5 min-w-[180px]">
          <label htmlFor="section-filter" className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--card-muted)" }}>Section</label>
          {isHomeroomMode ? (
            /* Homeroom mode: section is locked — show a read-only badge */
            <div className="input-field rounded-lg px-3 py-2 text-sm font-medium flex items-center gap-2 opacity-80 cursor-not-allowed select-none"
                 style={{ background: "var(--hover-bg)" }}>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 whitespace-nowrap">
                🏠 Homeroom
              </span>
              <span className="truncate text-xs">{displaySectionLabel}</span>
            </div>
          ) : (
            <select id="section-filter" value={selectedClassId} disabled
              className="input-field rounded-lg px-3 py-2 text-sm font-medium opacity-70 cursor-not-allowed">
              <option value="all">All Sections</option>
              {sections.map((s) => <option key={s.id} value={String(s.id)}>{s.name} – Sec {s.section}</option>)}
            </select>
          )}
          <p className="text-xs" style={{ color: "var(--card-muted)" }}>
            {isHomeroomMode ? "Locked to your homeroom section" : "Use the header dropdown to change section"}
          </p>
        </div>

        <div className="flex flex-col gap-1.5 min-w-[180px]">
          <label htmlFor="threshold-input" className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--card-muted)" }}>Performance Threshold (%)</label>
          <div className="relative">
            <input id="threshold-input" type="number" min={0} max={100} step={1}
              value={thresholdInput} onChange={(e) => handleThresholdChange(e.target.value)}
              placeholder="e.g., 50 or 75"
              className="input-field w-full rounded-lg px-3 py-2 pr-10 text-sm font-medium" />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-amber-500 pointer-events-none">%</span>
          </div>
          <p className="text-xs" style={{ color: "var(--card-muted)" }}>
            Active: <span className="font-semibold text-amber-500">{activeThreshold}%</span> pass threshold
          </p>
        </div>

        <div className="flex items-end pb-[22px]">
          <button onClick={() => fetchAnalytics(threshold)} disabled={loading}
            className="btn-primary flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold">
            <span className={loading ? "animate-spin inline-block" : ""}>↻</span>
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>

      {/* ── Error banner ─────────────────────────────────────────────────── */}
      {error && !loading && (
        <div className="rounded-xl px-5 py-4 flex items-center gap-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400" role="alert">
          <span className="text-xl">⚠️</span>
          <div>
            <p className="font-semibold text-sm">Failed to load analytics</p>
            <p className="text-xs mt-0.5">{error}</p>
          </div>
          <button onClick={() => fetchAnalytics(threshold)}
            className="ml-auto text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-800 text-red-700 dark:text-red-200">
            Retry
          </button>
        </div>
      )}

      {/* ── Summary metrics ───────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading ? (
          <><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /></>
        ) : (
          <>
            <MetricCard label="Overall Average" value={`${summary?.overallAverage ?? 0}%`}
              sublabel="Mean score across all grades in scope" icon="📊"
              accentBg="rgba(59,130,246,0.15)" accentText="#3b82f6" />
            <MetricCard label="Pass Rate" value={`${summary?.passRate ?? 0}%`}
              sublabel={`Students scoring ≥ ${activeThreshold}% in scope`} icon="✅"
              accentBg="rgba(16,185,129,0.15)" accentText="#10b981" />
            <MetricCard label="At-Risk Students" value={String(summary?.atRiskCount ?? 0)}
              sublabel={`Students scoring below ${activeThreshold}%`} icon="🚨"
              accentBg="rgba(244,63,94,0.15)" accentText="#f43f5e" />
            <MetricCard label="Total Students" value={String(summary?.totalStudents ?? 0)}
              sublabel="Distinct students in current scope" icon="👥"
              accentBg="rgba(139,92,246,0.15)" accentText="#8b5cf6" />
          </>
        )}
      </div>

      {/* ── Gender demographics ───────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-base font-semibold" style={{ color: "var(--card-text)" }}>
            Gender Demographics &amp; Performance
          </h2>
          {!loading && (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
              Threshold: {activeThreshold}%
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <SkeletonCard /><SkeletonCard /><SkeletonChart height={220} />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <GenderDemoCard label="Total Male Students" total={genderStats?.totalMale ?? 0} icon="👦"
              accentColor={MALE_COLOR} accentBg="rgba(56,189,248,0.12)" />
            <GenderDemoCard label="Total Female Students" total={genderStats?.totalFemale ?? 0} icon="👧"
              accentColor={FEMALE_COLOR} accentBg="rgba(244,114,182,0.12)" />
            <div className="dk-card rounded-xl p-5 flex flex-col justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--card-muted)" }}>Gender Ratio</p>
              {(() => {
                const total = (genderStats?.totalMale ?? 0) + (genderStats?.totalFemale ?? 0);
                const malePct   = total ? Math.round(((genderStats?.totalMale   ?? 0) / total) * 100) : 0;
                const femalePct = total ? 100 - malePct : 0;
                return (
                  <>
                    <div className="w-full h-3 rounded-full overflow-hidden flex" style={{ background: "var(--hover-bg)" }}>
                      <div className="h-full rounded-l-full transition-all duration-500" style={{ width: `${malePct}%`, background: MALE_COLOR }} />
                      <div className="h-full rounded-r-full transition-all duration-500" style={{ width: `${femalePct}%`, background: FEMALE_COLOR }} />
                    </div>
                    <div className="flex justify-between mt-2">
                      <span className="flex items-center gap-1.5 text-xs" style={{ color: "var(--card-muted)" }}>
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ background: MALE_COLOR }} />Male {malePct}%
                      </span>
                      <span className="flex items-center gap-1.5 text-xs" style={{ color: "var(--card-muted)" }}>
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ background: FEMALE_COLOR }} />Female {femalePct}%
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {!loading && genderStats && (
          <div className="mt-6 space-y-4">
            <ChartCard title="Performance by Gender" subtitle={`Pass/At-Risk split at ${activeThreshold}% threshold`}>
              <GenderPerformanceChart genderStats={genderStats} threshold={activeThreshold} />
            </ChartCard>
            <div className="dk-card p-5 space-y-3">
              <div className="grid grid-cols-3 items-center py-3 px-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30">
                <p className="text-xs font-semibold" style={{ color: "var(--card-muted)" }}>Passing</p>
                <div className="text-center"><p className="text-lg font-bold" style={{ color: MALE_COLOR }}>{genderStats.malePassing}</p><p className="text-[10px]" style={{ color: "var(--card-muted)" }}>Male</p></div>
                <div className="text-center"><p className="text-lg font-bold" style={{ color: FEMALE_COLOR }}>{genderStats.femalePassing}</p><p className="text-[10px]" style={{ color: "var(--card-muted)" }}>Female</p></div>
              </div>
              <div className="grid grid-cols-3 items-center py-3 px-2 rounded-lg bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30">
                <p className="text-xs font-semibold" style={{ color: "var(--card-muted)" }}>At-Risk</p>
                <div className="text-center"><p className="text-lg font-bold" style={{ color: MALE_COLOR }}>{genderStats.maleAtRisk}</p><p className="text-[10px]" style={{ color: "var(--card-muted)" }}>Male</p></div>
                <div className="text-center"><p className="text-lg font-bold" style={{ color: FEMALE_COLOR }}>{genderStats.femaleAtRisk}</p><p className="text-[10px]" style={{ color: "var(--card-muted)" }}>Female</p></div>
              </div>
              <div className="grid grid-cols-3 items-center py-3 px-2 rounded-lg" style={{ background: "var(--hover-bg)", border: "1px solid var(--card-border)" }}>
                <p className="text-xs font-semibold" style={{ color: "var(--card-muted)" }}>Total</p>
                <p className="text-lg font-bold text-center" style={{ color: "var(--card-text)" }}>{genderStats.totalMale}</p>
                <p className="text-lg font-bold text-center" style={{ color: "var(--card-text)" }}>{genderStats.totalFemale}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Charts grid ───────────────────────────────────────────────────── */}
      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <SkeletonChart /><SkeletonChart /><SkeletonChart /><SkeletonChart />
        </div>
      ) : charts && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <ChartCard title="Subject Comparison" subtitle="Average total score per subject">
            <SubjectComparisonChart data={charts.subjectComparison} />
            {charts.subjectComparison.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-2 pt-3" style={{ borderTop: "1px solid var(--card-border)" }}>
                <span className="text-xs flex items-center gap-1.5" style={{ color: "var(--card-muted)" }}>
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "#3b82f6" }} />
                  Average Score (out of 100)
                </span>
              </div>
            )}
          </ChartCard>

          {/* Section Comparison — hidden in homeroom mode (single-section view) */}
          {!isHomeroomMode && (
            <ChartCard title="Section Comparison" subtitle="Average scores per class section">
              <SectionComparisonChart data={charts.sectionComparison} />
              {charts.sectionComparison.length > 0 && (
                <div className="flex flex-wrap gap-3 mt-2 pt-3" style={{ borderTop: "1px solid var(--card-border)" }}>
                  <span className="text-xs flex items-center gap-1.5" style={{ color: "var(--card-muted)" }}>
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: "#06b6d4" }} />
                    Average Score (out of 100)
                  </span>
                </div>
              )}
            </ChartCard>
          )}

          <ChartCard title="Assessment Breakdown"
            subtitle={charts.assessmentBreakdown.some(a => a.score > 0) ? "Average actual marks per assessment type" : "No assessment marks recorded yet"}>
            <AssessmentBreakdownChart data={charts.assessmentBreakdown} />
            {charts.assessmentBreakdown.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-2 pt-3" style={{ borderTop: "1px solid var(--card-border)" }}>
                {Object.entries(ASSESSMENT_COLORS).map(([type, color]) => (
                  <span key={type} className="flex items-center gap-1.5 text-xs" style={{ color: "var(--card-muted)" }}>
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{type}
                  </span>
                ))}
              </div>
            )}
          </ChartCard>

          {/* Grade distribution — includes numerical counts */}
          <ChartCard title="Grade Distribution"
            subtitle={`Distinct student count per grade band (${charts.gradeDistribution.reduce((s, d) => s + d.count, 0)} total students)`}>
            <GradeDistributionChart data={charts.gradeDistribution} />
          </ChartCard>
        </div>
      )}

      {/* ── Hidden printable layout — captured by html2canvas for PDF export ── */}
      {analyticsData && (
        <PrintableReport ref={printRef} data={analyticsData} sectionLabel={displaySectionLabel} isHomeroomMode={isHomeroomMode} />
      )}
    </div>
  );
}
