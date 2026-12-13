"use client";

import type { ReportCardPayload, ReportCardSubject }
  from "@/app/api/teacher/homeroom/report-card/[studentId]/route";
import type { GradeScale } from "@/lib/gradingScale";
import { resolveGrade }   from "@/lib/gradingScale";

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function fmt(v: number | null, dp = 2): string {
  return v !== null ? v.toFixed(dp) : "—";
}

/** Resolves letter grade using dynamic scales; falls back to hardcoded if none supplied */
export function letterGrade(avg: number | null, scales?: GradeScale[]): string {
  if (avg === null) return "—";
  if (scales && scales.length > 0) return resolveGrade(avg, scales).letter;
  // Hardcoded fallback (used when scales not yet loaded)
  if (avg >= 90) return "A+";  if (avg >= 85) return "A";
  if (avg >= 80) return "A−";  if (avg >= 75) return "B+";
  if (avg >= 70) return "B";   if (avg >= 65) return "B−";
  if (avg >= 60) return "C+";  if (avg >= 55) return "C";
  if (avg >= 50) return "C−";  if (avg >= 40) return "D";
  return "F";
}

export function remarkFor(avg: number | null, scales?: GradeScale[]): string {
  if (avg === null) return "—";
  if (scales && scales.length > 0) return resolveGrade(avg, scales).remark;
  if (avg >= 90) return "Excellent";    if (avg >= 75) return "Very Good";
  if (avg >= 60) return "Satisfactory"; if (avg >= 50) return "Pass";
  if (avg >= 40) return "At Risk";      return "Fail";
}

export function passClass(v: number | null): string {
  if (v === null) return "";
  return v >= 50 ? "print-pass" : "print-fail";
}

export function conductLabel(avg: number | null): string {
  if (avg === null) return "—";
  if (avg >= 80) return "A — Excellent";
  if (avg >= 70) return "B — Very Good";
  if (avg >= 60) return "C — Good";
  if (avg >= 50) return "D — Satisfactory";
  return "F — Needs Improvement";
}

/** Academic promotion status based on yearly average */
export function academicStatus(avg: number | null): {
  label: string; color: string; bg: string;
} {
  if (avg === null) return { label: "Incomplete", color: "#92400e", bg: "#fef3c7" };
  if (avg >= 70)   return { label: "Promoted",   color: "#065f46", bg: "#d1fae5" };
  if (avg >= 50)   return { label: "Conditional", color: "#1e40af", bg: "#dbeafe" };
  return                   { label: "Retained",   color: "#991b1b", bg: "#fee2e2" };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2 text-sm">
      <span className="font-semibold text-gray-500 min-w-[130px]">{label}:</span>
      <span className="font-medium text-gray-900">{value}</span>
    </div>
  );
}

function Mc({ v, highlight = false }: { v: number | null; highlight?: boolean }) {
  const text = fmt(v);
  const baseStyle: React.CSSProperties = { border: "1px solid #d1d5db", textAlign: "center" };
  if (!highlight) return <td className="px-2 py-1 text-center text-gray-700" style={baseStyle}>{text}</td>;
  const cls = v !== null ? (v >= 50 ? "print-pass" : "print-fail") : "";
  return <td className={`px-2 py-1 text-center font-semibold ${cls}`} style={baseStyle}>{text}</td>;
}

function SummaryBox({
  title, accentColor, rows, pass,
}: {
  title: string; accentColor: string;
  rows: { label: string; value: string }[];
  pass: boolean | null;
}) {
  const borderColor = pass === true ? "#16a34a" : pass === false ? "#dc2626" : "#9ca3af";
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: `1.5px solid ${borderColor}` }}>
      <div className="px-3 py-1.5 text-xs font-bold text-center"
           style={{ backgroundColor: accentColor, color: "#111827" }}>
        {title}
        {pass !== null && (
          <span className="ml-2 text-[10px] font-semibold">{pass ? "✓ PASS" : "✗ FAIL"}</span>
        )}
      </div>
      <div className="p-2 space-y-0.5">
        {rows.map(({ label, value }) => (
          <div key={label} className="flex justify-between text-[11px]">
            <span className="text-gray-500">{label}</span>
            <span className="font-bold text-gray-900">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SignBox({ label, name, stamp }: { label: string; name?: string; stamp?: boolean }) {
  return (
    <div className="text-center">
      <div className="mx-auto mb-1" style={{
        width: stamp ? 72 : "100%", height: 50,
        border: stamp ? "2px dashed #9ca3af" : undefined,
        borderBottom: stamp ? undefined : "1.5px solid #374151",
        borderRadius: stamp ? "50%" : undefined,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {stamp && (
          <span className="text-[10px] text-gray-400 font-semibold text-center leading-tight">
            Official<br />Stamp
          </span>
        )}
      </div>
      {name && <p className="text-[11px] font-semibold text-gray-800">{name}</p>}
      <p className="text-[10px] text-gray-500">{label}</p>
    </div>
  );
}

// ─── Official Header (shared) ─────────────────────────────────────────────────

function OfficialHeader({ academicYear, title }: { academicYear: string; title: string }) {
  return (
    <div className="text-center pb-3 mb-4" style={{ borderBottom: "2.5px solid #111827" }}>
      <p className="text-[10px] font-semibold tracking-widest uppercase text-gray-500 mb-1">
        Federal Democratic Republic of Ethiopia
      </p>
      <h1 className="text-xl font-extrabold tracking-tight text-gray-900">{title}</h1>
      <p className="text-sm font-semibold text-gray-700 mt-0.5">Academic Year: {academicYear}</p>
    </div>
  );
}

// ─── Student ID block (shared) ────────────────────────────────────────────────

function StudentInfo({ data }: { data: ReportCardPayload }) {
  const fullName = [data.first_name, data.middle_name, data.last_name]
    .filter(Boolean).join(" ") || data.student_name;
  return (
    <div className="grid grid-cols-2 gap-x-8 gap-y-1 mb-4 text-sm">
      <InfoRow label="Student Name"     value={fullName} />
      <InfoRow label="Grade / Section"  value={`${data.class_name} — Section ${data.class_section}`} />
      <InfoRow label="Student ID"       value={data.roll_number !== null ? String(data.roll_number) : data.student_id.toString()} />
      <InfoRow label="Gender"           value={data.gender.charAt(0).toUpperCase() + data.gender.slice(1)} />
      <InfoRow label="Homeroom Teacher" value={data.homeroom_teacher} />
      <InfoRow label="Academic Year"    value={data.academic_year} />
    </div>
  );
}

// ─── Remarks + Signatures (shared) ───────────────────────────────────────────

function RemarksAndSig({
  data, remarks, onRemarksChange, editable,
}: {
  data: ReportCardPayload; remarks: string;
  onRemarksChange: (v: string) => void; editable: boolean;
}) {
  return (
    <>
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
          Homeroom Teacher Remark
        </p>
        {editable ? (
          <textarea
            className="w-full border border-gray-400 rounded px-2 py-1.5 text-xs resize-none no-print"
            rows={2}
            placeholder="Enter teacher remark (e.g. Excellent performance, keep it up!)…"
            value={remarks}
            onChange={e => onRemarksChange(e.target.value)}
          />
        ) : null}
        <div className="print-only text-xs"
             style={{ borderBottom: "1px solid #9ca3af", minHeight: 28, paddingBottom: 4 }}>
          {remarks || "\u00a0"}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-6 mt-4 text-xs text-gray-700">
        <SignBox label="Homeroom Teacher" name={data.homeroom_teacher} />
        <SignBox label="School Director / Principal" />
        <SignBox label="Official School Stamp" stamp />
      </div>
      <div className="no-print mt-6" style={{ borderTop: "2px dashed #e5e7eb" }} />
    </>
  );
}

// ─── Full (Detailed) Report Card ──────────────────────────────────────────────

function FullReportCard({
  data, remarks, onRemarksChange, editable, gradingScales,
}: {
  data: ReportCardPayload; remarks: string;
  onRemarksChange: (v: string) => void; editable: boolean;
  gradingScales: GradeScale[];
}) {
  const { summary, subjects } = data;
  const sortedSubjects = [...subjects].sort((a, b) => a.subject_name.localeCompare(b.subject_name));
  const rankLabel = (rank: number | null) =>
    rank !== null ? `${rank} / ${summary.total_students}` : "—";

  return (
    <>
      {/* Subject Marks Table */}
      <p className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">Subject Performance</p>
      <div className="overflow-x-auto mb-4">
        <table className="print-table w-full text-xs" style={{ borderCollapse: "collapse", minWidth: 580 }}>
          <thead>
            <tr style={{ backgroundColor: "#1e293b", color: "#fff" }}>
              <th rowSpan={2} className="px-2 py-1.5 text-left w-40 font-semibold" style={{ border: "1px solid #374151" }}>Subject</th>
              <th colSpan={3} className="px-2 py-1 text-center font-semibold" style={{ border: "1px solid #374151", color: "#a5b4fc" }}>Semester I</th>
              <th colSpan={3} className="px-2 py-1 text-center font-semibold" style={{ border: "1px solid #374151", color: "#6ee7b7" }}>Semester II</th>
              <th rowSpan={2} className="px-2 py-1 text-center font-semibold w-16" style={{ border: "1px solid #374151", color: "#fcd34d" }}>Yearly<br />Avg</th>
              <th rowSpan={2} className="px-2 py-1 text-center font-semibold w-12" style={{ border: "1px solid #374151", color: "#fcd34d" }}>Grade</th>
            </tr>
            <tr style={{ backgroundColor: "#f3f4f6", color: "#374151" }}>
              {["CA", "Final", "Total", "CA", "Final", "Total"].map((h, i) => (
                <th key={i} className="px-2 py-1 text-center font-semibold w-14" style={{ border: "1px solid #374151" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedSubjects.map((s: ReportCardSubject) => {
              const yearlyAvg = s.yearly_avg;
              return (
                <tr key={s.subject_id}>
                  <td className="px-2 py-1 font-medium" style={{ border: "1px solid #d1d5db" }}>
                    {s.subject_name}
                    <span className="ml-1 text-[9px] text-gray-400 font-normal">{s.subject_code}</span>
                  </td>
                  <Mc v={s.sem1_ca} /><Mc v={s.sem1_final} /><Mc v={s.sem1_total} highlight />
                  <Mc v={s.sem2_ca} /><Mc v={s.sem2_final} /><Mc v={s.sem2_total} highlight />
                  <td className={`px-2 py-1 text-center font-bold ${passClass(yearlyAvg)}`} style={{ border: "1px solid #d1d5db" }}>{fmt(yearlyAvg)}</td>
                  <td className={`px-2 py-1 text-center font-extrabold ${passClass(yearlyAvg)}`} style={{ border: "1px solid #d1d5db" }}>{letterGrade(yearlyAvg, gradingScales)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Performance Summary */}
      <p className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">Performance Summary</p>
      <div className="grid grid-cols-3 gap-2 mb-4">
        <SummaryBox title="Semester I" accentColor="#a5b4fc"
          rows={[
            { label: "Total Score",  value: fmt(summary.sem1_total) },
            { label: "Average",      value: fmt(summary.sem1_avg) + "%" },
            { label: "Letter Grade", value: letterGrade(summary.sem1_avg) },
            { label: "Rank",         value: rankLabel(summary.sem1_rank) },
            { label: "Subjects",     value: String(summary.sem1_subject_count) },
          ]}
          pass={summary.sem1_avg !== null ? summary.sem1_avg >= 50 : null}
        />
        <SummaryBox title="Semester II" accentColor="#6ee7b7"
          rows={[
            { label: "Total Score",  value: fmt(summary.sem2_total) },
            { label: "Average",      value: fmt(summary.sem2_avg) + "%" },
            { label: "Letter Grade", value: letterGrade(summary.sem2_avg) },
            { label: "Rank",         value: rankLabel(summary.sem2_rank) },
            { label: "Subjects",     value: String(summary.sem2_subject_count) },
          ]}
          pass={summary.sem2_avg !== null ? summary.sem2_avg >= 50 : null}
        />
        <SummaryBox title="Yearly" accentColor="#fcd34d"
          rows={[
            { label: "Overall Average", value: fmt(summary.yearly_avg) + "%" },
            { label: "Letter Grade",    value: letterGrade(summary.yearly_avg) },
            { label: "Yearly Rank",     value: rankLabel(summary.yearly_rank) },
            { label: "Conduct Grade",   value: conductLabel(summary.yearly_avg) },
          ]}
          pass={summary.yearly_avg !== null ? summary.yearly_avg >= 50 : null}
        />
      </div>
    </>
  );
}

// ─── Yearly / Cumulative Report Card ─────────────────────────────────────────

function YearlyReportCard({ data, gradingScales }: { data: ReportCardPayload; gradingScales: GradeScale[] }) {
  const { summary, subjects } = data;
  const sortedSubjects = [...subjects].sort((a, b) => a.subject_name.localeCompare(b.subject_name));
  const rankLabel = (rank: number | null) =>
    rank !== null ? `${rank} / ${summary.total_students}` : "—";
  const status = academicStatus(summary.yearly_avg);

  return (
    <>
      {/* Cumulative Subject Table */}
      <p className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
        Cumulative Subject Performance
      </p>
      <div className="overflow-x-auto mb-4">
        <table className="print-table w-full text-xs" style={{ borderCollapse: "collapse", minWidth: 420 }}>
          <thead>
            <tr style={{ backgroundColor: "#1e293b", color: "#fff" }}>
              <th className="px-2 py-1.5 text-left font-semibold" style={{ border: "1px solid #374151", minWidth: 130 }}>Subject</th>
              <th className="px-2 py-1 text-center font-semibold w-20" style={{ border: "1px solid #374151", color: "#a5b4fc" }}>Sem I<br /><span className="text-[9px] font-normal opacity-70">/100</span></th>
              <th className="px-2 py-1 text-center font-semibold w-20" style={{ border: "1px solid #374151", color: "#6ee7b7" }}>Sem II<br /><span className="text-[9px] font-normal opacity-70">/100</span></th>
              <th className="px-2 py-1 text-center font-semibold w-24" style={{ border: "1px solid #374151", color: "#fcd34d" }}>Annual Avg<br /><span className="text-[9px] font-normal opacity-70">/100</span></th>
              <th className="px-2 py-1 text-center font-semibold w-14" style={{ border: "1px solid #374151", color: "#fcd34d" }}>Grade</th>
              <th className="px-2 py-1 text-center font-semibold w-16" style={{ border: "1px solid #374151", color: "#94a3b8" }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {sortedSubjects.map((s: ReportCardSubject) => {
              const annualAvg = s.yearly_avg;
              const subjectStatus = annualAvg === null ? "—" : annualAvg >= 50 ? "Pass" : "Fail";
              const statusCls = annualAvg === null ? "" : annualAvg >= 50 ? "print-pass" : "print-fail";
              return (
                <tr key={s.subject_id}>
                  <td className="px-2 py-1 font-medium" style={{ border: "1px solid #d1d5db" }}>
                    {s.subject_name}
                    <span className="ml-1 text-[9px] text-gray-400 font-normal">{s.subject_code}</span>
                  </td>
                  <Mc v={s.sem1_total} highlight />
                  <Mc v={s.sem2_total} highlight />
                  <td className={`px-2 py-1 text-center font-bold ${passClass(annualAvg)}`}
                      style={{ border: "1px solid #d1d5db" }}>{fmt(annualAvg)}</td>
                  <td className={`px-2 py-1 text-center font-extrabold ${passClass(annualAvg)}`}
                      style={{ border: "1px solid #d1d5db" }}>{letterGrade(annualAvg, gradingScales)}</td>
                  <td className={`px-2 py-1 text-center text-[10px] font-bold ${statusCls}`}
                      style={{ border: "1px solid #d1d5db" }}>{subjectStatus}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Yearly Performance Summary */}
      <p className="text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
        Annual Performance Summary
      </p>
      <div className="grid grid-cols-3 gap-2 mb-3">
        <SummaryBox title="Semester I" accentColor="#a5b4fc"
          rows={[
            { label: "Average",      value: fmt(summary.sem1_avg) + "%" },
            { label: "Letter Grade", value: letterGrade(summary.sem1_avg) },
            { label: "Rank",         value: rankLabel(summary.sem1_rank) },
            { label: "Subjects",     value: String(summary.sem1_subject_count) },
          ]}
          pass={summary.sem1_avg !== null ? summary.sem1_avg >= 50 : null}
        />
        <SummaryBox title="Semester II" accentColor="#6ee7b7"
          rows={[
            { label: "Average",      value: fmt(summary.sem2_avg) + "%" },
            { label: "Letter Grade", value: letterGrade(summary.sem2_avg) },
            { label: "Rank",         value: rankLabel(summary.sem2_rank) },
            { label: "Subjects",     value: String(summary.sem2_subject_count) },
          ]}
          pass={summary.sem2_avg !== null ? summary.sem2_avg >= 50 : null}
        />
        <SummaryBox title="Yearly Cumulative" accentColor="#fcd34d"
          rows={[
            { label: "Annual Average", value: fmt(summary.yearly_avg) + "%" },
            { label: "Letter Grade",   value: letterGrade(summary.yearly_avg, gradingScales) },
            { label: "Yearly Rank",    value: rankLabel(summary.yearly_rank) },
            { label: "Conduct",        value: conductLabel(summary.yearly_avg) },
          ]}
          pass={summary.yearly_avg !== null ? summary.yearly_avg >= 50 : null}
        />
      </div>

      {/* Academic Status Banner */}
      <div className="flex items-center justify-between px-4 py-3 rounded-lg mb-4 text-sm font-bold"
           style={{ backgroundColor: status.bg, border: `1.5px solid ${status.color}`, color: status.color }}>
        <span className="uppercase tracking-wide text-xs">Final Academic Status</span>
        <span className="text-base">{status.label}</span>
        <span className="text-xs font-normal">
          {summary.yearly_avg !== null
            ? `Overall Average: ${fmt(summary.yearly_avg)}% — Rank: ${rankLabel(summary.yearly_rank)}`
            : "Insufficient data"}
        </span>
      </div>
    </>
  );
}

// ─── Main exported component ──────────────────────────────────────────────────

export function ReportCard({
  data,
  remarks,
  onRemarksChange,
  editable = true,
  mode = "full",
  gradingScales = [],
}: {
  data:            ReportCardPayload;
  remarks:         string;
  onRemarksChange: (v: string) => void;
  editable?:       boolean;
  /** "full" = detailed CA+Final per semester; "yearly" = cumulative /100 columns */
  mode?:           "full" | "yearly";
  gradingScales?:  GradeScale[];
}) {
  const title = mode === "yearly"
    ? "ANNUAL CUMULATIVE REPORT CARD"
    : "SCHOOL REPORT CARD";

  return (
    <div className="report-card-page bg-white text-gray-900" style={{ fontFamily: "Arial, sans-serif" }}>
      <OfficialHeader academicYear={data.academic_year} title={title} />
      <StudentInfo data={data} />

      {mode === "yearly"
        ? <YearlyReportCard data={data} gradingScales={gradingScales} />
        : <FullReportCard data={data} remarks={remarks} onRemarksChange={onRemarksChange} editable={editable} gradingScales={gradingScales} />
      }

      {/* Remarks and signatures — shown in both modes */}
      <RemarksAndSig data={data} remarks={remarks} onRemarksChange={onRemarksChange} editable={editable} />
    </div>
  );
}
