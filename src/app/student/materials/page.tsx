"use client";
import { useEffect, useState } from "react";
import { FolderOpen, Search, Download } from "lucide-react";

interface Material {
  id: number;
  title: string;
  description: string | null;
  file_path: string;
  file_size: number | null;
  file_type: string | null;
  uploaded_at: string;
  class_name: string;
  section: string;
  uploader_name: string;
  uploader_role: "admin" | "teacher" | "student";
}

// ─── File helpers ─────────────────────────────────────────────────────────────

const FILE_ICONS: Record<string, string> = {
  pdf:  "📕",
  doc:  "📘", docx: "📘",
  xls:  "📗", xlsx: "📗",
  ppt:  "📙", pptx: "📙",
  png:  "🖼️", jpg:  "🖼️", jpeg: "🖼️", webp: "🖼️", gif: "🖼️", svg: "🖼️",
  txt:  "📝", csv: "📊",
  zip:  "📦", rar: "📦",
};

function fileExt(p: string): string {
  return p.split(".").pop()?.toLowerCase() ?? "";
}
function fileIcon(p: string): string {
  return FILE_ICONS[fileExt(p)] ?? "📄";
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "";
  const mb = bytes / 1024 / 1024;
  if (mb < 1) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${mb.toFixed(2)} MB`;
}

// ─── Skeleton row ─────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      {[180, 120, 80, 90, 70].map((w, i) => (
        <td key={i} className="px-5 py-4">
          <div className="h-3.5 rounded" style={{ width: w, background: "var(--card-border)" }} />
        </td>
      ))}
    </tr>
  );
}

// ─── Uploader badge ───────────────────────────────────────────────────────────

function UploaderBadge({ name, role }: { name: string; role: string }) {
  if (role === "admin") {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full"
        style={{
          background: "rgba(139,92,246,0.12)",
          color:      "#a78bfa",
          border:     "1px solid rgba(139,92,246,0.25)",
        }}
      >
        🛡️ Admin
      </span>
    );
  }
  return <span className="text-sm" style={{ color: "var(--card-text)" }}>{name}</span>;
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function StudentMaterialsPage() {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState("");

  useEffect(() => {
    fetch("/api/student/materials")
      .then(r => r.json())
      .then(d => { setMaterials(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const filtered = materials.filter(m =>
    !search ||
    m.title.toLowerCase().includes(search.toLowerCase()) ||
    m.uploader_name.toLowerCase().includes(search.toLowerCase()) ||
    m.class_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-bold flex items-center gap-2"
            style={{ color: "var(--card-text)" }}
          >
            <FolderOpen className="w-6 h-6 text-emerald-500" />
            Study Materials
          </h1>
          <p className="text-sm mt-0.5" style={{ color: "var(--card-muted)" }}>
            Files and handouts shared for your class
          </p>
        </div>

        {!loading && materials.length > 0 && (
          <span
            className="self-start sm:self-center text-xs font-semibold px-3 py-1.5 rounded-full"
            style={{
              background: "rgba(16,185,129,0.10)",
              color:      "#34d399",
              border:     "1px solid rgba(16,185,129,0.25)",
            }}
          >
            {materials.length} file{materials.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* ── Search ─────────────────────────────────────────────────────── */}
      {!loading && materials.length > 0 && (
        <div className="relative max-w-sm">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
            style={{ color: "var(--card-muted)" }}
          />
          <input
            className="w-full pl-9 pr-4 py-2 text-sm rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-colors"
            style={{
              background: "var(--card-bg)",
              border:     "1px solid var(--card-border)",
              color:      "var(--card-text)",
            }}
            placeholder="Search materials…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label="Search study materials"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold transition-colors"
              style={{ color: "var(--card-muted)" }}
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* ── Table card ─────────────────────────────────────────────────── */}
      <div className="dk-card overflow-hidden p-0">

        {/* Card header */}
        <div
          className="px-5 py-3.5 flex items-center gap-2"
          style={{ borderBottom: "1px solid var(--card-border)" }}
        >
          <FolderOpen className="w-4 h-4 text-emerald-500" />
          <span className="font-semibold text-sm" style={{ color: "var(--card-text)" }}>
            {loading
              ? "Loading…"
              : search
              ? `${filtered.length} of ${materials.length} file${materials.length !== 1 ? "s" : ""}`
              : `${materials.length} file${materials.length !== 1 ? "s" : ""} available`}
          </span>
        </div>

        {loading ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead style={{ borderBottom: "1px solid var(--card-border)" }}>
                <tr style={{ background: "var(--hover-bg)" }}>
                  {["File", "Class", "Uploaded by", "Date", "Download"].map(h => (
                    <th
                      key={h}
                      className="text-left py-3 px-5 text-xs font-semibold uppercase tracking-wide"
                      style={{ color: "var(--card-muted)" }}
                    >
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
        ) : filtered.length === 0 ? (
          <div className="text-center py-16" style={{ color: "var(--card-muted)" }}>
            {search ? (
              <>
                <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p className="font-medium" style={{ color: "var(--card-text)" }}>No files match your search</p>
                <p className="text-sm mt-1">Try a different keyword</p>
              </>
            ) : (
              <>
                <FolderOpen className="w-12 h-12 mx-auto mb-4 opacity-25" />
                <p className="font-medium" style={{ color: "var(--card-text)" }}>No materials available yet</p>
                <p className="text-sm mt-1">Your teachers haven&apos;t uploaded any files yet</p>
              </>
            )}
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--card-border)" }}>
            {filtered.map(m => (
              <div key={m.id} className="p-5 hover:bg-[var(--hover-bg)] transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <span className="text-2xl shrink-0 mt-0.5">{fileIcon(m.file_path)}</span>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-base mb-1" style={{ color: "var(--card-text)" }}>
                        {m.title}
                      </h3>
                      {m.description && (
                        <p className="text-sm mb-2" style={{ color: "var(--card-muted)" }}>
                          {m.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--card-muted)" }}>
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium">
                          {m.class_name} - Section {m.section}
                        </span>
                        <span>•</span>
                        <span>By {m.uploader_name}</span>
                        {m.file_size && (
                          <>
                            <span>•</span>
                            <span>{formatFileSize(m.file_size)}</span>
                          </>
                        )}
                        <span>•</span>
                        <span>{new Date(m.uploaded_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                  <a
                    href={m.file_path}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-medium flex-shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        {!loading && filtered.length > 0 && (
          <div
            className="px-5 py-3 text-xs"
            style={{ borderTop: "1px solid var(--card-border)", color: "var(--card-muted)" }}
          >
            {search
              ? `${filtered.length} of ${materials.length} files`
              : `${materials.length} file${materials.length !== 1 ? "s" : ""}`}
          </div>
        )}
      </div>
    </div>
  );
}
