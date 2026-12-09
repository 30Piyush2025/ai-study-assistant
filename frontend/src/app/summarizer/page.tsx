"use client";

import React, { useEffect, useState } from "react";
import { FileText, Download, Copy, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { UploadedDocument } from "@/lib/types";
import { MarkdownText } from "@/components/ui/MarkdownText";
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

const SUMMARY_MODES = [
  { value: "short", label: "Short Summary" },
  { value: "detailed", label: "Detailed Summary" },
  { value: "chapter_wise", label: "Chapter-wise Summary" },
  { value: "unit_wise", label: "Unit-wise Summary" },
  { value: "definitions", label: "Important Definitions" },
  { value: "key_concepts", label: "Key Concepts" },
  { value: "formula_sheet", label: "Formula Sheet" },
  { value: "revision_sheet", label: "Last-Minute Revision Sheet" },
];

export default function SummarizerPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [docId, setDocId] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState("short");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ title: string; mode: string; summary: string; provider: string } | null>(
    null
  );

  useEffect(() => {
    api
      .get<{ documents: UploadedDocument[] }>("/api/documents")
      .then((res) => setDocs(res.documents))
      .catch(() => {});
    const params = new URLSearchParams(window.location.search);
    const d = params.get("doc");
    if (d && !Number.isNaN(Number(d))) setDocId(d);
  }, []);

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post<{ title: string; mode: string; summary: string; provider: string }>(
        "/api/summarizer/generate",
        {
          document_id: docId ? Number(docId) : null,
          source_text: docId ? undefined : sourceText,
          title: title || undefined,
          mode,
        }
      );
      setResult(res);
      toast("Summary generated!", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to summarize", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!result) return;
    try {
      await api.downloadBlob(
        "/api/summarizer/export-pdf",
        `${result.title.replace(/[^a-z0-9]/gi, "_").slice(0, 35)}_summary.pdf`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: result.title,
            mode: result.mode,
            summary_text: result.summary,
          }),
        }
      );
      toast("Exporting summary PDF...", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="h-fit p-5 lg:col-span-4">
        <h2 className="text-base font-semibold">Quick Revision &amp; Formulas</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Get 1-page summaries, key definitions, and formula sheets in 1 click.
        </p>

        <form onSubmit={handleSummarize} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium">Source Document</label>
            <Select value={docId} onChange={(e) => setDocId(e.target.value)}>
              <option value="">— Paste custom text below —</option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </Select>
          </div>

          {!docId && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium">Title (Optional)</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Topic Title" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Study Text</label>
                <Textarea
                  rows={6}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder="Paste material to summarize..."
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">Summary Format</label>
            <Select value={mode} onChange={(e) => setMode(e.target.value)}>
              {SUMMARY_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            <Sparkles className="h-4 w-4" />
            {loading ? "Summarizing..." : "Generate Summary"}
          </Button>
        </form>
      </Card>

      <div className="lg:col-span-8">
        {!result ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Ready to Summarize"
            description="Choose a summary format like Formula Sheet, Important Definitions, or Last-Minute Revision Sheet and export directly to PDF."
          />
        ) : (
          <Card className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <h3 className="text-lg font-semibold">{result.title}</h3>
                <div className="mt-1 flex items-center gap-2">
                  <Badge variant="indigo">{result.mode.replace("_", " ")}</Badge>
                  <Badge>{result.provider}</Badge>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(result.summary);
                    toast("Copied summary to clipboard!", "success");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </Button>
                <Button size="sm" onClick={handleExportPdf}>
                  <Download className="h-3.5 w-3.5" /> Export PDF
                </Button>
              </div>
            </div>
            <MarkdownText content={result.summary} />
          </Card>
        )}
      </div>
    </div>
  );
}
