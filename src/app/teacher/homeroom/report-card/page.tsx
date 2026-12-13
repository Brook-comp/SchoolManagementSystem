"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter }  from "next/navigation";
import {
  Printer, ArrowLeft, Loader2, AlertCircle,
  Users, FileText, ChevronRight, Search,
} from "lucide-react";
import type { ReportCardPayload }
  from "@/app/api/teacher/homeroom/report-card/[studentId]/route";
import { ReportCard } from "./ReportCardTemplate";
import type { GradeScale } from "@/lib/gradingScale";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function currentAcademicYear(): string {
  const now = new Date(); const m = now.getMonth() + 1; const y = now.getFullYear();
  return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface StudentStub {
  user_id:     number;
  name:        string;
  roll_number: number | null;
  gender:      string;
}

interface HomeroomMeta {
  class:    { id: number; name: string | null; section: string | null };
  students: StudentStub[];
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BatchReportCardPage() {
  const router = useRouter();
  const academicYear = currentAcademicYear();

  // ── Roster ────────────────────────────────────────────────────────────────
  const [meta,         setMeta]         = useState<HomeroomMeta | null>(null);
  const [rosterError,  setRosterError]  = useState<string | null>(null);
  const [rosterLoading,setRosterLoading]= useState(true);
  const [search,       setSearch]       = useState("");

  // ── Batch payload (loaded on demand) ─────────────────────────────────────
  const [batchData,    setBatchData]    = useState<ReportCardPayload[]>([]);
  const [batchRemarks, setBatchRemarks] = useState<Record<number, string>>({});
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchError,   setBatchError]   = useState<string | null>(null);
  const [batchReady,   setBatchReady]   = useState(false);

  const batchRef = useRef<HTMLDivElement>(null);

  // ── Grading scales (fetched once) ─────────────────────────────────────────
  const [gradingScales, setGradingScales] = useState<GradeScale[]>([]);
  useEffect(() => {
    fetch("/api/admin/grading-scales")
      .then(r => r.ok ? r.json() : [])
      .then((d: GradeScale[]) => { if (Array.isArray(d)) setGradingScales(d); })
      .catch(() => {});
  }, []);

  // ── Load roster ───────────────────────────────────────────────────────────
  useEffect(() => {
    fetch("/api/teacher/homeroom")
      .then(async r => {
        if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error ?? "Failed to load."); }
        return r.json() as Promise<HomeroomMeta>;
      })
      .then(setMeta)
      .catch(e => setRosterError(e.message))
      .finally(() => setRosterLoading(false));
  }, []);

  const filtered = search.trim()
    ? (meta?.students ?? []).filter(s =>
        s.name.toLowerCase().includes(search.toLowerCase())
      )
    : (meta?.students ?? []);

  // ── Load all report cards (batch) ─────────────────────────────────────────
  async function loadBatch() {
    if (!meta?.students.length) return;
    setBatchLoading(true);
    setBatchError(null);
    setBatchReady(false);
    try {
      const results = await Promise.all(
        meta.students.map(s =>
          fetch(`/api/teacher/homeroom/report-card/${s.user_id}?academic_year=${academicYear}`)
            .then(r => r.ok ? r.json() as Promise<ReportCardPayload> : null)
            .catch(() => null)
        )
      );
      const valid = results.filter((r): r is ReportCardPayload => r !== null);
      // Sort by roll_number, then name
      valid.sort((a, b) => {
        if (a.roll_number !== null && b.roll_number !== null) return a.roll_number - b.roll_number;
        if (a.roll_number !== null) return -1;
        if (b.roll_number !== null) return 1;
        return a.student_name.localeCompare(b.student_name);
      });
      setBatchData(valid);
      // Init blank remarks
      const blanks: Record<number, string> = {};
      valid.forEach(d => { blanks[d.student_id] = ""; });
      setBatchRemarks(blanks);
      setBatchReady(true);
    } catch (e) {
      setBatchError((e as Error).message);
    } finally {
      setBatchLoading(false);
    }
  }

  function handleBatchPrint() {
    window.print();
  }

  const classLabel = meta?.class
    ? `${meta.class.name ?? ""} — Section ${meta.class.section ?? ""}`
    : "";

  // ── Loading ────────────────────────────────────────────────────────────────
  if (rosterLoading) {
    return (
      <div className="flex items-center justify-center py-24 gap-3" style={{ color: "var(--card-muted)" }}>
        <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
        <span className="text-sm">Loading student roster…</span>
      </div>
    );
  }

  if (rosterError) {
    return (
      <div className="max-w-lg mx-auto mt-16">
        <div className="dk-card p-8 text-center space-y-3">
          <AlertCircle className="w-12 h-12 mx-auto text-amber-400" />
          <h2 className="text-lg font-semibold" style={{ color: "var(--card-text)" }}>
            Could not load homeroom roster
          </h2>
          <p className="text-sm" style={{ color: "var(--card-muted)" }}>{rosterError}</p>
          <button onClick={() => router.back()} className="btn-secondary text-sm">← Go Back</button>
        </div>
      </div>
    );
  }

  // ── Main view ──────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Screen UI — hidden when printing ─────────────────────────────── */}
      <div className="no-print space-y-5 max-w-4xl">

        {/* Header */}
        <div>
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 text-sm font-medium mb-2"
            style={{ color: "var(--card-muted)" }}
          >
            <ArrowLeft className="w-4 h-4" /> Back to Homeroom
          </button>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h1 className="text-xl font-bold flex items-center gap-2" style={{ color: "var(--card-text)" }}>
                <FileText className="w-5 h-5 text-indigo-400" />
                Batch Report Card Export — {classLabel}
              </h1>
              <p className="text-sm mt-0.5" style={{ color: "var(--card-muted)" }}>
                {meta?.students.length ?? 0} students · Academic Year {academicYear}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {!batchReady ? (
                <button
                  onClick={loadBatch}
                  disabled={batchLoading}
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm"
                >
                  {batchLoading
                    ? <><Loader2 className="w-4 h-4 animate-spin" />Loading all cards…</>
                    : <><FileText className="w-4 h-4" />Load All Report Cards</>
                  }
                </button>
              ) : (
                <button
                  onClick={handleBatchPrint}
                  className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm"
                >
                  <Printer className="w-4 h-4" /> Print All ({batchData.length}) as PDF
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Batch error */}
        {batchError && (
          <div className="flex items-center gap-2.5 px-5 py-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />{batchError}
          </div>
        )}

        {/* Batch-loaded summary */}
        {batchReady && (
          <div className="flex items-center gap-2.5 px-5 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
            ✅ {batchData.length} report cards loaded. Enter optional teacher remarks below, then click "Print All".
          </div>
        )}

        {/* ── Per-student roster ─────────────────────────────────────────── */}
        <div className="dk-card p-0 overflow-hidden">
          {/* Card header */}
          <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
            <Users className="w-4 h-4 text-emerald-400" />
            <h2 className="font-semibold text-sm flex-1" style={{ color: "var(--card-text)" }}>
              Student Roster
            </h2>
            <div className="relative max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: "var(--card-muted)" }} />
              <input
                className="input-field pl-8 text-sm py-1.5"
                placeholder="Search…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Roster table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="dk-inner" style={{ borderBottom: "1px solid var(--card-border)" }}>
                <tr>
                  {["Roll #", "Student Name", "Gender", "Individual Card", batchReady ? "Remark" : ""].map((h, i) => (
                    h ? <th key={i} className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--card-muted)" }}>{h}</th> : null
                  ))}
                </tr>
              </thead>
              <tbody className="dk-divide">
                {filtered.map(s => (
                  <tr key={s.user_id} className="dk-hover">
                    <td className="px-4 py-3 text-sm" style={{ color: "var(--card-muted)" }}>
                      {s.roll_number ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium" style={{ color: "var(--card-text)" }}>{s.name}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${
                        s.gender === "male"
                          ? "bg-blue-500/15 text-blue-400"
                          : "bg-pink-500/15 text-pink-400"
                      }`}>
                        {s.gender}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => router.push(`/teacher/homeroom/report-card/${s.user_id}`)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
                      >
                        View Card <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                    {batchReady && (
                      <td className="px-4 py-2">
                        <input
                          type="text"
                          className="input-field text-xs py-1"
                          placeholder="Optional remark…"
                          value={batchRemarks[s.user_id] ?? ""}
                          onChange={e => setBatchRemarks(prev => ({
                            ...prev, [s.user_id]: e.target.value,
                          }))}
                        />
                      </td>
                    )}
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-sm" style={{ color: "var(--card-muted)" }}>
                      No students found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── Print-only batch output ───────────────────────────────────────── */}
      {batchReady && (
        <div ref={batchRef}>
          {batchData.map(d => (
            <ReportCard
              key={d.student_id}
              data={d}
              remarks={batchRemarks[d.student_id] ?? ""}
              onRemarksChange={v =>
                setBatchRemarks(prev => ({ ...prev, [d.student_id]: v }))
              }
              editable={false}
              gradingScales={gradingScales}
            />
          ))}
        </div>
      )}

      <style>{`
        .print-only { display: none; }
        @media print  { .print-only  { display: block; } }
        @media screen { .no-print   { display: unset;  } }
      `}</style>
    </>
  );
}
