"use client";

import { useEffect, useRef, useState } from "react";
import { Announcement } from "@/lib/types";
import { Download, X, ZoomIn, Megaphone, Loader2 } from "lucide-react";

// ─── Constants ────────────────────────────────────────────────────────────────

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);

const FILE_ICON: Record<string, string> = {
  pdf: "📕", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗",
};

const AUDIENCE_CFG: Record<string, { label: string; colorClass: string; bgClass: string; borderClass: string }> = {
  all:     { label: "Everyone",      colorClass: "text-gray-600 dark:text-gray-400", bgClass: "bg-gray-50 dark:bg-gray-500/10", borderClass: "border-gray-200 dark:border-gray-500/30" },
  teacher: { label: "Teachers Only", colorClass: "text-emerald-600 dark:text-emerald-400", bgClass: "bg-emerald-50 dark:bg-emerald-500/10", borderClass: "border-emerald-200 dark:border-emerald-500/30" },
  student: { label: "Students Only", colorClass: "text-blue-600 dark:text-blue-400", bgClass: "bg-blue-50 dark:bg-blue-500/10", borderClass: "border-blue-200 dark:border-blue-500/30" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fileExt(p: string) { return p.split(".").pop()?.toLowerCase() ?? ""; }
function isImage(p: string) { return IMAGE_EXTS.has(fileExt(p)); }

function cleanName(p: string) {
  return decodeURIComponent(p.split("/").pop() ?? p).replace(/^\d+_/, "");
}

function formatDate(raw: string): string {
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
    " • " +
    d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
  );
}

// ─── Lightbox ─────────────────────────────────────────────────────────────────

interface LightboxProps {
  src:      string;
  name:     string;
  onClose:  () => void;
}

function Lightbox({ src, name, onClose }: LightboxProps) {
  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    // Prevent background scroll while open
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
      onClick={onClose} role="dialog" aria-modal="true" aria-label={`Image preview: ${name}`}>
      <div className="relative flex flex-col items-center max-w-5xl w-full max-h-[90vh]"
        onClick={e => e.stopPropagation()}>
        <div className="w-full flex items-center justify-between mb-3 px-1">
          <p className="text-sm font-medium truncate max-w-[70%] text-gray-200">{name}</p>
          <div className="flex items-center gap-2 flex-shrink-0">
            <a href={src} download={name} target="_blank" rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25">
              <Download className="w-3.5 h-3.5" />
              Download
            </a>
            <button onClick={onClose}
              className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25"
              aria-label="Close image preview">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <img src={src} alt={name} className="rounded-xl shadow-2xl border border-gray-700"
          style={{ maxHeight: "80vh", maxWidth: "100%", width: "auto", objectFit: "contain" }} />
      </div>
    </div>
  );
}

// ─── Attachment block ─────────────────────────────────────────────────────────

function AttachmentBlock({ filePath }: { filePath: string }) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const ext  = fileExt(filePath);
  const name = cleanName(filePath);
  const img  = isImage(filePath);

  return (
    <>
      <div className="mt-4 space-y-2.5">
        {img && (
          <div className="relative group overflow-hidden rounded-xl cursor-pointer border"
            style={{ borderColor: "var(--card-border)" }}
            onClick={() => setLightboxOpen(true)}
            role="button" tabIndex={0}
            aria-label={`View full image: ${name}`}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setLightboxOpen(true); }}>
            <img src={filePath} alt={name}
              className="w-full transition-transform duration-300 group-hover:scale-[1.02]"
              style={{ maxHeight: "20rem", objectFit: "cover", display: "block" }} />
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-black/45">
              <div className="flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl bg-gray-900/85 text-white border border-white/10 backdrop-blur-sm">
                <ZoomIn className="w-4 h-4" />
                Click to view full image
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          {img && (
            <button onClick={() => setLightboxOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/20">
              <ZoomIn className="w-3.5 h-3.5" />
              View Full Image
            </button>
          )}

          <a href={filePath} download={name} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20">
            <Download className="w-3.5 h-3.5" />
            {img ? "Download" : <>{FILE_ICON[ext] ?? "📎"} {name}</>}
          </a>
        </div>
      </div>

      {lightboxOpen && (
        <Lightbox src={filePath} name={name} onClose={() => setLightboxOpen(false)} />
      )}
    </>
  );
}

// ─── Announcement card ────────────────────────────────────────────────────────

interface CardProps {
  announcement: Announcement;
  isNewest:     boolean;
}

function AnnouncementCard({ announcement: a, isNewest }: CardProps) {
  const audience = AUDIENCE_CFG[a.target_role] ?? AUDIENCE_CFG.all;
  const hasAttachment = !!a.file_path;

  return (
    <article className={`dk-card rounded-2xl overflow-hidden ${isNewest ? 'ring-2 ring-emerald-500/30' : ''}`}>
      <div className="flex items-center justify-between gap-3 px-5 py-3.5"
        style={{ borderBottom: "1px solid var(--card-border)" }}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-base flex-shrink-0 font-bold bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
            🛡️
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight truncate" style={{ color: "var(--card-text)" }}>
              School Admin
            </p>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: "var(--card-muted)" }}>
              {formatDate(a.created_at!)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${audience.bgClass} ${audience.colorClass} ${audience.borderClass}`}>
            {audience.label}
          </span>
          {isNewest && (
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30">
              NEW
            </span>
          )}
        </div>
      </div>

      <div className={`px-5 ${hasAttachment ? "pt-4 pb-2" : "py-5"}`}>
        <h3 className="text-base font-bold leading-snug mb-2" style={{ color: "var(--card-text)" }}>
          {a.title}
        </h3>
        <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: "var(--card-muted)" }}>
          {a.content}
        </p>
      </div>

      {a.file_path && (
        <div className="px-5 pb-5">
          <AttachmentBlock filePath={a.file_path} />
        </div>
      )}
    </article>
  );
}

// ─── Skeleton card ────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div className="dk-card rounded-2xl overflow-hidden animate-pulse">
      <div className="flex items-center gap-3 px-5 py-3.5"
        style={{ borderBottom: "1px solid var(--card-border)" }}>
        <div className="w-9 h-9 rounded-full flex-shrink-0" style={{ background: "var(--card-border)" }} />
        <div className="flex-1 space-y-1.5">
          <div className="h-3 w-28 rounded" style={{ background: "var(--card-border)" }} />
          <div className="h-2.5 w-40 rounded" style={{ background: "var(--card-border)" }} />
        </div>
        <div className="h-5 w-20 rounded-full" style={{ background: "var(--card-border)" }} />
      </div>
      <div className="px-5 py-5 space-y-2.5">
        <div className="h-4 w-3/5 rounded" style={{ background: "var(--card-border)" }} />
        <div className="h-3 w-full rounded" style={{ background: "var(--card-border)" }} />
        <div className="h-3 w-5/6 rounded" style={{ background: "var(--card-border)" }} />
        <div className="h-3 w-2/3 rounded" style={{ background: "var(--card-border)" }} />
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TeacherAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading,       setLoading]       = useState(true);

  useEffect(() => {
    fetch("/api/teacher/announcements")
      .then(r => r.json())
      .then(d => { setAnnouncements(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: "var(--card-text)" }}>
            <Megaphone className="w-6 h-6 text-emerald-500" />
            Announcements
          </h1>
          <p className="text-sm mt-0.5" style={{ color: "var(--card-muted)" }}>
            School notices and updates for teachers
          </p>
        </div>

        {!loading && announcements.length > 0 && (
          <span className="text-xs font-semibold px-3 py-1.5 rounded-full flex-shrink-0 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
            {announcements.length} notice{announcements.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {loading && (
        <>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </>
      )}

      {!loading && announcements.length === 0 && (
        <div className="dk-card rounded-2xl flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4 text-3xl bg-gray-50 dark:bg-gray-500/10">
            📢
          </div>
          <p className="text-base font-semibold" style={{ color: "var(--card-text)" }}>No announcements yet</p>
          <p className="text-sm mt-1" style={{ color: "var(--card-muted)" }}>Check back later for school updates</p>
        </div>
      )}

      {!loading && announcements.length > 0 && (
        <div className="space-y-4">
          {announcements.map((a, i) => (
            <AnnouncementCard key={a.id} announcement={a} isNewest={i === 0} />
          ))}
        </div>
      )}
    </div>
  );
}
