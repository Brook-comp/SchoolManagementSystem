"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useTeacherFilter } from "@/context/TeacherFilterContext";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  Legend,
} from "recharts";

// ─── API response types ───────────────────────────────────────────────────────

interface SubjectFilter  { id: number; subject_name: string; subject_code: string }
interface SectionFilter  { id: number; name: string; section: string }

interface AnalyticsSummary {
  overallAverage: number;
  passRate:       number;
  atRiskCount:    number;
  totalStudents:  number;
}

interface GenderStats {
  totalMale:     number;
  totalFemale:   number;
  malePassing:   number;
  femalePassing: number;
  maleAtRisk:    number;
  femaleAtRisk:  number;
}

interface SubjectComparisonRow   { subjectName:  string; averageScore: number }
interface SectionComparisonRow   { sectionName:  string; averageScore: number }
interface AssessmentBreakdownRow { type: string; score: number }
interface GradeDistributionRow   { grade: "A" | "B" | "C" | "D" | "F"; count: number }

interface AnalyticsCharts {
  subjectComparison:   SubjectComparisonRow[];
  sectionComparison:   SectionComparisonRow[];
  assessmentBreakdown: AssessmentBreakdownRow[];
  gradeDistribution:   GradeDistributionRow[];
}

interface AnalyticsData {
  thresholdUsed: number;
  filters: { subjects: SubjectFilter[]; sections: SectionFilter[] };
  summary: AnalyticsSummary;
  genderStats: GenderStats;
  charts: AnalyticsCharts;
}

// ─── Theme constants ──────────────────────────────────────────────────────────

const CARD_BG      = "#1e293b";
const CARD_BORDER  = "#334155";
const GRID_STROKE  = "#334155";
const AXIS_COLOR   = "#64748b";
const TOOLTIP_BG   = "#0f172a";
const TOOLTIP_TEXT = "#f8fafc";

const GRADE_COLORS: Record<string, string> = {
  A: "#22c55e", B: "#06b6d4", C: "#eab308", D: "#f97316", F: "#ef4444",
};

const ASSESSMENT_COLORS: Record<string, string> = {
  "Quiz":       "#818cf8",
  "Assignment": "#a78bfa",
  "Mid-Exam":   "#f59e0b",
  "Final Exam": "#3b82f6",
};

// Gender palette
const MALE_COLOR    = "#38bdf8"; // sky-400
const FEMALE_COLOR  = "#f472b6"; // pink-400
const PASSING_COLOR = "#22c55e"; // green-500
const RISK_COLOR    = "#ef4444"; // red-500

// ─── Shared dark tooltip ──────────────────────────────────────────────────────

interface TooltipPayloadItem { name: string; value: number; color?: string }

interface DarkTooltipProps {
  active?:  boolean;
  payload?: TooltipPayloadItem[];
  label?:   string;
  unit?:    string;
}

function DarkTooltip({ active, payload, label, unit = "" }: DarkTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-lg px-3 py-2 text-sm shadow-xl"
      style={{ background: TOOLTIP_BG, color: TOOLTIP_TEXT, border: `1px solid ${CARD_BORDER}`, minWidth: 130 }}
    >
      <p className="font-semibold mb-1.5 truncate max-w-[200px]" style={{ color: "#94a3b8" }}>
        {label}
      </p>
      {payload.map((item, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <span className="text-xs" style={{ color: item.color ?? "#94a3b8" }}>{item.name}</span>
          <span className="font-bold" style={{ color: item.color ?? TOOLTIP_TEXT }}>
            {Number(item.value).toFixed(1)}
            {unit && <span className="font-normal text-xs ml-1" style={{ color: "#64748b" }}>{unit}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Chart card wrapper ───────────────────────────────────────────────────────

function ChartCard({
  title, subtitle, children,
}: {
  title: string; subtitle?: string; children: React.ReactNode
}) {
  return (
    <div
      className="rounded-xl p-5 flex flex-col gap-4"
      style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}
    >
      <div>
        <h2 className="text-sm font-semibold" style={{ color: "#f1f5f9" }}>{title}</h2>
        {subtitle && <p className="text-xs mt-0.5" style={{ color: AXIS_COLOR }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

// ─── Skeleton variants ────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="rounded-xl p-6 animate-pulse" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
      <div className="flex items-start justify-between mb-4">
        <div className="h-4 w-28 rounded" style={{ background: CARD_BORDER }} />
        <div className="h-9 w-9 rounded-lg"  style={{ background: CARD_BORDER }} />
      </div>
      <div className="h-9 w-24 rounded mb-2" style={{ background: CARD_BORDER }} />
      <div className="h-3 w-20 rounded"      style={{ background: CARD_BORDER }} />
    </div>
  );
}

function SkeletonChart({ height = 220 }: { height?: number }) {
  return (
    <div className="rounded-xl p-5 animate-pulse" style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}>
      <div className="h-4 w-36 rounded mb-4" style={{ background: CARD_BORDER }} />
      <div className="w-full rounded-lg" style={{ height, background: "#162032" }} />
    </div>
  );
}

// ─── Metric card ─────────────────────────────────────────────────────────────

interface MetricCardProps {
  label: string; value: string; sublabel: string;
  icon: string; accentBg: string; accentText: string;
  accentColor?: string; // kept for call-site compat
}

function MetricCard({ label, value, sublabel, icon, accentBg, accentText }: MetricCardProps) {
  return (
    <div
      className="rounded-xl p-6 flex flex-col gap-3 transition-all duration-200 hover:-translate-y-0.5"
      style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}`, boxShadow: "0 4px 24px rgba(0,0,0,0.25)" }}
    >
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium" style={{ color: "#94a3b8" }}>{label}</p>
        <div className="flex items-center justify-center h-9 w-9 rounded-lg text-lg" style={{ background: accentBg }}>
          {icon}
        </div>
      </div>
      <p className="text-4xl font-bold tracking-tight" style={{ color: accentText }}>{value}</p>
      <p className="text-xs" style={{ color: "#64748b" }}>{sublabel}</p>
    </div>
  );
}

// ─── Gender demographic mini-card ────────────────────────────────────────────

function GenderDemoCard({
  label, total, icon, accentColor, accentBg,
}: {
  label: string; total: number; icon: string; accentColor: string; accentBg: string;
}) {
  return (
    <div
      className="rounded-xl p-5 flex items-center gap-4"
      style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}
    >
      <div
        className="flex-shrink-0 flex items-center justify-center w-12 h-12 rounded-xl text-2xl"
        style={{ background: accentBg }}
      >
        {icon}
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: AXIS_COLOR }}>
          {label}
        </p>
        <p className="text-3xl font-bold mt-0.5 leading-none" style={{ color: accentColor }}>
          {total}
        </p>
        <p className="text-xs mt-1" style={{ color: "#475569" }}>students enrolled</p>
      </div>
    </div>
  );
}

// ─── Gender performance grouped bar chart ────────────────────────────────────

interface GenderPerfProps {
  genderStats: GenderStats;
  threshold: number;
}

function GenderPerformanceChart({ genderStats, threshold }: GenderPerfProps) {
  // Shape data so Recharts can render two grouped bars per category
  const data = [
    {
      category: "Male",
      passing:  genderStats.malePassing,
      atRisk:   genderStats.maleAtRisk,
    },
    {
      category: "Female",
      passing:  genderStats.femalePassing,
      atRisk:   genderStats.femaleAtRisk,
    },
  ];

  const maxVal = Math.max(
    genderStats.malePassing,
    genderStats.maleAtRisk,
    genderStats.femalePassing,
    genderStats.femaleAtRisk,
    1,
  );
  const yMax = Math.ceil(maxVal / 5) * 5 || 5;

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} barGap={4} margin={{ top: 4, right: 16, left: -10, bottom: 8 }}>
        <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeDasharray="3 3" />
        <XAxis
          dataKey="category"
          tick={{ fill: AXIS_COLOR, fontSize: 12, fontWeight: 600 }}
          tickLine={false}
          axisLine={{ stroke: CARD_BORDER }}
        />
        <YAxis
          allowDecimals={false}
          domain={[0, yMax]}
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          content={<DarkTooltip unit="students" />}
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
        />
        <Legend
          iconType="square"
          iconSize={10}
          formatter={(value: string) => (
            <span style={{ color: "#94a3b8", fontSize: 11 }}>
              {value === "passing" ? `≥ ${threshold}%` : `< ${threshold}%`}
            </span>
          )}
          wrapperStyle={{ paddingTop: 8 }}
        />
        <Bar
          dataKey="passing"
          name="passing"
          fill={PASSING_COLOR}
          radius={[4, 4, 0, 0]}
          maxBarSize={48}
        />
        <Bar
          dataKey="atRisk"
          name="atRisk"
          fill={RISK_COLOR}
          radius={[4, 4, 0, 0]}
          maxBarSize={48}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Chart 1 – Subject Comparison ────────────────────────────────────────────

function SubjectComparisonChart({ data }: { data: SubjectComparisonRow[] }) {
  if (!data.length) return <EmptyChart label="No subject data available" />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 40 }}>
        <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeDasharray="3 3" />
        <XAxis
          dataKey="subjectName"
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false}
          axisLine={{ stroke: CARD_BORDER }}
          angle={-30} textAnchor="end" interval={0}
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false} axisLine={false}
          tickFormatter={(v: number) => `${v}`}
        />
        <Tooltip content={<DarkTooltip unit="pts" />} cursor={{ fill: "rgba(59,130,246,0.07)" }} />
        <Bar dataKey="averageScore" name="Avg Score" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={52} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Chart 2 – Section Comparison ────────────────────────────────────────────

function SectionComparisonChart({ data }: { data: SectionComparisonRow[] }) {
  if (!data.length) return <EmptyChart label="No section data available" />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 40 }}>
        <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeDasharray="3 3" />
        <XAxis
          dataKey="sectionName"
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false}
          axisLine={{ stroke: CARD_BORDER }}
          angle={-30} textAnchor="end" interval={0}
        />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false} axisLine={false}
          tickFormatter={(v: number) => `${v}`}
        />
        <Tooltip content={<DarkTooltip unit="pts" />} cursor={{ fill: "rgba(6,182,212,0.07)" }} />
        <Bar dataKey="averageScore" name="Avg Score" fill="#06b6d4" radius={[4, 4, 0, 0]} maxBarSize={52} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Chart 3 – Assessment Breakdown ──────────────────────────────────────────

function AssessmentBreakdownChart({ data }: { data: AssessmentBreakdownRow[] }) {
  if (!data.length) return <EmptyChart label="No assessment data available" />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 8 }}>
        <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeDasharray="3 3" />
        <XAxis
          dataKey="type"
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false} axisLine={{ stroke: CARD_BORDER }}
        />
        <YAxis
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false} axisLine={false}
          tickFormatter={(v: number) => `${v}`}
        />
        <Tooltip content={<DarkTooltip unit="pts" />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <Bar dataKey="score" name="Score" radius={[4, 4, 0, 0]} maxBarSize={60}>
          {data.map((entry) => (
            <Cell key={entry.type} fill={ASSESSMENT_COLORS[entry.type] ?? "#64748b"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Chart 4 – Grade Distribution ────────────────────────────────────────────

function GradeDistributionChart({ data }: { data: GradeDistributionRow[] }) {
  if (!data.length) return <EmptyChart label="No grade data available" />;
  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const yMax     = Math.ceil(maxCount / 5) * 5 || 5;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 16, left: -10, bottom: 8 }}>
        <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeDasharray="3 3" />
        <XAxis
          dataKey="grade"
          tick={{ fill: AXIS_COLOR, fontSize: 13, fontWeight: 600 }}
          tickLine={false} axisLine={{ stroke: CARD_BORDER }}
        />
        <YAxis
          allowDecimals={false} domain={[0, yMax]}
          tick={{ fill: AXIS_COLOR, fontSize: 11 }}
          tickLine={false} axisLine={false}
        />
        <Tooltip content={<DarkTooltip unit="students" />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
        <Bar dataKey="count" name="Students" radius={[4, 4, 0, 0]} maxBarSize={64}>
          {data.map((entry) => (
            <Cell key={entry.grade} fill={GRADE_COLORS[entry.grade] ?? "#64748b"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ─── Shared empty state ───────────────────────────────────────────────────────

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center h-48 text-sm" style={{ color: AXIS_COLOR }}>
      {label}
    </div>
  );
}

// ─── Main client component ────────────────────────────────────────────────────

interface Props { teacherId: number }

// Debounce delay for threshold typing (ms) — avoids firing a request on every keystroke
const THRESHOLD_DEBOUNCE_MS = 600;

export default function TeacherAnalyticsClient({ teacherId }: Props) {
  const { selectedClassId } = useTeacherFilter();

  // ── State ──────────────────────────────────────────────────────────────
  const [selectedSubject,   setSelectedSubject]   = useState<string>("ALL");
  const [threshold,         setThreshold]         = useState<number>(50);
  const [thresholdInput,    setThresholdInput]     = useState<string>("50");
  const [analyticsData,     setAnalyticsData]     = useState<AnalyticsData | null>(null);
  const [loading,           setLoading]           = useState(true);
  const [error,             setError]             = useState<string | null>(null);

  // Debounce ref — stores the timeout ID so we can cancel on rapid input
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Fetch ──────────────────────────────────────────────────────────────
  const fetchAnalytics = useCallback(async (committedThreshold: number) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        teacherId: String(teacherId),
        threshold: String(committedThreshold),
      });
      if (selectedSubject !== "ALL") params.set("subjectId", selectedSubject);
      if (selectedClassId !== "all") params.set("sectionId", selectedClassId);

      const res = await fetch(`/api/teacher/analytics?${params.toString()}`);
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data: AnalyticsData = await res.json();
      setAnalyticsData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  }, [teacherId, selectedSubject, selectedClassId]);

  // Re-fetch whenever subject, section, or committed threshold changes
  useEffect(() => {
    fetchAnalytics(threshold);
  }, [fetchAnalytics, threshold]);

  // ── Threshold input handler with debounce ──────────────────────────────
  const handleThresholdChange = (raw: string) => {
    setThresholdInput(raw);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
        setThreshold(parsed);
      }
    }, THRESHOLD_DEBOUNCE_MS);
  };

  // Cleanup on unmount
  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  // ── Derived values ─────────────────────────────────────────────────────
  const subjects     = analyticsData?.filters.subjects ?? [];
  const sections     = analyticsData?.filters.sections ?? [];
  const summary      = analyticsData?.summary;
  const genderStats  = analyticsData?.genderStats;
  const charts       = analyticsData?.charts;

  // The threshold the API actually used (echoed back) — used in labels
  const activeThreshold = analyticsData?.thresholdUsed ?? threshold;

  const matchedSection = sections.find((s) => String(s.id) === selectedClassId);
  const sectionLabel   = matchedSection
    ? `${matchedSection.name} – Sec ${matchedSection.section}`
    : "All Sections";

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="space-y-7" style={{ color: TOOLTIP_TEXT }}>

      {/* ── Page header ────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ color: TOOLTIP_TEXT }}>
            Analytics &amp; Statistics Engine
          </h1>
          <p className="text-sm mt-1" style={{ color: AXIS_COLOR }}>
            Performance insights across your assigned classes and subjects
          </p>
        </div>
        {!loading && (
          <span
            className="self-start sm:self-center text-xs font-semibold px-3 py-1.5 rounded-full"
            style={{ background: "#1e3a5f", color: "#93c5fd", border: "1px solid #1d4ed8" }}
          >
            📍 {sectionLabel}
          </span>
        )}
      </div>

      {/* ── Filter bar ─────────────────────────────────────────────────── */}
      <div
        className="rounded-xl p-4 sm:p-5 flex flex-wrap gap-5 items-end"
        style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}
      >
        {/* Subject */}
        <div className="flex flex-col gap-1.5 min-w-[180px]">
          <label
            htmlFor="subject-filter"
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: AXIS_COLOR }}
          >
            Subject
          </label>
          <select
            id="subject-filter"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            disabled={loading || subjects.length === 0}
            className="rounded-lg px-3 py-2 text-sm font-medium appearance-none cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
            style={{ background: TOOLTIP_BG, color: TOOLTIP_TEXT, border: `1px solid ${CARD_BORDER}` }}
          >
            <option value="ALL">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={String(s.id)}>{s.subject_name}</option>
            ))}
          </select>
        </div>

        {/* Section — read-only mirror of global header context */}
        <div className="flex flex-col gap-1.5 min-w-[180px]">
          <label
            htmlFor="section-filter"
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: AXIS_COLOR }}
          >
            Section
          </label>
          <select
            id="section-filter"
            value={selectedClassId}
            disabled
            className="rounded-lg px-3 py-2 text-sm font-medium appearance-none cursor-not-allowed opacity-70"
            style={{ background: TOOLTIP_BG, color: TOOLTIP_TEXT, border: `1px solid ${CARD_BORDER}` }}
            aria-describedby="section-filter-hint"
          >
            <option value="all">All Sections</option>
            {sections.map((s) => (
              <option key={s.id} value={String(s.id)}>{s.name} – Sec {s.section}</option>
            ))}
          </select>
          <p id="section-filter-hint" className="text-xs" style={{ color: "#475569" }}>
            Use the header dropdown to change section
          </p>
        </div>

        {/* ── Threshold input ─────────────────────────────────────────── */}
        <div className="flex flex-col gap-1.5 min-w-[180px]">
          <label
            htmlFor="threshold-input"
            className="text-xs font-semibold uppercase tracking-wider"
            style={{ color: AXIS_COLOR }}
          >
            Performance Threshold (%)
          </label>
          <div className="relative">
            <input
              id="threshold-input"
              type="number"
              min={0}
              max={100}
              step={1}
              value={thresholdInput}
              onChange={(e) => handleThresholdChange(e.target.value)}
              placeholder="e.g., 50 or 75"
              className="w-full rounded-lg px-3 py-2 pr-10 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500"
              style={{
                background:  TOOLTIP_BG,
                color:       TOOLTIP_TEXT,
                border:      `1px solid ${CARD_BORDER}`,
                // Remove browser spin arrows for cleaner look
                MozAppearance: "textfield",
              } as React.CSSProperties}
              aria-label="Performance pass/fail threshold percentage"
            />
            {/* Inline % suffix badge */}
            <span
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold pointer-events-none"
              style={{ color: "#f59e0b" }}
            >
              %
            </span>
          </div>
          {/* Live indicator showing the committed threshold */}
          <p className="text-xs" style={{ color: "#475569" }}>
            Active:{" "}
            <span className="font-semibold" style={{ color: "#fbbf24" }}>
              {activeThreshold}%
            </span>{" "}
            pass threshold
          </p>
        </div>

        {/* Refresh */}
        <div className="flex items-end pb-[22px]">
          <button
            onClick={() => fetchAnalytics(threshold)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: loading ? "#1e3a5f" : "#1d4ed8",
              color:      TOOLTIP_TEXT,
              border:     "1px solid #2563eb",
            }}
            aria-label="Refresh analytics data"
          >
            <span className={loading ? "animate-spin inline-block" : ""}>↻</span>
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>

      {/* ── Error banner ───────────────────────────────────────────────── */}
      {error && !loading && (
        <div
          className="rounded-xl px-5 py-4 flex items-center gap-3"
          style={{ background: "#1f0e0e", border: "1px solid #7f1d1d", color: "#fca5a5" }}
          role="alert"
        >
          <span className="text-xl">⚠️</span>
          <div>
            <p className="font-semibold text-sm">Failed to load analytics</p>
            <p className="text-xs mt-0.5" style={{ color: "#f87171" }}>{error}</p>
          </div>
          <button
            onClick={() => fetchAnalytics(threshold)}
            className="ml-auto text-xs font-semibold px-3 py-1.5 rounded-lg"
            style={{ background: "#7f1d1d", color: "#fecaca" }}
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Summary metric cards ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading ? (
          <><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /></>
        ) : (
          <>
            <MetricCard
              label="Overall Average"
              value={`${summary?.overallAverage ?? 0}%`}
              sublabel="Mean score across all grades in scope"
              icon="📊"
              accentBg="rgba(59,130,246,0.15)"
              accentText="#93c5fd"
            />
            <MetricCard
              label="Pass Rate"
              value={`${summary?.passRate ?? 0}%`}
              sublabel={`Students scoring ≥ ${activeThreshold}% in scope`}
              icon="✅"
              accentBg="rgba(16,185,129,0.15)"
              accentText="#6ee7b7"
            />
            <MetricCard
              label="At-Risk Students"
              value={String(summary?.atRiskCount ?? 0)}
              sublabel={`Students scoring below ${activeThreshold}%`}
              icon="🚨"
              accentBg="rgba(244,63,94,0.15)"
              accentText="#fda4af"
            />
            <MetricCard
              label="Total Students"
              value={String(summary?.totalStudents ?? 0)}
              sublabel="Distinct students in current scope"
              icon="👥"
              accentBg="rgba(139,92,246,0.15)"
              accentText="#c4b5fd"
            />
          </>
        )}
      </div>

      {/* ── Gender demographics ─────────────────────────────────────────── */}
      <div>
        {/* Section heading */}
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-base font-semibold" style={{ color: "#e2e8f0" }}>
            Gender Demographics &amp; Performance
          </h2>
          {/* Active threshold pill */}
          {!loading && (
            <span
              className="text-xs font-semibold px-2.5 py-1 rounded-full"
              style={{ background: "rgba(251,191,36,0.12)", color: "#fbbf24", border: "1px solid rgba(251,191,36,0.25)" }}
            >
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

            {/* Total Male */}
            <GenderDemoCard
              label="Total Male Students"
              total={genderStats?.totalMale ?? 0}
              icon="👦"
              accentColor={MALE_COLOR}
              accentBg="rgba(56,189,248,0.12)"
            />

            {/* Total Female */}
            <GenderDemoCard
              label="Total Female Students"
              total={genderStats?.totalFemale ?? 0}
              icon="👧"
              accentColor={FEMALE_COLOR}
              accentBg="rgba(244,114,182,0.12)"
            />

            {/* Male vs Female split text card */}
            <div
              className="rounded-xl p-5 flex flex-col justify-between"
              style={{ background: CARD_BG, border: `1px solid ${CARD_BORDER}` }}
            >
              <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: AXIS_COLOR }}>
                Gender Ratio
              </p>
              {(() => {
                const total  = (genderStats?.totalMale ?? 0) + (genderStats?.totalFemale ?? 0);
                const malePct   = total ? Math.round(((genderStats?.totalMale   ?? 0) / total) * 100) : 0;
                const femalePct = total ? 100 - malePct : 0;
                return (
                  <>
                    {/* Stacked progress bar */}
                    <div className="w-full h-3 rounded-full overflow-hidden flex" style={{ background: "#0f172a" }}>
                      <div
                        className="h-full rounded-l-full transition-all duration-500"
                        style={{ width: `${malePct}%`, background: MALE_COLOR }}
                      />
                      <div
                        className="h-full rounded-r-full transition-all duration-500"
                        style={{ width: `${femalePct}%`, background: FEMALE_COLOR }}
                      />
                    </div>
                    <div className="flex justify-between mt-2">
                      <span className="text-xs font-semibold" style={{ color: MALE_COLOR }}>
                        ♂ {malePct}%
                      </span>
                      <span className="text-xs font-semibold" style={{ color: FEMALE_COLOR }}>
                        {femalePct}% ♀
                      </span>
                    </div>
                    <p className="text-xs mt-1 text-center" style={{ color: "#475569" }}>
                      {total} total students
                    </p>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* ── Gender performance breakdown ────────────────────────────────── */}
      {!loading && genderStats && (
        <ChartCard
          title="Gender Performance Breakdown"
          subtitle={`Students scoring ≥ ${activeThreshold}% vs At-Risk (< ${activeThreshold}%) by gender`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Left: grouped bar chart */}
            <div>
              <GenderPerformanceChart genderStats={genderStats} threshold={activeThreshold} />
            </div>

            {/* Right: detailed metric breakdown table */}
            <div className="flex flex-col justify-center gap-3">
              {/* Column headers */}
              <div className="grid grid-cols-3 text-xs font-semibold uppercase tracking-wider pb-2"
                style={{ color: AXIS_COLOR, borderBottom: `1px solid ${CARD_BORDER}` }}>
                <span></span>
                <span className="text-center" style={{ color: MALE_COLOR }}>♂ Male</span>
                <span className="text-center" style={{ color: FEMALE_COLOR }}>♀ Female</span>
              </div>

              {/* Passing row */}
              <div
                className="grid grid-cols-3 items-center py-3 px-2 rounded-lg"
                style={{ background: "rgba(34,197,94,0.07)", border: "1px solid rgba(34,197,94,0.15)" }}
              >
                <div>
                  <p className="text-xs font-semibold" style={{ color: PASSING_COLOR }}>
                    ≥ {activeThreshold}%
                  </p>
                  <p className="text-[10px] mt-0.5" style={{ color: "#4b5563" }}>Passing</p>
                </div>
                <p className="text-center text-2xl font-bold" style={{ color: MALE_COLOR }}>
                  {genderStats.malePassing}
                </p>
                <p className="text-center text-2xl font-bold" style={{ color: FEMALE_COLOR }}>
                  {genderStats.femalePassing}
                </p>
              </div>

              {/* At-Risk row */}
              <div
                className="grid grid-cols-3 items-center py-3 px-2 rounded-lg"
                style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.15)" }}
              >
                <div>
                  <p className="text-xs font-semibold" style={{ color: RISK_COLOR }}>
                    &lt; {activeThreshold}%
                  </p>
                  <p className="text-[10px] mt-0.5" style={{ color: "#4b5563" }}>At-Risk</p>
                </div>
                <p className="text-center text-2xl font-bold" style={{ color: MALE_COLOR }}>
                  {genderStats.maleAtRisk}
                </p>
                <p className="text-center text-2xl font-bold" style={{ color: FEMALE_COLOR }}>
                  {genderStats.femaleAtRisk}
                </p>
              </div>

              {/* Total row */}
              <div
                className="grid grid-cols-3 items-center py-3 px-2 rounded-lg"
                style={{ background: "rgba(100,116,139,0.07)", border: `1px solid ${CARD_BORDER}` }}
              >
                <p className="text-xs font-semibold" style={{ color: AXIS_COLOR }}>Total</p>
                <p className="text-center text-2xl font-bold" style={{ color: MALE_COLOR }}>
                  {genderStats.totalMale}
                </p>
                <p className="text-center text-2xl font-bold" style={{ color: FEMALE_COLOR }}>
                  {genderStats.totalFemale}
                </p>
              </div>
            </div>
          </div>
        </ChartCard>
      )}

      {/* Skeleton for gender perf card while loading */}
      {loading && <SkeletonChart height={260} />}

      {/* ── Charts row 1: Subject + Section ────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <><SkeletonChart height={280} /><SkeletonChart height={280} /></>
        ) : (
          <>
            <ChartCard
              title="Subject Comparison"
              subtitle="Average total score per subject across all sections"
            >
              <SubjectComparisonChart data={charts?.subjectComparison ?? []} />
            </ChartCard>
            <ChartCard
              title="Section Comparison"
              subtitle="Average total score per class section"
            >
              <SectionComparisonChart data={charts?.sectionComparison ?? []} />
            </ChartCard>
          </>
        )}
      </div>

      {/* ── Charts row 2: Assessment Breakdown + Grade Distribution ──────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <><SkeletonChart height={280} /><SkeletonChart height={280} /></>
        ) : (
          <>
            <ChartCard
              title="Assessment Breakdown"
              subtitle="Mean score per assessment type within current scope"
            >
              <AssessmentBreakdownChart data={charts?.assessmentBreakdown ?? []} />
              <div className="flex flex-wrap gap-3 mt-1">
                {Object.entries(ASSESSMENT_COLORS).map(([type, color]) => (
                  <span key={type} className="flex items-center gap-1.5 text-xs" style={{ color: AXIS_COLOR }}>
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
                    {type}
                  </span>
                ))}
              </div>
            </ChartCard>

            <ChartCard
              title="Grade Distribution"
              subtitle="Student count per grade bracket (Ethiopian A–F standard)"
            >
              <GradeDistributionChart data={charts?.gradeDistribution ?? []} />
              <div className="flex flex-wrap gap-3 mt-1">
                {(["A","B","C","D","F"] as const).map((g) => (
                  <span key={g} className="flex items-center gap-1.5 text-xs" style={{ color: AXIS_COLOR }}>
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: GRADE_COLORS[g] }} />
                    {g} {g === "A" ? "≥90" : g === "B" ? "80–89" : g === "C" ? "70–79" : g === "D" ? "50–69" : "<50"}
                  </span>
                ))}
              </div>
            </ChartCard>
          </>
        )}
      </div>

    </div>
  );
}
