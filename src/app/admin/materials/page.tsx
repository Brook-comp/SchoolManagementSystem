"use client";
import { useEffect, useRef, useState } from "react";
import { ACCEPT_ATTR, ACCEPTED_LABEL } from "@/lib/upload-constants";
import { sortGradeNames } from "@/lib/sort";

// ─── Types ────────────────────────────────────────────────────────────────────

interface AdminMaterial {
  id: number;
  title: string;
  file_path: string;
  uploaded_at: string;
  uploader_id: number;
  uploader_name: string;
  uploader_role: "admin" | "teacher" | "student";
  class_name: string;
  section: string;
  target_audience: "all" | "teachers" | "students";
  target_teacher_id: number | null;
  target_teacher_name: string | null;
  target_grade: string | null;
  target_class_id: number | null;
  target_class_name: string | null;
  target_class_section: string | null;
}

interface ClassOption {
  id: number;
  name: string;
  section: string;
}

interface TeacherOption {
  id: number;
  name: string;
}

// ─── File helpers ─────────────────────────────────────────────────────────────

const FILE_ICONS: Record<string, string> = {
  pdf: "📕", doc: "📘", docx: "📘",
  xls: "📗", xlsx: "📗",
  png: "🖼️", jpg: "🖼️", jpeg: "🖼️", webp: "🖼️",
};
const EXT_LABELS: Record<string, string> = {
  pdf: "PDF", doc: "Word", docx: "Word",
  xls: "Excel", xlsx: "Excel",
  png: "Image", jpg: "Image", jpeg: "Image", webp: "Image",
};

function fileExt(p: string)    { return p.split(".").pop()?.toLowerCase() ?? ""; }
function fileIcon(p: string)   { return FILE_ICONS[fileExt(p)] ?? "📄"; }
function friendlyName(p: string) {
  return decodeURIComponent(p.split("/").pop() ?? p).replace(/^\d+_/, "");
}

function ExtBadge({ filePath }: { filePath: string }) {
  const ext   = fileExt(filePath);
  const label = EXT_LABELS[ext]?.toUpperCase() ?? ext.toUpperCase();
  const color =
    ext === "pdf"                    ? "bg-red-500/15    text-red-400    border-red-500/30"    :
    ext === "doc" || ext === "docx"  ? "bg-blue-500/15   text-blue-400   border-blue-500/30"   :
    ext === "xls" || ext === "xlsx"  ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" :
                                       "bg-white/10      text-slate-300  border-white/20";
  return (
    <span className={`text-xs font-bold px-2 py-0.5 rounded border ${color}`}>
      {label}
    </span>
  );
}

// ─── Uploader badge ───────────────────────────────────────────────────────────

function UploaderBadge({ role, name }: { role: string; name: string }) {
  const isAdmin = role === "admin";
  return (
    <div className="flex items-center gap-1.5">
      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
        isAdmin
          ? "bg-purple-500/15 text-purple-400"
          : "bg-emerald-500/15 text-emerald-400"
      }`}>
        {isAdmin ? "🛡️ Admin" : "👨‍🏫 Teacher"}
      </span>
      <span className="text-sm" style={{ color: "var(--card-muted)" }}>{name}</span>
    </div>
  );
}

// ─── Audience badge ───────────────────────────────────────────────────────────

function AudienceBadge({ material }: { material: AdminMaterial }) {
  const {
    target_audience, target_teacher_name, target_teacher_id,
    target_grade, target_class_name, target_class_section,
  } = material;

  if (target_audience === "all") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
        🌐 Everyone
      </span>
    );
  }
  if (target_audience === "teachers") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
        {target_teacher_id && target_teacher_name
          ? `👨‍🏫 ${target_teacher_name}`
          : "👨‍🏫 All Teachers"}
      </span>
    );
  }
  // students
  if (target_class_name && target_class_section) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400">
        🎓 {target_class_name} — Sec {target_class_section}
      </span>
    );
  }
  if (target_grade) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400">
        🎓 Grade {target_grade} (all sections)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400">
      🎓 All Students
    </span>
  );
}

// ─── SearchableTeacherSelect ──────────────────────────────────────────────────
// Renders a text input that filters a scrollable list of teachers.
// Selecting one sets the value and collapses the list.

interface SearchableTeacherSelectProps {
  teachers: TeacherOption[];
  value: string;           // selected teacher id as string, or ""
  onChange: (id: string) => void;
}

function SearchableTeacherSelect({ teachers, value, onChange }: SearchableTeacherSelectProps) {
  const [query,    setQuery]    = useState("");
  const [open,     setOpen]     = useState(false);
  const containerRef            = useRef<HTMLDivElement>(null);

  const selected = teachers.find(t => String(t.id) === value) ?? null;

  // Filter list by search query
  const filtered = teachers.filter(t =>
    t.name.toLowerCase().includes(query.toLowerCase())
  );

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        // If nothing confirmed yet, clear the typed query
        if (!value) setQuery("");
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [value]);

  function handleSelect(t: TeacherOption) {
    onChange(String(t.id));
    setQuery(t.name);
    setOpen(false);
  }

  function handleClear() {
    onChange("");
    setQuery("");
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative w-72">
      {/* Input row */}
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm select-none">
          🔍
        </span>
        <input
          type="text"
          className="input-field pl-8 pr-8 w-full"
          placeholder="Type to search teacher..."
          value={selected ? selected.name : query}
          onFocus={() => {
            // When the user focuses, clear any locked-in display name so they can type freely
            if (selected) { onChange(""); setQuery(""); }
            setOpen(true);
          }}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          autoComplete="off"
        />
        {/* Clear button — shown only when a teacher is selected */}
        {selected && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors"
            title="Clear selection"
          >
            ✕
          </button>
        )}
      </div>

      {/* Selected chip */}
      {selected && (
        <div className="mt-2 flex items-center gap-2 rounded-lg px-3 py-2"
             style={{ backgroundColor: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.25)" }}>
          <span className="text-sm font-medium text-emerald-400">👨‍🏫 {selected.name}</span>
          <button
            type="button"
            onClick={handleClear}
            className="ml-auto text-emerald-400 hover:text-emerald-300 transition-colors text-xs font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Dropdown list */}
      {open && !selected && (
        <div className="absolute z-30 mt-1 w-full rounded-lg shadow-lg overflow-hidden"
             style={{ backgroundColor: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
          {/* List count hint */}
          <div className="px-3 py-1.5 text-xs" style={{ borderBottom: "1px solid var(--card-border)", color: "var(--card-muted)", backgroundColor: "var(--hover-bg)" }}>
            {filtered.length === 0
              ? "No teachers match"
              : `${filtered.length} teacher${filtered.length !== 1 ? "s" : ""}`}
          </div>
          <ul className="max-h-52 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-4 py-3 text-sm italic" style={{ color: "var(--card-muted)" }}>No results for &ldquo;{query}&rdquo;</li>
            ) : (
              filtered.map(t => (
                <li key={t.id} style={{ borderBottom: "1px solid var(--card-border)" }}>
                  <button
                    type="button"
                    className="w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 transition-colors"
                    style={{ color: "var(--card-text)" }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => handleSelect(t)}
                  >
                    <span className="text-base">👨‍🏫</span>
                    <span>{t.name}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── GradeSectionPicker ───────────────────────────────────────────────────────
// Shows grade pills derived from classes. Once a grade is picked, section chips
// appear beneath it. For "grade" scope the section row is hidden.

interface GradeSectionPickerProps {
  grades: string[];
  classes: ClassOption[];
  scope: "grade" | "section";
  selectedGrade: string;
  selectedClassId: string;
  onGradeChange: (grade: string) => void;
  onSectionChange: (classId: string) => void;
}

function GradeSectionPicker({
  grades,
  classes,
  scope,
  selectedGrade,
  selectedClassId,
  onGradeChange,
  onSectionChange,
}: GradeSectionPickerProps) {
  const sectionsForGrade = selectedGrade
    ? classes
        .filter(c => c.name === selectedGrade)
        .sort((a, b) => a.section.localeCompare(b.section))
    : [];

  return (
    <div className="space-y-3">
      {/* Grade pills */}
      <div>
        <p className="text-xs font-medium text-secondary mb-2">
          Select Grade <span className="text-red-500">*</span>
        </p>
        {grades.length === 0 ? (
          <p className="text-xs text-secondary italic">No grades available</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {grades.map(g => {
              const active = selectedGrade === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => { onGradeChange(g); onSectionChange(""); }}
                  className={`px-3 py-1.5 rounded-lg text-sm font-semibold border transition-all ${
                    active
                      ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                      : "border-white/15 hover:border-blue-500/40 hover:text-blue-400"
                  }`}
                  style={active ? undefined : { color: "var(--card-muted)", backgroundColor: "var(--hover-bg)" }}
                >
                  {g}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Section chips — only for "section" scope */}
      {scope === "section" && (
        <div>
          <p className="text-xs font-medium text-secondary mb-2">
            Select Section <span className="text-red-500">*</span>
          </p>
          {!selectedGrade ? (
            <p className="text-xs text-secondary italic flex items-center gap-1.5">
              <span>☝️</span> Pick a grade above to see its sections
            </p>
          ) : sectionsForGrade.length === 0 ? (
            <p className="text-xs text-secondary italic">No sections found for {selectedGrade}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {sectionsForGrade.map(c => {
                const active = selectedClassId === String(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSectionChange(String(c.id))}
                    className={`px-4 py-1.5 rounded-lg text-sm font-semibold border transition-all ${
                      active
                        ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
                        : "border-white/15 hover:border-indigo-500/40 hover:text-indigo-400"
                    }`}
                    style={active ? undefined : { color: "var(--card-muted)", backgroundColor: "var(--hover-bg)" }}
                  >
                    Section {c.section}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Summary chip */}
      {selectedGrade && (scope === "grade" || (scope === "section" && selectedClassId)) && (
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs" style={{ color: "var(--card-muted)" }}>Selected:</span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
            🎓{" "}
            {scope === "grade"
              ? `Grade ${selectedGrade} — all sections`
              : `Grade ${selectedGrade}, Section ${
                  sectionsForGrade.find(c => String(c.id) === selectedClassId)?.section ?? ""
                }`}
          </span>
          <button
            type="button"
            onClick={() => { onGradeChange(""); onSectionChange(""); }}
            className="text-xs transition-colors ml-1"
            style={{ color: "var(--card-muted)" }}
            onMouseEnter={e => (e.currentTarget.style.color = "var(--card-text)")}
            onMouseLeave={e => (e.currentTarget.style.color = "var(--card-muted)")}
            title="Clear"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AdminMaterialsPage() {
  const [materials, setMaterials] = useState<AdminMaterial[]>([]);
  const [classes,   setClasses]   = useState<ClassOption[]>([]);
  const [teachers,  setTeachers]  = useState<TeacherOption[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showForm,  setShowForm]  = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState("");

  // ── Form state ──────────────────────────────────────────────────────────────
  const [title,          setTitle]          = useState("");
  const [file,           setFile]           = useState<File | null>(null);
  const [targetAudience, setTargetAudience] = useState<"all" | "teachers" | "students">("all");
  const [teacherScope,   setTeacherScope]   = useState<"all" | "specific">("all");
  const [targetTeacher,  setTargetTeacher]  = useState("");
  const [studentScope,   setStudentScope]   = useState<"all" | "grade" | "section">("all");
  const [targetGrade,    setTargetGrade]    = useState("");
  const [targetClassId,  setTargetClassId]  = useState("");

  const fileRef = useRef<HTMLInputElement>(null);

  // ── Filter state ────────────────────────────────────────────────────────────
  const [search,         setSearch]         = useState("");
  const [filterExt,      setFilterExt]      = useState("");
  const [filterUploader, setFilterUploader] = useState("");
  const [filterAudience, setFilterAudience] = useState("");

  // ── Load ────────────────────────────────────────────────────────────────────

  // Fetch one endpoint safely: returns the parsed array or [] on any failure.
  // Never throws — a broken endpoint degrades gracefully instead of freezing the page.
  async function safeFetch<T>(url: string): Promise<T[]> {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`[materials] ${url} returned ${res.status}`);
        return [];
      }
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.error(`[materials] fetch failed for ${url}:`, err);
      return [];
    }
  }

  async function load() {
    setLoading(true);
    setLoadError("");

    // Fetch all three in parallel; each one degrades independently on failure.
    const [materials, classes, teachers] = await Promise.all([
      safeFetch<AdminMaterial>("/api/admin/materials"),
      safeFetch<ClassOption>("/api/classes"),
      safeFetch<TeacherOption>("/api/admin/teachers"),
    ]);

    setMaterials(materials);
    setClasses(classes);
    setTeachers(teachers);

    // Warn admin if supporting data couldn't be loaded — upload form will still open
    // but grade/teacher dropdowns will be empty.
    if (classes.length === 0 || teachers.length === 0) {
      setLoadError(
        "Some dropdown data couldn't be loaded. " +
        "Grade and teacher lists may be empty — refresh to retry."
      );
    }

    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  // ── Derived ─────────────────────────────────────────────────────────────────

  const grades = sortGradeNames(Array.from(new Set(classes.map(c => c.name))));

  const uploaderOptions = (() => {
    const seen = new Map<string, { key: string; label: string }>();
    for (const m of materials) {
      const key = m.uploader_role === "admin" ? "admin" : String(m.uploader_id);
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          label: m.uploader_role === "admin"
            ? `🛡️ Admin (${m.uploader_name})`
            : `👨‍🏫 ${m.uploader_name}`,
        });
      }
    }
    return Array.from(seen.values()).sort((a, b) => {
      if (a.key === "admin") return -1;
      if (b.key === "admin") return 1;
      return a.label.localeCompare(b.label);
    });
  })();

  const extensions = Array.from(new Set(materials.map(m => fileExt(m.file_path)))).sort();

  const filtered = materials.filter(m => {
    const matchSearch =
      !search ||
      m.title.toLowerCase().includes(search.toLowerCase()) ||
      m.uploader_name.toLowerCase().includes(search.toLowerCase()) ||
      (m.class_name ?? "").toLowerCase().includes(search.toLowerCase());
    const matchExt      = !filterExt      || fileExt(m.file_path) === filterExt;
    const matchUploader =
      !filterUploader ||
      (filterUploader === "admin"
        ? m.uploader_role === "admin"
        : String(m.uploader_id) === filterUploader);
    const matchAudience = !filterAudience || m.target_audience === filterAudience;
    return matchSearch && matchExt && matchUploader && matchAudience;
  });

  // ── Form helpers ─────────────────────────────────────────────────────────────

  function resetForm() {
    setTitle(""); setFile(null);
    setTargetAudience("all");
    setTeacherScope("all"); setTargetTeacher("");
    setStudentScope("all"); setTargetGrade(""); setTargetClassId("");
    setError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  // ── Upload ───────────────────────────────────────────────────────────────────

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) { setError("Please select a file."); return; }
    if (targetAudience === "teachers" && teacherScope === "specific" && !targetTeacher) {
      setError("Please select a specific teacher."); return;
    }
    if (targetAudience === "students" && studentScope === "grade" && !targetGrade) {
      setError("Please select a grade."); return;
    }
    if (targetAudience === "students" && studentScope === "section" && (!targetGrade || !targetClassId)) {
      setError("Please select both a grade and a section."); return;
    }

    setError(""); setSaving(true);

    const fd = new FormData();
    fd.append("title",           title);
    fd.append("target_audience", targetAudience);
    fd.append("file",            file);

    if (targetAudience === "teachers" && teacherScope === "specific" && targetTeacher) {
      fd.append("target_teacher_id", targetTeacher);
    }
    if (targetAudience === "students") {
      if (studentScope === "grade" && targetGrade)   fd.append("target_grade",    targetGrade);
      if (studentScope === "section" && targetClassId) fd.append("target_class_id", targetClassId);
    }

    const res = await fetch("/api/admin/materials", { method: "POST", body: fd });
    setSaving(false);

    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "Upload failed" }));
      setError(data.error || "Upload failed");
      return;
    }

    resetForm(); setShowForm(false); load();
  }

  // ── Delete ───────────────────────────────────────────────────────────────────

  async function handleDelete(id: number, title: string) {
    if (!confirm(`Delete "${title}"? This will remove the file and the record.`)) return;
    await fetch("/api/admin/materials", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    load();
  }

  // ── Render ────────────────────────────────────────────────────────────────────

  const hasFilters = search || filterExt || filterUploader || filterAudience;

  return (
    <div>
      {/* ── Header ───────────────────────────────────────────────────────────── */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Materials</h1>
          <p className="text-secondary text-sm mt-1">
            Files uploaded for teachers, students, or everyone
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="self-start sm:self-center text-xs font-semibold px-3 py-1.5 rounded-full
                           bg-pink-500/15 text-pink-400 border border-pink-500/30">
            {materials.length} file{materials.length !== 1 ? "s" : ""}
          </span>
          <button
            className="btn-primary"
            onClick={() => { setShowForm(!showForm); if (showForm) resetForm(); }}
          >
            {showForm ? "Cancel" : "📎 Upload File"}
          </button>
        </div>
      </div>

      {/* ── Load warning ─────────────────────────────────────────────────────── */}
      {loadError && (
        <div className="mb-4 flex items-start gap-2 text-sm px-4 py-2.5 rounded-lg"
             style={{ backgroundColor: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.3)", color: "#fbbf24" }}>
          <span className="shrink-0">⚠️</span>
          <span>{loadError}</span>
          <button
            className="ml-auto font-medium underline"
            style={{ color: "#fbbf24" }}
            onClick={() => load()}
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Upload form ──────────────────────────────────────────────────────── */}
      {showForm && (
        <div className="dk-card mb-6 p-6">
          <h2 className="font-semibold mb-4" style={{ color: "var(--card-text)" }}>Upload New Material</h2>

          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2.5 rounded-lg">
              <span className="shrink-0">⚠️</span>{error}
            </div>
          )}

          <form onSubmit={handleUpload} className="space-y-5">
            {/* Title */}
            <div>
              <label className="block text-sm font-medium mb-1">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                className="input-field"
                placeholder="Enter material title"
                value={title}
                onChange={e => setTitle(e.target.value)}
                required
                autoFocus
              />
            </div>

            {/* ── Target Audience ─────────────────────────────────────────────── */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Target Audience <span className="text-red-500">*</span>
              </label>

              {/* Primary 3-pill selector */}
              <div className="flex gap-2 mb-4 flex-wrap">
                {(["all", "teachers", "students"] as const).map(opt => {
                  const labels: Record<string, string> = {
                    all:      "🌐 All (Everyone)",
                    teachers: "👨‍🏫 Teachers Only",
                    students: "🎓 Students Only",
                  };
                  const active = targetAudience === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setTargetAudience(opt);
                        setTeacherScope("all"); setTargetTeacher("");
                        setStudentScope("all"); setTargetGrade(""); setTargetClassId("");
                      }}
                      className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                        active
                          ? "bg-primary text-white border-primary"
                          : "bg-white text-gray-700 border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      {labels[opt]}
                    </button>
                  );
                })}
              </div>

              {/* ── Teachers sub-panel ──────────────────────────────────────── */}
              {targetAudience === "teachers" && (
                <div className="rounded-xl border border-green-200 bg-green-50/40 p-4 space-y-4">
                  <p className="text-xs font-semibold text-green-700 uppercase tracking-wide">
                    Teacher Scope
                  </p>

                  {/* Scope radio */}
                  <div className="flex gap-5">
                    {(["all", "specific"] as const).map(s => (
                      <label key={s} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="teacherScope"
                          value={s}
                          checked={teacherScope === s}
                          onChange={() => {
                            setTeacherScope(s);
                            if (s === "all") setTargetTeacher("");
                          }}
                          className="accent-primary"
                        />
                        <span className="text-sm font-medium">
                          {s === "all" ? "All Teachers" : "Specific Teacher"}
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* Searchable teacher picker */}
                  {teacherScope === "specific" && (
                    <div>
                      <p className="text-xs font-medium text-secondary mb-2">
                        Search &amp; select a teacher <span className="text-red-500">*</span>
                      </p>
                      <SearchableTeacherSelect
                        teachers={teachers}
                        value={targetTeacher}
                        onChange={setTargetTeacher}
                      />
                    </div>
                  )}

                  {/* Summary for "all" */}
                  {teacherScope === "all" && (
                    <p className="text-xs text-green-700 flex items-center gap-1.5">
                      <span>✅</span> This material will be visible to all {teachers.length} teacher{teachers.length !== 1 ? "s" : ""}
                    </p>
                  )}
                </div>
              )}

              {/* ── Students sub-panel ──────────────────────────────────────── */}
              {targetAudience === "students" && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-4">
                  <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">
                    Student Scope
                  </p>

                  {/* Scope radio */}
                  <div className="flex gap-5 flex-wrap">
                    {([
                      ["all",     "All Students"],
                      ["grade",   "Specific Grade"],
                      ["section", "Specific Section"],
                    ] as const).map(([s, label]) => (
                      <label key={s} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="studentScope"
                          value={s}
                          checked={studentScope === s}
                          onChange={() => {
                            setStudentScope(s);
                            setTargetGrade(""); setTargetClassId("");
                          }}
                          className="accent-primary"
                        />
                        <span className="text-sm font-medium">{label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Grade / Section cascade picker */}
                  {(studentScope === "grade" || studentScope === "section") && (
                    <GradeSectionPicker
                      grades={grades}
                      classes={classes}
                      scope={studentScope}
                      selectedGrade={targetGrade}
                      selectedClassId={targetClassId}
                      onGradeChange={setTargetGrade}
                      onSectionChange={setTargetClassId}
                    />
                  )}

                  {/* Summary for "all students" */}
                  {studentScope === "all" && (
                    <p className="text-xs text-blue-700 flex items-center gap-1.5">
                      <span>✅</span> This material will be visible to all students
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* File */}
            <div>
              <label className="block text-sm font-medium mb-1">
                File <span className="text-red-500">*</span>
                <span className="text-gray-400 font-normal text-xs ml-1">
                  ({ACCEPTED_LABEL}, max 20 MB)
                </span>
              </label>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT_ATTR}
                className="input-field"
                onChange={e => { setFile(e.target.files?.[0] ?? null); setError(""); }}
                required
              />
              {file && (
                <p className="text-xs text-secondary mt-1 flex items-center gap-1">
                  {fileIcon(file.name)} {file.name}
                  <span className="text-gray-400">({(file.size / 1024).toFixed(1)} KB)</span>
                  <button
                    type="button"
                    className="text-red-500 hover:text-red-700 ml-1"
                    onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}
                  >
                    ✕
                  </button>
                </p>
              )}
            </div>

            {/* Uploader info */}
            <div className="flex items-center gap-2 text-xs text-secondary">
              <span>Will be recorded as uploaded by:</span>
              <span className="font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">
                🛡️ Admin
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-1">
              <button type="button" className="btn-secondary"
                onClick={() => { setShowForm(false); resetForm(); }}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Uploading…" : "📤 Upload"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Filters ──────────────────────────────────────────────────────────── */}
      {!loading && materials.length > 0 && (
        <div className="flex flex-wrap gap-3 mb-4 items-center">
          <input
            className="input-field w-64"
            placeholder="Search materials..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          <select
            className="input-field w-44"
            value={filterAudience}
            onChange={e => setFilterAudience(e.target.value)}
          >
            <option value="">All audiences</option>
            <option value="all">🌐 Everyone</option>
            <option value="teachers">👨‍🏫 Teachers</option>
            <option value="students">🎓 Students</option>
          </select>

          <select
            className="input-field w-52"
            value={filterUploader}
            onChange={e => setFilterUploader(e.target.value)}
          >
            <option value="">All uploaders</option>
            {uploaderOptions.map(o => (
              <option key={o.key} value={o.key}>{o.label}</option>
            ))}
          </select>

          <select
            className="input-field w-36"
            value={filterExt}
            onChange={e => setFilterExt(e.target.value)}
          >
            <option value="">All types</option>
            {extensions.map(ext => (
              <option key={ext} value={ext}>{EXT_LABELS[ext] ?? ext.toUpperCase()}</option>
            ))}
          </select>

          {hasFilters && (
            <button
              className="text-sm text-secondary hover:text-gray-900 underline"
              onClick={() => { setSearch(""); setFilterExt(""); setFilterUploader(""); setFilterAudience(""); }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* ── Table ────────────────────────────────────────────────────────────── */}
      <div className="card p-0 overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-secondary">
            <div className="text-3xl mb-2">⏳</div>Loading…
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-secondary">
            <div className="text-5xl mb-4">📂</div>
            <p className="font-medium">
              {hasFilters ? "No files match your filters" : "No materials uploaded yet"}
            </p>
            <p className="text-sm mt-1">
              {hasFilters
                ? "Try adjusting or clearing the filters"
                : "Upload a file above, or ask teachers to upload from their portal"}
            </p>
            {!hasFilters && (
              <button className="btn-primary mt-4 text-sm" onClick={() => setShowForm(true)}>
                📎 Upload First File
              </button>
            )}
          </div>
        ) : (
          /* Responsive Table Container with Dual Overflow */
          <div className="w-full overflow-x-auto max-h-[calc(100vh-220px)] overflow-y-auto rounded-lg border border-border">
            <table className="w-full relative">
              <thead className="sticky top-0 bg-card z-20 shadow-sm border-b border-border">
                <tr className="table-header">
                  <th className="text-left py-3 px-5 bg-card">File</th>
                  <th className="text-left py-3 px-5 bg-card">Type</th>
                  <th className="text-left py-3 px-5 bg-card">Audience</th>
                  <th className="text-left py-3 px-5 bg-card">Uploaded by</th>
                  <th className="text-left py-3 px-5 bg-card">Date</th>
                  <th className="text-left py-3 px-5 bg-card sticky right-0 z-30 shadow-md border-l border-border">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map(m => (
                  <tr key={m.id} className="hover:bg-muted/50 dark:hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2">
                        <span className="text-xl shrink-0">{fileIcon(m.file_path)}</span>
                        <div>
                          <p className="font-medium text-sm">{m.title}</p>
                          <p className="text-xs text-muted-foreground font-mono truncate max-w-48">
                            {friendlyName(m.file_path)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-5">
                      <ExtBadge filePath={m.file_path} />
                    </td>
                    <td className="py-3 px-5">
                      <AudienceBadge material={m} />
                    </td>
                    <td className="py-3 px-5">
                      <UploaderBadge role={m.uploader_role} name={m.uploader_name} />
                    </td>
                    <td className="py-3 px-5 text-muted-foreground text-sm whitespace-nowrap">
                      {new Date(m.uploaded_at).toLocaleDateString("en-US", {
                        year: "numeric", month: "short", day: "numeric",
                      })}
                    </td>
                    <td className="py-3 px-5 sticky right-0 bg-card z-30 shadow-md border-l border-border">
                      <div className="flex items-center gap-2">
                        <a
                          href={m.file_path}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs px-3 py-1.5 rounded-md border border-primary text-primary hover:bg-primary hover:text-white transition-colors font-medium"
                        >
                          📥 Download
                        </a>
                        <button
                          onClick={() => handleDelete(m.id, m.title)}
                          className="text-xs px-2.5 py-1.5 rounded-md border border-red-200 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors font-medium"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <div className="px-5 py-3 border-t border-border text-xs text-muted-foreground bg-muted/20">
            Showing {filtered.length} of {materials.length} files
          </div>
        )}
      </div>
    </div>
  );
}
