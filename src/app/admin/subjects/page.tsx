"use client";
import { useEffect, useRef, useState } from "react";
import { Subject } from "@/lib/types";
import { sortGradeNames } from "@/lib/sort";

// ─── Grade colour map ─────────────────────────────────────────────────────────
// Dark-mode safe: uses opacity-based backgrounds that work on both light/dark canvas.
const GRADE_COLORS: Record<string, string> = {
  "Grade 9":  "bg-blue-500/15   text-blue-400   border-blue-500/30",
  "Grade 10": "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
  "Grade 11": "bg-purple-500/15 text-purple-400 border-purple-500/30",
  "Grade 12": "bg-pink-500/15   text-pink-400   border-pink-500/30",
};
const GRADE_COLOR_FALLBACK = "bg-white/10 text-slate-300 border-white/20";

/** Return the Tailwind colour string for any grade name. */
function gradeColor(g: string): string {
  return GRADE_COLORS[g] ?? GRADE_COLOR_FALLBACK;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Parse the stored comma-separated grade_level string into an array. */
function parseGrades(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw.split(",").map(g => g.trim()).filter(Boolean);
}

// ─── Multi-grade checkbox group ───────────────────────────────────────────────

interface GradeCheckboxGroupProps {
  /** All available grades — derived dynamically from loaded data. */
  grades:   string[];
  selected: string[];
  onChange: (next: string[]) => void;
}

function GradeCheckboxGroup({ grades, selected, onChange }: GradeCheckboxGroupProps) {
  function toggle(grade: string) {
    if (selected.includes(grade)) onChange(selected.filter(g => g !== grade));
    else                          onChange([...selected, grade]);
  }

  function toggleAll() {
    if (selected.length === grades.length) onChange([]);
    else                                   onChange([...grades]);
  }

  const allChecked  = grades.length > 0 && selected.length === grades.length;
  const someChecked = selected.length > 0 && !allChecked;

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 cursor-pointer select-none group">
        <input
          type="checkbox"
          className="w-4 h-4 rounded accent-primary cursor-pointer"
          checked={allChecked}
          ref={el => { if (el) el.indeterminate = someChecked; }}
          onChange={toggleAll}
        />
        <span className="text-sm font-semibold transition-colors group-hover:text-emerald-400" style={{ color: "var(--card-text)" }}>
          All Grades
        </span>
      </label>

      <div className="pl-2 flex flex-wrap gap-x-4 gap-y-2 border-l-2 border-white/10">
        {grades.map(g => (
          <label key={g} className="flex items-center gap-1.5 cursor-pointer select-none group">
            <input
              type="checkbox"
              className="w-4 h-4 rounded accent-primary cursor-pointer"
              checked={selected.includes(g)}
              onChange={() => toggle(g)}
            />
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border transition-colors ${
              selected.includes(g) ? gradeColor(g) : "bg-white/5 border-white/15 group-hover:border-white/30"
            }`} style={selected.includes(g) ? undefined : { color: "var(--card-muted)" }}>
              {g}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

// ─── Grade level badge(s) ─────────────────────────────────────────────────────

function GradeBadges({ gradeLevel }: { gradeLevel: string | null }) {
  const grades = parseGrades(gradeLevel);
  if (grades.length === 0) {
    return <span className="text-xs italic" style={{ color: "var(--card-muted)" }}>All Grades</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {grades.map(g => (
        <span key={g} className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${gradeColor(g)}`}>
          {g}
        </span>
      ))}
    </div>
  );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────

function EditSubjectModal({
  subject, availableGrades, onClose, onSaved,
}: {
  subject:         Subject;
  availableGrades: string[];
  onClose:         () => void;
  onSaved:         () => void;
}) {
  const [form, setForm] = useState({
    subject_name: subject.subject_name,
    subject_code: subject.subject_code,
    grade_levels: parseGrades(subject.grade_level),
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setTimeout(() => nameRef.current?.focus(), 50); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setSaving(true);
    const res = await fetch(`/api/admin/subjects/${subject.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject_name: form.subject_name,
        subject_code: form.subject_code,
        grade_levels: form.grade_levels,
      }),
    });
    setSaving(false);
    if (!res.ok) { setError((await res.json()).error || "Failed"); return; }
    onSaved(); onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dk-card rounded-xl shadow-2xl w-full max-w-md mx-4 p-0 overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <h2 className="text-lg font-bold" style={{ color: "var(--card-text)" }}>Edit Subject</h2>
          <button onClick={onClose} className="text-2xl transition-colors" style={{ color: "var(--card-muted)" }}>&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4" autoComplete="off">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2 rounded-md flex gap-2">
              <span>⚠️</span>{error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>
              Subject Name <span className="text-red-400">*</span>
            </label>
            <input ref={nameRef} className="input-field"
              value={form.subject_name}
              onChange={e => setForm({ ...form, subject_name: e.target.value })} required />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>
              Subject Code <span className="text-red-400">*</span>
            </label>
            <input className="input-field font-mono uppercase"
              value={form.subject_code}
              onChange={e => setForm({ ...form, subject_code: e.target.value.toUpperCase() })}
              maxLength={20} required />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: "var(--card-muted)" }}>
              Grade Level(s)
              <span className="font-normal text-xs ml-1" style={{ color: "var(--card-muted)" }}>(leave blank for all grades)</span>
            </label>
            <GradeCheckboxGroup
              grades={availableGrades}
              selected={form.grade_levels}
              onChange={next => setForm({ ...form, grade_levels: next })}
            />
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SubjectsPage() {
  const [subjects,    setSubjects]    = useState<Subject[]>([]);
  const [form,        setForm]        = useState({
    subject_name: "",
    subject_code: "",
    grade_levels: [] as string[],
  });
  const [showForm,    setShowForm]    = useState(false);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState("");
  const [mergeMsg,    setMergeMsg]    = useState("");
  const [saving,      setSaving]      = useState(false);
  const [search,      setSearch]      = useState("");
  const [filterGrade, setFilterGrade] = useState("");
  const [editSubject, setEditSubject] = useState<Subject | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/subjects");
      if (!res.ok) { setSubjects([]); setLoading(false); return; }
      const data = await res.json();
      const arr: Subject[] = Array.isArray(data) ? data : [];
      setSubjects([...arr].sort((a, b) => a.subject_name.localeCompare(b.subject_name)));
    } catch {
      setSubjects([]);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  // ── Derived: all grade names that appear in loaded subjects (sorted) ────────
  const availableGrades: string[] = sortGradeNames(
    Array.from(
      new Set(subjects.flatMap(s => parseGrades(s.grade_level)))
    )
  );

  // ── Grade counts map ───────────────────────────────────────────────────────
  const gradeCounts: Record<string, number> = {};
  subjects.forEach(s => {
    const grades = parseGrades(s.grade_level);
    if (grades.length === 0) {
      gradeCounts["none"] = (gradeCounts["none"] || 0) + 1;
    } else {
      grades.forEach(g => { gradeCounts[g] = (gradeCounts[g] || 0) + 1; });
    }
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setMergeMsg(""); setSaving(true);
    const res = await fetch("/api/admin/subjects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject_name: form.subject_name,
        subject_code: form.subject_code,
        grade_levels: form.grade_levels,
      }),
    });
    setSaving(false);
    const data = await res.json();
    if (!res.ok) { setError(data.error || "Failed"); return; }
    if (data.merged) {
      setMergeMsg(data.message);
      setForm({ subject_name: "", subject_code: "", grade_levels: [] });
      setShowForm(false);
      load();
      return;
    }
    setForm({ subject_name: "", subject_code: "", grade_levels: [] });
    setShowForm(false);
    load();
  }

  async function handleDelete(id: number, name: string) {
    if (!confirm(`Delete "${name}"? This will remove all associated grades and assignments.`)) return;
    await fetch(`/api/admin/subjects/${id}`, { method: "DELETE" });
    load();
  }

  const filtered = subjects
    .filter(s => {
      const matchSearch = !search ||
        s.subject_name.toLowerCase().includes(search.toLowerCase()) ||
        s.subject_code.toLowerCase().includes(search.toLowerCase());
      const storedGrades = parseGrades(s.grade_level);
      const matchGrade = !filterGrade ||
        (filterGrade === "none" ? storedGrades.length === 0 : storedGrades.includes(filterGrade));
      return matchSearch && matchGrade;
    })
    .sort((a, b) => a.subject_name.localeCompare(b.subject_name));

  return (
    <div>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>Manage Subjects</h1>
          <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
            {subjects.length} subject{subjects.length !== 1 ? "s" : ""}
            {filterGrade && filterGrade !== "none" && (
              <span className="ml-2 font-medium text-emerald-400">· Showing {filterGrade}</span>
            )}
          </p>
        </div>
        <button className="btn-primary"
          onClick={() => { setShowForm(!showForm); setError(""); setMergeMsg(""); }}>
          {showForm ? "Cancel" : "+ Add Subject"}
        </button>
      </div>

      {/* Merge info banner */}
      {mergeMsg && (
        <div className="mb-4 flex items-start justify-between gap-3 bg-blue-500/10 border border-blue-500/20 text-blue-400 text-sm px-4 py-3 rounded-lg">
          <span>ℹ️ {mergeMsg}</span>
          <button className="text-blue-400 hover:text-blue-300 font-bold text-base shrink-0" onClick={() => setMergeMsg("")}>×</button>
        </div>
      )}

      {/* New subject form */}
      {showForm && (
        <div className="dk-card mb-6 p-6">
          <h2 className="font-semibold mb-4" style={{ color: "var(--card-text)" }}>New Subject</h2>
          {error && (
            <div className="mb-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-2 rounded-md flex gap-2">
              <span>⚠️</span>{error}
            </div>
          )}
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="flex gap-4 items-end flex-wrap">
              <div className="flex-1 min-w-48">
                <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>Subject Name <span className="text-red-400">*</span></label>
                <input className="input-field" placeholder="Enter subject name"
                  value={form.subject_name}
                  onChange={e => setForm({ ...form, subject_name: e.target.value })}
                  required autoFocus />
              </div>
              <div className="flex-1 min-w-36">
                <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>Subject Code <span className="text-red-400">*</span></label>
                <input className="input-field font-mono" placeholder="Enter subject code"
                  value={form.subject_code}
                  onChange={e => setForm({ ...form, subject_code: e.target.value.toUpperCase() })}
                  required maxLength={20} />
              </div>
              <div className="flex-shrink-0">
                <p className="text-xs mb-1" style={{ color: "var(--card-muted)" }}>Preview</p>
                <div className={`rounded-lg px-3 py-2 text-sm min-w-44 border transition-all ${
                  form.subject_name
                    ? "bg-emerald-500/10 border-emerald-500/20 font-medium text-emerald-400"
                    : "bg-white/5 border-dashed italic"
                }`} style={form.subject_name ? undefined : { borderColor: "var(--card-border)", color: "var(--card-muted)" }}>
                  {form.subject_name
                    ? <>
                        {form.subject_name}
                        {form.subject_code && (
                          <span className="font-mono text-xs ml-1 opacity-70">({form.subject_code})</span>
                        )}
                        {form.grade_levels.length > 0 && (
                          <span className="block text-xs mt-0.5 opacity-70">{form.grade_levels.join(", ")}</span>
                        )}
                      </>
                    : "Subject name (CODE)"}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: "var(--card-muted)" }}>
                Grade Level(s)
                <span className="font-normal text-xs ml-1" style={{ color: "var(--card-muted)" }}>(leave blank for all grades)</span>
              </label>
              <GradeCheckboxGroup
                grades={availableGrades}
                selected={form.grade_levels}
                onChange={next => setForm({ ...form, grade_levels: next })}
              />
            </div>

            <div className="flex justify-end">
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Creating…" : "Create"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Search + Grade filter */}
      {subjects.length > 0 && (
        <div className="flex flex-wrap gap-3 mb-4 items-center">
          <input className="input-field w-64" placeholder="Search subjects..."
            value={search} onChange={e => setSearch(e.target.value)} />

          <select className="input-field w-48" value={filterGrade} onChange={e => setFilterGrade(e.target.value)}>
            <option value="">All Grades ({subjects.length})</option>
            {availableGrades.map(g => (
              <option key={g} value={g}>{g} ({gradeCounts[g] ?? 0})</option>
            ))}
            <option value="none">Unspecified ({gradeCounts["none"] ?? 0})</option>
          </select>

          {(search || filterGrade) && (
            <button className="text-sm hover:underline transition-colors" style={{ color: "var(--card-muted)" }}
              onClick={() => { setSearch(""); setFilterGrade(""); }}>
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* Grade summary pills — all driven from loaded data */}
      {!loading && subjects.length > 0 && !search && !filterGrade && (
        <div className="flex flex-wrap gap-2 mb-4">
          {availableGrades.filter(g => gradeCounts[g]).map(g => (
            <button key={g} onClick={() => setFilterGrade(g)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all hover:shadow-sm hover:brightness-110 ${gradeColor(g)}`}>
              {g} · {gradeCounts[g]} subject{gradeCounts[g] !== 1 ? "s" : ""}
            </button>
          ))}
          {(gradeCounts["none"] ?? 0) > 0 && (
            <button onClick={() => setFilterGrade("none")}
              className="text-xs font-semibold px-3 py-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 hover:shadow-sm transition-all"
              style={{ color: "var(--card-muted)" }}>
              Unspecified · {gradeCounts["none"]}
            </button>
          )}
        </div>
      )}

      {/* Table */}
      <div className="dk-card p-0 overflow-hidden">
        {loading ? (
          <div className="text-center py-12" style={{ color: "var(--card-muted)" }}><div className="text-3xl mb-2">⏳</div>Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12" style={{ color: "var(--card-muted)" }}>
            <div className="text-4xl mb-3">📚</div>
            <p className="font-medium" style={{ color: "var(--card-text)" }}>{search || filterGrade ? "No subjects match your filters" : "No subjects yet"}</p>
            {!search && !filterGrade && (
              <button className="btn-primary mt-4 text-sm" onClick={() => setShowForm(true)}>+ Add Subject</button>
            )}
            {(search || filterGrade) && (
              <button className="btn-secondary mt-4 text-sm" onClick={() => { setSearch(""); setFilterGrade(""); }}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="w-full overflow-x-auto max-h-[calc(100vh-220px)] overflow-y-auto">
            <table className="w-full relative">
              <thead className="sticky top-0 z-20 shadow-sm" style={{ borderBottom: "1px solid var(--card-border)", backgroundColor: "var(--card-bg)" }}>
                <tr className="text-xs uppercase tracking-wide" style={{ color: "var(--card-muted)" }}>
                  <th className="text-left py-3 px-5 w-10" style={{ backgroundColor: "var(--card-bg)" }}>#</th>
                  <th className="text-left py-3 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Subject Name</th>
                  <th className="text-left py-3 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Code</th>
                  <th className="text-left py-3 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Grade Level(s)</th>
                  <th className="text-left py-3 px-5 sticky right-0 z-30 shadow-md" style={{ backgroundColor: "var(--card-bg)", borderLeft: "1px solid var(--card-border)" }}>Actions</th>
                </tr>
              </thead>
              <tbody className="dk-divide">
                {filtered.map((s, i) => (
                  <tr key={s.id} className="dk-hover transition-colors">
                    <td className="py-3 px-5 text-sm" style={{ color: "var(--card-muted)" }}>{i + 1}</td>
                    <td className="py-3 px-5 font-medium" style={{ color: "var(--card-text)" }}>{s.subject_name}</td>
                    <td className="py-3 px-5">
                      <span className="font-mono text-xs px-2.5 py-1 rounded border"
                        style={{ backgroundColor: "var(--hover-bg)", color: "var(--card-muted)", borderColor: "var(--card-border)" }}>
                        {s.subject_code}
                      </span>
                    </td>
                    <td className="py-3 px-5"><GradeBadges gradeLevel={s.grade_level} /></td>
                    <td className="py-3 px-5 sticky right-0 z-30 shadow-md" style={{ backgroundColor: "var(--card-bg)", borderLeft: "1px solid var(--card-border)" }}>
                      <div className="flex items-center gap-2">
                        <button onClick={() => setEditSubject(s)}
                          className="text-xs px-3 py-1.5 rounded-md border font-medium transition-colors"
                          style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}
                          onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                          onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}>
                          ✏️ Edit
                        </button>
                        <button onClick={() => handleDelete(s.id, s.subject_name)}
                          className="text-xs px-3 py-1.5 rounded-md border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors font-medium">
                          🗑️ Delete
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
          <div className="px-5 py-3 flex justify-between text-xs" style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)", color: "var(--card-muted)" }}>
            <span>Showing {filtered.length} of {subjects.length} subjects</span>
            {filterGrade && <span className="font-medium text-emerald-400">{filterGrade}</span>}
          </div>
        )}
      </div>

      {/* Edit modal */}
      {editSubject && (
        <EditSubjectModal
          subject={editSubject}
          availableGrades={availableGrades}
          onClose={() => setEditSubject(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}
