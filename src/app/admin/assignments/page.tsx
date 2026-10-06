"use client";
import { useEffect, useState } from "react";
import { User, Class, Subject, TeacherAssignment } from "@/lib/types";
import { sortGradeNames } from "@/lib/sort";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GroupedTeacherAssignment {
  teacherId: number;
  teacherName: string;
  /** Unique subject names taught by this teacher */
  subjects: string[];
  /** Raw assignment rows for this teacher (each = one class+subject combo) */
  rawRows: TeacherAssignment[];
  /** Per-badge: { label, id } used for inline removal */
  sectionIds: { label: string; id: number; subject_name: string; class_id: number; subject_id: number }[];
}

// ─── Grouping helper ──────────────────────────────────────────────────────────

function groupAssignmentsByTeacher(
  rawAssignments: TeacherAssignment[]
): GroupedTeacherAssignment[] {
  const map: Record<number, GroupedTeacherAssignment> = {};

  for (const a of rawAssignments) {
    const id = a.teacher_id;

    if (!map[id]) {
      map[id] = {
        teacherId: id,
        teacherName: a.teacher_name ?? "",
        subjects: [],
        rawRows: [],
        sectionIds: [],
      };
    }

    // Accumulate unique subject names
    const subjectName = a.subject_name ?? "";
    if (subjectName && !map[id].subjects.includes(subjectName)) {
      map[id].subjects.push(subjectName);
    }

    // Deduplicate by assignment id AND by label+subject combo to prevent
    // any visual duplicate badges regardless of data source
    const candidateLabel = `${a.class_name ?? ""} - Sec ${a.section ?? ""}`;
    const alreadyById    = map[id].sectionIds.some((s) => s.id === a.id);
    const alreadyByLabel = map[id].sectionIds.some(
      (s) => s.label === candidateLabel && s.subject_name === subjectName
    );
    if (!alreadyById && !alreadyByLabel) {
      map[id].sectionIds.push({
        label: candidateLabel,
        id: a.id,
        subject_name: subjectName,
        class_id: a.class_id,
        subject_id: a.subject_id,
      });
    }

    map[id].rawRows.push(a);
  }

  return Object.values(map).map((row) => ({
    ...row,
    subjects: [...row.subjects].sort((a, b) => a.localeCompare(b)),
  }));
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────

interface EditModalProps {
  group: GroupedTeacherAssignment;
  allClasses: Class[];
  allSubjects: Subject[];
  onClose: () => void;
  onSaved: () => void;
}

function EditModal({ group, allClasses, allSubjects, onClose, onSaved }: EditModalProps) {
  // Rows being added in this session (not yet saved)
  const [addRows, setAddRows] = useState<{ class_id: string; subject_id: string }[]>([
    { class_id: "", subject_id: "" },
  ]);
  const [removingIds, setRemovingIds] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const classGrades = sortGradeNames(Array.from(new Set(allClasses.map((c) => c.name))));

  // Close on Escape
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  // Remove a single existing assignment inline (no confirm — user is in edit context)
  async function removeExisting(id: number) {
    setRemovingIds((prev) => new Set(prev).add(id));
    await fetch(`/api/admin/assignments/${id}`, { method: "DELETE" });
    setRemovingIds((prev) => { const s = new Set(prev); s.delete(id); return s; });
    // Optimistically update the group's sectionIds — real sync on save/close
    group.sectionIds = group.sectionIds.filter((s) => s.id !== id);
    group.subjects = Array.from(
      new Set(group.sectionIds.map((s) => s.subject_name).filter(Boolean))
    ).sort();
    // Force re-render of parent on close
  }

  function updateAddRow(index: number, field: "class_id" | "subject_id", value: string) {
    setAddRows((rows) =>
      rows.map((r, i) => (i === index ? { ...r, [field]: value } : r))
    );
    setErrorMsg("");
  }

  function appendAddRow() {
    setAddRows((rows) => [...rows, { class_id: "", subject_id: "" }]);
  }

  function removeAddRow(index: number) {
    setAddRows((rows) => rows.filter((_, i) => i !== index));
  }

  async function handleSave() {
    const toCreate = addRows.filter((r) => r.class_id && r.subject_id);
    if (toCreate.length === 0) { onClose(); onSaved(); return; }

    // Check duplicates against existing
    const conflicts: string[] = [];
    for (const row of toCreate) {
      const exists = group.sectionIds.some(
        (s) =>
          String(s.class_id) === String(row.class_id) &&
          String(s.subject_id) === String(row.subject_id)
      );
      if (exists) {
        const cls = allClasses.find((c) => String(c.id) === String(row.class_id));
        const sub = allSubjects.find((s) => String(s.id) === String(row.subject_id));
        conflicts.push(`${cls?.name} Sec ${cls?.section} — ${sub?.subject_name}`);
      }
    }
    if (conflicts.length) {
      setErrorMsg(`Already assigned: ${conflicts.join(", ")}`);
      return;
    }

    setSaving(true);
    setErrorMsg("");
    const results = await Promise.all(
      toCreate.map((row) =>
        fetch("/api/admin/assignments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teacher_id: group.teacherId,
            class_id: row.class_id,
            subject_id: row.subject_id,
          }),
        }).then((r) => r.json())
      )
    );
    setSaving(false);

    const failed = results.filter((r) => r.error);
    if (failed.length) {
      setErrorMsg(failed[0].error || "Some assignments failed");
      return;
    }

    onClose();
    onSaved();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) { onClose(); onSaved(); } }}
    >
      <div className="dk-card rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 shrink-0" style={{ borderBottom: "1px solid var(--card-border)" }}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm shrink-0">
              {group.teacherName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight" style={{ color: "var(--card-text)" }}>Edit Assignments</h2>
              <p className="text-xs" style={{ color: "var(--card-muted)" }}>{group.teacherName}</p>
            </div>
          </div>
          <button
            onClick={() => { onClose(); onSaved(); }}
            className="text-2xl leading-none transition-colors"
            style={{ color: "var(--card-muted)" }}
          >
            &times;
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-6">
          {/* ── Current assignments ── */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: "var(--card-muted)" }}>
              Current Assignments
            </h3>
            {group.sectionIds.length === 0 ? (
              <p className="text-sm italic" style={{ color: "var(--card-muted)" }}>No assignments — add some below.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {group.sectionIds.map((sec) => {
                  const removing = removingIds.has(sec.id);
                  return (
                    <span
                      key={sec.id}
                      className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-all ${
                        removing
                          ? "bg-white/5 text-slate-500 border-white/10 opacity-50"
                          : "bg-slate-800 border-slate-700 text-indigo-300 hover:bg-slate-700"
                      }`}
                    >
                      <span>{sec.label}</span>
                      <span className="opacity-40">·</span>
                      <span className="text-emerald-400">{sec.subject_name}</span>
                      <button
                        disabled={removing}
                        onClick={() => removeExisting(sec.id)}
                        title="Remove this assignment"
                        className="ml-0.5 text-slate-400 hover:text-red-400 font-bold transition-colors disabled:cursor-wait"
                      >
                        {removing ? "…" : "×"}
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </section>

          {/* ── Add new rows ── */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: "var(--card-muted)" }}>
              Add New Assignments
            </h3>

            {errorMsg && (
              <div className="mb-3 flex items-start gap-2 bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-3 py-2 rounded-md">
                <span>⚠️</span>
                <span>{errorMsg}</span>
                <button className="ml-auto font-bold shrink-0" onClick={() => setErrorMsg("")}>×</button>
              </div>
            )}

            <div className="space-y-2">
              {addRows.map((row, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <select
                    className="input-field flex-1 text-sm"
                    value={row.class_id}
                    onChange={(e) => updateAddRow(i, "class_id", e.target.value)}
                  >
                    <option value="">— Class —</option>
                    {classGrades.map((grade) => (
                      <optgroup key={grade} label={grade}>
                        {allClasses
                          .filter((c) => c.name === grade)
                          .sort((a, b) => a.section.localeCompare(b.section))
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} — Sec {c.section}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>

                  <select
                    className="input-field flex-1 text-sm"
                    value={row.subject_id}
                    onChange={(e) => updateAddRow(i, "subject_id", e.target.value)}
                  >
                    <option value="">— Subject —</option>
                    {allSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.subject_name} ({s.subject_code})
                      </option>
                    ))}
                  </select>

                  {addRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeAddRow(i)}
                      className="text-slate-400 hover:text-red-400 text-lg font-bold shrink-0 w-7 h-7 flex items-center justify-center rounded hover:bg-red-500/10 transition-colors"
                      title="Remove this row"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={appendAddRow}
              className="mt-2 text-xs text-emerald-400 hover:text-emerald-300 hover:underline font-medium flex items-center gap-1 transition-colors"
            >
              + Add another row
            </button>
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 shrink-0" style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
          <button
            type="button"
            className="btn-secondary text-sm"
            onClick={() => { onClose(); onSaved(); }}
          >
            Close
          </button>
          <button
            type="button"
            className="btn-primary text-sm"
            onClick={handleSave}
            disabled={saving || addRows.every((r) => !r.class_id || !r.subject_id)}
          >
            {saving ? "Saving…" : "Save New Assignments"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [form, setForm] = useState({ teacher_id: "", class_id: "", subject_id: "" });
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [filterTeacher, setFilterTeacher] = useState("");
  const [editGroup, setEditGroup] = useState<GroupedTeacherAssignment | null>(null);
  // Track which badge ids are in the process of being deleted (inline)
  const [removingIds, setRemovingIds] = useState<Set<number>>(new Set());

  async function load() {
    setLoading(true);
    try {
      const [a, u, c, s] = await Promise.all([
        fetch("/api/admin/assignments").then((r) => r.json()).catch(() => []),
        fetch("/api/admin/users").then((r) => r.json()).catch(() => []),
        fetch("/api/classes").then((r) => r.json()).catch(() => []),
        fetch("/api/admin/subjects").then((r) => r.json()).catch(() => []),
      ]);
      const safeA = Array.isArray(a) ? a : [];
      const safeU = Array.isArray(u) ? u : [];
      const safeC = Array.isArray(c) ? c : [];
      const safeS = Array.isArray(s) ? s : [];
      setAssignments(safeA);
      setTeachers(safeU.filter((usr: User) => usr.role === "teacher"));
      setClasses(safeC);
      setSubjects([...safeS].sort((a: Subject, b: Subject) => a.subject_name.localeCompare(b.subject_name)));
    } catch {
      setAssignments([]);
      setTeachers([]);
      setClasses([]);
      setSubjects([]);
    }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  // Prevent Duplicate Assignments
  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");

    const isDuplicate = assignments.some(
      (a) =>
        String(a.teacher_id) === String(form.teacher_id) &&
        String(a.class_id) === String(form.class_id) &&
        String(a.subject_id) === String(form.subject_id)
    );
    if (isDuplicate) {
      setErrorMsg("⚠️ This teacher is already assigned to this exact class and subject.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "Failed to assign teacher" }));
        setErrorMsg(err.message || "Failed to assign teacher");
        setSaving(false);
        return;
      }
      setSaving(false);
      setForm({ teacher_id: "", class_id: "", subject_id: "" });
      setShowForm(false);
      load();
    } catch {
      setErrorMsg("Network error. Please try again.");
      setSaving(false);
    }
  }

  // Inline badge delete — no confirm dialog, immediate with spinner state
  async function handleBadgeDelete(id: number) {
    setRemovingIds((prev) => new Set(prev).add(id));
    await fetch(`/api/admin/assignments/${id}`, { method: "DELETE" });
    // Optimistically remove from local state so UI updates instantly
    setAssignments((prev) => prev.filter((a) => a.id !== id));
    setRemovingIds((prev) => { const s = new Set(prev); s.delete(id); return s; });
  }

  // Bulk "Clear All" — one confirm for the whole teacher
  async function handleClearAll(row: GroupedTeacherAssignment) {
    if (!confirm(`Remove ALL ${row.sectionIds.length} assignments for ${row.teacherName}?`)) return;
    await Promise.all(
      row.sectionIds.map((sec) =>
        fetch(`/api/admin/assignments/${sec.id}`, { method: "DELETE" })
      )
    );
    load();
  }

  // Derived state
  const groupedAssignments = groupAssignmentsByTeacher(assignments);
  const classGrades = sortGradeNames(Array.from(new Set(classes.map((c) => c.name))));
  const filteredGrouped = groupedAssignments.filter(
    (g) =>
      !filterTeacher ||
      String(g.teacherId) === filterTeacher ||
      g.teacherName?.toLowerCase().includes(filterTeacher.toLowerCase())
  );
  const uniqueTeachers = groupedAssignments.length;
  const uniqueClasses = new Set(assignments.map((a) => a.class_id)).size;

  return (
    <div>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>Teacher Assignments</h1>
          <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>
            {assignments.length} assignment{assignments.length !== 1 ? "s" : ""} across{" "}
            {uniqueTeachers} teacher{uniqueTeachers !== 1 ? "s" : ""} and {uniqueClasses} class
            {uniqueClasses !== 1 ? "es" : ""}
          </p>
        </div>
        <button
          className="btn-primary"
          onClick={() => { setShowForm(!showForm); setErrorMsg(""); }}
        >
          {showForm ? "Cancel" : "+ Assign Teacher"}
        </button>
      </div>

      {/* New assignment form */}
      {showForm && (
        <div className="dk-card mb-6 p-6">
          <h2 className="font-semibold mb-4 text-lg" style={{ color: "var(--card-text)" }}>New Assignment</h2>

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-md font-medium flex items-center justify-between">
              <span>{errorMsg}</span>
              <button type="button" className="font-bold text-base ml-2 shrink-0" onClick={() => setErrorMsg("")}>×</button>
            </div>
          )}

          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>Teacher <span className="text-red-400">*</span></label>
              <select
                className="input-field"
                value={form.teacher_id}
                onChange={(e) => { setForm({ ...form, teacher_id: e.target.value }); if (errorMsg) setErrorMsg(""); }}
                required
              >
                <option value="">— Select Teacher —</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>Class <span className="text-red-400">*</span></label>
              <select
                className="input-field"
                value={form.class_id}
                onChange={(e) => { setForm({ ...form, class_id: e.target.value }); if (errorMsg) setErrorMsg(""); }}
                required
              >
                <option value="">— Select Class —</option>
                {classGrades.map((grade) => (
                  <optgroup key={grade} label={grade}>
                    {classes
                      .filter((c) => c.name === grade)
                      .sort((a, b) => a.section.localeCompare(b.section))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — Section {c.section}
                          {c.enrolled != null ? ` (${c.enrolled}/${c.max_capacity})` : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-muted)" }}>Subject <span className="text-red-400">*</span></label>
              <select
                className="input-field"
                value={form.subject_id}
                onChange={(e) => { setForm({ ...form, subject_id: e.target.value }); if (errorMsg) setErrorMsg(""); }}
                required
              >
                <option value="">— Select Subject —</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.subject_name} ({s.subject_code})</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? "Assigning…" : "Assign"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter */}
      {assignments.length > 0 && (
        <div className="mb-4 flex items-center gap-3">
          <select
            className="input-field w-56"
            value={filterTeacher}
            onChange={(e) => setFilterTeacher(e.target.value)}
          >
            <option value="">All Teachers</option>
            {teachers
              .filter((t) => assignments.some((a) => a.teacher_id === t.id))
              .map((t) => (
                <option key={t.id} value={String(t.id)}>{t.name}</option>
              ))}
          </select>
          {filterTeacher && (
            <button className="text-sm hover:underline transition-colors" style={{ color: "var(--card-muted)" }} onClick={() => setFilterTeacher("")}>
              Clear filter
            </button>
          )}
        </div>
      )}

      {/* Table */}
      <div className="dk-card p-0 overflow-hidden">
        {loading ? (
          <div className="text-center py-12" style={{ color: "var(--card-muted)" }}>
            <div className="text-3xl mb-2">⏳</div>Loading…
          </div>
        ) : filteredGrouped.length === 0 ? (
          <div className="text-center py-12" style={{ color: "var(--card-muted)" }}>
            <div className="text-4xl mb-3">📋</div>
            <p className="font-medium" style={{ color: "var(--card-text)" }}>
              {filterTeacher ? "No assignments for this teacher" : "No assignments yet"}
            </p>
            {!filterTeacher && (
              <button className="btn-primary mt-4 text-sm" onClick={() => setShowForm(true)}>
                + Assign Teacher
              </button>
            )}
          </div>
        ) : (
          <div className="w-full overflow-x-auto max-h-[calc(100vh-220px)] overflow-y-auto">
            <table className="w-full relative">
              <thead className="sticky top-0 z-20 shadow-sm" style={{ borderBottom: "1px solid var(--card-border)", backgroundColor: "var(--card-bg)" }}>
                <tr className="text-xs uppercase tracking-wide" style={{ color: "var(--card-muted)" }}>
                  <th className="text-left py-3 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Teacher Name</th>
                  <th className="text-left py-3 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Subject(s) Taught</th>
                  <th className="text-left py-3 px-5" style={{ backgroundColor: "var(--card-bg)" }}>Assigned Classes &amp; Sections</th>
                  <th className="text-left py-3 px-5 sticky right-0 z-30 shadow-md" style={{ backgroundColor: "var(--card-bg)", borderLeft: "1px solid var(--card-border)" }}>Actions</th>
                </tr>
              </thead>
              <tbody className="dk-divide">
              {filteredGrouped.map((row) => (
                <tr key={row.teacherId} className="dk-hover transition-colors">
                  {/* Teacher Name */}
                  <td className="py-3 px-5">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                        {row.teacherName.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-medium text-sm" style={{ color: "var(--card-text)" }}>{row.teacherName}</span>
                    </div>
                  </td>

                  {/* Subjects — high-contrast readable text */}
                  <td className="py-3 px-5 text-sm font-medium text-slate-200 dark:text-slate-200" style={{ color: "var(--card-text)" }}>
                    {row.subjects.join(", ")}
                  </td>

                  {/* Section badges — dark-safe, deduplicated */}
                  <td className="py-3 px-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {row.sectionIds.map((sec) => {
                        const removing = removingIds.has(sec.id);
                        return (
                          <span
                            key={sec.id}
                            className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded border transition-all ${
                              removing
                                ? "bg-white/5 text-slate-500 border-white/10 opacity-50"
                                : "bg-slate-800 border-slate-700 text-indigo-300 hover:bg-slate-700"
                            }`}
                          >
                            {sec.label}
                            <button
                              disabled={removing}
                              title={removing ? "Removing…" : "Remove this assignment"}
                              onClick={() => handleBadgeDelete(sec.id)}
                              className="hover:text-red-400 font-bold ml-0.5 text-slate-400 transition-colors disabled:cursor-wait"
                            >
                              {removing ? "…" : "×"}
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="py-3 px-5 sticky right-0 z-20 shadow-md" style={{ backgroundColor: "var(--card-bg)", borderLeft: "1px solid var(--card-border)" }}>
                    <div className="flex items-center gap-2">
                      <button
                        className="text-xs px-3 py-1.5 rounded-md border font-medium transition-colors"
                        style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}
                        onMouseEnter={e => (e.currentTarget.style.backgroundColor = "var(--hover-bg)")}
                        onMouseLeave={e => (e.currentTarget.style.backgroundColor = "")}
                        onClick={() => setEditGroup(row)}
                      >
                        ✏️ Edit
                      </button>
                      <button
                        className="text-xs px-3 py-1.5 rounded-md border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors font-medium"
                        onClick={() => handleClearAll(row)}
                      >
                        🗑️ Clear All
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}
        {!loading && filteredGrouped.length > 0 && (
          <div className="px-5 py-3 text-xs" style={{ borderTop: "1px solid var(--card-border)", backgroundColor: "var(--hover-bg)", color: "var(--card-muted)" }}>
            Showing {filteredGrouped.length} teacher{filteredGrouped.length !== 1 ? "s" : ""} (
            {assignments.length} total active class allocations)
          </div>
        )}
      </div>

      {/* Edit modal */}
      {editGroup && (
        <EditModal
          group={editGroup}
          allClasses={classes}
          allSubjects={subjects}
          onClose={() => setEditGroup(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}
