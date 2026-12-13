"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Globe, Layout, BookOpen, Newspaper, Phone, Save, Plus, Edit, Trash2,
  Loader2, Check, AlertTriangle,
} from "lucide-react";
import ImageUploadField from "@/components/cms/ImageUploadField";

type Tab = "branding" | "about" | "news" | "contact";

interface SiteSetting {
  setting_key: string;
  setting_value: string | null;
  setting_type: string;
}

interface Program {
  id?: number;
  title: string;
  description: string | null;
  icon: string;
  image_url: string | null;
  grade_levels: string | null;
  display_order: number;
  is_active: boolean | number;
}

interface GalleryItem {
  id?: number;
  title: string;
  description: string | null;
  image_url: string;
  category: string;
  display_order: number;
  is_active: boolean | number;
}

interface NewsItem {
  id?: number;
  title: string;
  content: string;
  excerpt: string | null;
  category: string;
  featured_image: string | null;
  is_published: boolean | number;
  publish_date: string;
  display_order: number;
}

const GALLERY_CATEGORIES = ["campus", "events", "students", "academics", "sports", "other"];
const NEWS_CATEGORIES = ["news", "announcement", "event", "achievement"];

function val(map: Record<string, string>, key: string) {
  return map[key] ?? "";
}

function Field({
  label, value, onChange, type = "text", rows,
}: {
  label: string; value: string; onChange: (v: string) => void; type?: string; rows?: number;
}) {
  const cls = "w-full rounded-lg px-3 py-2 text-sm border bg-white dark:bg-gray-800";
  const style = { borderColor: "var(--card-border)", color: "var(--card-text)" };
  return (
    <label className="block">
      <span className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: "var(--sidebar-muted)" }}>
        {label}
      </span>
      {rows ? (
        <textarea className={cls} style={style} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={cls} style={style} type={type} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

export default function CMSClient() {
  const [tab, setTab] = useState<Tab>("branding");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [programs, setPrograms] = useState<Program[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);

  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [editingGallery, setEditingGallery] = useState<GalleryItem | null>(null);
  const [editingNews, setEditingNews] = useState<NewsItem | null>(null);

  const showToast = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3000);
  };

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/super-admin/cms/settings");
    const data = await res.json();
    const map: Record<string, string> = {};
    (data.settings as SiteSetting[] | undefined)?.forEach((s) => {
      map[s.setting_key] = s.setting_value ?? "";
    });
    setSettingsMap(map);
  }, []);

  const loadPrograms = useCallback(async () => {
    const res = await fetch("/api/super-admin/cms/programs");
    const data = await res.json();
    setPrograms(data.programs || []);
  }, []);

  const loadGallery = useCallback(async () => {
    const res = await fetch("/api/super-admin/cms/gallery");
    const data = await res.json();
    setGallery(data.items || []);
  }, []);

  const loadNews = useCallback(async () => {
    const res = await fetch("/api/super-admin/cms/news");
    const data = await res.json();
    setNews(data.items || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        if (tab === "branding" || tab === "about" || tab === "contact") await loadSettings();
        if (tab === "about") await loadPrograms();
        if (tab === "news") {
          await loadNews();
          await loadGallery();
        }
      } catch {
        if (!cancelled) showToast(false, "Failed to load CMS data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tab, loadSettings, loadPrograms, loadGallery, loadNews]);

  async function saveSettings(keys: string[]) {
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      keys.forEach((k) => { payload[k] = settingsMap[k] ?? ""; });
      const res = await fetch("/api/super-admin/cms/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: payload }),
      });
      if (!res.ok) throw new Error();
      showToast(true, "Saved successfully");
    } catch {
      showToast(false, "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  function setField(key: string, value: string) {
    setSettingsMap((prev) => ({ ...prev, [key]: value }));
  }

  async function saveProgram(program: Program) {
    setSaving(true);
    try {
      const method = program.id ? "PUT" : "POST";
      const url = program.id ? `/api/super-admin/cms/programs/${program.id}` : "/api/super-admin/cms/programs";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...program, is_active: Boolean(program.is_active) }),
      });
      if (!res.ok) throw new Error();
      setEditingProgram(null);
      await loadPrograms();
      showToast(true, program.id ? "Program updated" : "Program created");
    } catch {
      showToast(false, "Failed to save program");
    } finally {
      setSaving(false);
    }
  }

  async function deleteProgram(id: number) {
    if (!confirm("Delete this program?")) return;
    const res = await fetch(`/api/super-admin/cms/programs/${id}`, { method: "DELETE" });
    if (res.ok) {
      setPrograms((p) => p.filter((x) => x.id !== id));
      showToast(true, "Program deleted");
    } else showToast(false, "Failed to delete program");
  }

  async function saveGalleryItem(item: GalleryItem) {
    setSaving(true);
    try {
      const method = item.id ? "PUT" : "POST";
      const url = item.id ? `/api/super-admin/cms/gallery/${item.id}` : "/api/super-admin/cms/gallery";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...item, is_active: Boolean(item.is_active) }),
      });
      if (!res.ok) throw new Error();
      setEditingGallery(null);
      await loadGallery();
      showToast(true, item.id ? "Photo updated" : "Photo added");
    } catch {
      showToast(false, "Failed to save gallery item");
    } finally {
      setSaving(false);
    }
  }

  async function deleteGalleryItem(id: number) {
    if (!confirm("Delete this photo?")) return;
    const res = await fetch(`/api/super-admin/cms/gallery/${id}`, { method: "DELETE" });
    if (res.ok) {
      setGallery((g) => g.filter((x) => x.id !== id));
      showToast(true, "Photo deleted");
    } else showToast(false, "Failed to delete photo");
  }

  async function saveNewsItem(item: NewsItem) {
    setSaving(true);
    try {
      const method = item.id ? "PUT" : "POST";
      const url = item.id ? `/api/super-admin/cms/news/${item.id}` : "/api/super-admin/cms/news";
      const publishDate = item.publish_date ? String(item.publish_date).slice(0, 10) : new Date().toISOString().slice(0, 10);
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...item,
          publish_date: publishDate,
          is_published: Boolean(item.is_published),
          content: item.content || item.excerpt || "",
        }),
      });
      if (!res.ok) throw new Error();
      setEditingNews(null);
      await loadNews();
      showToast(true, item.id ? "News updated" : "News created");
    } catch {
      showToast(false, "Failed to save news item");
    } finally {
      setSaving(false);
    }
  }

  async function deleteNewsItem(id: number) {
    if (!confirm("Delete this news item?")) return;
    const res = await fetch(`/api/super-admin/cms/news/${id}`, { method: "DELETE" });
    if (res.ok) {
      setNews((n) => n.filter((x) => x.id !== id));
      showToast(true, "News deleted");
    } else showToast(false, "Failed to delete news");
  }

  const tabs = useMemo(() => [
    { id: "branding" as Tab, label: "Branding & Hero", icon: Layout },
    { id: "about" as Tab, label: "About & Programs", icon: BookOpen },
    { id: "news" as Tab, label: "News & Gallery", icon: Newspaper },
    { id: "contact" as Tab, label: "Contact & Footer", icon: Phone },
  ], []);

  const brandingKeys = [
    "school_name", "school_tagline", "logo_url", "primary_color",
    "hero_headline", "hero_subtitle", "hero_banner_url", "hero_banner_images",
    "hero_cta_text", "hero_cta_link",
    "stats_students", "stats_subjects", "stats_pass_rate", "stats_years",
  ];
  const aboutKeys = ["about_title", "about_content", "about_image_url", "mission_statement", "vision_statement"];
  const contactKeys = [
    "contact_address", "contact_phone", "contact_phone_alt", "contact_email",
    "facebook_url", "twitter_url", "instagram_url", "youtube_url", "telegram_url", "footer_tagline",
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
          <Globe className="w-5 h-5 text-emerald-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold" style={{ color: "var(--card-text)" }}>Landing Page CMS</h1>
          <p className="text-sm" style={{ color: "var(--sidebar-muted)" }}>
            Customize every public landing page section. Changes appear on /landing immediately.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 pb-2 border-b" style={{ borderColor: "var(--card-border)" }}>
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                active ? "bg-emerald-500 text-white" : "hover:bg-emerald-500/10"
              }`}
              style={!active ? { color: "var(--card-text)" } : undefined}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
        </div>
      ) : (
        <>
          {tab === "branding" && (
            <div className="space-y-6">
              <section className="dk-card p-6 space-y-4">
                <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>School identity</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="School name" value={val(settingsMap, "school_name")} onChange={(v) => setField("school_name", v)} />
                  <Field label="Tagline" value={val(settingsMap, "school_tagline")} onChange={(v) => setField("school_tagline", v)} />
                  <Field label="Brand color" value={val(settingsMap, "primary_color")} onChange={(v) => setField("primary_color", v)} type="color" />
                </div>
                <ImageUploadField
                  label="School logo"
                  value={val(settingsMap, "logo_url")}
                  onChange={(v) => setField("logo_url", v)}
                  hint="Displayed in the site header and footer."
                />
              </section>
              <section className="dk-card p-6 space-y-4">
                <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>Hero section</h2>
                <Field label="Hero headline" value={val(settingsMap, "hero_headline")} onChange={(v) => setField("hero_headline", v)} />
                <Field label="Subtitle" value={val(settingsMap, "hero_subtitle")} onChange={(v) => setField("hero_subtitle", v)} rows={3} />

                {/* ── Multi-image hero banner manager ─────────────────── */}
                <HeroBannerManager
                  imagesJson={val(settingsMap, "hero_banner_images") || "[]"}
                  onChange={(json) => setField("hero_banner_images", json)}
                />

                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Primary CTA text" value={val(settingsMap, "hero_cta_text")} onChange={(v) => setField("hero_cta_text", v)} />
                  <Field label="Primary CTA link" value={val(settingsMap, "hero_cta_link")} onChange={(v) => setField("hero_cta_link", v)} />
                </div>
              </section>
              <section className="dk-card p-6 space-y-4">
                <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>Stats bar</h2>
                <div className="grid sm:grid-cols-4 gap-4">
                  <Field label="Students" value={val(settingsMap, "stats_students")} onChange={(v) => setField("stats_students", v)} />
                  <Field label="Subjects" value={val(settingsMap, "stats_subjects")} onChange={(v) => setField("stats_subjects", v)} />
                  <Field label="Pass rate" value={val(settingsMap, "stats_pass_rate")} onChange={(v) => setField("stats_pass_rate", v)} />
                  <Field label="Years" value={val(settingsMap, "stats_years")} onChange={(v) => setField("stats_years", v)} />
                </div>
              </section>
              <SaveBar saving={saving} onSave={() => saveSettings(brandingKeys)} />
            </div>
          )}

          {tab === "about" && (
            <div className="space-y-6">
              <section className="dk-card p-6 space-y-4">
                <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>About Us</h2>
                <Field label="Title" value={val(settingsMap, "about_title")} onChange={(v) => setField("about_title", v)} />
                <Field label="Description" value={val(settingsMap, "about_content")} onChange={(v) => setField("about_content", v)} rows={5} />
                <ImageUploadField
                  label="About section image"
                  value={val(settingsMap, "about_image_url")}
                  onChange={(v) => setField("about_image_url", v)}
                  hint="Displayed beside the About Us description."
                />
                <Field label="Vision" value={val(settingsMap, "vision_statement")} onChange={(v) => setField("vision_statement", v)} rows={3} />
                <Field label="Mission" value={val(settingsMap, "mission_statement")} onChange={(v) => setField("mission_statement", v)} rows={3} />
                <SaveBar saving={saving} onSave={() => saveSettings(aboutKeys)} />
              </section>

              <section className="dk-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>Academic programs</h2>
                  <button
                    onClick={() => setEditingProgram({
                      title: "", description: "", icon: "BookOpen", image_url: "",
                      grade_levels: "", display_order: programs.length + 1, is_active: true,
                    })}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" /> Add program
                  </button>
                </div>
                <div className="space-y-3">
                  {programs.map((p) => (
                    <div key={p.id} className="flex items-start justify-between gap-3 p-4 rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
                      <div className="min-w-0">
                        <p className="font-semibold" style={{ color: "var(--card-text)" }}>{p.title}</p>
                        <p className="text-sm mt-1" style={{ color: "var(--sidebar-muted)" }}>{p.description}</p>
                        <p className="text-xs mt-2" style={{ color: "var(--sidebar-muted)" }}>
                          {p.grade_levels || "No grade range"} · {p.is_active ? "Active" : "Hidden"}
                        </p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button onClick={() => setEditingProgram(p)} className="p-2 rounded-lg hover:bg-emerald-500/10 text-emerald-600"><Edit className="w-4 h-4" /></button>
                        <button onClick={() => p.id && deleteProgram(p.id)} className="p-2 rounded-lg hover:bg-red-500/10 text-red-500"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  ))}
                  {programs.length === 0 && <p className="text-sm" style={{ color: "var(--sidebar-muted)" }}>No programs yet.</p>}
                </div>
              </section>
            </div>
          )}

          {tab === "news" && (
            <div className="space-y-6">
              <section className="dk-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>News & announcements</h2>
                  <button
                    onClick={() => setEditingNews({
                      title: "", content: "", excerpt: "", category: "news", featured_image: "",
                      is_published: true, publish_date: new Date().toISOString().slice(0, 10), display_order: 0,
                    })}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" /> Add news
                  </button>
                </div>
                <div className="space-y-3">
                  {news.map((n) => (
                    <div key={n.id} className="flex items-start justify-between gap-3 p-4 rounded-xl border" style={{ borderColor: "var(--card-border)" }}>
                      <div>
                        <p className="font-semibold" style={{ color: "var(--card-text)" }}>{n.title}</p>
                        <p className="text-sm mt-1" style={{ color: "var(--sidebar-muted)" }}>{n.excerpt || n.content}</p>
                        <p className="text-xs mt-2 uppercase" style={{ color: "var(--sidebar-muted)" }}>
                          {n.category} · {String(n.publish_date).slice(0, 10)} · {n.is_published ? "Published" : "Draft"}
                        </p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button onClick={() => setEditingNews({
                          ...n,
                          publish_date: String(n.publish_date).slice(0, 10),
                        })} className="p-2 rounded-lg hover:bg-emerald-500/10 text-emerald-600"><Edit className="w-4 h-4" /></button>
                        <button onClick={() => n.id && deleteNewsItem(n.id)} className="p-2 rounded-lg hover:bg-red-500/10 text-red-500"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  ))}
                  {news.length === 0 && <p className="text-sm" style={{ color: "var(--sidebar-muted)" }}>No news items yet.</p>}
                </div>
              </section>

              <section className="dk-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>Photo gallery</h2>
                  <button
                    onClick={() => setEditingGallery({
                      title: "", description: "", image_url: "", category: "campus", display_order: 0, is_active: true,
                    })}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" /> Add photo
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {gallery.map((g) => (
                    <div key={g.id} className="rounded-xl overflow-hidden border" style={{ borderColor: "var(--card-border)" }}>
                      <div className="h-36 bg-gray-100 relative">
                        {g.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={g.image_url} alt={g.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <svg className="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" strokeWidth="1.5"/><circle cx="8.5" cy="8.5" r="1.5" strokeWidth="1.5"/><path d="M21 15l-5-5L5 21" strokeWidth="1.5" strokeLinejoin="round"/></svg>
                          </div>
                        )}
                      </div>
                      <div className="p-3 flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold" style={{ color: "var(--card-text)" }}>{g.title || "Untitled"}</p>
                          <p className="text-xs" style={{ color: "var(--sidebar-muted)" }}>{g.category}</p>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => setEditingGallery(g)} className="p-1.5 text-emerald-600"><Edit className="w-4 h-4" /></button>
                          <button onClick={() => g.id && deleteGalleryItem(g.id)} className="p-1.5 text-red-500"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {gallery.length === 0 && <p className="text-sm" style={{ color: "var(--sidebar-muted)" }}>No gallery photos yet.</p>}
              </section>
            </div>
          )}

          {tab === "contact" && (
            <div className="space-y-6">
              <section className="dk-card p-6 space-y-4">
                <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>Contact details</h2>
                <Field label="School address" value={val(settingsMap, "contact_address")} onChange={(v) => setField("contact_address", v)} rows={3} />
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Primary phone" value={val(settingsMap, "contact_phone")} onChange={(v) => setField("contact_phone", v)} />
                  <Field label="Secondary phone" value={val(settingsMap, "contact_phone_alt")} onChange={(v) => setField("contact_phone_alt", v)} />
                </div>
                <Field label="Email address" value={val(settingsMap, "contact_email")} onChange={(v) => setField("contact_email", v)} type="email" />
              </section>
              <section className="dk-card p-6 space-y-4">
                <h2 className="font-semibold text-lg" style={{ color: "var(--card-text)" }}>Social media & footer</h2>
                <Field label="Facebook URL" value={val(settingsMap, "facebook_url")} onChange={(v) => setField("facebook_url", v)} />
                <Field label="Twitter / X URL" value={val(settingsMap, "twitter_url")} onChange={(v) => setField("twitter_url", v)} />
                <Field label="Instagram URL" value={val(settingsMap, "instagram_url")} onChange={(v) => setField("instagram_url", v)} />
                <Field label="YouTube URL" value={val(settingsMap, "youtube_url")} onChange={(v) => setField("youtube_url", v)} />
                <Field label="Telegram URL" value={val(settingsMap, "telegram_url")} onChange={(v) => setField("telegram_url", v)} />
                <Field label="Footer tagline" value={val(settingsMap, "footer_tagline")} onChange={(v) => setField("footer_tagline", v)} />
              </section>
              <SaveBar saving={saving} onSave={() => saveSettings(contactKeys)} />
            </div>
          )}
        </>
      )}

      {editingProgram && (
        <Modal title={editingProgram.id ? "Edit program" : "Add program"} onClose={() => setEditingProgram(null)}>
          <Field label="Title" value={editingProgram.title} onChange={(v) => setEditingProgram({ ...editingProgram, title: v })} />
          <Field label="Description" value={editingProgram.description || ""} onChange={(v) => setEditingProgram({ ...editingProgram, description: v })} rows={3} />
          <Field label="Grade range" value={editingProgram.grade_levels || ""} onChange={(v) => setEditingProgram({ ...editingProgram, grade_levels: v })} />
          <ImageUploadField
            label="Program icon / image"
            value={editingProgram.image_url || ""}
            onChange={(v) => setEditingProgram({ ...editingProgram, image_url: v })}
            hint="Small icon or thumbnail displayed on the landing page program card."
          />
          <Field label="Display order" value={String(editingProgram.display_order)} onChange={(v) => setEditingProgram({ ...editingProgram, display_order: Number(v) || 0 })} type="number" />
          <label className="flex items-center gap-2 text-sm" style={{ color: "var(--card-text)" }}>
            <input type="checkbox" checked={Boolean(editingProgram.is_active)} onChange={(e) => setEditingProgram({ ...editingProgram, is_active: e.target.checked })} />
            Visible on landing page
          </label>
          <ModalActions saving={saving} onCancel={() => setEditingProgram(null)} onSave={() => saveProgram(editingProgram)} />
        </Modal>
      )}

      {editingGallery && (
        <Modal title={editingGallery.id ? "Edit photo" : "Add photo"} onClose={() => setEditingGallery(null)}>
          <ImageUploadField
            label="Photo"
            value={editingGallery.image_url}
            onChange={(v) => setEditingGallery({ ...editingGallery, image_url: v })}
            hint="Upload a photo or paste a direct image URL."
          />
          <Field label="Caption" value={editingGallery.title} onChange={(v) => setEditingGallery({ ...editingGallery, title: v })} />
          <label className="block">
            <span className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: "var(--sidebar-muted)" }}>Category</span>
            <select
              className="w-full rounded-lg px-3 py-2 text-sm border"
              value={editingGallery.category}
              onChange={(e) => setEditingGallery({ ...editingGallery, category: e.target.value })}
            >
              {GALLERY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <Field label="Description" value={editingGallery.description || ""} onChange={(v) => setEditingGallery({ ...editingGallery, description: v })} rows={2} />
          <label className="flex items-center gap-2 text-sm" style={{ color: "var(--card-text)" }}>
            <input type="checkbox" checked={Boolean(editingGallery.is_active)} onChange={(e) => setEditingGallery({ ...editingGallery, is_active: e.target.checked })} />
            Visible on landing page
          </label>
          <ModalActions saving={saving} onCancel={() => setEditingGallery(null)} onSave={() => saveGalleryItem(editingGallery)} />
        </Modal>
      )}

      {editingNews && (
        <Modal title={editingNews.id ? "Edit news" : "Add news"} onClose={() => setEditingNews(null)}>
          <Field label="Title" value={editingNews.title} onChange={(v) => setEditingNews({ ...editingNews, title: v })} />
          <label className="block">
            <span className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: "var(--sidebar-muted)" }}>Category</span>
            <select
              className="w-full rounded-lg px-3 py-2 text-sm border"
              value={editingNews.category}
              onChange={(e) => setEditingNews({ ...editingNews, category: e.target.value })}
            >
              {NEWS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <Field label="Summary" value={editingNews.excerpt || ""} onChange={(v) => setEditingNews({ ...editingNews, excerpt: v })} rows={2} />
          <Field label="Content" value={editingNews.content} onChange={(v) => setEditingNews({ ...editingNews, content: v })} rows={5} />
          <ImageUploadField
            label="Cover image"
            value={editingNews.featured_image || ""}
            onChange={(v) => setEditingNews({ ...editingNews, featured_image: v })}
            hint="Displayed at the top of the news card on the landing page."
          />
          <Field label="Date" value={String(editingNews.publish_date).slice(0, 10)} onChange={(v) => setEditingNews({ ...editingNews, publish_date: v })} type="date" />
          <label className="flex items-center gap-2 text-sm" style={{ color: "var(--card-text)" }}>
            <input type="checkbox" checked={Boolean(editingNews.is_published)} onChange={(e) => setEditingNews({ ...editingNews, is_published: e.target.checked })} />
            Published
          </label>
          <ModalActions saving={saving} onCancel={() => setEditingNews(null)} onSave={() => saveNewsItem(editingNews)} />
        </Modal>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl text-sm font-medium border
          ${toast.ok ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
          {toast.ok ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}
    </div>
  );
}

function SaveBar({ saving, onSave }: { saving: boolean; onSave: () => void }) {
  return (
    <button
      onClick={onSave}
      disabled={saving}
      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
    >
      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
      Save changes
    </button>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold" style={{ color: "var(--card-text)" }}>{title}</h3>
        {children}
      </div>
    </div>
  );
}

function ModalActions({ saving, onCancel, onSave }: { saving: boolean; onCancel: () => void; onSave: () => void }) {
  return (
    <div className="flex gap-3 pt-2">
      <button onClick={onSave} disabled={saving} className="flex-1 py-2 rounded-lg bg-emerald-600 text-white font-medium disabled:opacity-50">
        {saving ? "Saving…" : "Save"}
      </button>
      <button onClick={onCancel} className="flex-1 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 font-medium">Cancel</button>
    </div>
  );
}

// ─── Hero Banner Multi-Image Manager ─────────────────────────────────────────
function HeroBannerManager({
  imagesJson,
  onChange,
}: {
  imagesJson: string;
  onChange: (json: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  let images: string[] = [];
  try {
    images = JSON.parse(imagesJson || "[]") as string[];
    if (!Array.isArray(images)) images = [];
  } catch {
    images = [];
  }

  function update(next: string[]) {
    onChange(JSON.stringify(next));
  }

  function remove(idx: number) {
    update(images.filter((_, i) => i !== idx));
  }

  function moveUp(idx: number) {
    if (idx === 0) return;
    const next = [...images];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    update(next);
  }

  function moveDown(idx: number) {
    if (idx === images.length - 1) return;
    const next = [...images];
    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
    update(next);
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/super-admin/cms/upload", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      update([...images, data.url as string]);
    } catch (err) {
      setUploadError((err as Error).message || "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const borderColor = "var(--card-border)";
  const mutedColor  = "var(--sidebar-muted)";

  return (
    <div className="flex flex-col gap-3">
      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: mutedColor }}>
        Hero banner images (slideshow)
      </span>
      <p className="text-xs" style={{ color: mutedColor }}>
        Upload multiple images to enable an auto-advancing slideshow on the hero section. Use the arrows to reorder. Recommended 1920×1080px.
      </p>

      {/* Slide list */}
      {images.length > 0 && (
        <div className="space-y-2">
          {images.map((url, idx) => (
            <div
              key={idx}
              className="flex items-center gap-3 p-2.5 rounded-xl border"
              style={{ borderColor }}
            >
              {/* Thumbnail */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Slide ${idx + 1}`} className="w-20 h-12 object-cover rounded-lg flex-shrink-0" />

              {/* Slide number */}
              <span className="text-xs font-semibold w-6 text-center" style={{ color: mutedColor }}>
                {idx + 1}
              </span>

              {/* URL (truncated) */}
              <span className="flex-1 text-xs truncate font-mono" style={{ color: mutedColor }} title={url}>
                {url.split("/").pop()}
              </span>

              {/* Reorder + delete */}
              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => moveUp(idx)}
                  disabled={idx === 0}
                  title="Move up"
                  className="p-1.5 rounded-lg hover:bg-emerald-500/10 disabled:opacity-30 transition-colors"
                  style={{ color: mutedColor }}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 12V4M4 8l4-4 4 4"/>
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => moveDown(idx)}
                  disabled={idx === images.length - 1}
                  title="Move down"
                  className="p-1.5 rounded-lg hover:bg-emerald-500/10 disabled:opacity-30 transition-colors"
                  style={{ color: mutedColor }}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 4v8M4 8l4 4 4-4"/>
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => remove(idx)}
                  title="Remove"
                  className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-400 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {images.length === 0 && (
        <div
          className="flex flex-col items-center justify-center gap-2 py-8 rounded-xl border border-dashed text-xs"
          style={{ borderColor, color: mutedColor }}
        >
          <svg className="w-8 h-8 opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <rect x="3" y="3" width="18" height="18" rx="2" strokeWidth="1.5"/>
            <circle cx="8.5" cy="8.5" r="1.5" strokeWidth="1.5"/>
            <path d="M21 15l-5-5L5 21" strokeWidth="1.5" strokeLinejoin="round"/>
          </svg>
          No slides yet. Upload at least one image to enable the hero slideshow.
        </div>
      )}

      {/* Upload button */}
      <div className="flex items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={handleFile}
          disabled={uploading}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
        >
          {uploading ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</>
          ) : (
            <><Plus className="w-4 h-4" /> Add slide</>
          )}
        </button>
        <span className="text-xs" style={{ color: mutedColor }}>JPG · PNG · WebP — max 10 MB</span>
      </div>

      {uploadError && (
        <p className="text-xs text-red-500 font-medium">{uploadError}</p>
      )}
    </div>
  );
}
