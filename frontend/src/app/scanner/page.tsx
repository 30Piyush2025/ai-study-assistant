"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ScanText,
  FileUp,
  Eye,
  PenTool,
  MessageSquareText,
  Trash2,
  X,
  FileCheck2,
  Search,
} from "lucide-react";
import { api } from "@/lib/api";
import { UploadedDocument } from "@/lib/types";
import { Card, Button, Input, Select, Badge, EmptyState, useToast } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

export default function ScannerPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [subject, setSubject] = useState("General");
  const [files, setFiles] = useState<File[]>([]);
  const [previewDoc, setPreviewDoc] = useState<UploadedDocument | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [ocrOnly, setOcrOnly] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const loadDocs = () => {
    setLoading(true);
    api
      .get<{ documents: UploadedDocument[] }>("/api/documents")
      .then((res) => {
        const scannedOrPdf = res.documents.filter((d) => d.source_type !== "youtube");
        setDocs(scannedOrPdf);
      })
      .catch((err: Error) => toast(err.message, "error"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDocs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScanUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      toast("Select one or more PDF or text files to scan.", "error");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      fd.append("subject", subject || "General");
      const res = await api.post<{ count: number; uploaded: UploadedDocument[] }>("/api/documents/upload", fd);
      const ocrCount = res.uploaded.filter((u) => u.ocr_used).length;
      toast(
        `Scanned & indexed ${res.count} file(s)${ocrCount > 0 ? ` (${ocrCount} via Tesseract OCR)` : ""}.`,
        "success"
      );
      setFiles([]);
      loadDocs();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Scan failed", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleViewDoc = async (id: number) => {
    try {
      const doc = await api.get<UploadedDocument>(`/api/documents/${id}`);
      setPreviewDoc(doc);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not load document text", "error");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.del(`/api/documents/${id}`);
      toast("Scanned document deleted.", "info");
      loadDocs();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Scanner Uploader */}
        <Card className="h-fit p-5 lg:col-span-5">
          <div className="mb-3 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ScanText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">PDF &amp; OCR Document Scanner</h2>
              <p className="text-xs text-muted-foreground">
                Extracts text from normal PDFs and image-only scanned pages automatically
              </p>
            </div>
          </div>

          <form onSubmit={handleScanUpload} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Subject Tag</label>
              <Input
                placeholder="e.g., Physics, Operating Systems"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border p-8 text-center transition-colors hover:bg-accent/50">
              <FileUp className="mb-2 h-8 w-8 text-primary" />
              <span className="text-sm font-medium">
                {files.length > 0 ? `${files.length} file(s) ready to scan` : "Drop or click to scan PDFs / Books"}
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                Supports multi-page PDFs, scanned notes (OCR), .txt &amp; .md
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
              <div className="space-y-1 rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
                {files.map((f, i) => (
                  <div key={i} className="truncate">
                    • {f.name} ({(f.size / 1024).toFixed(1)} KB)
                  </div>
                ))}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={uploading}>
              <ScanText className="h-4 w-4" />
              {uploading ? "Scanning & Running OCR..." : "Scan & Index Documents"}
            </Button>
          </form>
        </Card>

        {/* Right: Scanned Documents List */}
        <div className="space-y-4 lg:col-span-7">
          {docs.length > 0 && (
            <Card className="flex flex-wrap items-center gap-2.5 p-3">
              <div className="relative min-w-[160px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search scanned PDFs..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                />
              </div>
              <Select
                className="w-40"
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
              <Button
                type="button"
                size="sm"
                variant={ocrOnly ? "primary" : "outline"}
                onClick={() => {
                  setOcrOnly((v) => !v);
                  setPage(1);
                }}
              >
                OCR Only
              </Button>
            </Card>
          )}
          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = docs.filter((d) => {
              if (ocrOnly && !d.ocr_used) return false;
              if (subjectFilter !== "all" && d.subject !== subjectFilter) return false;
              return !q || d.title.toLowerCase().includes(q) || d.subject.toLowerCase().includes(q);
            });
            const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
            const safePage = Math.min(page, totalPages);
            const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

            if (loading) return <Card className="h-64 animate-pulse p-6" />;
            if (docs.length === 0) {
              return (
                <EmptyState
                  icon={<FileCheck2 className="h-6 w-6" />}
                  title="No Scanned Documents Yet"
                  description="Upload a textbook chapter or scanned handwritten PDF on the left to extract searchable text and turn it into notes or quizzes."
                />
              );
            }
            if (filtered.length === 0) {
              return (
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title="No Matching Scans"
                  description="Try adjusting your search or OCR filter."
                />
              );
            }
            return (
              <div className="space-y-3">
                {paged.map((doc) => (
                  <Card key={doc.id} className="p-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold">{doc.title}</h3>
                          {doc.ocr_used && <Badge variant="warning">OCR Applied</Badge>}
                          <Badge variant="indigo">{doc.source_type.toUpperCase()}</Badge>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {doc.subject} · {doc.page_count} page(s) · {doc.word_count} words · {formatDate(doc.created_at)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => handleViewDoc(doc.id)}>
                          <Eye className="h-3.5 w-3.5" /> Read Text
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
                      Page {safePage} of {totalPages} ({filtered.length} documents)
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

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/35 p-4 backdrop-blur-sm">
          <Card className="flex max-h-[85vh] w-full max-w-3xl flex-col p-5">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold">{previewDoc.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {previewDoc.subject} · {previewDoc.page_count} page(s) · {previewDoc.word_count} words
                  {previewDoc.ocr_used ? " · OCR extracted" : ""}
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
