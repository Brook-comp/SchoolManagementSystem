"use client";

/**
 * ImageUploadField
 * -----------------
 * Reusable CMS image input that combines:
 *   - File picker (<input type="file" accept="image/*">)
 *   - Immediate upload to /api/super-admin/cms/upload
 *   - Live preview of the result (or the existing stored URL)
 *   - URL text input as fallback / manual override
 *
 * Props:
 *   label       – Field label shown above
 *   value       – Current image URL (controlled)
 *   onChange    – Called with the new URL after upload or manual edit
 */

import { useRef, useState } from "react";
import { ImageIcon, Upload, X, Loader2, Link2 } from "lucide-react";

interface Props {
  label: string;
  value: string;
  onChange: (url: string) => void;
  /** Extra hint displayed below the field */
  hint?: string;
}

export default function ImageUploadField({ label, value, onChange, hint }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUrl, setShowUrl] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);

    try {
      const body = new FormData();
      body.append("file", file);

      const res = await fetch("/api/super-admin/cms/upload", {
        method: "POST",
        body,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Upload failed");
      }

      onChange(data.url as string);
    } catch (err) {
      setError((err as Error).message || "Upload failed");
    } finally {
      setUploading(false);
      // reset so the same file can be re-selected if needed
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function handleClear() {
    onChange("");
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const borderColor = "var(--card-border)";
  const mutedColor  = "var(--sidebar-muted)";
  const textColor   = "var(--card-text)";

  return (
    <div className="flex flex-col gap-2">
      {/* Label */}
      <span
        className="text-xs font-semibold uppercase tracking-wide"
        style={{ color: mutedColor }}
      >
        {label}
      </span>

      {/* Preview area + upload button row */}
      <div
        className="relative rounded-xl border overflow-hidden"
        style={{ borderColor }}
      >
        {/* Image preview */}
        {value ? (
          <div className="relative bg-gray-100 dark:bg-gray-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={label}
              className="w-full max-h-48 object-contain"
              style={{ display: "block" }}
            />
            {/* Clear button */}
            <button
              type="button"
              onClick={handleClear}
              title="Remove image"
              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          /* Empty state placeholder */
          <div
            className="flex flex-col items-center justify-center gap-2 py-8"
            style={{ backgroundColor: "var(--hover-bg)", color: mutedColor }}
          >
            <ImageIcon className="w-8 h-8 opacity-40" />
            <span className="text-xs">No image selected</span>
          </div>
        )}

        {/* Bottom toolbar */}
        <div
          className="flex items-center gap-2 px-3 py-2.5"
          style={{ borderTop: `1px solid ${borderColor}`, backgroundColor: "var(--card-bg)" }}
        >
          {/* Hidden real file input */}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={handleFile}
            disabled={uploading}
          />

          {/* Pick-file button */}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Uploading…
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" />
                {value ? "Replace" : "Upload image"}
              </>
            )}
          </button>

          {/* Toggle URL input */}
          <button
            type="button"
            onClick={() => setShowUrl((v) => !v)}
            title="Enter URL manually"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:bg-emerald-500/10"
            style={{ borderColor, color: mutedColor }}
          >
            <Link2 className="w-3.5 h-3.5" />
            URL
          </button>

          {/* Accepted formats hint */}
          <span className="ml-auto text-[10px] opacity-50" style={{ color: mutedColor }}>
            JPG · PNG · WebP · GIF · SVG — max 10 MB
          </span>
        </div>
      </div>

      {/* Collapsible URL text input */}
      {showUrl && (
        <input
          type="url"
          placeholder="https://example.com/image.jpg"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg px-3 py-2 text-sm border"
          style={{ borderColor, color: textColor, backgroundColor: "var(--card-bg)" }}
        />
      )}

      {/* Upload error */}
      {error && (
        <p className="text-xs text-red-500 font-medium flex items-center gap-1">
          <X className="w-3.5 h-3.5 flex-shrink-0" />
          {error}
        </p>
      )}

      {/* Optional hint */}
      {hint && !error && (
        <p className="text-[11px]" style={{ color: mutedColor }}>
          {hint}
        </p>
      )}
    </div>
  );
}
