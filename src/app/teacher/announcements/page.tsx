"use client";

import { useEffect, useRef, useState } from "react";
import { Announcement } from "@/lib/types";
import { Download, X, ZoomIn, Megaphone, Loader2 } from "lucide-react";

// ─── Constants ────────────────────────────────────────────────────────────────

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp"]);

const FILE_ICON: Record<string, string> = {
  pdf: "📕", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗",
};

const AUDIENCE_CFG: Record<string, { label: string; color: string; bg: string; border: string }> = {
  all:     { label: "Everyone",      color: "#94a3b8", bg: "rgba(148,163,184,0.10)", border: "rgba(148,163,184,0.25)" },
  teacher: { label: "Teachers Only", color: "#6ee7b7", bg: "rgba(16,185,129,0.10)",  border: "rgba(16,185,129,0.25)"  },
  student: { label: "Students Only", color: "#93c5fd", bg: "rgba(59,130,246,0.10)",  border: "rgba(59,130,246,0.25)"  },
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
    /* Backdrop — click outside to close */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(6px)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Image preview: ${name}`}
    >
      {/* Panel — stop propagation so clicking the image itself doesn't close */}
      <div
        className="relative flex flex-col items-center max-w-5xl w-full max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="w-full flex items-center justify-between mb-3 px-1">
          <p
            className="text-sm font-medium truncate max-w-[70%]"
            style={{ color: "#cbd5e1" }}
          >
            {name}
          </p>
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Download inside lightbox */}
            <a
              href={src}
              download={name}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
              style={{
                background:  "rgba(16,185,129,0.15)",
                color:       "#34d399",
                border:      "1px solid rgba(16,185,129,0.30)",
              }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLAnchorElement).style.background = "rgba(16,185,129,0.25)";
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLAnchorElement).style.background = "rgba(16,185,129,0.15)";
              }}
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </a>

            {/* Close button */}
            <button
              onClick={onClose}
              className="flex items-center justify-center w-8 h-8 rounded-lg transition-colors"
              style={{ background: "rgba(239,68,68,0.15)", color: "#f87171", border: "1px solid rgba(239,68,68,0.25)" }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(239,68,68,0.25)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(239,68,68,0.15)"; }}
              aria-label="Close image preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Full-res image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={name}
          className="rounded-xl shadow-2xl"
          style={{
            maxHeight:  "80vh",
            maxWidth:   "100%",
            width:      "auto",
            objectFit:  "contain",
            border:     "1px solid rgba(51,65,85,0.60)",
          }}
        />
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
          /* Constrained thumbnail — aspect ratio preserved, no stretching */
          <div
            className="relative group overflow-hidden rounded-xl cursor-pointer"
            style={{ border: "1px solid rgba(51,65,85,0.50)" }}
            onClick={() => setLightboxOpen(true)}
            role="button"
            tabIndex={0}
            aria-label={`View full image: ${name}`}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setLightboxOpen(true); }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={filePath}
              alt={name}
              className="w-full transition-transform duration-300 group-hover:scale-[1.02]"
              style={{
                maxHeight:  "20rem",       // max-h-80 equivalent
                objectFit:  "cover",
                display:    "block",
              }}
            />

            {/* Hover overlay with zoom hint */}
            <div
              className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
              style={{ background: "rgba(0,0,0,0.45)" }}
            >
              <div
                className="flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-xl"
                style={{
                  background: "rgba(15,23,42,0.85)",
                  color:      "#f1f5f9",
                  border:     "1px solid rgba(255,255,255,0.10)",
                  backdropFilter: "blur(4px)",
                }}
              >
                <ZoomIn className="w-4 h-4" />
                Click to view full image
              </div>
            </div>
          </div>
        )}

        {/* Action bar below image (or standalone for non-image files) */}
        <div className="flex items-center gap-2 flex-wrap">
          {img && (
            <button
              onClick={() => setLightboxOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
              style={{
                background:  "rgba(99,102,241,0.10)",
                color:       "#a5b4fc",
                border:      "1px solid rgba(99,102,241,0.25)",
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(99,102,241,0.18)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = "rgba(99,102,241,0.10)"; }}
            >
              <ZoomIn className="w-3.5 h-3.5" />
              View Full Image
            </button>
          )}

          <a
            href={filePath}
            download={name}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
            style={{
              background:  "rgba(16,185,129,0.10)",
              color:       "#34d399",
              border:      "1px solid rgba(16,185,129,0.25)",
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLAnchorElement).style.background = "rgba(16,185,129,0.18)"; }}
            onMouseLeave={e => { (e.currentTarget as HTMLAnchorElement).style.background = "rgba(16,185,129,0.10)"; }}
          >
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
    <article
      className="rounded-2xl overflow-hidden"
      style={{
        background:  "#1e293b",
        border:      `1px solid ${isNewest ? "rgba(34,197,94,0.35)" : "rgba(51,65,85,0.60)"}`,
        boxShadow:   isNewest
          ? "0 0 0 1px rgba(34,197,94,0.12), 0 8px 32px rgba(0,0,0,0.25)"
          : "0 4px 24px rgba(0,0,0,0.18)",
      }}
    >
      {/* ── Header strip ─────────────────────────────────────────────── */}
      <div
        className="flex items-center justify-between gap-3 px-5 py-3.5"
        style={{ borderBottom: "1px solid rgba(51,65,85,0.50)" }}
      >
        {/* Sender */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-base flex-shrink-0 font-bold"
            style={{ background: "rgba(99,102,241,0.18)", color: "#a5b4fc" }}
          >
            🛡️
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight truncate" style={{ color: "#f1f5f9" }}>
              School Admin
            </p>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: "#64748b" }}>
              {formatDate(a.created_at!)}
            </p>
          </div>
        </div>

        {/* Badges */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span
            className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
            style={{ background: audience.bg, color: audience.color, border: `1px solid ${audience.border}` }}
          >
            {audience.label}
          </span>
          {isNewest && (
            <span
              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
              style={{ background: "rgba(34,197,94,0.18)", color: "#4ade80", border: "1px solid rgba(34,197,94,0.30)" }}
            >
              NEW
            </span>
          )}
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────── */}
      <div className={`px-5 ${hasAttachment ? "pt-4 pb-2" : "py-5"}`}>
        <h3 className="text-base font-bold leading-snug mb-2" style={{ color: "#f8fafc" }}>
          {a.title}
        </h3>
        <p
          className="text-sm leading-relaxed"
          style={{ color: "#94a3b8", whiteSpace: "pre-wrap" }}
        >
          {a.content}
        </p>
      </div>

      {/* ── Attachment (only rendered when present) ───────────────────── */}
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
    <div
      className="rounded-2xl overflow-hidden animate-pulse"
      style={{ background: "#1e293b", border: "1px solid rgba(51,65,85,0.50)" }}
    >
      {/* Header */}
      <div
        className="flex items-center gap-3 px-5 py-3.5"
        style={{ borderBottom: "1px solid rgba(51,65,85,0.40)" }}
      >
        <div className="w-9 h-9 rounded-full flex-shrink-0" style={{ background: "#334155" }} />
        <div className="flex-1 space-y-1.5">
          <div className="h-3 w-28 rounded" style={{ background: "#334155" }} />
          <div className="h-2.5 w-40 rounded" style={{ background: "#334155" }} />
        </div>
        <div className="h-5 w-20 rounded-full" style={{ background: "#334155" }} />
      </div>
      {/* Body */}
      <div className="px-5 py-5 space-y-2.5">
        <div className="h-4 w-3/5 rounded" style={{ background: "#334155" }} />
        <div className="h-3 w-full rounded" style={{ background: "#334155" }} />
        <div className="h-3 w-5/6 rounded" style={{ background: "#334155" }} />
        <div className="h-3 w-2/3 rounded" style={{ background: "#334155" }} />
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
    /* Centered narrow feed — max-w-2xl so cards don't stretch across full screen */
    <div className="max-w-2xl mx-auto space-y-6">

      {/* ── Page header ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1
            className="text-2xl font-bold flex items-center gap-2"
            style={{ color: "#f8fafc" }}
          >
            <Megaphone className="w-6 h-6 text-emerald-400" />
            Announcements
          </h1>
          <p className="text-sm mt-0.5" style={{ color: "#64748b" }}>
            School notices and updates for teachers
          </p>
        </div>

        {!loading && announcements.length > 0 && (
          <span
            className="text-xs font-semibold px-3 py-1.5 rounded-full flex-shrink-0"
            style={{
              background: "rgba(234,179,8,0.10)",
              color:      "#fbbf24",
              border:     "1px solid rgba(234,179,8,0.25)",
            }}
          >
            {announcements.length} notice{announcements.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* ── Loading ───────────────────────────────────────────────────── */}
      {loading && (
        <>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </>
      )}

      {/* ── Empty ─────────────────────────────────────────────────────── */}
      {!loading && announcements.length === 0 && (
        <div
          className="rounded-2xl flex flex-col items-center justify-center py-20 text-center"
          style={{ background: "#1e293b", border: "1px solid rgba(51,65,85,0.50)" }}
        >
          <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4 text-3xl"
            style={{ background: "rgba(100,116,139,0.12)" }}>
            📢
          </div>
          <p className="text-base font-semibold" style={{ color: "#f1f5f9" }}>No announcements yet</p>
          <p className="text-sm mt-1" style={{ color: "#64748b" }}>Check back later for school updates</p>
        </div>
      )}

      {/* ── Feed ──────────────────────────────────────────────────────── */}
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
