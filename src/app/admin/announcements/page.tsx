"use client";
import { useEffect, useRef, useState } from "react";
import { Announcement } from "@/lib/types";
import { ACCEPT_ATTR, ACCEPTED_LABEL } from "@/lib/upload-constants";

// ─── Constants ────────────────────────────────────────────────────────────────

const TARGET_CONFIG: Record<
  "all" | "teacher" | "student",
  { label: string; color: string; border: string; icon: string }
> = {
  all:     { label: "Everyone",      color: "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300",    border: "border-gray-300 dark:border-gray-600",   icon: "🌍" },
  teacher: { label: "Teachers Only", color: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400", border: "border-emerald-300 dark:border-emerald-700", icon: "👨‍🏫" },
  student: { label: "Students Only", color: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400",    border: "border-blue-300 dark:border-blue-700",   icon: "🎓" },
};

type TargetRole = keyof typeof TARGET_CONFIG;

// ─── File helpers ─────────────────────────────────────────────────────────────

const FILE_ICONS: Record<string, string> = {
  pdf: "📕", doc: "📘", docx: "📘",
  xls: "📗", xlsx: "📗",
  png: "🖼️", jpg: "🖼️", jpeg: "🖼️", webp: "🖼️",
};
function fileExt(p: string): string { return p.split(".").pop()?.toLowerCase() ?? ""; }
function fileIcon(p: string): string { return FILE_ICONS[fileExt(p)] ?? "📎"; }
function fileName(p: string): string {
  return decodeURIComponent(p.split("/").pop() ?? p).replace(/^\d+_/, "");
}

function AttachmentBadge({ filePath }: { filePath: string }) {
  return (
    <a
      href={filePath}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-primary hover:text-white hover:border-primary transition-colors"
    >
      {fileIcon(filePath)} {fileName(filePath)}
    </a>
  );
}

// ─── Edit Modal ───────────────────────────────────────────────────────────────

interface EditModalProps {
  announcement: Announcement;
  onClose: () => void;
  onSaved: (updated: Announcement) => void;
}

function EditModal({ announcement, onClose, onSaved }: EditModalProps) {
  const [title,       setTitle]       = useState(announcement.title);
  const [content,     setContent]     = useState(announcement.content);
  const [targetRole,  setTargetRole]  = useState<TargetRole>(announcement.target_role);
  const [saving,      setSaving]      = useState(false);
  const [error,       setError]       = useState("");
  const titleRef = useRef<HTMLInputElement>(null);

  // Focus title input and trap Escape
  useEffect(() => {
    setTimeout(() => titleRef.current?.focus(), 60);
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle   = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle)   { setError("Title is required.");   return; }
    if (!trimmedContent) { setError("Content is required."); return; }

    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/announcements/${announcement.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title:       trimmedTitle,
          content:     trimmedContent,
          target_role: targetRole,
        }),
      });

      const data = await res.json().catch(() => ({ error: "Unexpected server response" }));

      if (!res.ok) {
        setError((data as { error?: string }).error ?? "Failed to update announcement");
        return;
      }

      // Return the optimistically-updated announcement to the parent
      onSaved({
        ...announcement,
        title:       trimmedTitle,
        content:     trimmedContent,
        target_role: targetRole,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message ?? "Network error — please try again");
    } finally {
      setSaving(false);
    }
  }

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Edit Announcement</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Changes are published immediately.</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            aria-label="Close"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="px-6 py-5 overflow-y-auto flex-1 space-y-5">

          {/* Error banner */}
          {error && (
            <div className="flex items-start gap-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm px-4 py-2.5 rounded-lg">
              <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
              </svg>
              {error}
            </div>
          )}

          {/* Target audience */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Target Audience
            </label>
            <div className="flex gap-2">
              {(Object.entries(TARGET_CONFIG) as [TargetRole, typeof TARGET_CONFIG[TargetRole]][]).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTargetRole(key)}
                  className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-all flex items-center justify-center gap-1 ${
                    targetRole === key
                      ? `${cfg.color} ${cfg.border} ring-1 ring-offset-1 ring-emerald-500`
                      : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                  }`}
                >
                  {cfg.icon} {cfg.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              ref={titleRef}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
              placeholder="Announcement title"
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={255}
              required
            />
          </div>

          {/* Content */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Content <span className="text-red-500">*</span>
            </label>
            <textarea
              className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition resize-none"
              rows={5}
              placeholder="Announcement content"
              value={content}
              onChange={e => setContent(e.target.value)}
              required
            />
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 tabular-nums text-right">
              {content.length} characters
            </p>
          </div>

          {/* Existing attachment notice (read-only — attachment editing not supported) */}
          {announcement.file_path && (
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2 border border-gray-100 dark:border-gray-700">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13" />
              </svg>
              <span>Attachment: <strong className="text-gray-700 dark:text-gray-300">{fileName(announcement.file_path)}</strong> — to change the file, delete and re-create.</span>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 rounded-b-2xl flex justify-between items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {saving ? (
              <>
                <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                </svg>
                Saving…
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AnnouncementsPage() {
  const [announcements,      setAnnouncements]      = useState<Announcement[]>([]);
  const [loading,            setLoading]            = useState(true);
  const [showForm,           setShowForm]           = useState(false);
  const [saving,             setSaving]             = useState(false);
  const [error,              setError]              = useState("");
  const [form, setForm] = useState({ title: "", content: "", target_role: "all" });
  const [file, setFile] = useState<File | null>(null);

  // Edit modal state
  const [editTarget, setEditTarget] = useState<Announcement | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);
  const fileRef  = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/announcements");
      if (!res.ok) { setAnnouncements([]); return; }
      const data: unknown = await res.json();
      setAnnouncements(Array.isArray(data) ? (data as Announcement[]) : []);
    } catch {
      setAnnouncements([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);
  useEffect(() => { if (showForm) setTimeout(() => titleRef.current?.focus(), 50); }, [showForm]);

  function resetForm() {
    setForm({ title: "", content: "", target_role: "all" });
    setFile(null);
    setError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("title",       form.title);
      fd.append("content",     form.content);
      fd.append("target_role", form.target_role);
      if (file) fd.append("file", file);

      const res = await fetch("/api/admin/announcements", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({ error: "Failed to publish" }));
      if (!res.ok) { setError((data as { error?: string }).error ?? "Failed to publish"); return; }

      resetForm();
      setShowForm(false);
      load();
    } catch (err) {
      setError((err as Error).message ?? "Network error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number, title: string) {
    if (!confirm(`Delete announcement "${title}"?`)) return;
    try {
      await fetch(`/api/admin/announcements/${id}`, { method: "DELETE" });
      setAnnouncements(prev => prev.filter(a => a.id !== id));
    } catch {
      load(); // fallback — re-fetch on error
    }
  }

  // Optimistic update — no re-fetch needed
  function handleSaved(updated: Announcement) {
    setAnnouncements(prev => prev.map(a => (a.id === updated.id ? updated : a)));
  }

  function timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const days = Math.floor(diff / 86400000);
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7)  return `${days} days ago`;
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  const target = TARGET_CONFIG[form.target_role as TargetRole];

  return (
    <div>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Announcements</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{announcements.length} published</p>
        </div>
        <button
          onClick={() => { setShowForm(!showForm); if (showForm) resetForm(); }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 transition-colors shadow-sm w-full sm:w-auto justify-center"
        >
          {showForm ? (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
              Cancel
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"/></svg>
              New Announcement
            </>
          )}
        </button>
      </div>

      {/* ── Compose form ───────────────────────────────────────────────────── */}
      {showForm && (
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm mb-6 p-6">
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-5 flex items-center gap-2">
            <svg className="w-4 h-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 110-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 01-1.44-4.282m3.102.069a18.03 18.03 0 01-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 018.835 2.535M10.34 6.66a23.847 23.847 0 008.835-2.535m0 0A23.74 23.74 0 0018.795 3m.38 1.125a23.91 23.91 0 011.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 001.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 010 3.46"/></svg>
            Compose Announcement
          </h2>

          {error && (
            <div className="mb-4 flex items-start gap-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm px-4 py-2.5 rounded-lg">
              <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z"/></svg>
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-4">
            {/* Audience */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Target Audience</label>
              <div className="flex gap-3">
                {(Object.entries(TARGET_CONFIG) as [TargetRole, typeof TARGET_CONFIG[TargetRole]][]).map(([key, cfg]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setForm({ ...form, target_role: key })}
                    className={`flex-1 py-2.5 rounded-lg border text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
                      form.target_role === key
                        ? `${cfg.color} ${cfg.border} ring-2 ring-offset-1 ring-emerald-500`
                        : "border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                    }`}
                  >
                    {cfg.icon} {cfg.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                ref={titleRef}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
                placeholder="Enter announcement title"
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
                required
              />
            </div>

            {/* Content */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Content <span className="text-red-500">*</span>
              </label>
              <textarea
                className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition resize-none"
                rows={4}
                placeholder="Enter announcement content"
                value={form.content}
                onChange={e => setForm({ ...form, content: e.target.value })}
                required
              />
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 text-right tabular-nums">{form.content.length} chars</p>
            </div>

            {/* Attachment */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Attachment
                <span className="text-gray-400 font-normal text-xs ml-1">(optional — {ACCEPTED_LABEL})</span>
              </label>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT_ATTR}
                className="w-full text-sm text-gray-600 dark:text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 dark:file:bg-emerald-900/30 dark:file:text-emerald-400 cursor-pointer"
                onChange={e => setFile(e.target.files?.[0] ?? null)}
              />
              {file && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1.5">
                  {fileIcon(file.name)} <span>{file.name}</span>
                  <span className="text-gray-400">({(file.size / 1024).toFixed(1)} KB)</span>
                  <button
                    type="button"
                    className="text-red-500 hover:text-red-700 ml-0.5"
                    onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}
                  >
                    ✕
                  </button>
                </p>
              )}
            </div>

            {/* Preview */}
            {form.title && (
              <div className={`text-xs font-medium px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${target.color}`}>
                {target.icon} Visible to: <strong>{target.label}</strong>
                {file && <span className="ml-1 opacity-75">· with attachment</span>}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => { setShowForm(false); resetForm(); }}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors shadow-sm"
              >
                {saving ? (
                  <>
                    <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                    </svg>
                    Publishing…
                  </>
                ) : "📢 Publish"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── List ───────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
          <svg className="w-6 h-6 animate-spin text-emerald-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
          </svg>
          <span className="text-sm">Loading announcements…</span>
        </div>
      ) : announcements.length === 0 ? (
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
          <svg className="w-10 h-10 text-gray-300 dark:text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 110-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 01-1.44-4.282m3.102.069a18.03 18.03 0 01-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 018.835 2.535M10.34 6.66a23.847 23.847 0 008.835-2.535m0 0A23.74 23.74 0 0018.795 3m.38 1.125a23.91 23.91 0 011.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 001.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 010 3.46"/>
          </svg>
          <div className="text-center">
            <p className="text-sm font-medium text-gray-600 dark:text-gray-300">No announcements yet</p>
            <p className="text-xs text-gray-400 mt-0.5">Publish the first one to get started</p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"/></svg>
            New Announcement
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map(a => {
            const cfg = TARGET_CONFIG[a.target_role];
            return (
              <div
                key={a.id}
                className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm hover:shadow-md transition-shadow px-5 py-4"
              >
                <div className="flex items-start justify-between gap-4">
                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <h3 className="font-semibold text-sm text-gray-900 dark:text-gray-100">{a.title}</h3>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${cfg.color}`}>
                        {cfg.icon} {cfg.label}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{a.content}</p>

                    {a.file_path && (
                      <div className="mt-2.5">
                        <AttachmentBadge filePath={a.file_path} />
                      </div>
                    )}

                    <p className="text-xs text-gray-400 dark:text-gray-500 mt-2 tabular-nums">
                      {a.created_at ? timeAgo(a.created_at) : "—"}
                    </p>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center gap-2 shrink-0">
                    {/* Edit */}
                    <button
                      onClick={() => setEditTarget(a)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600/20 border border-emerald-600/20 dark:border-emerald-500/30 transition-all"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"/>
                      </svg>
                      Edit
                    </button>
                    {/* Delete */}
                    <button
                      onClick={() => handleDelete(a.id, a.title)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 border border-red-200 dark:border-red-800 transition-all"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"/>
                      </svg>
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Edit Modal ─────────────────────────────────────────────────────── */}
      {editTarget !== null && (
        <EditModal
          announcement={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
