"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileUp,
  Youtube,
  FileText,
  Trash2,
  Edit3,
  Eye,
  PenTool,
  MessageSquareText,
  Check,
  X,
  ScanText,
  Search,
} from "lucide-react";
import { api } from "@/lib/api";
import { UploadedDocument } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Textarea,
  useToast,
} from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

export default function MaterialsPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"pdf" | "text" | "youtube">("pdf");

  // Upload states
  const [subject, setSubject] = useState("General");
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  // Text paste states
  const [textTitle, setTextTitle] = useState("");
  const [textBody, setTextBody] = useState("");

  // YouTube states
  const [ytUrl, setYtUrl] = useState("");
  const [ytTitle, setYtTitle] = useState("");

  // Preview & Rename
  const [previewDoc, setPreviewDoc] = useState<UploadedDocument | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameVal, setRenameVal] = useState("");

  // Library Search, Filter & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const loadDocs = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ documents: UploadedDocument[] }>("/api/documents");
      setDocs(res.documents);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load materials", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePdfUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      toast("Select one or more PDF/TXT files first.", "error");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("subject", subject || "General");
      files.forEach((f) => fd.append("files", f));
      const res = await api.post<{ count: number }>("/api/documents/upload", fd);
      toast(`Processed and indexed ${res.count} file(s)!`, "success");
      setFiles([]);
      await loadDocs();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleTextAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    try {
      await api.post("/api/documents/text", {
        title: textTitle,
        subject: subject || "General",
        text: textBody,
      });
      toast("Study text indexed into vector store!", "success");
      setTextTitle("");
      setTextBody("");
      await loadDocs();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save text", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleYouTubeAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    try {
      await api.post("/api/documents/youtube", {
        url: ytUrl,
        subject: subject || "General",
        title: ytTitle || undefined,
      });
      toast("YouTube transcript extracted & indexed!", "success");
      setYtUrl("");
      setYtTitle("");
      await loadDocs();
    } catch (err) {
      toast(err instanceof Error ? err.message : "YouTube transcript failed", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleViewDoc = async (id: number) => {
    try {
      const detail = await api.get<UploadedDocument>(`/api/documents/${id}`);
      setPreviewDoc(detail);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load document", "error");
    }
  };

  const handleRename = async (id: number) => {
    if (!renameVal.trim()) return;
    try {
      await api.patch(`/api/documents/${id}`, { title: renameVal.trim() });
      setRenamingId(null);
      toast("Material renamed.", "success");
      await loadDocs();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Rename failed", "error");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.del(`/api/documents/${id}`);
      toast("Material deleted.", "info");
      if (previewDoc?.id === id) setPreviewDoc(null);
      await loadDocs();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Ingestion Card */}
        <Card className="p-5 lg:col-span-5">
          <h2 className="text-lg font-semibold">Add Study Material</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Supports single/multiple PDFs, scanned PDFs (automatic Tesseract OCR), pasted notes, and YouTube lectures.
          </p>

          <div className="my-4 grid grid-cols-3 gap-1.5 rounded-xl bg-secondary p-1">
            <button
              type="button"
              onClick={() => setTab("pdf")}
              className={`rounded-lg py-1.5 text-xs font-medium ${tab === "pdf" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >
              PDF / Books
            </button>
            <button
              type="button"
              onClick={() => setTab("text")}
              className={`rounded-lg py-1.5 text-xs font-medium ${tab === "text" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >
              Paste Text
            </button>
            <button
              type="button"
              onClick={() => setTab("youtube")}
              className={`rounded-lg py-1.5 text-xs font-medium ${tab === "youtube" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
            >
              YouTube URL
            </button>
          </div>

          <div className="mb-3">
            <label className="mb-1 block text-xs font-medium">Subject Tag</label>
            <Input
              placeholder="e.g., Operating Systems, Organic Chemistry"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          {tab === "pdf" && (
            <form onSubmit={handlePdfUpload} className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center transition-colors hover:bg-accent/40">
                <FileUp className="mb-2 h-8 w-8 text-primary" />
                <span className="text-sm font-medium">
                  {files.length > 0
                    ? `${files.length} file(s) selected`
                    : "Drop or click to upload PDFs / Books"}
                </span>
                <span className="mt-1 text-xs text-muted-foreground">
                  Multiple PDFs supported · Scanned pages trigger OCR automatically
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.txt,.md"
                  className="hidden"
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                />
              </label>
              {files.length > 0 && (
                <div className="space-y-1 text-xs text-muted-foreground">
                  {files.map((f, i) => (
                    <div key={i} className="truncate">
                      • {f.name} ({(f.size / 1024).toFixed(1)} KB)
                    </div>
                  ))}
                </div>
              )}
              <Button type="submit" className="w-full" disabled={uploading}>
                <FileUp className="h-4 w-4" />
                {uploading ? "Extracting, Running OCR & Indexing..." : "Upload & Index Materials"}
              </Button>
            </form>
          )}

          {tab === "text" && (
            <form onSubmit={handleTextAdd} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Material Title</label>
                <Input
                  placeholder="e.g., Backpropagation Lecture Notes"
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Study Content</label>
                <Textarea
                  rows={7}
                  placeholder="Paste textbook chapters, formulas, or lecture notes..."
                  value={textBody}
                  onChange={(e) => setTextBody(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={uploading}>
                <FileText className="h-4 w-4" />
                {uploading ? "Indexing..." : "Save & Index Text"}
              </Button>
            </form>
          )}

          {tab === "youtube" && (
            <form onSubmit={handleYouTubeAdd} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">YouTube Video URL</label>
                <Input
                  placeholder="https://www.youtube.com/watch?v=..."
                  value={ytUrl}
                  onChange={(e) => setYtUrl(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Custom Title (Optional)</label>
                <Input
                  placeholder="Auto-detected from YouTube if blank"
                  value={ytTitle}
                  onChange={(e) => setYtTitle(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={uploading}>
                <Youtube className="h-4 w-4" />
                {uploading ? "Fetching Transcript..." : "Extract Transcript & Index"}
              </Button>
            </form>
          )}
        </Card>

        {/* Right: Materials Library */}
        <div className="space-y-4 lg:col-span-7">
          {docs.length > 0 && (
            <Card className="flex flex-wrap items-center gap-2.5 p-3">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search materials by title or subject..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                />
              </div>
              <Select
                className="w-44"
                value={subjectFilter}
                onChange={(e) => {
                  setSubjectFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Subjects</option>
                {Array.from(new Set(docs.map((d) => d.subject).filter(Boolean))).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </Select>
            </Card>
          )}
          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = docs.filter((d) => {
              const matchesSubj = subjectFilter === "all" || d.subject === subjectFilter;
              const matchesQuery =
                !q ||
                d.title.toLowerCase().includes(q) ||
                d.subject.toLowerCase().includes(q) ||
                (d.filename || "").toLowerCase().includes(q);
              return matchesSubj && matchesQuery;
            });
            const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
            const safePage = Math.min(page, totalPages);
            const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

            if (loading) return <Card className="h-64 animate-pulse p-6" />;
            if (docs.length === 0) {
              return (
                <EmptyState
                  icon={<FileText className="h-6 w-6" />}
                  title="Your Study Library is Empty"
                  description="Upload PDFs, scanned lecture notes, pasted text, or YouTube transcripts to power Notes, RAG Chat, Quizzes, and Flashcards."
                />
              );
            }
            if (filtered.length === 0) {
              return (
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title="No Matching Materials"
                  description="Try clearing your search query or selecting All Subjects."
                />
              );
            }
            return (
              <div className="space-y-3">
                {paged.map((doc) => (
                  <Card key={doc.id} className="p-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        {renamingId === doc.id ? (
                          <div className="flex items-center gap-2">
                            <Input
                              value={renameVal}
                              onChange={(e) => setRenameVal(e.target.value)}
                              className="h-8 text-sm"
                            />
                            <Button size="sm" onClick={() => handleRename(doc.id)}>
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setRenamingId(null)}>
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-sm font-semibold">{doc.title}</h3>
                            {doc.ocr_used && (
                              <Badge variant="warning">
                                <ScanText className="h-3 w-3" /> OCR
                              </Badge>
                            )}
                            <Badge variant="indigo">{doc.source_type.toUpperCase()}</Badge>
                          </div>
                        )}
                        <div className="mt-1 text-xs text-muted-foreground">
                          {doc.subject} · {doc.page_count} page/seg · {doc.word_count} words · {doc.chunk_count || 0} chunks · {formatDate(doc.created_at)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => handleViewDoc(doc.id)}>
                          <Eye className="h-3.5 w-3.5" /> View
                        </Button>
                        <Link href={`/notes?doc=${doc.id}`}>
                          <Button variant="outline" size="sm">
                            <PenTool className="h-3.5 w-3.5" /> Notes
                          </Button>
                        </Link>
                        <Link href={`/chat?doc=${doc.id}`}>
                          <Button variant="outline" size="sm">
                            <MessageSquareText className="h-3.5 w-3.5" /> Ask AI
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setRenamingId(doc.id);
                            setRenameVal(doc.title);
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(doc.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                    <span>
                      Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
                    </span>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>
                        Prev
                      </Button>
                      <Button size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Document Content Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/35 p-4 backdrop-blur-sm">
          <Card className="flex max-h-[85vh] w-full max-w-3xl flex-col p-5">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold">{previewDoc.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {previewDoc.subject} · {previewDoc.page_count} page(s) · {previewDoc.word_count} words
                  {previewDoc.ocr_used ? " · Tesseract OCR applied" : ""}
                </p>
              </div>
              <button onClick={() => setPreviewDoc(null)} className="rounded-lg p-1.5 hover:bg-accent">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto whitespace-pre-wrap rounded-xl bg-secondary/40 p-4 text-xs leading-relaxed">
              {previewDoc.extracted_text || "No extracted text available."}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
