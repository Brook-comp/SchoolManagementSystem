"use client";
import { useEffect, useState } from "react";
import { BarChart2, Lock } from "lucide-react";
import type { GradeScale } from "@/lib/gradingScale";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StudentGrade {
  id:               number;
  test_mark:        number;
  exam_mark:        number;
  total:            number;
  average:          number | null;
  rank:             number | null;
  semester:         string;
  subject_name:     string;
  subject_code:     string;
  class_name:       string;
  section:          string;
  ca_percentage:    number;
  final_percentage: number;
}

interface GradesResponse {
  published:    boolean;
  published_at: string | null;
  grades:       StudentGrade[];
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

function gradeStyle(avg: number): { color: string; background: string; border: string } {
  if (avg >= 80) return { color: "#4ade80", background: "rgba(34,197,94,0.12)",  border: "1px solid rgba(34,197,94,0.25)"  };
  if (avg >= 60) return { color: "#fbbf24", background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.25)" };
  return              { color: "#f87171", background: "rgba(239,68,68,0.12)",  border: "1px solid rgba(239,68,68,0.25)"  };
}

function getBarColor(avg: number): string {
  if (avg >= 80) return "bg-emerald-500";
  if (avg >= 60) return "bg-amber-400";
  return "bg-red-500";
}

// ─── Skeleton row ─────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      {[140, 70, 50, 50, 50, 60, 55, 55, 90].map((w, i) => (
        <td key={i} className="px-4 py-3.5">
          <div className="h-3.5 rounded" style={{ width: w, background: "var(--card-border)" }} />
        </td>
      ))}
    </tr>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function StudentGradesPage() {
  const [resp,     setResp]     = useState<GradesResponse | null>(null);
  const [semester, setSemester] = useState("1");
  const [loading,  setLoading]  = useState(true);
  const [gradingScales, setGradingScales] = useState<GradeScale[]>([]);

  useEffect(() => {
    fetch("/api/admin/grading-scales")
      .then(r => r.ok ? r.json() : [])
      .then((d: GradeScale[]) => { if (Array.isArray(d)) setGradingScales(d); })
      .catch(() => {});
  }, []);

  async function load(sem: string) {
    setLoading(true);
    try {
      const res  = await fetch(`/api/student/grades?semester=${sem}`);
      const data = await res.json() as GradesResponse;
      setResp(data);
    } catch {
      setResp({ published: false, published_at: null, grades: [] });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(semester); }, [semester]);

  const published = resp?.published ?? false;
  const grades    = resp?.grades    ?? [];

  // Derive column labels from the first grade row's weights (default 50/50).
  // All subjects in the same class share the same homeroom config, so using
  // the first row is correct. Falls back to 50/50 when no grades loaded yet.
  const firstGrade     = grades[0];
  const caMax          = firstGrade?.ca_percentage    ?? 50;
  const finalMax       = firstGrade?.final_percentage ?? 50;
  const caLabel        = `CA /${caMax}`;
  const finalLabel     = `Exam /${finalMax}`;

  // Summary stats — only meaningful when published
  const totalAvg = published && grades.length
    ? (grades.reduce((s, g) => s + Number(g.average ?? 0), 0) / grades.length).toFixed(1)
    : null;
  const bestSubject   = published && grades.length
    ? grades.reduce((b, g) => Number(g.average ?? 0) > Number(b.average ?? 0) ? g : b)
    : null;
  const lowestSubject = published && grades.length
    ? grades.reduce((l, g) => Number(g.average ?? 0) < Number(l.average ?? 0) ? g : l)
    : null;

  return (
    <div className="space-y-5">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: "var(--card-text)" }}>
            <BarChart2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            My Grades
          </h1>
          {!loading && grades.length > 0 && (
            <p className="text-sm mt-0.5" style={{ color: "var(--card-muted)" }}>
              {grades[0].class_name} — Section {grades[0].section}
              &nbsp;•&nbsp;Semester {semester}
            </p>
          )}
        </div>
        <select
          className="input-field w-40 flex-shrink-0"
          value={semester}
          onChange={e => setSemester(e.target.value)}
        >
          <option value="1">Semester 1</option>
          <option value="2">Semester 2</option>
        </select>
      </div>

      {/* ── "Not published" notice (shown only when we have raw marks but no avg/rank) */}
      {!loading && !published && grades.length > 0 && (
        <div
          className="flex items-center gap-3 px-4 py-3 rounded-xl border text-sm"
          style={{
            background:  "rgba(251,146,60,0.08)",
            borderColor: "rgba(251,146,60,0.30)",
            color:       "#fb923c",
          }}
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Your raw marks are shown below. Final averages and section ranks will appear
            once your homeroom teacher publishes the report cards.
          </span>
        </div>
      )}

      {/* ── Summary cards (only when published) ─────────────────────────── */}
      {!loading && published && grades.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">

          <div
            className="dk-card text-center py-4"
            style={{ border: "1px solid rgba(16,185,129,0.30)", background: "rgba(16,185,129,0.05)" }}
          >
            <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>
              Overall Avg
            </p>
            <p className="text-3xl font-bold" style={{ color: "#10b981" }}>{totalAvg ?? "—"}</p>
            {totalAvg && (
              <span
                className="text-xs font-bold px-2 py-0.5 rounded-full mt-1 inline-block"
                style={gradeStyle(Number(totalAvg))}
              >
                {getGradeLetter(Number(totalAvg), gradingScales)}
              </span>
            )}
          </div>

          <div className="dk-card text-center py-4">
            <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>
              Subjects
            </p>
            <p className="text-3xl font-bold" style={{ color: "var(--card-text)" }}>{grades.length}</p>
          </div>

          {bestSubject && bestSubject.average != null && (
            <div
              className="dk-card text-center py-4"
              style={{ border: "1px solid rgba(34,197,94,0.30)", background: "rgba(34,197,94,0.05)" }}
            >
              <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>
                Best Subject
              </p>
              <p className="text-sm font-bold truncate px-2" style={{ color: "#4ade80" }}>
                {bestSubject.subject_name}
              </p>
              <p className="text-lg font-bold" style={{ color: "#4ade80" }}>{bestSubject.average}</p>
            </div>
          )}

          {lowestSubject && lowestSubject.average != null && lowestSubject.id !== bestSubject?.id && (
            <div
              className="dk-card text-center py-4"
              style={{ border: "1px solid rgba(251,146,60,0.30)", background: "rgba(251,146,60,0.05)" }}
            >
              <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>
                Needs Attention
              </p>
              <p className="text-sm font-bold truncate px-2" style={{ color: "#fb923c" }}>
                {lowestSubject.subject_name}
              </p>
              <p className="text-lg font-bold" style={{ color: "#fb923c" }}>{lowestSubject.average}</p>
            </div>
          )}
        </div>
      )}

      {/* ── Table card ──────────────────────────────────────────────────── */}
      <div className="dk-card overflow-hidden p-0">

        <div
          className="px-5 py-3.5 flex items-center gap-2"
          style={{ borderBottom: "1px solid var(--card-border)" }}
        >
          <BarChart2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
            {loading
              ? "Loading…"
              : `${grades.length} subject${grades.length !== 1 ? "s" : ""} — Semester ${semester}`}
          </span>
          {!loading && !published && grades.length > 0 && (
            <span
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border"
              style={{
                background:  "rgba(251,146,60,0.10)",
                color:       "#fb923c",
                borderColor: "rgba(251,146,60,0.30)",
              }}
            >
              <Lock className="w-3 h-3" />
              Pending Publication
            </span>
          )}
        </div>

        {loading ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead style={{ borderBottom: "1px solid var(--card-border)" }}>
                <tr style={{ background: "var(--hover-bg)" }}>
                  {["Subject","Code", caLabel, finalLabel, "Total","Average","Grade","Rank","Performance"].map(h => (
                    <th key={h}
                      className="text-left py-3 px-4 text-xs font-semibold uppercase tracking-wide"
                      style={{ color: "var(--card-muted)" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="dk-divide">
                {[1,2,3,4].map(i => <SkeletonRow key={i} />)}
              </tbody>
            </table>
          </div>

        ) : grades.length === 0 ? (
          <div className="text-center py-16" style={{ color: "var(--card-muted)" }}>
            <div className="text-4xl mb-3">📊</div>
            <p className="font-medium" style={{ color: "var(--card-text)" }}>
              No grades for Semester {semester}
            </p>
            <p className="text-sm mt-1">Your teacher hasn&apos;t entered marks yet</p>
          </div>

        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead style={{ borderBottom: "1px solid var(--card-border)" }}>
                  <tr style={{ background: "var(--hover-bg)" }}>
                    {["Subject","Code", caLabel, finalLabel, "Total","Average","Grade","Rank","Performance"].map(h => (
                      <th key={h}
                        className="text-left py-3 px-4 text-xs font-semibold uppercase tracking-wide whitespace-nowrap"
                        style={{ color: "var(--card-muted)" }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="dk-divide">
                  {grades.map(g => {
                    const avg = g.average != null ? Number(g.average) : null;
                    const gs  = avg != null ? gradeStyle(avg) : {};
                    return (
                      <tr key={g.id} className="dk-hover transition-colors">

                        {/* Subject */}
                        <td className="py-3 px-4 font-medium" style={{ color: "var(--card-text)" }}>
                          {g.subject_name}
                        </td>

                        {/* Code */}
                        <td className="py-3 px-4">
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

                        {/* Test / CA */}
                        <td className="py-3 px-4 text-center" style={{ color: "var(--card-muted)" }}
                          title={`CA score out of ${g.ca_percentage}`}>
                          {Number(g.test_mark).toFixed(1)}
                          <span className="text-[10px] ml-0.5 opacity-50">/{g.ca_percentage}</span>
                        </td>

                        {/* Exam / Final */}
                        <td className="py-3 px-4 text-center" style={{ color: "var(--card-muted)" }}
                          title={`Final exam score out of ${g.final_percentage}`}>
                          {Number(g.exam_mark).toFixed(1)}
                          <span className="text-[10px] ml-0.5 opacity-50">/{g.final_percentage}</span>
                        </td>

                        {/* Total */}
                        <td className="py-3 px-4 text-center font-semibold" style={{ color: "var(--card-text)" }}>
                          {Number(g.total).toFixed(1)}
                        </td>

                        {/* Average */}
                        <td className="py-3 px-4 text-center">
                          {avg != null ? (
                            <span className="font-bold text-sm px-2.5 py-0.5 rounded-full" style={gs}>
                              {avg.toFixed(2)}
                            </span>
                          ) : (
                            <span
                              className="text-xs px-2 py-0.5 rounded-full border"
                              style={{
                                color:       "#fb923c",
                                background:  "rgba(251,146,60,0.08)",
                                borderColor: "rgba(251,146,60,0.25)",
                              }}
                            >
                              Pending
                            </span>
                          )}
                        </td>

                        {/* Grade */}
                        <td className="py-3 px-4 text-center">
                          {avg != null ? (
                            <span className="font-bold text-sm px-2.5 py-1 rounded-md" style={gs}>
                              {getGradeLetter(avg, gradingScales)}
                            </span>
                          ) : (
                            <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>
                          )}
                        </td>

                        {/* Rank */}
                        <td className="py-3 px-4 text-center">
                          {g.rank != null ? (
                            <span
                              className="text-xs font-bold px-2 py-0.5 rounded-full"
                              style={{
                                background: "rgba(16,185,129,0.12)",
                                color:      "#10b981",
                                border:     "1px solid rgba(16,185,129,0.25)",
                              }}
                            >
                              #{g.rank}
                            </span>
                          ) : (
                            <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>
                          )}
                        </td>

                        {/* Performance bar */}
                        <td className="py-3 px-4">
                          {avg != null ? (
                            <div className="flex items-center gap-2">
                              <div
                                className="flex-1 rounded-full h-2 min-w-[60px]"
                                style={{ background: "var(--hover-bg-strong, #1e293b)" }}
                              >
                                <div
                                  className={`h-2 rounded-full transition-all ${getBarColor(avg)}`}
                                  style={{ width: `${Math.min(avg, 100)}%` }}
                                />
                              </div>
                              <span className="text-xs w-8 text-right" style={{ color: "var(--card-muted)" }}>
                                {avg.toFixed(0)}%
                              </span>
                            </div>
                          ) : (
                            <div
                              className="flex-1 rounded-full h-2"
                              style={{ background: "var(--card-border)", opacity: 0.4 }}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer */}
            <div
              className="px-5 py-3 text-xs"
              style={{ borderTop: "1px solid var(--card-border)", color: "var(--card-muted)" }}
            >
              {grades.length} subject{grades.length !== 1 ? "s" : ""} — Semester {semester}
              {!published && (
                <span className="ml-2 text-amber-400/80">
                  · Final averages and ranks will appear after report cards are published
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
