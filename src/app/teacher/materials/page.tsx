"use client";
import { useEffect, useState } from "react";
import { FolderOpen, Plus, Trash2, Upload, X, Loader2, FileText } from "lucide-react";

interface Material {
  id: number;
  title: string;
  description: string | null;
  file_path: string;
  file_size: number | null;
  file_type: string | null;
  class_id: number;
  class_name: string;
  section: string;
  uploaded_at: string;
}

interface ClassOption {
  id: number;
  name: string;
  section: string;
}

// File helpers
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
  if (!bytes) return "Unknown size";
  const mb = bytes / 1024 / 1024;
  if (mb < 1) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${mb.toFixed(2)} MB`;
}

export default function TeacherMaterialsPage() {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    title: "",
    description: "",
    class_id: "",
    file: null as File | null,
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/teacher/materials").then(r => r.json()),
      fetch("/api/teacher/classes").then(r => r.json()),
    ])
      .then(([mats, cls]) => {
        console.log("[Materials] Materials response:", mats);
        console.log("[Materials] Classes response:", cls);
        setMaterials(Array.isArray(mats) ? mats : []);
        setClasses(Array.isArray(cls) ? cls : []);
        setLoading(false);
      })
      .catch((error) => {
        console.error("[Materials] Error fetching data:", error);
        setLoading(false);
      });
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!form.file || !form.title || !form.class_id) return;

    // Validate file size (100MB max)
    const MAX_SIZE = 100 * 1024 * 1024;
    if (form.file.size > MAX_SIZE) {
      alert("File size exceeds 100MB limit. Please choose a smaller file.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", form.file);
      formData.append("title", form.title);
      formData.append("description", form.description);
      formData.append("class_id", form.class_id);

      console.log("[Upload] Sending:", { 
        title: form.title, 
        class_id: form.class_id, 
        fileSize: form.file.size,
        fileName: form.file.name 
      });

      const res = await fetch("/api/teacher/materials", {
        method: "POST",
        body: formData,
      });

      console.log("[Upload] Response status:", res.status);

      if (!res.ok) {
        const error = await res.json();
        console.error("[Upload] Error response:", error);
        throw new Error(error.error || "Upload failed");
      }

      const result = await res.json();
      console.log("[Upload] Success:", result);

      // Refresh materials
      const mats = await fetch("/api/teacher/materials").then(r => r.json());
      setMaterials(Array.isArray(mats) ? mats : []);
      
      // Reset form
      setForm({ title: "", description: "", class_id: "", file: null });
      setShowForm(false);
      alert("Material uploaded successfully!");
    } catch (err: any) {
      console.error("[Upload] Caught error:", err);
      alert(err.message || "Failed to upload material");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this material?")) return;
    try {
      await fetch(`/api/teacher/materials?id=${id}`, { method: "DELETE" });
      setMaterials(prev => prev.filter(m => m.id !== id));
    } catch {
      alert("Failed to delete material");
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: "var(--card-text)" }}>
            <FolderOpen className="w-6 h-6 text-emerald-500" />
            Study Materials
          </h1>
          <p className="text-sm mt-0.5" style={{ color: "var(--card-muted)" }}>
            Upload and manage study materials for your classes
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-medium text-sm"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? "Cancel" : "Upload Material"}
        </button>
      </div>

      {/* Upload Form */}
      {showForm && (
        <div className="dk-card p-6">
          <h2 className="text-lg font-semibold mb-4" style={{ color: "var(--card-text)" }}>
            Upload New Material
          </h2>
          <form onSubmit={handleUpload} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--card-text)" }}>
                Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="input-field w-full"
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Chapter 5: Quadratic Equations"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--card-text)" }}>
                Description
              </label>
              <textarea
                className="input-field w-full"
                rows={3}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Brief description of the material content..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--card-text)" }}>
                Target Class <span className="text-red-500">*</span>
              </label>
              <select
                className="input-field w-full"
                value={form.class_id}
                onChange={e => setForm({ ...form, class_id: e.target.value })}
                required
              >
                <option value="">-- Select Class --</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} - Section {c.section}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: "var(--card-text)" }}>
                File <span className="text-red-500">*</span>
              </label>
              <input
                type="file"
                className="input-field w-full"
                onChange={e => setForm({ ...form, file: e.target.files?.[0] || null })}
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.webp,.svg,.txt,.csv,.zip,.rar"
                required
              />
              <p className="text-xs mt-1" style={{ color: "var(--card-muted)" }}>
                Supported: PDF, Word, Excel, PowerPoint, Images, Text, Archives (Max: 100MB)
              </p>
              {form.file && (
                <p className="text-xs mt-1 font-medium text-emerald-600">
                  Selected: {form.file.name} ({(form.file.size / 1024 / 1024).toFixed(2)} MB)
                </p>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg border font-medium text-sm"
                style={{ borderColor: "var(--card-border)", color: "var(--card-text)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-medium text-sm disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? "Uploading..." : "Upload"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Materials List */}
      <div className="dk-card">
        <div className="p-6 border-b" style={{ borderColor: "var(--card-border)" }}>
          <h2 className="text-lg font-semibold" style={{ color: "var(--card-text)" }}>
            Your Materials ({materials.length})
          </h2>
        </div>

        {materials.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" style={{ color: "var(--card-muted)" }} />
            <p style={{ color: "var(--card-muted)" }}>No materials uploaded yet</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--card-border)" }}>
            {materials.map(mat => (
              <div key={mat.id} className="p-6 hover:bg-[var(--hover-bg)] transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <span className="text-2xl shrink-0 mt-0.5">{fileIcon(mat.file_path)}</span>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-base mb-1" style={{ color: "var(--card-text)" }}>
                        {mat.title}
                      </h3>
                      {mat.description && (
                        <p className="text-sm mb-2" style={{ color: "var(--card-muted)" }}>
                          {mat.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: "var(--card-muted)" }}>
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium">
                          {mat.class_name} - {mat.section}
                        </span>
                        <span>•</span>
                        <span>{formatFileSize(mat.file_size)}</span>
                        <span>•</span>
                        <span>{new Date(mat.uploaded_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <a
                      href={mat.file_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg hover:bg-emerald-500/10 text-emerald-600"
                      title="Download"
                    >
                      <FileText className="w-4 h-4" />
                    </a>
                    <button
                      onClick={() => handleDelete(mat.id)}
                      className="p-2 rounded-lg hover:bg-red-500/10 text-red-500"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
