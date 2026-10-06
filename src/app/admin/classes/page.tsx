"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Class } from "@/lib/types";
import { sortGradeNames } from "@/lib/sort";

interface ClassWithEnrollment extends Class {
  enrolled: number;
  is_full: boolean;
  homeroom_teacher: string | null;
}

// ─── Capacity edit modal ───────────────────────────────────────────────────────
function EditCapacityModal({
  cls, onClose, onSaved,
}: {
  cls: ClassWithEnrollment; onClose: () => void; onSaved: () => void;
}) {
  const [capacity, setCapacity] = useState(String(cls.max_capacity));
  const [saving,   setSaving]   = useState(false);
  const [error,    setError]    = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 50); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const val = parseInt(capacity);
    if (isNaN(val) || val < 1 || val > 200) { setError("Must be between 1 and 200."); return; }
    if (val < cls.enrolled) { setError(`Cannot be below current enrollment (${cls.enrolled}).`); return; }
    setError(""); setSaving(true);
    const res = await fetch(`/api/admin/classes/${cls.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ max_capacity: val }),
    });
    setSaving(false);
    if (!res.ok) { setError((await res.json()).error || "Failed"); return; }
    onSaved(); onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-card rounded-xl shadow-2xl w-full max-w-sm mx-4 p-0 overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>Edit Capacity</h2>
          <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }}>×</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-4 py-3 text-sm text-emerald-400">
            <p className="font-semibold">{cls.name} — Section {cls.section}</p>
            <p className="mt-0.5" style={{ color: "var(--card-muted)" }}>Enrollment: <strong style={{ color: "var(--card-text)" }}>{cls.enrolled}</strong> / <strong style={{ color: "var(--card-text)" }}>{cls.max_capacity}</strong></p>
          </div>
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2 rounded-md">{error}</div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>
              New Max Capacity <span className="text-red-400">*</span>
            </label>
            <input ref={inputRef} type="number" className="input-field"
              min={cls.enrolled || 1} max={200} value={capacity}
              onChange={e => setCapacity(e.target.value)} required />
            <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>Min: {cls.enrolled} · Max: 200</p>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Update"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Section row ───────────────────────────────────────────────────────────────
// Props include homeroom teacher — redundant subtitle removed
function SectionRow({
  c, onEdit, onDelete, isHighlight, rowRef,
}: {
  c: ClassWithEnrollment;
  onEdit: () => void;
  onDelete: () => void;
  isHighlight?: boolean;
  rowRef?: React.RefCallback<HTMLTableRowElement>;
}) {
  const pct = Math.min((c.enrolled / c.max_capacity) * 100, 100);

  const barColor =
    pct >= 100 ? "bg-red-500" :
    pct >= 85  ? "bg-orange-400" :
    pct >= 50  ? "bg-yellow-400" : "bg-green-500";

  const statusBadge =
    c.is_full ? { label: "🔴 FULL",        cls: "bg-red-500/15    text-red-400"    } :
    pct >= 85  ? { label: "🟠 NEARLY FULL", cls: "bg-orange-500/15 text-orange-400" } :
                 { label: "🟢 OPEN",        cls: "bg-emerald-500/15 text-emerald-400" };

  const enrollBadge =
    c.is_full ? "bg-red-500/15    text-red-300"    :
    pct >= 85  ? "bg-orange-500/15 text-orange-300" :
                 "bg-white/10      text-slate-200";

  return (
    <tr
      ref={rowRef}
      className={`dk-hover transition-colors ${isHighlight ? "gradebook-highlight" : ""}`}
    >
      {/* Section */}
      <td className="py-3 px-5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center text-sm font-bold shrink-0">
            {c.section}
          </div>
          <p className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>{c.section}</p>
        </div>
      </td>

      {/* Homeroom teacher */}
      <td className="py-3 px-5">
        {c.homeroom_teacher ? (
          <div className="flex items-center gap-1.5">
            <span className="text-emerald-400 text-sm">👨‍🏫</span>
            <span className="text-sm font-medium" style={{ color: "var(--card-text)" }}>{c.homeroom_teacher}</span>
          </div>
        ) : (
          <span className="text-xs italic" style={{ color: "var(--card-muted)" }}>Unassigned</span>
        )}
      </td>

      {/* Enrollment */}
      <td className="py-3 px-5 text-center">
        <span className={`text-sm font-bold px-2.5 py-1 rounded-full ${enrollBadge}`}>
          {c.enrolled} / {c.max_capacity}
        </span>
      </td>

      {/* Fill level bar */}
      <td className="py-3 px-5">
        <div className="flex items-center gap-2">
          <div className="flex-1 bg-white/10 rounded-full h-2.5 overflow-hidden min-w-20">
            <div
              className={`h-2.5 rounded-full transition-all duration-300 ${barColor}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs font-medium w-9 text-right" style={{ color: "var(--card-muted)" }}>
            {Math.round(pct)}%
          </span>
        </div>
      </td>

      {/* Status */}
      <td className="py-3 px-5 text-center">
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${statusBadge.cls}`}>
          {statusBadge.label}
        </span>
      </td>

      {/* Remaining spots */}
      <td className="py-3 px-5 text-center text-sm" style={{ color: "var(--card-muted)" }}>
        {c.max_capacity - c.enrolled} left
      </td>

      {/* Sticky Actions Column */}
      <td className="py-3 px-5 sticky right-0 bg-card shadow-md z-20 border-l border-border">
        <div className="flex items-center gap-1.5">
          <button onClick={onEdit}
            className="text-xs px-2.5 py-1.5 rounded-md border transition-colors font-medium"
            style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}
            onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
            onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>
            ✏️ Capacity
          </button>
          <button onClick={onDelete}
            className="text-xs px-2.5 py-1.5 rounded-md border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors font-medium">
            🗑️
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── Grade accent maps (dark-mode safe) ──────────────────────────────────────
// Left-border accent colour + icon badge colour per grade
const GRADE_ACCENT: Record<string, { border: string; icon: string; badge: string }> = {
  "Grade 9":  { border: "border-l-blue-500",   icon: "bg-blue-500/20   text-blue-400",   badge: "bg-blue-500/15   text-blue-300   dark:border-blue-500/40"   },
  "Grade 10": { border: "border-l-indigo-500", icon: "bg-indigo-500/20 text-indigo-400", badge: "bg-indigo-500/15 text-indigo-300 dark:border-indigo-500/40" },
  "Grade 11": { border: "border-l-purple-500", icon: "bg-purple-500/20 text-purple-400", badge: "bg-purple-500/15 text-purple-300 dark:border-purple-500/40" },
  "Grade 12": { border: "border-l-pink-500",   icon: "bg-pink-500/20   text-pink-400",   badge: "bg-pink-500/15   text-pink-300   dark:border-pink-500/40"   },
};
const GRADE_ACCENT_FALLBACK = {
  border: "border-l-emerald-500",
  icon:   "bg-emerald-500/20 text-emerald-400",
  badge:  "bg-emerald-500/15 text-emerald-300 dark:border-emerald-500/40",
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ClassesPage() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlightId");
  const searchQuery = searchParams.get("search") ?? "";

  const [classes,   setClasses]   = useState<ClassWithEnrollment[]>([]);
  const [activeTab, setActiveTab] = useState<string>("all");
  
  // Highlighting state for search navigation
  const [highlightedClassId, setHighlightedClassId] = useState<number | null>(
    highlightId ? Number(highlightId) : null
  );
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());
  const [form,      setForm]      = useState({ name: "", section: "", max_capacity: "40" });
  const [showForm,  setShowForm]  = useState(false);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState("");
  const [saving,    setSaving]    = useState(false);
  const [editCls,   setEditCls]   = useState<ClassWithEnrollment | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/classes");
      if (!res.ok) { setClasses([]); setLoading(false); return; }
      const data = await res.json();
      setClasses(Array.isArray(data) ? data : []);
    } catch {
      setClasses([]);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  // ── Scroll to + pulse-highlight target class once classes are loaded ────────
  useEffect(() => {
    if (!highlightedClassId || classes.length === 0) return;
    const el = rowRefs.current.get(highlightedClassId);
    if (!el) return;
    
    // Smooth-scroll the row into view with a little offset
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    // Apply a brief highlight pulse, then fade it out after 2.5 s
    el.classList.add("gradebook-highlight");
    
    const t = setTimeout(() => {
      el.classList.remove("gradebook-highlight");
      setHighlightedClassId(null); // reset so repeat searches can re-trigger
    }, 2500);
    return () => clearTimeout(t);
  }, [highlightedClassId, classes]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSaving(true);
    const res = await fetch("/api/admin/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (!res.ok) { setError((await res.json()).error || "Failed"); return; }
    // If tab is "all", switch to the new grade tab
    if (form.name) setActiveTab(form.name);
    setForm({ name: "", section: "", max_capacity: "40" });
    setShowForm(false);
    load();
  }

  async function handleDelete(c: ClassWithEnrollment) {
    const msg = c.enrolled > 0
      ? `"${c.name} — Section ${c.section}" has ${c.enrolled} enrolled student(s).\nDeleting will unassign them. Continue?`
      : `Delete "${c.name} — Section ${c.section}"?`;
    if (!confirm(msg)) return;
    await fetch(`/api/admin/classes/${c.id}`, { method: "DELETE" });
    load();
  }

  // Filter classes based on search query
  const filteredClasses = searchQuery ? 
    classes.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.section.toLowerCase().includes(searchQuery.toLowerCase()) ||
      `${c.name} - ${c.section}`.toLowerCase().includes(searchQuery.toLowerCase())
    ) : classes;

  // Build grade groups
  const grouped = filteredClasses.reduce<Record<string, ClassWithEnrollment[]>>((acc, c) => {
    if (!acc[c.name]) acc[c.name] = [];
    acc[c.name].push(c);
    return acc;
  }, {});

  const grades        = sortGradeNames(Object.keys(grouped));
  const allTabs       = ["all", ...grades];
  const visibleGrades = activeTab === "all" ? grades : grades.filter(g => g === activeTab);
  const totalEnrolled = filteredClasses.reduce((s, c) => s + c.enrolled, 0);
  const totalCapacity = filteredClasses.reduce((s, c) => s + c.max_capacity, 0);
  const fullCount     = filteredClasses.filter(c => c.is_full).length;

  // Live preview label
  const previewLabel = form.name && form.section
    ? `${form.name} — Section ${form.section} (${form.max_capacity || 40} cap)`
    : null;

  return (
    <div>
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>Manage Classes</h1>
          <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
            {classes.length} section{classes.length !== 1 ? "s" : ""} across {grades.length} grade{grades.length !== 1 ? "s" : ""}
            &nbsp;·&nbsp;
            <span className="font-medium" style={{ color: "var(--card-text)" }}>{totalEnrolled}/{totalCapacity}</span> enrolled
            {fullCount > 0 && (
              <span className="ml-2 bg-red-500/15 text-red-400 text-xs font-semibold px-2 py-0.5 rounded-full">
                {fullCount} full
              </span>
            )}
          </p>
        </div>
        <button className="btn-primary"
          onClick={() => { setShowForm(!showForm); setError(""); }}>
          {showForm ? "Cancel" : "+ Add Class"}
        </button>
      </div>

      {/* New class form */}
      {showForm && (
        <div className="card mb-5">
          <h2 className="font-semibold mb-4">New Class</h2>
          {error && (
            <div className="mb-3 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-2 rounded-md flex gap-2">
              <span>⚠️</span>{error}
            </div>
          )}
          <form onSubmit={handleCreate} className="flex gap-4 items-end flex-wrap">
            {/* Grade */}
            <div className="flex-1 min-w-36">
              <label className="block text-sm font-medium mb-1">Grade <span className="text-red-500">*</span></label>
              <input className="input-field" placeholder="Enter grade name"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                list="grade-suggestions" required autoFocus />
              <datalist id="grade-suggestions">
                {/* Suggestions are derived from grades already in the DB */}
                {Array.from(new Set(classes.map(c => c.name))).sort().map(g => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>

            {/* Section */}
            <div className="flex-1 min-w-24">
              <label className="block text-sm font-medium mb-1">Section <span className="text-red-500">*</span></label>
              <input
                className="input-field uppercase"
                placeholder="Enter section letter"
                value={form.section}
                onChange={e => {
                  // Strip everything that isn't a letter — enforce A–Z only
                  const clean = e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase();
                  setForm({ ...form, section: clean });
                }}
                maxLength={5}
                list="section-suggestions"
                required
              />
              <datalist id="section-suggestions">
                {["A","B","C","D","E"].map(s => <option key={s} value={s} />)}
              </datalist>
              <p className="text-xs text-gray-400 mt-0.5">Letters only — A, B, C…</p>
            </div>

            {/* Capacity */}
            <div className="flex-1 min-w-28">
              <label className="block text-sm font-medium mb-1">Max Capacity <span className="text-red-500">*</span></label>
              <input type="number" className="input-field" placeholder="Enter max capacity"
                min={1} max={200} value={form.max_capacity}
                onChange={e => setForm({ ...form, max_capacity: e.target.value })} required />
            </div>

            {/* Live preview box */}
            <div className="flex-shrink-0">
              <p className="text-xs text-secondary mb-1">Live Preview</p>
              <div className={`rounded-lg px-4 py-2.5 text-sm min-w-52 border transition-all ${
                previewLabel
                  ? "bg-primary/5 border-primary/30 text-primary font-semibold"
                  : "bg-gray-50 border-dashed border-gray-300 text-gray-400 italic"
              }`}>
                {previewLabel ?? "Grade — Section (cap)"}
              </div>
            </div>

            <button type="submit" className="btn-primary flex-shrink-0" disabled={saving}>
              {saving ? "Creating…" : "Create"}
            </button>
          </form>
        </div>
      )}

      {/* Grade tabs */}
      {!loading && classes.length > 0 && (
        <div className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-800/60 rounded-xl mb-5 overflow-x-auto" style={{ border: "1px solid var(--card-border)" }}>
          {allTabs.map(tab => {
            const isAll  = tab === "all";
            const count  = isAll ? filteredClasses.length : (grouped[tab]?.length ?? 0);
            const active = activeTab === tab;
            const accent = isAll ? GRADE_ACCENT_FALLBACK : (GRADE_ACCENT[tab] ?? GRADE_ACCENT_FALLBACK);

            return (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                  active
                    ? "bg-white dark:bg-gray-700 shadow-sm"
                    : "hover:bg-white/5"
                }`}
                style={{ color: active ? "var(--card-text)" : "var(--card-muted)" }}>
                <span>{isAll ? "🏫" : "📚"}</span>
                {isAll ? "All Grades" : tab}
                <span className={`px-1.5 py-0.5 rounded-full text-xs font-bold ${
                  active ? accent.badge : "bg-white/10 text-slate-400"
                }`}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="dk-card text-center py-12" style={{ color: "var(--card-muted)" }}>
          <div className="text-3xl mb-2">⏳</div>Loading classes…
        </div>
      ) : classes.length === 0 ? (
        <div className="dk-card text-center py-16" style={{ color: "var(--card-muted)" }}>
          <div className="text-5xl mb-4">🏫</div>
          <p className="font-medium text-lg" style={{ color: "var(--card-text)" }}>No classes yet</p>
          <p className="text-sm mt-1">Add your first grade and section</p>
          <button className="btn-primary mt-4 text-sm" onClick={() => setShowForm(true)}>
            + Add First Class
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {visibleGrades.map(grade => {
            const sections      = (grouped[grade] ?? []).sort((a, b) => a.section.localeCompare(b.section));
            const gradeEnrolled = sections.reduce((s, c) => s + c.enrolled, 0);
            const gradeCapacity = sections.reduce((s, c) => s + c.max_capacity, 0);
            const gradePct      = gradeCapacity > 0 ? Math.round((gradeEnrolled / gradeCapacity) * 100) : 0;
            const accent        = GRADE_ACCENT[grade] ?? GRADE_ACCENT_FALLBACK;

            return (
              <div key={grade} className="dk-card p-0 overflow-hidden border-l-4" style={{ borderLeftColor: "transparent" }}
                  onMouseEnter={undefined}>
                {/* Swap the opaque colored banner for a sleek dark header with left accent bar */}
                <div className={`border-l-4 ${accent.border} px-5 py-4 flex items-center justify-between`}
                  style={{ backgroundColor: "var(--card-bg)", borderBottom: "1px solid var(--card-border)" }}>
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl ${accent.icon} flex items-center justify-center text-base font-bold`}>
                      {grade.replace("Grade ", "")}
                    </div>
                    <div>
                      <h3 className="font-bold text-lg" style={{ color: "var(--card-text)" }}>{grade}</h3>
                      <p className="text-xs mt-0.5" style={{ color: "var(--card-muted)" }}>
                        {sections.length} section{sections.length !== 1 ? "s" : ""}
                        &nbsp;·&nbsp;{gradeEnrolled}/{gradeCapacity} enrolled ({gradePct}%)
                      </p>
                    </div>
                  </div>
                  {/* Overall capacity bar */}
                  <div className="hidden sm:flex items-center gap-3">
                    <div className="w-32 bg-white/10 rounded-full h-2">
                      <div className="h-2 rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${Math.min(gradePct, 100)}%` }} />
                    </div>
                    <span className="text-sm font-semibold" style={{ color: "var(--card-muted)" }}>{gradePct}%</span>
                  </div>
                </div>

                {/* Quick summary badges */}
                <div className="px-5 py-3 flex flex-wrap gap-2"
                  style={{ borderBottom: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
                  {sections.map(c => (
                    <span key={c.id} className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                      c.is_full
                        ? "bg-red-500/15 text-red-400 border-red-500/30"
                        : c.enrolled / c.max_capacity >= 0.85
                        ? "bg-orange-500/15 text-orange-400 border-orange-500/30"
                        : "bg-white/5 border-white/10"
                    }`} style={c.is_full || c.enrolled / c.max_capacity >= 0.85 ? undefined : { color: "var(--card-muted)" }}>
                      Sec {c.section} — {c.enrolled}/{c.max_capacity}
                      {c.is_full && " 🔴"}
                    </span>
                  ))}
                </div>

                {/* Detail Table */}
                <div className="w-full overflow-x-auto max-h-[calc(100vh-280px)] overflow-y-auto">
                  <table className="w-full relative">
                    <thead className="sticky top-0 z-20 shadow-sm" style={{ borderBottom: "1px solid var(--card-border)", backgroundColor: "var(--card-bg)" }}>
                      <tr className="text-xs uppercase tracking-wide" style={{ color: "var(--card-muted)" }}>
                        <th className="text-left py-2.5 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Section</th>
                        <th className="text-left py-2.5 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Homeroom Teacher</th>
                        <th className="py-2.5 px-5 text-center" style={{ backgroundColor: "var(--card-bg)" }}>Enrollment</th>
                        <th className="py-2.5 px-5 text-left" style={{ backgroundColor: "var(--card-bg)" }}>Fill Level</th>
                        <th className="py-2.5 px-5 text-center" style={{ backgroundColor: "var(--card-bg)" }}>Status</th>
                        <th className="py-2.5 px-5 text-center" style={{ backgroundColor: "var(--card-bg)" }}>Remaining</th>
                        <th className="py-2.5 px-5 text-left sticky right-0 shadow-md z-30" style={{ backgroundColor: "var(--card-bg)", borderLeft: "1px solid var(--card-border)" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody className="dk-divide">
                      {sections.map(c => {
                        const isHighlight = c.id === highlightedClassId;
                        return (
                          <SectionRow
                            key={c.id}
                            c={c}
                            onEdit={() => setEditCls(c)}
                            onDelete={() => handleDelete(c)}
                            isHighlight={isHighlight}
                            rowRef={el => {
                              if (el) rowRefs.current.set(c.id, el);
                              else rowRefs.current.delete(c.id);
                            }}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Footer shortcut */}
                <div className="px-5 py-3 flex items-center justify-between"
                  style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
                  <p className="text-xs" style={{ color: "var(--card-muted)" }}>
                    {gradeEnrolled} enrolled · {gradeCapacity - gradeEnrolled} seats available
                  </p>
                  <button
                    onClick={() => {
                      setForm({ name: grade, section: "", max_capacity: "40" });
                      setShowForm(true);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="text-xs text-emerald-500 hover:text-emerald-400 hover:underline font-medium transition-colors"
                  >
                    + Add Section to {grade}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Capacity modal */}
      {editCls && (
        <EditCapacityModal cls={editCls} onClose={() => setEditCls(null)} onSaved={load} />
      )}
    </div>
  );
}
