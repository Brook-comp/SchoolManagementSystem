"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ShieldCheck, Settings2, KeyRound, UserPlus,
  Save, RefreshCw, PowerOff, Power, Check, AlertTriangle,
  Loader2, ChevronDown, GraduationCap, Plus, Trash2, AlertCircle,
} from "lucide-react";

// ─── Types ─────────────────────────────────────────────────────────────────
interface SchoolSettings {
  id: number;
  schoolName: string;
  logoUrl: string | null;
  primaryColor: string;
  passThreshold: number;
  maxFailedSubjects: number;
  isSuspended: number;
  licenseExpiryDate: string | null;
  updatedAt: string;
}

interface AdminAccount {
  id: number;
  name: string;
  username: string;
  created_at: string;
}

interface GradingScale {
  id?: number;
  min_percent: number;
  max_percent: number;
  letter: string;
  remark: string;
}

// ─── Small helpers ──────────────────────────────────────────────────────────
function Badge({ children, variant }: { children: React.ReactNode; variant: "green" | "red" | "gray" }) {
  const cls =
    variant === "green"
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-400/30"
      : variant === "red"
      ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-400/30"
      : "bg-gray-500/10 text-gray-500 border-gray-400/20";
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {children}
    </span>
  );
}

function SectionCard({ icon: Icon, title, children }: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="dk-card p-6 flex flex-col gap-5">
      <div className="flex items-center gap-3" style={{ borderBottom: "1px solid var(--card-border)", paddingBottom: "1rem" }}>
        <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
          <Icon className="w-5 h-5 text-emerald-500" />
        </div>
        <h2 className="text-base font-semibold" style={{ color: "var(--card-text)" }}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Toast({ msg, ok }: { msg: string; ok: boolean }) {
  return (
    <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-sm font-medium border
      ${ok
        ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
        : "bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30"
      }`}
    >
      {ok ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
      {msg}
    </div>
  );
}

// ─── Grading Scale Editor ───────────────────────────────────────────────────
function GradingScaleSection({ onToast }: { onToast: (msg: string, ok: boolean) => void }) {
  const [scales, setScales] = useState<GradingScale[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const DEFAULT_SCALES: GradingScale[] = [
    { min_percent: 90, max_percent: 100, letter: "A+", remark: "Excellent"    },
    { min_percent: 85, max_percent:  89, letter: "A",  remark: "Excellent"    },
    { min_percent: 80, max_percent:  84, letter: "A-", remark: "Very Good"    },
    { min_percent: 75, max_percent:  79, letter: "B+", remark: "Very Good"    },
    { min_percent: 70, max_percent:  74, letter: "B",  remark: "Good"         },
    { min_percent: 65, max_percent:  69, letter: "B-", remark: "Good"         },
    { min_percent: 60, max_percent:  64, letter: "C+", remark: "Satisfactory" },
    { min_percent: 55, max_percent:  59, letter: "C",  remark: "Satisfactory" },
    { min_percent: 50, max_percent:  54, letter: "C-", remark: "Pass"         },
    { min_percent: 40, max_percent:  49, letter: "D",  remark: "At Risk"      },
    { min_percent:  0, max_percent:  39, letter: "F",  remark: "Fail"         },
  ];

  useEffect(() => {
    fetch("/api/admin/grading-scales")
      .then(r => r.json())
      .then((d: GradingScale[]) => setScales(Array.isArray(d) && d.length > 0 ? d : DEFAULT_SCALES))
      .catch(() => setScales(DEFAULT_SCALES))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(idx: number, field: keyof GradingScale, value: string | number) {
    setScales(prev => prev.map((s, i) => i === idx ? { ...s, [field]: value } : s));
  }

  function addRow() {
    setScales(prev => [...prev, { min_percent: 0, max_percent: 0, letter: "", remark: "" }]);
  }

  function removeRow(idx: number) {
    setScales(prev => prev.filter((_, i) => i !== idx));
  }

  function resetToDefaults() {
    if (confirm("Reset grading scale to system defaults?")) setScales(DEFAULT_SCALES);
  }

  async function save() {
    // Validate: minimal sanity check (min ≤ max only)
    for (const s of scales) {
      if (Number(s.min_percent) > Number(s.max_percent)) { 
        onToast(`${s.letter || 'Row'}: min must be ≤ max`, false); 
        return; 
      }
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/grading-scales", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scales }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Save failed");
      onToast("Grading scale saved — takes effect across all system calculations immediately", true);
    } catch (e) {
      onToast((e as Error).message || "Failed to save", false);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Info notice */}
      <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 text-sm text-blue-700 dark:text-blue-300">
        <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <span>
          Changes apply immediately across <strong>Analytics, Report Cards, Exports, and Student Dashboards</strong>.
          Each row defines one grade band. Rows are saved top-to-bottom order.
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
        <table className="w-full text-sm" style={{ tableLayout: "fixed", display: "table" }}>
          <thead>
            <tr style={{ backgroundColor: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}>
              {["Min %", "Max %", "Letter Grade", "Remark / Label", ""].map((h, i) => (
                <th key={i} className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--card-muted)", width: i === 3 ? "auto" : i === 4 ? "48px" : "90px" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scales.map((s, idx) => {
              const isPass = Number(s.min_percent) >= 50;
              const rowBg = idx % 2 === 0 ? "var(--card-bg)" : "var(--hover-bg)";
              return (
                <tr key={idx} style={{ backgroundColor: rowBg, borderBottom: "1px solid var(--card-border)" }}>
                  <td className="px-3 py-2">
                    <input type="number" min={0} max={100}
                      className="input-field w-full py-1.5 px-2 text-sm"
                      value={s.min_percent}
                      onChange={e => update(idx, "min_percent", Number(e.target.value))} />
                  </td>
                  <td className="px-3 py-2">
                    <input type="number" min={0} max={100}
                      className="input-field w-full py-1.5 px-2 text-sm"
                      value={s.max_percent}
                      onChange={e => update(idx, "max_percent", Number(e.target.value))} />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      className="input-field w-full py-1.5 px-2 text-sm font-bold"
                      style={{ color: isPass ? "#10b981" : "#f87171" }}
                      value={s.letter}
                      maxLength={5}
                      onChange={e => update(idx, "letter", e.target.value)} />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      className="input-field w-full py-1.5 px-2 text-sm"
                      value={s.remark}
                      maxLength={60}
                      onChange={e => update(idx, "remark", e.target.value)} />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button onClick={() => removeRow(idx)}
                      className="w-7 h-7 flex items-center justify-center rounded-lg transition-colors text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 mx-auto"
                      title="Remove row">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={addRow}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium border border-dashed transition-colors"
          style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = "var(--hover-bg)"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = ""; }}>
          <Plus className="w-4 h-4" /> Add Row
        </button>
        <button onClick={resetToDefaults}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium border transition-colors"
          style={{ borderColor: "var(--card-border)", color: "var(--card-muted)" }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = "var(--hover-bg)"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = ""; }}>
          <RefreshCw className="w-4 h-4" /> Reset to Defaults
        </button>
        <button onClick={save} disabled={saving}
          className="btn-primary inline-flex items-center gap-2 ml-auto">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Grading Scale
        </button>
      </div>

      {/* Live preview */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest mb-2 opacity-50" style={{ color: "var(--card-text)" }}>
          Preview (current scale)
        </p>
        <div className="flex flex-wrap gap-2">
          {[...scales]
            .sort((a, b) => Number(b.min_percent) - Number(a.min_percent))
            .map((s, i) => {
              const isPass = Number(s.min_percent) >= 50;
              return (
                <div key={i} className="flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl border text-center min-w-[64px]"
                  style={{
                    backgroundColor: isPass ? "rgba(16,185,129,0.06)" : "rgba(239,68,68,0.06)",
                    borderColor:     isPass ? "rgba(16,185,129,0.25)" : "rgba(239,68,68,0.20)",
                  }}>
                  <span className="text-base font-extrabold" style={{ color: isPass ? "#10b981" : "#f87171" }}>
                    {s.letter || "?"}
                  </span>
                  <span className="text-[10px] font-semibold" style={{ color: "var(--card-muted)" }}>
                    {s.min_percent}–{s.max_percent}%
                  </span>
                  <span className="text-[9px] opacity-70" style={{ color: "var(--card-muted)" }}>
                    {s.remark || "—"}
                  </span>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

// ─── Main component ─────────────────────────────────────────────────────────
export default function SuperSettingsClient() {
  const [settings, setSettings]   = useState<SchoolSettings | null>(null);
  const [admins, setAdmins]       = useState<AdminAccount[]>([]);
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);
  const [toast, setToast]         = useState<{ msg: string; ok: boolean } | null>(null);

  // Stats state
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalTeachers: 0,
    totalClasses: 0,
    totalSubjects: 0,
    totalAnnouncements: 0,
  });

  // Identity form state
  const [schoolName, setSchoolName]           = useState("");
  const [logoUrl, setLogoUrl]                 = useState("");
  const [primaryColor, setPrimaryColor]       = useState("#10b981");
  const [passThreshold, setPassThreshold]     = useState(50);
  const [maxFailedSubjects, setMaxFailedSubjects] = useState(3);

  // License form state
  const [licenseExpiry, setLicenseExpiry] = useState("");

  // Create admin form state
  const [newAdminName, setNewAdminName]         = useState("");
  const [newAdminUsername, setNewAdminUsername] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [creating, setCreating]                 = useState(false);

  // Reset password state
  const [resetTargetId, setResetTargetId]       = useState<number | "">("");
  const [resetPassword, setResetPassword]       = useState("");
  const [resetting, setResetting]               = useState(false);

  function showToast(msg: string, ok: boolean) {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  }

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, statsRes] = await Promise.all([
        fetch("/api/admin/super-settings"),
        fetch("/api/admin/super-settings/stats")
      ]);
      
      if (!settingsRes.ok) throw new Error("Failed to load settings");
      const data = await settingsRes.json() as { settings: SchoolSettings; admins: AdminAccount[] };
      setSettings(data.settings);
      setAdmins(data.admins);
      setSchoolName(data.settings.schoolName);
      setLogoUrl(data.settings.logoUrl ?? "");
      setPrimaryColor(data.settings.primaryColor);
      setPassThreshold(data.settings.passThreshold);
      setMaxFailedSubjects(data.settings.maxFailedSubjects);
      setLicenseExpiry(
        data.settings.licenseExpiryDate
          ? data.settings.licenseExpiryDate.substring(0, 10)
          : ""
      );

      // Load stats
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats({
          totalStudents: statsData.totalStudents || 0,
          totalTeachers: statsData.totalTeachers || 0,
          totalClasses: statsData.totalClasses || 0,
          totalSubjects: statsData.totalSubjects || 0,
          totalAnnouncements: statsData.totalAnnouncements || 0,
        });
      }
    } catch {
      showToast("Failed to load settings", false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  async function handleSaveIdentity() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/super-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolName, logoUrl: logoUrl || null, primaryColor,
          passThreshold: Number(passThreshold),
          maxFailedSubjects: Number(maxFailedSubjects),
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      showToast("Settings saved", true);
      await fetchData();
    } catch (e) {
      showToast((e as Error).message || "Save failed", false);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleSuspend() {
    if (!settings) return;
    const next = !settings.isSuspended;
    if (!confirm(`Are you sure you want to ${next ? "suspend" : "activate"} system access?`)) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/super-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSuspended: next }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      showToast(`System ${next ? "suspended" : "activated"}`, true);
      await fetchData();
    } catch (e) {
      showToast((e as Error).message || "Action failed", false);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveLicense() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/super-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ licenseExpiryDate: licenseExpiry || null }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      showToast("License expiry updated", true);
      await fetchData();
    } catch (e) {
      showToast((e as Error).message || "Save failed", false);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault(); setCreating(true);
    try {
      const res = await fetch("/api/admin/super-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_admin", name: newAdminName, username: newAdminUsername, password: newAdminPassword }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      showToast("Admin account created", true);
      setNewAdminName(""); setNewAdminUsername(""); setNewAdminPassword("");
      await fetchData();
    } catch (e) {
      showToast((e as Error).message || "Failed to create admin", false);
    } finally {
      setCreating(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTargetId) return;
    setResetting(true);
    try {
      const res = await fetch("/api/admin/super-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password", adminId: resetTargetId, newPassword: resetPassword }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      showToast("Password reset successfully", true);
      setResetTargetId(""); setResetPassword("");
    } catch (e) {
      showToast((e as Error).message || "Reset failed", false);
    } finally {
      setResetting(false);
    }
  }

  function licenseStatus(): "active" | "expired" | "none" {
    if (!settings?.licenseExpiryDate) return "none";
    return new Date(settings.licenseExpiryDate) < new Date() ? "expired" : "active";
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  const suspended = !!settings?.isSuspended;
  const ls = licenseStatus();

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow">
          <ShieldCheck className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-bold" style={{ color: "var(--card-text)" }}>Super Admin Settings</h1>
          <p className="text-sm" style={{ color: "var(--card-muted, #6b7280)" }}>System-wide configuration and licensing</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {suspended ? <Badge variant="red">System Suspended</Badge> : <Badge variant="green">System Active</Badge>}
          {ls === "expired" && <Badge variant="red">License Expired</Badge>}
          {ls === "active"  && <Badge variant="green">License Valid</Badge>}
          {ls === "none"    && <Badge variant="gray">No Expiry Set</Badge>}
        </div>
      </div>

      {/* ── Institutional Overview Stats ─────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div className="dk-card p-4 flex flex-col items-center text-center">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center mb-2">
            <GraduationCap className="w-5 h-5 text-blue-500" />
          </div>
          <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{stats.totalStudents}</p>
          <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>Students</p>
        </div>
        <div className="dk-card p-4 flex flex-col items-center text-center">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center mb-2">
            <UserPlus className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{stats.totalTeachers}</p>
          <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>Teachers</p>
        </div>
        <div className="dk-card p-4 flex flex-col items-center text-center">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center mb-2">
            <Settings2 className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{stats.totalClasses}</p>
          <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>Classes</p>
        </div>
        <div className="dk-card p-4 flex flex-col items-center text-center">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center mb-2">
            <Settings2 className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{stats.totalSubjects}</p>
          <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>Subjects</p>
        </div>
        <div className="dk-card p-4 flex flex-col items-center text-center">
          <div className="w-10 h-10 rounded-xl bg-teal-500/10 flex items-center justify-center mb-2">
            <AlertCircle className="w-5 h-5 text-teal-500" />
          </div>
          <p className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>{stats.totalAnnouncements}</p>
          <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>Announcements</p>
        </div>
      </div>

      {/* ── Section 1: Grading Scale ────────────────────────────────────── */}
      <SectionCard icon={GraduationCap} title="Dynamic Grading Scale">
        <GradingScaleSection onToast={showToast} />
      </SectionCard>

      {/* ── Section 2: School Identity & Promotion Rules ─────────────────── */}
      <SectionCard icon={Settings2} title="School Identity & Promotion Rules">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-text)" }}>School Name</label>
            <input className="input-field w-full" value={schoolName} onChange={e => setSchoolName(e.target.value)} placeholder="e.g. Sunrise Academy" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-text)" }}>Logo URL <span className="font-normal text-xs opacity-60">(optional)</span></label>
            <input className="input-field w-full" value={logoUrl} onChange={e => setLogoUrl(e.target.value)} placeholder="https://example.com/logo.png" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-text)" }}>Primary Brand Color</label>
            <div className="flex items-center gap-2">
              <input type="color" value={primaryColor} onChange={e => setPrimaryColor(e.target.value)}
                className="w-10 h-10 rounded-lg border cursor-pointer" style={{ borderColor: "var(--card-border)" }} />
              <input className="input-field flex-1" value={primaryColor} onChange={e => setPrimaryColor(e.target.value)} placeholder="#10b981" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-text)" }}>Pass Threshold (%)</label>
            <input type="number" min={0} max={100} className="input-field w-full" value={passThreshold} onChange={e => setPassThreshold(Number(e.target.value))} />
          </div>
          <div className="sm:col-span-2 sm:w-1/2">
            <label className="block text-sm font-medium mb-1" style={{ color: "var(--card-text)" }}>Max Failed Subjects for Repeat Year</label>
            <input type="number" min={1} max={20} className="input-field w-full" value={maxFailedSubjects} onChange={e => setMaxFailedSubjects(Number(e.target.value))} />
          </div>
        </div>
        <div className="flex justify-end">
          <button className="btn-primary flex items-center gap-2" onClick={handleSaveIdentity} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Settings
          </button>
        </div>
      </SectionCard>

      {/* ── Section 3: Subscription & License Control ────────────────────── */}
      <SectionCard icon={KeyRound} title="Subscription & License Control">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="rounded-xl p-4 flex flex-col gap-3" style={{ backgroundColor: "var(--hover-bg)", border: "1px solid var(--card-border)" }}>
            <p className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>System Access</p>
            <p className="text-xs leading-relaxed" style={{ color: "var(--card-muted, #6b7280)" }}>
              {suspended ? "All non-super-admin users are currently blocked." : "System is active. All users can log in normally."}
            </p>
            <button
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all
                ${suspended ? "bg-emerald-500 hover:bg-emerald-600 text-white" : "bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-400/30"}`}
              onClick={handleToggleSuspend} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : suspended ? <Power className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
              {suspended ? "Activate System" : "Suspend System"}
            </button>
          </div>
          <div className="rounded-xl p-4 flex flex-col gap-3" style={{ backgroundColor: "var(--hover-bg)", border: "1px solid var(--card-border)" }}>
            <p className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>License Expiry Date</p>
            <p className="text-xs leading-relaxed" style={{ color: "var(--card-muted, #6b7280)" }}>After this date, non-super-admin users will be blocked. Leave empty for no expiry.</p>
            <div className="flex items-center gap-2">
              <input type="date" className="input-field flex-1" value={licenseExpiry} onChange={e => setLicenseExpiry(e.target.value)} />
              <button className="btn-primary flex items-center gap-1.5 whitespace-nowrap" onClick={handleSaveLicense} disabled={saving}>
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save
              </button>
            </div>
            {ls === "expired" && (
              <p className="text-xs text-red-500 font-medium flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> License expired — system is blocking users
              </p>
            )}
          </div>
        </div>
      </SectionCard>

      {/* ── Section 4: Admin Account Management ─────────────────────────── */}
      <SectionCard icon={UserPlus} title="School Admin Account Management">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <p className="text-sm font-semibold mb-3" style={{ color: "var(--card-text)" }}>Create New Admin Account</p>
            <form onSubmit={handleCreateAdmin} className="flex flex-col gap-3">
              <input className="input-field" placeholder="Full name" value={newAdminName} onChange={e => setNewAdminName(e.target.value)} required />
              <input className="input-field" placeholder="Username (3–30 chars, a-z 0-9 _)" value={newAdminUsername} onChange={e => setNewAdminUsername(e.target.value)} required pattern="[a-zA-Z0-9_]{3,30}" />
              <input type="password" className="input-field" placeholder="Password" value={newAdminPassword} onChange={e => setNewAdminPassword(e.target.value)} required minLength={6} />
              <button type="submit" className="btn-primary flex items-center gap-2 self-start" disabled={creating}>
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                Create Admin
              </button>
            </form>
          </div>
          <div>
            <p className="text-sm font-semibold mb-3" style={{ color: "var(--card-text)" }}>Reset Admin Password</p>
            <form onSubmit={handleResetPassword} className="flex flex-col gap-3">
              <div className="relative">
                <select className="input-field w-full appearance-none pr-8" value={resetTargetId}
                  onChange={e => setResetTargetId(e.target.value === "" ? "" : Number(e.target.value))} required>
                  <option value="">Select admin account…</option>
                  {admins.map(a => <option key={a.id} value={a.id}>{a.name} (@{a.username})</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 opacity-50" />
              </div>
              <input type="password" className="input-field" placeholder="New password (min 6 chars)" value={resetPassword} onChange={e => setResetPassword(e.target.value)} required minLength={6} />
              <button type="submit" className="btn-primary flex items-center gap-2 self-start" disabled={resetting || !resetTargetId}>
                {resetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Reset Password
              </button>
            </form>
          </div>
        </div>

        {admins.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold uppercase tracking-widest mb-2 opacity-50" style={{ color: "var(--card-text)" }}>
              Existing Admin Accounts ({admins.length})
            </p>
            <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--card-border)" }}>
              <table className="w-full text-sm" style={{ display: "table" }}>
                <thead>
                  <tr style={{ backgroundColor: "var(--hover-bg)", borderBottom: "1px solid var(--card-border)" }}>
                    {["Name", "Username", "Created"].map(h => (
                      <th key={h} className="text-left px-4 py-2.5 font-semibold text-xs uppercase tracking-wider opacity-60"
                        style={{ color: "var(--card-text)" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {admins.map((a, i) => (
                    <tr key={a.id} style={{ borderTop: i > 0 ? "1px solid var(--card-border)" : undefined, backgroundColor: "var(--card-bg)" }}>
                      <td className="px-4 py-2.5 font-medium" style={{ color: "var(--card-text)" }}>{a.name}</td>
                      <td className="px-4 py-2.5" style={{ color: "var(--card-muted, #6b7280)" }}>@{a.username}</td>
                      <td className="px-4 py-2.5 text-xs" style={{ color: "var(--card-muted, #6b7280)" }}>{new Date(a.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SectionCard>

      {toast && <Toast msg={toast.msg} ok={toast.ok} />}
    </div>

  );
}
