"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import {
  BookMarked, Save, RefreshCw, ChevronDown,
  Trophy, AlertCircle, CheckCircle2, Loader2,
  Lock, Settings2, PlusCircle, X, ShieldAlert,
  FileEdit, Send, ClipboardCheck,
} from "lucide-react";
import type { TeacherAssignment } from "@/lib/types";
import type { CAComponent, AssessmentConfig } from "@/app/api/teacher/marks/config/route";

// ─── Constants ────────────────────────────────────────────────────────────────
const PASS_THRESHOLD = 50;

// ─── Default fall-back config ─────────────────────────────────────────────────
const DEFAULT_COMPONENTS: CAComponent[] = [
  { key: "quiz",       label: "Quiz",       max: 10 },
  { key: "assignment", label: "Assignment", max: 20 },
  { key: "mid",        label: "Mid-Exam",   max: 20 },
];
const COMPONENT_COLORS: Record<string, string> = {
  quiz:       "text-blue-600   dark:text-blue-400",
  assignment: "text-purple-600 dark:text-purple-400",
  mid:        "text-amber-600  dark:text-amber-400",
};
const DEFAULT_CONFIG: AssessmentConfig = {
  teacher_id: 0, class_id: 0, subject_id: 0,
  semester: "1", academic_year: "",
  ca_percentage: 50, final_percentage: 50,
  ca_components: DEFAULT_COMPONENTS,
  is_locked: false,
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface ExtraCol { id: string; label: string; max: number; }

interface GradeRow {
  student_id:   number;
  student_name: string;
  components:   Record<string, number>;
  extra:        Record<string, number>;
  final_mark:   number;
  ca_total:     number;
  total:        number;
  rank?:        number;
  db_status:    "draft" | "submitted" | "published" | null;
  dirty:        boolean;
}

// ─── Pure helpers ─────────────────────────────────────────────────────────────
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function computeRow(
  components: Record<string, number>,
  extra: Record<string, number>,
  finalMark: number,
  config: AssessmentConfig,
  extraCols: ExtraCol[]
): { ca_total: number; total: number } {
  let ca_total = 0;
  for (const c of config.ca_components)
    ca_total += round2(Math.min(c.max, Math.max(0, Number(components[c.key] ?? 0) || 0)));
  ca_total = round2(ca_total);
  const fin = round2(Math.min(config.final_percentage, Math.max(0, Number(finalMark) || 0)));
  const extraSum = round2(extraCols.reduce(
    (s, ec) => s + round2(Math.min(ec.max, Math.max(0, Number(extra[ec.id] ?? 0) || 0))), 0
  ));
  return { ca_total, total: round2(ca_total + fin + extraSum) };
}

function letterGrade(t: number): string {
  if (t >= 90) return "A+"; if (t >= 85) return "A";  if (t >= 80) return "A−";
  if (t >= 75) return "B+"; if (t >= 70) return "B";  if (t >= 65) return "B−";
  if (t >= 60) return "C+"; if (t >= 55) return "C";  if (t >= 50) return "C−";
  if (t >= 40) return "D";  return "F";
}

function gradeColor(t: number) {
  if (t >= 80) return "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300";
  if (t >= 65) return "bg-blue-100    dark:bg-blue-500/20   text-blue-800    dark:text-blue-300";
  if (t >= PASS_THRESHOLD) return "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300";
  return "bg-red-100 dark:bg-red-500/20 text-red-800 dark:text-red-300";
}

function progressBarColor(t: number) {
  if (t >= 80) return "bg-emerald-500";
  if (t >= 65) return "bg-blue-500";
  if (t >= PASS_THRESHOLD) return "bg-amber-400";
  return "bg-red-500";
}

function inputBorderColor(rowTotal: number, hasMarks: boolean): string {
  if (hasMarks && rowTotal < PASS_THRESHOLD) return "#f87171";
  return "var(--card-border)";
}

// ─── Submission Modal ─────────────────────────────────────────────────────────
interface SubmitModalProps {
  assignment:     TeacherAssignment;
  semester:       "1" | "2";
  academicYear:   string;
  teacherName:    string;
  totalStudents:  number;
  classAvg:       number;
  atRiskCount:    number;
  dirtyCount:     number;
  submitting:     boolean;
  error:          string | null;
  onConfirm:      () => void;
  onClose:        () => void;
}

function SubmitModal({
  assignment, semester, academicYear, teacherName,
  totalStudents, classAvg, atRiskCount, dirtyCount,
  submitting, error, onConfirm, onClose,
}: SubmitModalProps) {
  const [confirmed, setConfirmed] = useState(false);
  const hasUnsaved = dirtyCount > 0;

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.55)", backdropFilter: "blur(3px)" }}
      onClick={e => { if (e.target === e.currentTarget && !submitting) onClose(); }}
    >
      {/* Modal card */}
      <div
        className="w-full max-w-lg rounded-2xl shadow-2xl border overflow-hidden"
        style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)" }}
      >
        {/* Header */}
        <div className="px-6 py-5 flex items-start justify-between gap-3"
          style={{ borderBottom: "1px solid var(--card-border)" }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center flex-shrink-0">
              <Send className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: "var(--card-text)" }}>
                Send to Homeroom Teacher
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                Review the submission summary before confirming
              </p>
            </div>
          </div>
          {!submitting && (
            <button onClick={onClose}
              className="p-1.5 rounded-lg transition-colors hover:opacity-70"
              style={{ color: "var(--card-muted)" }}>
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Metadata grid */}
        <div className="px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Teacher",       value: teacherName },
              { label: "Subject",       value: assignment.subject_name ?? "—" },
              { label: "Class / Section", value: `${assignment.class_name} — Sec ${assignment.section}` },
              { label: "Academic Year", value: academicYear || "—" },
              { label: "Semester",      value: `Semester ${semester}` },
              { label: "Total Students", value: String(totalStudents) },
            ].map(({ label, value }) => (
              <div key={label}
                className="rounded-xl px-4 py-3"
                style={{ backgroundColor: "var(--hover-bg)", border: "1px solid var(--card-border)" }}>
                <p className="text-[10px] font-semibold uppercase tracking-wide mb-0.5" style={{ color: "var(--card-muted)" }}>
                  {label}
                </p>
                <p className="text-sm font-semibold truncate" style={{ color: "var(--card-text)" }}>
                  {value}
                </p>
              </div>
            ))}
          </div>

          {/* Score preview strip */}
          <div className="flex gap-3">
            <div className="flex-1 rounded-xl px-4 py-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 mb-0.5">
                Class Average
              </p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                {classAvg > 0 ? `${classAvg.toFixed(1)}%` : "—"}
              </p>
            </div>
            {atRiskCount > 0 && (
              <div className="flex-1 rounded-xl px-4 py-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-0.5">
                  At Risk
                </p>
                <p className="text-xl font-bold text-amber-700 dark:text-amber-300">
                  {atRiskCount} student{atRiskCount !== 1 ? "s" : ""}
                </p>
              </div>
            )}
          </div>

          {/* Unsaved edits warning */}
          {hasUnsaved && (
            <div className="flex items-start gap-2.5 rounded-xl px-4 py-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                You have <strong>{dirtyCount}</strong> unsaved change{dirtyCount !== 1 ? "s" : ""}.
                Please <strong>Save Grades</strong> first before submitting.
              </span>
            </div>
          )}

          {/* API error */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl px-4 py-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {/* Verification checkbox */}
          {!hasUnsaved && (
            <label className="flex items-start gap-3 cursor-pointer select-none group">
              <div className="relative mt-0.5 flex-shrink-0">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={e => setConfirmed(e.target.checked)}
                  className="sr-only"
                />
                <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${
                  confirmed
                    ? "bg-emerald-600 border-emerald-600"
                    : "border-gray-300 dark:border-white/20 bg-transparent group-hover:border-emerald-500"
                }`}>
                  {confirmed && <CheckCircle2 className="w-3 h-3 text-white" />}
                </div>
              </div>
              <span className="text-sm leading-snug" style={{ color: "var(--card-text)" }}>
                I verify that all continuous assessment marks and final exam scores for{" "}
                <strong>{assignment.class_name} Sec {assignment.section}</strong> —{" "}
                <strong>{assignment.subject_name}</strong> are accurate and ready for handover.
              </span>
            </label>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 flex items-center justify-end gap-3"
          style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
          <button
            onClick={onClose}
            disabled={submitting}
            className="text-sm px-4 py-2 rounded-xl border transition-colors disabled:opacity-50"
            style={{ color: "var(--card-muted)", borderColor: "var(--card-border)" }}
            onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg-strong)")}
            onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={submitting || !confirmed || hasUnsaved}
            className="inline-flex items-center gap-2 text-sm font-semibold px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors shadow-sm"
          >
            {submitting
              ? <><Loader2 className="w-4 h-4 animate-spin" />Submitting…</>
              : <><Send className="w-4 h-4" />Confirm Submission</>
            }
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function GradebookPage() {
  const searchParams = useSearchParams();

  // ── Assignments ──────────────────────────────────────────────────────────
  const [assignments,        setAssignments]        = useState<TeacherAssignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<TeacherAssignment | null>(null);
  const [semester,           setSemester]           = useState<"1" | "2">("1");

  // ── Teacher name (from session cookie via API) ───────────────────────────
  const [teacherName, setTeacherName] = useState("");

  // ── Class-level lock (homeroom locked) ──────────────────────────────────
  const [classLocked, setClassLocked] = useState(false);

  // ── Submission state ─────────────────────────────────────────────────────
  const [isSubmitted,      setIsSubmitted]      = useState(false);  // current scope already submitted
  const [showSubmitModal,  setShowSubmitModal]  = useState(false);
  const [submitting,       setSubmitting]       = useState(false);
  const [submitError,      setSubmitError]      = useState<string | null>(null);

  // ── Assessment config ────────────────────────────────────────────────────
  const [config,          setConfig]          = useState<AssessmentConfig>(DEFAULT_CONFIG);
  const [configSaved,     setConfigSaved]     = useState(false);
  const [configLoading,   setConfigLoading]   = useState(false);
  const [configSaving,    setConfigSaving]    = useState(false);
  const [configError,     setConfigError]     = useState<string | null>(null);
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  const [draftConfig,     setDraftConfig]     = useState<AssessmentConfig>(DEFAULT_CONFIG);

  // ── Extra dynamic columns ────────────────────────────────────────────────
  const [extraCols,    setExtraCols]    = useState<ExtraCol[]>([]);
  const [extraCounter, setExtraCounter] = useState(0);
  const [showAddForm,  setShowAddForm]  = useState(false);
  const [addDraft,     setAddDraft]     = useState({ label: "", max: 5 });

  // ── Grade rows ───────────────────────────────────────────────────────────
  const [rows,            setRows]            = useState<GradeRow[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [saving,          setSaving]          = useState(false);
  const [saveStatus,      setSaveStatus]      = useState<"idle" | "saved" | "error" | "locked">("idle");
  const [saveErrorMsg,    setSaveErrorMsg]    = useState<string | null>(null);

  // ── URL student highlight ────────────────────────────────────────────────
  const [highlightedStudentId, setHighlightedStudentId] = useState<number | null>(null);
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());

  // ── Draft config validation ───────────────────────────────────────────────
  const draftCASum   = draftConfig.ca_components.reduce((s, c) => s + Number(c.max), 0);
  const draftTotal   = round2(draftCASum + Number(draftConfig.final_percentage));
  const draftValid   = draftTotal === 100;
  const draftCAMatch = Math.round(draftCASum * 100) === Math.round(Number(draftConfig.ca_percentage) * 100);

  // ── Derived stats ─────────────────────────────────────────────────────────
  const gradedRows  = rows.filter(r => r.total > 0);
  const classAvg    = gradedRows.length ? round2(gradedRows.reduce((s, r) => s + r.total, 0) / gradedRows.length) : 0;
  const passCount   = gradedRows.filter(r => r.total >= PASS_THRESHOLD).length;
  const failCount   = gradedRows.filter(r => r.total < PASS_THRESHOLD && r.total > 0).length;
  const atRiskCount = rows.filter(r => r.total > 0 && r.total < PASS_THRESHOLD).length;
  const topScore    = gradedRows.length ? Math.max(...gradedRows.map(r => r.total)) : 0;
  const dirtyCount  = rows.filter(r => r.dirty).length;
  const draftCount  = rows.filter(r => r.db_status === "draft" && r.total > 0).length;

  // ── All inputs read-only when submitted or class-locked ──────────────────
  const inputsLocked = isSubmitted || classLocked;

  // ── Fetch teacher name from profile on mount ─────────────────────────────
  useEffect(() => {
    fetch("/api/teacher/profile")
      .then(r => r.json())
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((d: any) => {
        const name = d?.name ?? d?.first_name ?? "";
        if (name) setTeacherName(name);
      })
      .catch(() => {});
  }, []);

  // ── Load assignments on mount ─────────────────────────────────────────────
  useEffect(() => {
    fetch("/api/teacher/assignments")
      .then(r => r.json())
      .then((data: TeacherAssignment[]) => {
        const list = Array.isArray(data) ? data : [];
        setAssignments(list);
        const urlClassId   = searchParams.get("class_id");
        const urlSubjectId = searchParams.get("subject_id");
        const urlStudentId = searchParams.get("student_id");
        if (urlStudentId) setHighlightedStudentId(Number(urlStudentId));
        if (urlClassId && list.length > 0) {
          const match =
            (urlSubjectId
              ? list.find(a => String(a.class_id) === urlClassId && String(a.subject_id) === urlSubjectId)
              : undefined)
            ?? list.find(a => String(a.class_id) === urlClassId);
          if (match) { setSelectedAssignment(match); loadConfigAndGrades(match, "1"); }
        }
      })
      .catch(() => setAssignments([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Load config + grades ──────────────────────────────────────────────────
  const loadConfigAndGrades = useCallback(async (a: TeacherAssignment, sem: "1" | "2") => {
    setConfigLoading(true);
    setConfigError(null);
    setRows([]);
    setClassLocked(false);
    setIsSubmitted(false);

    try {
      const [cfgRes, gradeData] = await Promise.all([
        fetch(`/api/teacher/marks/config?class_id=${a.class_id}&subject_id=${a.subject_id}&semester=${sem}`),
        fetch(`/api/teacher/grades?class_id=${a.class_id}&subject_id=${a.subject_id}&semester=${sem}`)
          .then(r => r.json()).catch(() => []),
      ]);

      if (!cfgRes.ok) throw new Error("Failed to load config");
      const { config: loadedConfig } = (await cfgRes.json()) as { config: AssessmentConfig; saved: boolean };
      setConfig(loadedConfig);
      setDraftConfig(JSON.parse(JSON.stringify(loadedConfig)));
      setConfigSaved(true);

      await loadGrades(a, sem, loadedConfig, gradeData);
    } catch {
      setConfigError("Could not load assessment configuration.");
    } finally {
      setConfigLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load grades ───────────────────────────────────────────────────────────
  const loadGrades = useCallback(async (
    a: TeacherAssignment,
    sem: "1" | "2",
    cfg: AssessmentConfig,
    prefetchedGrades?: unknown
  ) => {
    setLoadingStudents(true);
    setRows([]);
    try {
      const [stuRes, gradeData] = await Promise.all([
        fetch(`/api/teacher/students?class_id=${a.class_id}`).then(r => r.json()).catch(() => []),
        prefetchedGrades !== undefined
          ? Promise.resolve(prefetchedGrades)
          : fetch(`/api/teacher/grades?class_id=${a.class_id}&subject_id=${a.subject_id}&semester=${sem}`)
              .then(r => r.json()).catch(() => []),
      ]);

      // Students API returns user_id (not id) — type must match the actual response
      const students: { user_id: number; name: string }[] = Array.isArray(stuRes) ? stuRes : [];
      type RawGrade = {
        student_id: number; quiz_mark: number | null; assignment_mark: number | null;
        mid_mark: number | null; test_mark: number; exam_mark: number;
        extra_marks: string | null; rank: number;
        status: "draft" | "submitted" | "published" | null;
      };
      const grades: RawGrade[] = Array.isArray(gradeData) ? gradeData : [];

      // Detect submission / homeroom-lock from DB status values
      const anySubmitted  = grades.some(g => g.status === "submitted");
      const anyPublished  = grades.some(g => g.status === "published");
      setIsSubmitted(anySubmitted || anyPublished);
      setClassLocked(anyPublished);

      const gradeMap = new Map(grades.map(g => [g.student_id, g]));

      const built: GradeRow[] = students.map(s => {
        const g = gradeMap.get(s.user_id);
        const components: Record<string, number> = {};
        if (g) {
          // Prefer individual component columns when they exist AND their sum
          // is consistent with test_mark (the stored CA total).
          // If all component columns are non-null but sum to 0 while test_mark > 0,
          // the row was saved in legacy format — reconstruct proportionally from test_mark.
          const hasIndividualCols =
            g.quiz_mark != null || g.assignment_mark != null || g.mid_mark != null;

          const componentSum = hasIndividualCols
            ? (Number(g.quiz_mark ?? 0) + Number(g.assignment_mark ?? 0) + Number(g.mid_mark ?? 0))
            : 0;

          const caTotal   = Number(g.test_mark) || 0;
          // Use individual columns when they have data OR when test_mark is also 0
          // (all-zero entry is valid). Fall back to proportional split only when
          // components are all zero but test_mark carries a real value.
          const useIndividual = hasIndividualCols && (componentSum > 0 || caTotal === 0);

          if (useIndividual) {
            const mapping: Record<string, number | null> = {
              quiz: g.quiz_mark, assignment: g.assignment_mark, mid: g.mid_mark,
            };
            for (const c of cfg.ca_components) {
              components[c.key] = Number(mapping[c.key] ?? 0) || 0;
            }
          } else {
            // Legacy format: CA total stored in test_mark, split proportionally
            const compSum = cfg.ca_components.reduce((acc, c) => acc + c.max, 0) || 1;
            for (const c of cfg.ca_components) {
              components[c.key] = parseFloat(((caTotal * c.max) / compSum).toFixed(2));
            }
          }
        } else {
          for (const c of cfg.ca_components) components[c.key] = 0;
        }

        let extra: Record<string, number> = {};
        if (g?.extra_marks) {
          try { extra = JSON.parse(g.extra_marks) as Record<string, number>; } catch { /* ignore */ }
        }

        const finalMark = g ? Number(g.exam_mark) || 0 : 0;
        const { ca_total, total } = computeRow(components, extra, finalMark, cfg, extraCols);

        return {
          student_id: s.user_id, student_name: s.name,
          components, extra, final_mark: finalMark,
          ca_total, total, rank: g?.rank,
          db_status: g?.status ?? null,
          dirty: false,
        };
      });

      setRows(built);
    } catch {
      setRows([]);
    }
    setLoadingStudents(false);
  }, [extraCols]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Config: apply locally ─────────────────────────────────────────────────
  function applyDraftConfig() {
    const next = JSON.parse(JSON.stringify(draftConfig)) as AssessmentConfig;
    setConfig(next);
    setRows(prev => prev.map(r => {
      const { ca_total, total } = computeRow(r.components, r.extra, r.final_mark, next, extraCols);
      return { ...r, ca_total, total, dirty: true };
    }));
    setShowConfigPanel(false);
  }

  // ── Config: save to DB ────────────────────────────────────────────────────
  async function saveConfig() {
    if (!selectedAssignment || configSaving || !draftValid || !draftCAMatch) return;
    setConfigSaving(true);
    setConfigError(null);
    try {
      const payload: AssessmentConfig = {
        ...draftConfig, teacher_id: 0,
        class_id: selectedAssignment.class_id,
        subject_id: selectedAssignment.subject_id,
        semester,
      };
      const res = await fetch("/api/teacher/marks/config", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 422) { setConfigError(((await res.json()) as { message: string }).message); return; }
      if (res.status === 409) { setConfigError("Configuration is locked — grades already exist for this session."); return; }
      if (!res.ok) throw new Error();
      const { config: saved } = (await res.json()) as { config: AssessmentConfig };
      setConfig(saved);
      setDraftConfig(JSON.parse(JSON.stringify(saved)));
      setConfigSaved(true);
      setShowConfigPanel(false);
      setRows(prev => prev.map(r => {
        const { ca_total, total } = computeRow(r.components, r.extra, r.final_mark, saved, extraCols);
        return { ...r, ca_total, total };
      }));
    } catch {
      setConfigError("Failed to save configuration. Please try again.");
    } finally {
      setConfigSaving(false);
    }
  }

  // ── Extra columns ─────────────────────────────────────────────────────────
  function addExtraCol() {
    if (!addDraft.label.trim() || addDraft.max <= 0) return;
    const id = `extra_${extraCounter}`;
    const col: ExtraCol = { id, label: addDraft.label.trim(), max: addDraft.max };
    const next = [...extraCols, col];
    setExtraCols(next);
    setExtraCounter(c => c + 1);
    setRows(prev => prev.map(r => {
      const extra = { ...r.extra, [id]: 0 };
      const { ca_total, total } = computeRow(r.components, extra, r.final_mark, config, next);
      return { ...r, extra, ca_total, total, dirty: true };
    }));
    setAddDraft({ label: "", max: 5 });
    setShowAddForm(false);
  }

  function removeExtraCol(id: string) {
    const next = extraCols.filter(c => c.id !== id);
    setExtraCols(next);
    setRows(prev => prev.map(r => {
      const extra = { ...r.extra };
      delete extra[id];
      const { ca_total, total } = computeRow(r.components, extra, r.final_mark, config, next);
      return { ...r, extra, ca_total, total, dirty: true };
    }));
  }

  // ── Cell editing ──────────────────────────────────────────────────────────
  function updateComponent(rowIdx: number, key: string, raw: string) {
    const cap = config.ca_components.find(c => c.key === key)?.max ?? 100;
    const val = round2(Math.min(cap, Math.max(0, parseFloat(raw) || 0)));
    setRows(prev => prev.map((r, i) => {
      if (i !== rowIdx) return r;
      const components = { ...r.components, [key]: val };
      const { ca_total, total } = computeRow(components, r.extra, r.final_mark, config, extraCols);
      return { ...r, components, ca_total, total, dirty: true };
    }));
  }

  function updateFinal(rowIdx: number, raw: string) {
    const val = round2(Math.min(config.final_percentage, Math.max(0, parseFloat(raw) || 0)));
    setRows(prev => prev.map((r, i) => {
      if (i !== rowIdx) return r;
      const { ca_total, total } = computeRow(r.components, r.extra, val, config, extraCols);
      return { ...r, final_mark: val, ca_total, total, dirty: true };
    }));
  }

  function updateExtraCell(rowIdx: number, colId: string, raw: string, max: number) {
    const val = round2(Math.min(max, Math.max(0, parseFloat(raw) || 0)));
    setRows(prev => prev.map((r, i) => {
      if (i !== rowIdx) return r;
      const extra = { ...r.extra, [colId]: val };
      const { ca_total, total } = computeRow(r.components, extra, r.final_mark, config, extraCols);
      return { ...r, extra, ca_total, total, dirty: true };
    }));
  }

  // ── Selection ─────────────────────────────────────────────────────────────
  function handleSelectAssignment(a: TeacherAssignment) {
    setSelectedAssignment(a);
    setSaveStatus("idle");
    setSaveErrorMsg(null);
    setSubmitError(null);
    setIsSubmitted(false);
    setExtraCols([]);
    loadConfigAndGrades(a, semester);
  }

  function handleSemesterChange(sem: "1" | "2") {
    setSemester(sem);
    if (selectedAssignment) loadConfigAndGrades(selectedAssignment, sem);
  }

  // ── URL student highlight ─────────────────────────────────────────────────
  useEffect(() => {
    if (!highlightedStudentId || rows.length === 0 || loadingStudents) return;
    const el = rowRefs.current.get(highlightedStudentId);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("gradebook-highlight");
    const t = setTimeout(() => { el.classList.remove("gradebook-highlight"); setHighlightedStudentId(null); }, 2500);
    return () => clearTimeout(t);
  }, [highlightedStudentId, rows, loadingStudents]);

  // ── Save grades ───────────────────────────────────────────────────────────
  async function handleSave() {
    if (!selectedAssignment || saving || inputsLocked) return;
    setSaving(true);
    setSaveStatus("idle");
    setSaveErrorMsg(null);
    let saveSucceeded = false;
    let saveResponse: { success: boolean; count: number } | null = null;
    try {
      const res = await fetch("/api/teacher/grades", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academic_year: config.academic_year,
          grades: rows.map(r => ({
            student_id: r.student_id,
            class_id:   selectedAssignment.class_id,
            subject_id: selectedAssignment.subject_id,
            semester, components: r.components, extra: r.extra, final_mark: r.final_mark,
          })),
        }),
      });
      // ── Parse response ─────────────────────────────────────────────────────
      let responseBody: { success?: boolean; count?: number; error?: string; detail?: string };
      try {
        responseBody = await res.json();
      } catch {
        responseBody = {};
      }

      if (res.status === 403) {
        const error = responseBody.error || "Grades are locked";
        setSaveStatus("locked"); setSaveErrorMsg(error); setClassLocked(true); return;
      }
      if (!res.ok) {
        const detail = responseBody.detail ?? responseBody.error ?? `Server error (${res.status})`;
        setSaveErrorMsg(detail);
        throw new Error(detail);
      }

      // ── Extract success data ───────────────────────────────────────────────
      saveResponse = {
        success: responseBody.success ?? true,
        count: responseBody.count ?? rows.length
      };

      // ── Save succeeded ────────────────────────────────────────────────────
      saveSucceeded = true;
      setSaveStatus("saved");
      
      // Store response data for success message
      if (saveResponse) {
        (window as any).lastSaveResponse = {
          ...saveResponse,
          savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
      }
      
      setTimeout(() => setSaveStatus("idle"), 7000); // Extended to 7 seconds for better UX

      // Reload the gradebook to reflect saved state (clear dirty flags, show ranks).
      // Run in background — if the reload itself fails, it must NOT override
      // the "saved" banner. The data was already committed to the DB.
      loadConfigAndGrades(selectedAssignment, semester).catch(reloadErr => {
        console.warn("[handleSave] Post-save reload failed (grades were saved OK):", reloadErr);
      });

    } catch (err) {
      // Only show error if the actual save POST failed, not a reload failure
      if (!saveSucceeded) {
        setSaveStatus("error");
        if (!saveErrorMsg) {
          setSaveErrorMsg(
            err instanceof Error ? err.message : "Failed to save. Please try again."
          );
        }
      }
    } finally {
      setSaving(false);
    }
  }

  // ── Submit grades to homeroom teacher ─────────────────────────────────────
  async function handleSubmit() {
    if (!selectedAssignment || submitting || dirtyCount > 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/teacher/grades/submit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          class_id:      selectedAssignment.class_id,
          subject_id:    selectedAssignment.subject_id,
          semester,
          academic_year: config.academic_year,
          student_count: rows.length,
        }),
      });

      if (res.status === 409) {
        const { error } = (await res.json()) as { error: string };
        setSubmitError(error);
        return;
      }
      if (res.status === 422) {
        const body = (await res.json()) as { message?: string; error?: string };
        setSubmitError(body.message ?? body.error ?? "Incomplete marks.");
        return;
      }
      if (res.status === 403) {
        const { error } = (await res.json()) as { error: string };
        setSubmitError(error);
        return;
      }
      if (!res.ok) throw new Error();

      // Success — close modal, mark submitted, reload
      setShowSubmitModal(false);
      setIsSubmitted(true);
      await loadConfigAndGrades(selectedAssignment, semester);
    } catch {
      setSubmitError("Submission failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Submission confirmation modal ─────────────────────────────────── */}
      {showSubmitModal && selectedAssignment && (
        <SubmitModal
          assignment={selectedAssignment}
          semester={semester}
          academicYear={config.academic_year}
          teacherName={teacherName}
          totalStudents={rows.length}
          classAvg={classAvg}
          atRiskCount={atRiskCount}
          dirtyCount={dirtyCount}
          submitting={submitting}
          error={submitError}
          onConfirm={handleSubmit}
          onClose={() => { if (!submitting) { setShowSubmitModal(false); setSubmitError(null); } }}
        />
      )}

      <div className="space-y-6 max-w-[1400px]">

        {/* ── Page heading ───────────────────────────────────────────────── */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: "var(--card-text)" }}>
              <BookMarked className="w-6 h-6 text-emerald-500" />
              Gradebook &amp; Assessment
            </h1>
            <p className="text-sm mt-0.5 flex flex-wrap items-center gap-x-2" style={{ color: "var(--card-muted)" }}>
              <span>CA {config.ca_percentage}% · Final {config.final_percentage}%</span>
              {config.is_locked && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                  <Lock className="w-3 h-3" /> Config locked
                </span>
              )}
              {isSubmitted && !classLocked && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ClipboardCheck className="w-3 h-3" /> Submitted to homeroom
                </span>
              )}
              {classLocked && (
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                  <ShieldAlert className="w-3 h-3" /> Published by homeroom
                </span>
              )}
              {draftCount > 0 && !isSubmitted && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <FileEdit className="w-3 h-3" /> {draftCount} draft{draftCount !== 1 ? "s" : ""}
                </span>
              )}
            </p>
          </div>

          {/* Action buttons */}
          {selectedAssignment && rows.length > 0 && (
            <div className="flex items-center gap-2">
              {/* Save Grades */}
              {!inputsLocked && (
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm"
                >
                  {saving ? <><Loader2 className="w-4 h-4 animate-spin" />Saving…</> : <><Save className="w-4 h-4" />Save Grades</>}
                  {dirtyCount > 0 && !saving && (
                    <span className="bg-white/25 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-0.5">
                      {dirtyCount}
                    </span>
                  )}
                </button>
              )}

              {/* Send to Homeroom */}
              {!isSubmitted && !classLocked && (
                <button
                  onClick={() => { setSubmitError(null); setShowSubmitModal(true); }}
                  disabled={saving || dirtyCount > 0 || draftCount === 0}
                  title={
                    dirtyCount > 0 ? "Save grades first before submitting" :
                    draftCount === 0 ? "No saved grades to submit" :
                    "Send all saved marks to the homeroom teacher"
                  }
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors shadow-sm"
                >
                  <Send className="w-4 h-4" />
                  Send to Homeroom
                </button>
              )}

              {/* Already-submitted read-only badge */}
              {isSubmitted && !classLocked && (
                <span className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                  <ClipboardCheck className="w-4 h-4" />
                  Submitted to Homeroom
                </span>
              )}

              {/* Homeroom-published badge */}
              {classLocked && (
                <span className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400">
                  <Lock className="w-4 h-4" />
                  Published — Read Only
                </span>
              )}
            </div>
          )}
        </div>

        {/* ── Submitted banner ──────────────────────────────────────────────── */}
        {isSubmitted && !classLocked && (
          <div className="flex items-start gap-3 px-5 py-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300">
            <ClipboardCheck className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Marks submitted to homeroom teacher</p>
              <p className="text-xs mt-0.5 opacity-80">
                These grades are now read-only. The homeroom teacher will review and publish the final report card.
              </p>
            </div>
          </div>
        )}

        {/* ── Class-published banner ────────────────────────────────────────── */}
        {classLocked && (
          <div className="flex items-start gap-3 px-5 py-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300">
            <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Grades published by homeroom teacher</p>
              <p className="text-xs mt-0.5 opacity-80">
                The report card has been published. Contact the homeroom teacher if corrections are needed.
              </p>
            </div>
          </div>
        )}

        {/* ── At-risk banner ────────────────────────────────────────────────── */}
        {atRiskCount > 0 && !loadingStudents && (
          <div className="flex items-center gap-3 px-5 py-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>
              <strong>{atRiskCount}</strong> student{atRiskCount !== 1 ? "s are" : " is"} currently
              below the passing threshold of {PASS_THRESHOLD}%.
            </span>
          </div>
        )}

        {/* ── Selector card ─────────────────────────────────────────────────── */}
        <div className="dk-card p-5 space-y-4">
          <div className="flex gap-4 flex-wrap items-end">

            {/* Class / Subject */}
            <div className="flex-1 min-w-56">
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--card-muted)" }}>
                Class — Subject
              </label>
              <div className="relative">
                <select
                  className="input-field appearance-none pr-9 font-medium"
                  value={selectedAssignment ? String(selectedAssignment.id) : ""}
                  onChange={e => {
                    const a = assignments.find(a => String(a.id) === e.target.value);
                    if (a) handleSelectAssignment(a);
                  }}
                >
                  <option value="">— Select Assignment —</option>
                  {assignments.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.class_name} Sec {a.section} — {a.subject_name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: "var(--card-muted)" }} />
              </div>
            </div>

            {/* Semester */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--card-muted)" }}>Semester</label>
              <div className="flex gap-2">
                {(["1", "2"] as const).map(s => (
                  <button key={s} onClick={() => handleSemesterChange(s)}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-colors ${
                      semester === s
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "border-gray-200 dark:border-white/10 hover:bg-[--hover-bg]"
                    }`}
                    style={semester !== s ? { color: "var(--card-muted)" } : undefined}>
                    Sem {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Configure Weights */}
            {selectedAssignment && !inputsLocked && (
              <button
                onClick={() => { setDraftConfig(JSON.parse(JSON.stringify(config))); setShowConfigPanel(v => !v); }}
                disabled={config.is_locked}
                title={config.is_locked ? "Locked once grades are recorded" : "Configure CA / Final weights"}
                className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl border transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  color: config.is_locked ? "var(--card-muted)" : "var(--card-text)",
                  borderColor: "var(--card-border)",
                  backgroundColor: showConfigPanel ? "var(--hover-bg)" : "transparent",
                }}
                onMouseEnter={e => { if (!config.is_locked) e.currentTarget.style.backgroundColor = "var(--hover-bg)"; }}
                onMouseLeave={e => { if (!showConfigPanel) e.currentTarget.style.backgroundColor = "transparent"; }}
              >
                {config.is_locked ? <><Lock className="w-4 h-4" /> Locked</> : <><Settings2 className="w-4 h-4" /> Configure Weights</>}
              </button>
            )}
          </div>

          {/* Config loading */}
          {configLoading && (
            <div className="flex items-center gap-2 text-sm" style={{ color: "var(--card-muted)" }}>
              <Loader2 className="w-4 h-4 animate-spin" /> Loading assessment configuration…
            </div>
          )}

          {/* ── Weight Configuration Panel ──────────────────────────────── */}
          {showConfigPanel && !config.is_locked && !inputsLocked && (
            <div className="rounded-xl border p-5 space-y-4" style={{ backgroundColor: "var(--hover-bg)", borderColor: "var(--card-border)" }}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-bold" style={{ color: "var(--card-text)" }}>Assessment Weight Configuration</h3>
                <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border transition-colors ${
                  draftValid && draftCAMatch
                    ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30"
                    : "bg-red-50    dark:bg-red-500/15    text-red-700    dark:text-red-400    border-red-200    dark:border-red-500/30"
                }`}>
                  {draftValid && draftCAMatch
                    ? <><CheckCircle2 className="w-3 h-3" /> Total: {draftTotal}%</>
                    : <><AlertCircle  className="w-3 h-3" /> Total: {draftTotal}% · CA sum: {draftCASum}%</>}
                </span>
              </div>

              {/* CA / Final split */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--card-muted)" }}>Overall Split</p>
                <div className="flex flex-wrap gap-4 items-end">
                  <div>
                    <label className="block text-xs mb-1 text-emerald-600 dark:text-emerald-400 font-semibold">Continuous Assessment (CA) %</label>
                    <div className="flex items-center gap-1">
                      <input type="number" min={0} max={100} step={1} value={draftConfig.ca_percentage}
                        onChange={e => { const ca = Math.max(0, Math.min(100, parseInt(e.target.value) || 0)); setDraftConfig(d => ({ ...d, ca_percentage: ca, final_percentage: 100 - ca })); }}
                        className="w-20 text-center text-sm rounded-lg px-2 py-1.5 border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)", color: "var(--card-text)" }} />
                      <span className="text-xs" style={{ color: "var(--card-muted)" }}>%</span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs mb-1 text-rose-600 dark:text-rose-400 font-semibold">Final Exam % <span className="font-normal opacity-70">(auto)</span></label>
                    <div className="flex items-center gap-1">
                      <input type="number" value={draftConfig.final_percentage} readOnly
                        className="w-20 text-center text-sm rounded-lg px-2 py-1.5 border cursor-not-allowed opacity-70"
                        style={{ backgroundColor: "var(--hover-bg)", borderColor: "var(--card-border)", color: "var(--card-text)" }} />
                      <span className="text-xs" style={{ color: "var(--card-muted)" }}>%</span>
                    </div>
                  </div>
                  <p className="text-xs self-end pb-1" style={{ color: "var(--card-muted)" }}>Final = 100 − CA</p>
                </div>
              </div>

              {/* CA components */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--card-muted)" }}>
                  CA Component Breakdown <span className="font-normal">(must sum to {draftConfig.ca_percentage}%)</span>
                </p>
                <div className="flex flex-wrap gap-3 items-end">
                  {draftConfig.ca_components.map((c, idx) => (
                    <div key={c.key} className="flex flex-col gap-1">
                      <div className="flex items-center gap-1">
                        <input type="text" value={c.label} placeholder="Label"
                          onChange={e => setDraftConfig(d => { const comps = [...d.ca_components]; comps[idx] = { ...comps[idx], label: e.target.value }; return { ...d, ca_components: comps }; })}
                          className="w-28 text-xs rounded-lg px-2 py-1.5 border focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)", color: "var(--card-text)" }} />
                        {draftConfig.ca_components.length > 1 && (
                          <button onClick={() => setDraftConfig(d => ({ ...d, ca_components: d.ca_components.filter((_, i) => i !== idx) }))} className="text-red-400 hover:text-red-600 transition-colors">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <input type="number" min={1} max={100} step={1} value={c.max}
                          onChange={e => setDraftConfig(d => { const comps = [...d.ca_components]; comps[idx] = { ...comps[idx], max: Math.max(1, parseInt(e.target.value) || 1) }; return { ...d, ca_components: comps }; })}
                          className="w-16 text-center text-sm rounded-lg px-2 py-1.5 border focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          style={{ backgroundColor: "var(--card-bg)", borderColor: draftCAMatch ? "var(--card-border)" : "#f87171", color: "var(--card-text)" }} />
                        <span className="text-xs" style={{ color: "var(--card-muted)" }}>%</span>
                      </div>
                    </div>
                  ))}
                  <button onClick={() => setDraftConfig(d => ({ ...d, ca_components: [...d.ca_components, { key: `comp_${Date.now()}`, label: "New", max: 5 }] }))}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg border border-dashed transition-colors text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/40 hover:bg-emerald-50 dark:hover:bg-emerald-500/10">
                    <PlusCircle className="w-3.5 h-3.5" /> Add Component
                  </button>
                </div>
              </div>

              {configError && (
                <div className="flex items-start gap-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg px-3 py-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{configError}
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <button onClick={saveConfig} disabled={configSaving || !draftValid || !draftCAMatch}
                  className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors">
                  {configSaving ? <><Loader2 className="w-4 h-4 animate-spin" />Saving…</> : <><Save className="w-4 h-4" />Save &amp; Lock Config</>}
                </button>
                <button onClick={applyDraftConfig} disabled={!draftValid || !draftCAMatch}
                  className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl border transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ color: "var(--card-text)", borderColor: "var(--card-border)" }}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>
                  Apply Locally
                </button>
                <button onClick={() => { setShowConfigPanel(false); setConfigError(null); }}
                  className="text-sm px-4 py-2 rounded-xl border transition-colors"
                  style={{ color: "var(--card-muted)", borderColor: "var(--card-border)" }}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>
                  Cancel
                </button>
              </div>
              {!configSaved && (
                <p className="text-xs" style={{ color: "var(--card-muted)" }}>
                  Not saved yet. &ldquo;Save &amp; Lock Config&rdquo; persists to DB; &ldquo;Apply Locally&rdquo; previews without saving.
                </p>
              )}
            </div>
          )}

          {/* ── Active weight strip ─────────────────────────────────────── */}
          {!showConfigPanel && selectedAssignment && !configLoading && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 text-xs" style={{ borderTop: "1px solid var(--card-border)", color: "var(--card-muted)" }}>
              <span className="font-semibold uppercase tracking-wide">Active Weights:</span>
              {config.ca_components.map(c => (
                <span key={c.key} className={COMPONENT_COLORS[c.key] ?? "text-slate-600 dark:text-slate-400"}>
                  {c.label} <span className="font-bold">/{c.max}%</span>
                </span>
              ))}
              <span className="text-rose-600 dark:text-rose-400">Final Exam <span className="font-bold">/{config.final_percentage}%</span></span>
              {extraCols.map(ec => (
                <span key={ec.id} className="text-indigo-600 dark:text-indigo-400">{ec.label} <span className="font-bold">/{ec.max}%</span></span>
              ))}
              {!inputsLocked && (
                <button onClick={() => setShowAddForm(v => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border transition-colors text-indigo-700 dark:text-indigo-400 border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20">
                  <PlusCircle className="w-3 h-3" /> Extra Column
                </button>
              )}
            </div>
          )}

          {/* Extra col add form */}
          {showAddForm && !inputsLocked && (
            <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl border" style={{ backgroundColor: "var(--hover-bg)", borderColor: "var(--card-border)" }}>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>Name</label>
                <input type="text" placeholder="e.g. Quiz 2" value={addDraft.label}
                  onChange={e => setAddDraft(d => ({ ...d, label: e.target.value }))}
                  className="text-sm rounded-lg px-2.5 py-1.5 border w-36 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)", color: "var(--card-text)" }} />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: "var(--card-muted)" }}>Max %</label>
                <div className="flex items-center gap-1">
                  <input type="number" min={1} max={100} step={1} value={addDraft.max}
                    onChange={e => setAddDraft(d => ({ ...d, max: Math.max(1, parseInt(e.target.value) || 1) }))}
                    className="w-16 text-center text-sm rounded-lg px-2 py-1.5 border focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)", color: "var(--card-text)" }} />
                  <span className="text-xs" style={{ color: "var(--card-muted)" }}>%</span>
                </div>
              </div>
              <button onClick={addExtraCol} disabled={!addDraft.label.trim()}
                className="text-sm font-semibold px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors">Add</button>
              <button onClick={() => setShowAddForm(false)}
                className="text-sm px-3 py-1.5 rounded-lg border transition-colors"
                style={{ color: "var(--card-muted)", borderColor: "var(--card-border)" }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>Cancel</button>
            </div>
          )}

          {/* Extra col chips */}
          {extraCols.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {extraCols.map(c => (
                <span key={c.id} className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30">
                  {c.label} /{c.max}%
                  {!inputsLocked && (
                    <button onClick={() => removeExtraCol(c.id)} className="hover:text-red-500 transition-colors leading-none">×</button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* ── Empty / loading ──────────────────────────────────────────────── */}
        {!selectedAssignment && (
          <div className="dk-card text-center py-20">
            <BookMarked className="w-12 h-12 mx-auto mb-4 text-emerald-500/40" />
            <p className="font-semibold" style={{ color: "var(--card-text)" }}>Select a class and subject above</p>
            <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>to start entering assessment scores</p>
          </div>
        )}
        {selectedAssignment && (configLoading || loadingStudents) && (
          <div className="dk-card text-center py-16">
            <Loader2 className="w-8 h-8 mx-auto mb-3 text-emerald-500 animate-spin" />
            <p className="text-sm" style={{ color: "var(--card-muted)" }}>{configLoading ? "Loading configuration…" : "Loading students…"}</p>
          </div>
        )}
        {selectedAssignment && !configLoading && !loadingStudents && rows.length === 0 && (
          <div className="dk-card text-center py-16">
            <AlertCircle className="w-10 h-10 mx-auto mb-3 opacity-40" style={{ color: "var(--card-muted)" }} />
            <p className="font-semibold" style={{ color: "var(--card-text)" }}>No students in {selectedAssignment.class_name} Sec {selectedAssignment.section}</p>
            <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>Students must be registered and assigned to this class first</p>
          </div>
        )}

        {/* ── Summary stats + table ─────────────────────────────────────────── */}
        {selectedAssignment && !configLoading && !loadingStudents && rows.length > 0 && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Class Average", value: classAvg > 0 ? `${classAvg.toFixed(1)}%` : "—", icon: Trophy,       color: "dk-emerald text-emerald-600 dark:text-emerald-400" },
                { label: "Total Students",value: rows.length,                                     icon: BookMarked,   color: "dk-blue    text-blue-600    dark:text-blue-400"    },
                { label: "Passing",        value: passCount,                                       icon: CheckCircle2, color: "dk-emerald text-emerald-600 dark:text-emerald-400" },
                { label: "At Risk",        value: atRiskCount,                                     icon: AlertCircle,  color: "dk-rose    text-rose-600    dark:text-rose-400"    },
              ].map(({ label, value, icon: Icon, color }) => {
                const [bgCls, textCls] = color.split(" ");
                return (
                  <div key={label} className="dk-card p-5 flex items-center gap-4">
                    <div className={`w-11 h-11 rounded-xl ${bgCls} flex items-center justify-center flex-shrink-0`}>
                      <Icon className={`w-5 h-5 ${textCls}`} />
                    </div>
                    <div>
                      <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{value}</p>
                      <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>{label}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Status banners */}
            {saveStatus === "saved" && (() => {
              const lastSave = (window as any).lastSaveResponse;
              const count = lastSave?.count || rows.length;
              const savedAt = lastSave?.savedAt;
              return (
                <div className="flex items-start gap-3 px-5 py-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="text-sm font-semibold">
                      Grades saved successfully
                    </div>
                    <div className="text-xs mt-1 opacity-90">
                      All {count} student grade{count !== 1 ? 's have' : ' has'} been securely saved to the database. 
                      Student rankings have been updated automatically.
                      {savedAt && <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-medium">Saved at {savedAt}</span>}
                    </div>
                  </div>
                </div>
              );
            })()}
            {saveStatus === "error" && (
              <div className="flex items-center gap-2.5 px-5 py-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-sm font-medium">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />{saveErrorMsg ?? "Failed to save. Please try again."}
              </div>
            )}
            {saveStatus === "locked" && (
              <div className="flex items-center gap-2.5 px-5 py-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm font-medium">
                <ShieldAlert className="w-4 h-4 flex-shrink-0" />{saveErrorMsg ?? "Grades are locked."}
              </div>
            )}

            {/* ── Grade table ───────────────────────────────────────────── */}
            <div className="dk-card overflow-hidden p-0">
              <div className="flex items-center justify-between px-6 py-4 flex-wrap gap-3" style={{ borderBottom: "1px solid var(--card-border)" }}>
                <div>
                  <h2 className="font-semibold" style={{ color: "var(--card-text)" }}>
                    {selectedAssignment.class_name} — Sec {selectedAssignment.section} · {selectedAssignment.subject_name}
                    {isSubmitted && (
                      <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/30">
                        <ClipboardCheck className="w-3 h-3" /> Submitted
                      </span>
                    )}
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                    Semester {semester} · {rows.length} student{rows.length !== 1 ? "s" : ""}
                    {classAvg > 0 && <> · Avg <strong style={{ color: "var(--card-text)" }}>{classAvg.toFixed(1)}%</strong></>}
                    {topScore > 0 && <> · Top <strong style={{ color: "var(--card-text)" }}>{topScore.toFixed(1)}%</strong></>}
                    {failCount > 0 && <span className="ml-2 text-red-500 dark:text-red-400 font-semibold">{failCount} failing</span>}
                  </p>
                </div>
                <button
                  onClick={() => selectedAssignment && loadConfigAndGrades(selectedAssignment, semester)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                  style={{ color: "var(--card-muted)", border: "1px solid var(--card-border)" }}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="dk-inner" style={{ borderBottom: "1px solid var(--card-border)" }}>
                    <tr>
                      <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide w-10" style={{ color: "var(--card-muted)" }}>#</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wide min-w-[160px]" style={{ color: "var(--card-muted)" }}>Student</th>
                      {config.ca_components.map(c => (
                        <th key={c.key} className={`text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-28 ${COMPONENT_COLORS[c.key] ?? "text-slate-600 dark:text-slate-400"}`}>
                          {c.label}<br /><span className="text-[10px] font-normal opacity-70">/ {c.max}</span>
                        </th>
                      ))}
                      <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-28 text-rose-600 dark:text-rose-400">
                        Final Exam<br /><span className="text-[10px] font-normal opacity-70">/ {config.final_percentage}</span>
                      </th>
                      {extraCols.map(c => (
                        <th key={c.id} className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-28 text-indigo-600 dark:text-indigo-400">
                          {c.label}<br /><span className="text-[10px] font-normal opacity-70">/ {c.max}</span>
                        </th>
                      ))}
                      <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-24 text-emerald-600 dark:text-emerald-400">
                        CA Total<br /><span className="text-[10px] font-normal opacity-70">/{config.ca_percentage}</span>
                      </th>
                      <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-24" style={{ color: "var(--card-text)" }}>
                        Grand Total<br /><span className="text-[10px] font-normal opacity-70">/100</span>
                      </th>
                      <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-16" style={{ color: "var(--card-muted)" }}>Grade</th>
                      <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-20" style={{ color: "var(--card-muted)" }}>Result</th>
                      <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-16" style={{ color: "var(--card-muted)" }}>Rank</th>
                      <th className="text-center px-3 py-3 text-xs font-semibold uppercase tracking-wide w-24" style={{ color: "var(--card-muted)" }}>State</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide min-w-[120px]" style={{ color: "var(--card-muted)" }}>Progress</th>
                    </tr>
                  </thead>
                  <tbody className="dk-divide">
                    {rows.map((row, idx) => {
                      const letter   = letterGrade(row.total);
                      const pass     = row.total >= PASS_THRESHOLD;
                      const atRisk   = row.total > 0 && !pass;
                      const hasMarks = row.total > 0;
                      const isHL     = row.student_id === highlightedStudentId;
                      const border   = inputBorderColor(row.total, hasMarks);

                      return (
                        <tr key={row.student_id}
                          ref={el => { if (el) rowRefs.current.set(row.student_id, el); else rowRefs.current.delete(row.student_id); }}
                          className={`dk-hover transition-colors ${isHL ? "gradebook-highlight" : ""} ${atRisk ? "bg-red-50/30 dark:bg-red-500/5" : ""}`}>

                          <td className="px-4 py-3 text-xs" style={{ color: "var(--card-muted)" }}>{idx + 1}</td>

                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${atRisk ? "bg-red-100 dark:bg-red-500/20" : "dk-emerald"}`}>
                                <span className={`text-[10px] font-bold ${atRisk ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                                  {row.student_name.charAt(0).toUpperCase()}
                                </span>
                              </div>
                              <div>
                                <span className="font-medium truncate max-w-[140px] block" style={{ color: "var(--card-text)" }}>{row.student_name}</span>
                                {atRisk && <span className="text-[10px] text-red-500 dark:text-red-400 font-semibold leading-tight">⚠ Below {PASS_THRESHOLD}%</span>}
                              </div>
                            </div>
                          </td>

                          {config.ca_components.map(c => (
                            <td key={c.key} className="px-3 py-2">
                              <input type="number" min={0} max={c.max} step={0.5}
                                value={(row.components[c.key] ?? 0) === 0 ? "" : row.components[c.key]}
                                placeholder="0"
                                disabled={inputsLocked}
                                onChange={e => updateComponent(idx, c.key, e.target.value)}
                                className="w-full text-center text-sm rounded-lg px-2 py-1.5 border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed"
                                style={{ backgroundColor: "var(--card-bg)", borderColor: border, color: "var(--card-text)" }} />
                            </td>
                          ))}

                          <td className="px-3 py-2">
                            <input type="number" min={0} max={config.final_percentage} step={0.5}
                              value={row.final_mark === 0 ? "" : row.final_mark}
                              placeholder="0"
                              disabled={inputsLocked}
                              onChange={e => updateFinal(idx, e.target.value)}
                              className="w-full text-center text-sm rounded-lg px-2 py-1.5 border transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed"
                              style={{ backgroundColor: "var(--card-bg)", borderColor: border, color: "var(--card-text)" }} />
                          </td>

                          {extraCols.map(c => (
                            <td key={c.id} className="px-3 py-2">
                              <input type="number" min={0} max={c.max} step={0.5}
                                value={(row.extra[c.id] ?? 0) === 0 ? "" : row.extra[c.id]}
                                placeholder="0"
                                disabled={inputsLocked}
                                onChange={e => updateExtraCell(idx, c.id, e.target.value, c.max)}
                                className="w-full text-center text-sm rounded-lg px-2 py-1.5 border transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent disabled:opacity-60 disabled:cursor-not-allowed"
                                style={{ backgroundColor: "var(--card-bg)", borderColor: border, color: "var(--card-text)" }} />
                            </td>
                          ))}

                          <td className="px-3 py-3 text-center">
                            <span className={`text-sm font-semibold ${atRisk ? "text-red-500 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                              {row.ca_total.toFixed(2)}
                            </span>
                          </td>

                          <td className="px-3 py-3 text-center">
                            <span className={`text-sm font-bold px-2.5 py-1 rounded-full ${gradeColor(row.total)}`}>
                              {row.total.toFixed(2)}
                            </span>
                          </td>

                          <td className="px-3 py-3 text-center">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${gradeColor(row.total)}`}>
                              {row.total > 0 ? letter : "—"}
                            </span>
                          </td>

                          <td className="px-3 py-3 text-center">
                            {row.total > 0 ? (
                              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${pass ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300" : "bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300"}`}>
                                {pass ? "Pass" : "Fail"}
                              </span>
                            ) : <span className="text-[11px]" style={{ color: "var(--card-muted)" }}>—</span>}
                          </td>

                          <td className="px-3 py-3 text-center">
                            {row.rank
                              ? <span className="text-xs font-bold bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 px-2 py-0.5 rounded-full">#{row.rank}</span>
                              : <span className="text-xs" style={{ color: "var(--card-muted)" }}>—</span>}
                          </td>

                          {/* Save state chip */}
                          <td className="px-3 py-3 text-center">
                            {row.dirty ? (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">Unsaved</span>
                            ) : row.db_status === "published" ? (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">Published</span>
                            ) : row.db_status === "submitted" ? (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1">
                                <ClipboardCheck className="w-2.5 h-2.5" /> Submitted
                              </span>
                            ) : row.db_status === "draft" ? (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300">Draft</span>
                            ) : <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>—</span>}
                          </td>

                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 rounded-full h-1.5 min-w-[60px]" style={{ backgroundColor: "var(--hover-bg-strong)" }}>
                                <div className={`h-1.5 rounded-full transition-all duration-500 ${progressBarColor(row.total)}`} style={{ width: `${Math.min(row.total, 100)}%` }} />
                              </div>
                              <span className="text-[11px] w-10 text-right tabular-nums" style={{ color: "var(--card-muted)" }}>
                                {row.total > 0 ? `${row.total.toFixed(1)}%` : ""}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-6 py-3 flex items-center justify-between flex-wrap gap-2 dk-inner" style={{ borderTop: "1px solid var(--card-border)" }}>
                <p className="text-xs" style={{ color: "var(--card-muted)" }}>
                  {config.ca_components.map(c => `${c.label} /${c.max}`).join(" · ")}
                  {" · "}Final /{config.final_percentage}{" · "}Total /100 · Pass ≥ {PASS_THRESHOLD}
                  {isSubmitted && (
                    <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                      <ClipboardCheck className="w-3 h-3" /> Submitted to homeroom
                    </span>
                  )}
                  {classLocked && (
                    <span className="ml-2 text-rose-600 dark:text-rose-400 font-semibold inline-flex items-center gap-1">
                      <ShieldAlert className="w-3 h-3" /> Published
                    </span>
                  )}
                </p>
                {dirtyCount > 0 && !inputsLocked && (
                  <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                    {dirtyCount} unsaved change{dirtyCount !== 1 ? "s" : ""} · click Save Grades
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
