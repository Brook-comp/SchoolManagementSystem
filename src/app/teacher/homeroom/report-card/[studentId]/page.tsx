"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter }         from "next/navigation";
import {
  Printer, ArrowLeft, Loader2, AlertCircle,
  BookOpen, MessageSquare,
} from "lucide-react";
import type { ReportCardPayload }
  from "@/app/api/teacher/homeroom/report-card/[studentId]/route";
import { ReportCard } from "../ReportCardTemplate";
import type { GradeScale } from "@/lib/gradingScale";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function currentAcademicYear(): string {
  const now = new Date(); const m = now.getMonth() + 1; const y = now.getFullYear();
  return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ReportCardPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const router        = useRouter();

  const [data,    setData]    = useState<ReportCardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [mode,    setMode]    = useState<"full" | "yearly">("full");
  const [gradingScales, setGradingScales] = useState<GradeScale[]>([]);
  const printRef = useRef<HTMLDivElement>(null);

  const academicYear = currentAcademicYear();

  useEffect(() => {
    fetch("/api/admin/grading-scales")
      .then(r => r.ok ? r.json() : [])
      .then((d: GradeScale[]) => { if (Array.isArray(d)) setGradingScales(d); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch(`/api/teacher/homeroom/report-card/${studentId}?academic_year=${academicYear}`)
      .then(async r => {
        if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error ?? "Failed to load."); }
        return r.json() as Promise<ReportCardPayload>;
      })
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [studentId, academicYear]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 gap-3" style={{ color: "var(--card-muted)" }}>
        <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        <span className="text-sm">Loading report card…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-lg mx-auto mt-16">
        <div className="dk-card p-8 text-center space-y-3">
          <AlertCircle className="w-12 h-12 mx-auto text-amber-400" />
          <h2 className="text-lg font-semibold" style={{ color: "var(--card-text)" }}>
            Could not load report card
          </h2>
          <p className="text-sm" style={{ color: "var(--card-muted)" }}>{error}</p>
          <button onClick={() => router.back()} className="btn-secondary text-sm">
            ← Go Back
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const fullName = [data.first_name, data.middle_name, data.last_name]
    .filter(Boolean).join(" ") || data.student_name;

  return (
    <div className="space-y-4 max-w-4xl">

      {/* ── Screen-only toolbar ───────────────────────────────────────────── */}
      <div className="no-print flex items-center justify-between flex-wrap gap-3">
        <div>
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 text-sm font-medium mb-2"
            style={{ color: "var(--card-muted)" }}
          >
            <ArrowLeft className="w-4 h-4" /> Back to Homeroom
          </button>
          <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: "var(--card-text)" }}>
            <BookOpen className="w-5 h-5 text-emerald-500" />
            Report Card — {fullName}
          </h1>
          <p className="text-sm mt-0.5" style={{ color: "var(--card-muted)" }}>
            {data.class_name} — Section {data.class_section} · {data.academic_year}
            {data.roll_number !== null && ` · Roll #${data.roll_number}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Mode toggle */}
          <div className="no-print flex gap-1 rounded-xl border p-1" style={{ borderColor: "var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
            {(["full", "yearly"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${mode === m ? "bg-indigo-600 text-white" : ""}`}
                style={mode !== m ? { color: "var(--card-muted)" } : undefined}>
                {m === "full" ? "Detailed" : "Cumulative"}
              </button>
            ))}
          </div>
          <button
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm"
          >
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        </div>
      </div>

      {/* ── Remarks input (screen-only) ───────────────────────────────────── */}
      <div className="no-print dk-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <MessageSquare className="w-4 h-4 text-indigo-400" />
          <p className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>
            Homeroom Teacher Remark
          </p>
          <span className="text-xs" style={{ color: "var(--card-muted)" }}>
            (will appear on the printed report card)
          </span>
        </div>
        <textarea
          className="input-field resize-none text-sm"
          rows={2}
          placeholder="e.g. Excellent performance, keep it up! Shows great improvement this year."
          value={remarks}
          onChange={e => setRemarks(e.target.value)}
        />
      </div>

      {/* ── Print area ────────────────────────────────────────────────────── */}
      <div ref={printRef}>
        <ReportCard
          data={data}
          remarks={remarks}
          onRemarksChange={setRemarks}
          editable={false}
          mode={mode}
          gradingScales={gradingScales}
        />
      </div>

      <style>{`
        .print-only { display: none; }
        @media print  { .print-only { display: block; } }
        @media screen { .no-print  { display: unset;  } }
      `}</style>
    </div>
  );
}
