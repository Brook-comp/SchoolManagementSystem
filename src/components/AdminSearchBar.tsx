"use client";

import {
  useEffect, useRef, useState, useCallback,
} from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Search, Loader2, GraduationCap, UserCheck, School, BookOpen } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StudentResult {
  id: number; name: string; username: string;
  class_name: string | null; section: string | null; gender: string | null;
}
interface TeacherResult {
  id: number; name: string; username: string;
  teacher_type: string | null; department: string | null;
}
interface ClassResult {
  id: number; name: string; section: string; enrolled: number;
}
interface SubjectResult {
  id: number; subject_name: string; subject_code: string; grade_level: string | null;
}
interface SearchResults {
  students: StudentResult[];
  teachers: TeacherResult[];
  classes:  ClassResult[];
  subjects: SubjectResult[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function initials(name: string) {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

const TEACHER_TYPE_LABEL: Record<string, string> = {
  homeroom:   "Homeroom Teacher",
  subject:    "Subject Teacher", 
  department: "Department Head",
};

// ─── Sorting Helper: Prefix-based Priority ──────────────────────────────────────

function sortResultsByPriority<T extends { name: string; username: string }>(
  results: T[],
  query: string
): T[] {
  if (!query.trim()) return results;
  
  const lowerQuery = query.toLowerCase().trim();
  
  return [...results].sort((a, b) => {
    const aName = a.name.toLowerCase();
    const aUsername = a.username.toLowerCase();
    const bName = b.name.toLowerCase();
    const bUsername = b.username.toLowerCase();
    
    // Check prefix matches
    const aNamePrefix = aName.startsWith(lowerQuery);
    const aUsernamePrefix = aUsername.startsWith(lowerQuery);
    const bNamePrefix = bName.startsWith(lowerQuery);
    const bUsernamePrefix = bUsername.startsWith(lowerQuery);
    
    // Priority 1: Name prefix matches
    if (aNamePrefix && !bNamePrefix) return -1;
    if (!aNamePrefix && bNamePrefix) return 1;
    
    // Priority 2: Username prefix matches  
    if (aUsernamePrefix && !bUsernamePrefix) return -1;
    if (!aUsernamePrefix && bUsernamePrefix) return 1;
    
    // Priority 3: Both have same prefix type, sort alphabetically
    if ((aNamePrefix && bNamePrefix) || (aUsernamePrefix && bUsernamePrefix)) {
      return aName.localeCompare(bName);
    }
    
    // Priority 4: Check substring matches (lower priority)
    const aNameSubstring = aName.includes(lowerQuery);
    const aUsernameSubstring = aUsername.includes(lowerQuery);
    const bNameSubstring = bName.includes(lowerQuery);
    const bUsernameSubstring = bUsername.includes(lowerQuery);
    
    // Substring in name vs username
    if (aNameSubstring && !bNameSubstring) return -1;
    if (!aNameSubstring && bNameSubstring) return 1;
    if (aUsernameSubstring && !bUsernameSubstring) return -1;
    if (!aUsernameSubstring && bUsernameSubstring) return 1;
    
    // Default alphabetical sort
    return aName.localeCompare(bName);
  });
}

// ─── Subject Sorting Helper ──────────────────────────────────────────────────

function sortSubjectsByPriority(results: SubjectResult[], query: string): SubjectResult[] {
  if (!query.trim()) return results;
  
  const lowerQuery = query.toLowerCase().trim();
  
  return [...results].sort((a, b) => {
    const aName = a.subject_name.toLowerCase();
    const aCode = a.subject_code.toLowerCase();
    const bName = b.subject_name.toLowerCase();
    const bCode = b.subject_code.toLowerCase();
    
    // Check prefix matches
    const aNamePrefix = aName.startsWith(lowerQuery);
    const aCodePrefix = aCode.startsWith(lowerQuery);
    const bNamePrefix = bName.startsWith(lowerQuery);
    const bCodePrefix = bCode.startsWith(lowerQuery);
    
    // Priority 1: Subject name prefix matches
    if (aNamePrefix && !bNamePrefix) return -1;
    if (!aNamePrefix && bNamePrefix) return 1;
    
    // Priority 2: Subject code prefix matches  
    if (aCodePrefix && !bCodePrefix) return -1;
    if (!aCodePrefix && bCodePrefix) return 1;
    
    // Priority 3: Both have same prefix type, sort alphabetically
    if ((aNamePrefix && bNamePrefix) || (aCodePrefix && bCodePrefix)) {
      return aName.localeCompare(bName);
    }
    
    // Priority 4: Check substring matches (lower priority)
    const aNameSubstring = aName.includes(lowerQuery);
    const aCodeSubstring = aCode.includes(lowerQuery);
    const bNameSubstring = bName.includes(lowerQuery);
    const bCodeSubstring = bCode.includes(lowerQuery);
    
    // Substring in name vs code
    if (aNameSubstring && !bNameSubstring) return -1;
    if (!aNameSubstring && bNameSubstring) return 1;
    if (aCodeSubstring && !bCodeSubstring) return -1;
    if (!aCodeSubstring && bCodeSubstring) return 1;
    
    // Default alphabetical sort
    return aName.localeCompare(bName);
  });
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AdminSearchBar() {
  const router      = useRouter();
  const pathname    = usePathname();
  const searchParams = useSearchParams();

  // ── Initialise input from URL ?q= on mount ─────────────────────────────────
  const [query,   setQuery]   = useState(() => searchParams.get("q") ?? "");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [open,    setOpen]    = useState(false);

  const inputRef     = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // Two separate timers: one for the API fetch, one for URL sync
  const fetchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const urlDebounce   = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Sync URL → input when the URL changes externally (e.g. back/forward) ───

  useEffect(() => {
    const urlQ = searchParams.get("q") ?? "";
    // Only update if different to avoid cursor-jump on self-triggered changes
    setQuery(prev => (prev !== urlQ ? urlQ : prev));
  }, [searchParams]);

  // ── API fetch ──────────────────────────────────────────────────────────────

  const runSearch = useCallback(async (q: string) => {
    if (q.length < 2) { setResults(null); setOpen(false); return; }
    setLoading(true);
    try {
      const res  = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`);
      const data: SearchResults = await res.json();
      
      // Apply prefix-based sorting on the client side
      const sortedResults: SearchResults = {
        students: sortResultsByPriority(data.students || [], q),
        teachers: sortResultsByPriority(data.teachers || [], q),
        classes: data.classes || [], // Classes don't need name-based sorting
        subjects: sortSubjectsByPriority(data.subjects || [], q),
      };
      
      setResults(sortedResults);
      setOpen(true);
    } catch {
      setResults(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Input handler — debounced on both API and URL ──────────────────────────

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(val);

    // ── 1. Debounce the API fetch (300 ms) ──────────────────────────────────
    if (fetchDebounce.current) clearTimeout(fetchDebounce.current);
    if (val.length < 2) {
      setResults(null);
      setOpen(false);
    } else {
      fetchDebounce.current = setTimeout(() => runSearch(val), 300);
    }

    // ── 2. Debounce the URL update (400 ms — slightly longer to avoid   ──────
    //       polluting history on every keystroke while still reflecting  ──────
    //       the final query in the URL for bookmarking / back-button use ──────
    if (urlDebounce.current) clearTimeout(urlDebounce.current);
    urlDebounce.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (val.trim()) {
        params.set("q", val.trim());
      } else {
        params.delete("q");
      }
      // router.replace keeps the same history entry — no back-button pollution
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }, 400);
  }

  // ── Clear the input and URL param ─────────────────────────────────────────

  function handleClear() {
    setQuery("");
    setResults(null);
    setOpen(false);
    if (fetchDebounce.current) clearTimeout(fetchDebounce.current);
    if (urlDebounce.current)   clearTimeout(urlDebounce.current);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("q");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    inputRef.current?.focus();
  }

  // ── Keyboard: Escape closes dropdown ──────────────────────────────────────

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // ── Click-outside closes dropdown ─────────────────────────────────────────

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // ── Cleanup on unmount ─────────────────────────────────────────────────────

  useEffect(() => () => {
    if (fetchDebounce.current) clearTimeout(fetchDebounce.current);
    if (urlDebounce.current)   clearTimeout(urlDebounce.current);
  }, []);

  // ── Navigation targets with safety checks ─────────────────────────────────────
  function navigate(type: 'student' | 'teacher' | 'class' | 'subject', item: any) {
    // Defensive validation of navigation parameters
    if (!item || typeof item !== 'object') {
      console.warn('Invalid navigation item:', item);
      return;
    }
    
    const id = item.id;
    const name = item.name || item.subject_name || 'Unknown';
    
    // Validate ID exists and is valid
    if (!id || (typeof id !== 'number' && typeof id !== 'string')) {
      console.warn('Invalid navigation ID:', id);
      return;
    }
    
    // Validate name exists
    if (!name || typeof name !== 'string') {
      console.warn('Invalid navigation name:', name);
      return;
    }
    
    setOpen(false);
    setQuery("");
    setResults(null);
    
    // Blur the input to remove focus
    inputRef.current?.blur();
    
    // Clear debounce timers
    if (fetchDebounce.current) clearTimeout(fetchDebounce.current);
    if (urlDebounce.current) clearTimeout(urlDebounce.current);
    
    try {
      // Clean ?q= from the URL when the user picks a result
      const params = new URLSearchParams(searchParams.toString());
      params.delete("q");
      const base = `${pathname}?${params.toString()}`;
      router.replace(base, { scroll: false });
      
      // Navigate to the appropriate admin page based on type with search parameters
      let targetUrl: string;
      
      switch (type) {
        case 'student':
        case 'teacher':
          // Pass highlightId for row highlighting and search for filtering
          targetUrl = `/admin/users?highlightId=${encodeURIComponent(id)}&search=${encodeURIComponent(name)}`;
          break;
        case 'class':
          // Pass class name for filtering
          targetUrl = `/admin/classes?search=${encodeURIComponent(name)}&highlightId=${encodeURIComponent(id)}`;
          break;
        case 'subject':
          // Pass subject name for filtering  
          targetUrl = `/admin/subjects?search=${encodeURIComponent(name)}&highlightId=${encodeURIComponent(id)}`;
          break;
        default:
          console.warn('Unknown navigation type:', type);
          targetUrl = '/admin';
      }
      
      router.push(targetUrl);
    } catch (error) {
      console.error('Navigation error:', error);
      // Fallback to admin home
      router.push('/admin');
    }
  }

  // ── Derived ───────────────────────────────────────────────────────────────

  const totalResults = results
    ? results.students.length + results.teachers.length + results.classes.length + (results.subjects?.length || 0)
    : 0;

  const showDropdown = open && query.length >= 2;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div ref={containerRef} className="flex-1 max-w-md hidden sm:block relative">

      {/* ── Input ─────────────────────────────────────────────────────── */}
      <div className="relative">
        {loading
          ? <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-emerald-500 pointer-events-none" />
          : <Search  className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        }

        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={handleChange}
          onFocus={() => { if (results && query.length >= 2) setOpen(true); }}
          placeholder="Search users, classes, subjects…"
          autoComplete="off"
          aria-label="Global search"
          aria-expanded={showDropdown}
          aria-haspopup="listbox"
          className="w-full pl-9 pr-8 py-1.5 text-sm bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-gray-700 dark:text-gray-300 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-colors"
        />

        {/* Clear ×  button — only when there is text */}
        {query && (
          <button
            onClick={handleClear}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
          >
            ×
          </button>
        )}
      </div>

      {/* ── Dropdown ──────────────────────────────────────────────────── */}
      {showDropdown && (
        <div
          role="listbox"
          className="absolute top-full left-0 right-0 mt-2 bg-surface border border-surface-border rounded-xl shadow-2xl overflow-hidden z-50"
          style={{
            maxHeight: "min(480px, 70vh)",
            overflowY: "auto",
          }}
        >
          {/* ── Loading skeleton ────────────────────────────────────── */}
          {loading && (
            <div className="flex items-center justify-center py-10 gap-2 text-surface-muted">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-sm">Searching…</span>
            </div>
          )}

          {/* ── No results ──────────────────────────────────────────── */}
          {!loading && totalResults === 0 && (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
              <Search className="w-8 h-8 text-surface-muted opacity-20" />
              <p className="text-sm font-medium text-surface-muted">
                No results for &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-surface-muted opacity-60">
                Try a different name or class
              </p>
            </div>
          )}

          {/* ── Students ────────────────────────────────────────────── */}
          {!loading && results && results.students.length > 0 && (
            <section>
              <div className="px-4 pt-3 pb-1.5 flex items-center gap-2 border-b border-surface-border">
                <GraduationCap className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-surface-muted">
                  Students
                </span>
                <span className="text-[10px] font-semibold ml-auto text-surface-muted opacity-60">
                  {results.students.length} result{results.students.length !== 1 ? "s" : ""}
                </span>
              </div>

              {results.students.map(s => (
                <button
                  key={s.id}
                  role="option"
                  onClick={() => navigate('student', s)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors dk-hover border-b border-surface-border/30"
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                    style={{
                      background: s.gender === "female" ? "rgba(244,114,182,0.18)" : "rgba(56,189,248,0.18)",
                      color:      s.gender === "female" ? "#f472b6"                : "#38bdf8",
                    }}
                  >
                    {initials(s.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate text-surface-text">{s.name}</p>
                    <p className="text-xs truncate text-surface-muted">
                      @{s.username}
                      {s.class_name ? ` · ${s.class_name}${s.section ? ` – Sec ${s.section}` : ""}` : ""}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 bg-sky-500/10 text-sky-400">
                    Student
                  </span>
                </button>
              ))}
            </section>
          )}

          {/* ── Teachers ────────────────────────────────────────────── */}
          {!loading && results && results.teachers.length > 0 && (
            <section>
              <div className="px-4 pt-3 pb-1.5 flex items-center gap-2 border-b border-surface-border">
                <UserCheck className="w-3.5 h-3.5 text-green-400" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-surface-muted">
                  Teachers
                </span>
                <span className="text-[10px] font-semibold ml-auto text-surface-muted opacity-60">
                  {results.teachers.length} result{results.teachers.length !== 1 ? "s" : ""}
                </span>
              </div>

              {results.teachers.map(t => (
                <button
                  key={t.id}
                  role="option"
                  onClick={() => navigate('teacher', t)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors dk-hover border-b border-surface-border/30"
                >
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 bg-green-500/15 text-green-400">
                    {initials(t.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate text-surface-text">{t.name}</p>
                    <p className="text-xs truncate text-surface-muted">
                      @{t.username}
                      {t.teacher_type
                        ? ` · ${TEACHER_TYPE_LABEL[t.teacher_type] ?? t.teacher_type}`
                        : t.department ? ` · ${t.department}` : ""}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 bg-green-500/10 text-green-400">
                    Teacher
                  </span>
                </button>
              ))}
            </section>
          )}

          {/* ── Classes ─────────────────────────────────────────────── */}
          {!loading && results && results.classes.length > 0 && (
            <section>
              <div className="px-4 pt-3 pb-1.5 flex items-center gap-2 border-b border-surface-border">
                <School className="w-3.5 h-3.5 text-violet-400" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-surface-muted">
                  Classes
                </span>
                <span className="text-[10px] font-semibold ml-auto text-surface-muted opacity-60">
                  {results.classes.length} result{results.classes.length !== 1 ? "s" : ""}
                </span>
              </div>

              {results.classes.map(c => (
                <button
                  key={c.id}
                  role="option"
                  onClick={() => navigate('class', { ...c, name: `${c.name} - ${c.section}` })}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors dk-hover border-b border-surface-border/30"
                >
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 bg-violet-500/15 text-violet-400">
                    {c.section}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate text-surface-text">
                      {c.name} — Section {c.section}
                    </p>
                    <p className="text-xs text-surface-muted">
                      {c.enrolled} student{c.enrolled !== 1 ? "s" : ""} enrolled
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 bg-violet-500/10 text-violet-400">
                    Class
                  </span>
                </button>
              ))}
            </section>
          )}

          {/* ── Subjects ────────────────────────────────────────────── */}
          {!loading && results && results.subjects && results.subjects.length > 0 && (
            <section>
              <div className="px-4 pt-3 pb-1.5 flex items-center gap-2 border-b border-surface-border">
                <BookOpen className="w-3.5 h-3.5 text-orange-400" />
                <span className="text-[10px] font-bold uppercase tracking-widest text-surface-muted">
                  Subjects
                </span>
                <span className="text-[10px] font-semibold ml-auto text-surface-muted opacity-60">
                  {results.subjects.length} result{results.subjects.length !== 1 ? "s" : ""}
                </span>
              </div>

              {results.subjects.map(s => (
                <button
                  key={s.id}
                  role="option"
                  onClick={() => navigate('subject', { ...s, name: s.subject_name })}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors dk-hover border-b border-surface-border/30"
                >
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 bg-orange-500/15 text-orange-400">
                    {s.subject_code.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate text-surface-text">
                      {s.subject_name}
                    </p>
                    <p className="text-xs text-surface-muted">
                      {s.subject_code}{s.grade_level ? ` • Grade ${s.grade_level}` : ""}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 bg-orange-500/10 text-orange-400">
                    Subject
                  </span>
                </button>
              ))}
            </section>
          )}

          {/* ── Footer count ────────────────────────────────────────── */}
          {!loading && totalResults > 0 && (
            <div className="px-4 py-2 text-xs text-center border-t border-surface-border text-surface-muted opacity-60">
              {totalResults} result{totalResults !== 1 ? "s" : ""} for &ldquo;{query}&rdquo;
            </div>
          )}
        </div>
      )}
    </div>
  );
}
