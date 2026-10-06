"use client";

import {
  useState, useEffect, useRef, useCallback, type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Search, Users, BookOpen, Loader2, X } from "lucide-react";

// ─── Types (mirrored from the API route) ─────────────────────────────────────

interface StudentResult {
  type:       "student";
  id:         number;
  name:       string;
  class_name: string;
  section:    string;
  class_id:   number;
}

interface SubjectResult {
  type:         "subject";
  id:           number;
  subject_name: string;
  class_id:     number;
  class_name:   string;
  section:      string;
}

type SearchResult = StudentResult | SubjectResult;

// ─── Component ────────────────────────────────────────────────────────────────

export default function TeacherSearchOverlay() {
  const router = useRouter();

  const [query,     setQuery]     = useState("");
  const [results,   setResults]   = useState<{ students: StudentResult[]; subjects: SubjectResult[] } | null>(null);
  const [loading,   setLoading]   = useState(false);
  const [open,      setOpen]      = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1); // keyboard nav index

  const inputRef    = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Flat list of all results for keyboard navigation ────────────────────
  const flat: SearchResult[] = [
    ...(results?.students ?? []),
    ...(results?.subjects  ?? []),
  ];

  // ── Fetch with debounce ──────────────────────────────────────────────────
  const search = useCallback(async (term: string) => {
    if (term.length < 2) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res  = await fetch(`/api/teacher/search?q=${encodeURIComponent(term)}`);
      const data = await res.json();
      setResults(data);
      setActiveIdx(-1);
    } catch {
      setResults(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.length < 2) { setResults(null); setLoading(false); return; }
    setLoading(true);
    debounceRef.current = setTimeout(() => search(query), 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, search]);

  // ── Close on outside click ───────────────────────────────────────────────
  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIdx(-1);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // ── Keyboard: Esc, ArrowUp/Down, Enter ──────────────────────────────────
  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
      setResults(null);
      inputRef.current?.blur();
      return;
    }
    if (!open || flat.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx(i => Math.min(i + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx(i => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      navigate(flat[activeIdx]);
    }
  }

  // ── Navigation targets ───────────────────────────────────────────────────
  function navigate(result: SearchResult) {
    setOpen(false);
    setQuery("");
    setResults(null);
    if (result.type === "student") {
      // Opens the marks page pre-filtered to this student's class
      router.push(`/teacher/marks?class_id=${result.class_id}&student_id=${result.id}`);
    } else {
      // Subject selected — go to gradebook filtered to this subject's class
      router.push(`/teacher/marks?class_id=${result.class_id}&subject_id=${result.id}`);
    }
  }

  const hasResults = (results?.students.length ?? 0) + (results?.subjects.length ?? 0) > 0;
  const showDropdown = open && query.length >= 2;

  return (
    <div ref={containerRef} className="relative flex-1 max-w-xs hidden sm:block">

      {/* ── Input ─────────────────────────────────────────────────────── */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder="Search students, subjects…"
          autoComplete="off"
          aria-label="Search students and subjects"
          aria-expanded={showDropdown}
          aria-haspopup="listbox"
          aria-autocomplete="list"
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => { if (query.length >= 2) setOpen(true); }}
          onKeyDown={handleKeyDown}
          className="w-full pl-9 pr-8 py-1.5 text-sm bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-gray-700 dark:text-gray-300 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-colors"
        />
        {/* Clear button */}
        {query && (
          <button
            onClick={() => { setQuery(""); setResults(null); setOpen(false); inputRef.current?.focus(); }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* ── Dropdown overlay ──────────────────────────────────────────── */}
      {showDropdown && (
        <div
          role="listbox"
          aria-label="Search results"
          className="absolute left-0 right-0 top-full mt-2 rounded-xl shadow-2xl overflow-hidden z-[200]"
          style={{
            backgroundColor: "var(--card-bg, #fff)",
            border:          "1px solid var(--card-border)",
            minWidth:        "320px",
          }}
        >
          {/* Loading */}
          {loading && (
            <div className="flex items-center gap-2 px-4 py-3" style={{ color: "var(--card-muted)" }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span className="text-xs">Searching…</span>
            </div>
          )}

          {/* No results */}
          {!loading && results && !hasResults && (
            <div className="flex flex-col items-center gap-1 px-4 py-5 text-center">
              <Search className="w-6 h-6 opacity-25" style={{ color: "var(--card-muted)" }} />
              <p className="text-sm font-medium" style={{ color: "var(--card-muted)" }}>
                No students or subjects found
              </p>
              <p className="text-[11px] opacity-60" style={{ color: "var(--card-muted)" }}>
                Try a different name or keyword
              </p>
            </div>
          )}

          {/* Students */}
          {!loading && (results?.students.length ?? 0) > 0 && (
            <div>
              <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest"
                style={{ color: "var(--card-muted)" }}>
                Students
              </p>
              {results!.students.map((s, i) => {
                const isActive = flat.indexOf(s) === activeIdx;
                return (
                  <button
                    key={s.id}
                    role="option"
                    aria-selected={isActive}
                    onClick={() => navigate(s)}
                    onMouseEnter={() => setActiveIdx(flat.indexOf(s))}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                    style={{
                      backgroundColor: isActive ? "var(--hover-bg-strong, rgba(0,0,0,0.06))" : "transparent",
                    }}
                  >
                    <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 bg-blue-50 dark:bg-blue-500/15">
                      <Users className="w-3.5 h-3.5 text-blue-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: "var(--card-text)" }}>
                        {s.name}
                      </p>
                      <p className="text-[11px] truncate" style={{ color: "var(--card-muted)" }}>
                        {s.class_name} – Sec {s.section}
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex-shrink-0">
                      Student
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Subjects */}
          {!loading && (results?.subjects.length ?? 0) > 0 && (
            <div className={(results?.students.length ?? 0) > 0 ? "border-t" : ""}
              style={{ borderColor: "var(--card-border)" }}>
              <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-widest"
                style={{ color: "var(--card-muted)" }}>
                Subjects
              </p>
              {results!.subjects.map((s) => {
                const isActive = flat.indexOf(s) === activeIdx;
                return (
                  <button
                    key={`${s.id}-${s.class_id}`}
                    role="option"
                    aria-selected={isActive}
                    onClick={() => navigate(s)}
                    onMouseEnter={() => setActiveIdx(flat.indexOf(s))}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                    style={{
                      backgroundColor: isActive ? "var(--hover-bg-strong, rgba(0,0,0,0.06))" : "transparent",
                    }}
                  >
                    <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 bg-emerald-50 dark:bg-emerald-500/15">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: "var(--card-text)" }}>
                        {s.subject_name}
                      </p>
                      <p className="text-[11px] truncate" style={{ color: "var(--card-muted)" }}>
                        {s.class_name} – Sec {s.section}
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex-shrink-0">
                      Subject
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Footer hint */}
          {!loading && hasResults && (
            <div className="px-4 py-2 border-t flex items-center gap-3"
              style={{ borderColor: "var(--card-border)", backgroundColor: "var(--hover-bg)" }}>
              <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>
                <kbd className="font-mono px-1 py-0.5 rounded border text-[9px]"
                  style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}>↑↓</kbd>
                {" "}navigate
              </span>
              <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>
                <kbd className="font-mono px-1 py-0.5 rounded border text-[9px]"
                  style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}>↵</kbd>
                {" "}open
              </span>
              <span className="text-[10px]" style={{ color: "var(--card-muted)" }}>
                <kbd className="font-mono px-1 py-0.5 rounded border text-[9px]"
                  style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}>Esc</kbd>
                {" "}close
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
