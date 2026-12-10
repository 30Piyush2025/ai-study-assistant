"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Youtube,
  Eye,
  PenTool,
  MessageSquareText,
  FileText,
  Trash2,
  X,
  PlayCircle,
  KeyRound,
  ClipboardPaste,
} from "lucide-react";
import { api } from "@/lib/api";
import { UploadedDocument, UserSettingsData } from "@/lib/types";
import { Card, Button, Input, Textarea, Badge, EmptyState, useToast } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

export default function VideoLecturesPage() {
  const { toast } = useToast();
  const [videos, setVideos] = useState<UploadedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [url, setUrl] = useState("");
  const [subject, setSubject] = useState("General");
  const [customTitle, setCustomTitle] = useState("");
  const [previewDoc, setPreviewDoc] = useState<UploadedDocument | null>(null);
  const [hasGeminiKey, setHasGeminiKey] = useState<boolean | null>(null);
  const [showPasteFallback, setShowPasteFallback] = useState(false);
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [savingPaste, setSavingPaste] = useState(false);

  const loadVideos = () => {
    setLoading(true);
    api
      .get<{ documents: UploadedDocument[] }>("/api/documents")
      .then((res) => {
        setVideos(res.documents.filter((d) => d.source_type === "youtube"));
      })
      .catch((err: Error) => toast(err.message, "error"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadVideos();
    api
      .getCached<UserSettingsData>("settings", "/api/settings")
      .then((s) => setHasGeminiKey(Boolean(s.has_gemini_key)))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtracting(true);
    try {
      await api.post("/api/documents/youtube", {
        url,
        subject: subject || "General",
        title: customTitle || undefined,
      });
      toast("YouTube lecture transcript extracted & indexed!", "success");
      setUrl("");
      setCustomTitle("");
      loadVideos();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not extract video transcript", "error");
      setShowPasteFallback(true);
    } finally {
      setExtracting(false);
    }
  };

  const handlePasteTranscript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pasteText.trim().length < 20) {
      toast("Please paste at least 20 characters of lecture transcript or notes.", "error");
      return;
    }
    setSavingPaste(true);
    try {
      await api.post("/api/documents/text", {
        title: pasteTitle.trim() || customTitle.trim() || "YouTube Lecture Transcript",
        subject: subject || "General",
        text: pasteText.trim(),
      });
      toast("Lecture transcript saved! Added to your list and ready for Notes & Quizzes.", "success");
      setPasteTitle("");
      setPasteText("");
      setShowPasteFallback(false);
      loadVideos();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save pasted transcript", "error");
    } finally {
      setSavingPaste(false);
    }
  };

  const handleViewTranscript = async (id: number) => {
    try {
      const doc = await api.get<UploadedDocument>(`/api/documents/${id}`);
      setPreviewDoc(doc);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load transcript", "error");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.del(`/api/documents/${id}`);
      toast("Video lecture removed.", "info");
      loadVideos();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Video URL Extractor */}
        <Card className="h-fit p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Youtube className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">YouTube Notes</h2>
              <p className="text-xs text-muted-foreground">
                Paste any YouTube lecture to get instant transcripts, notes &amp; practice tests
              </p>
            </div>
          </div>

          <form onSubmit={handleExtract} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium">YouTube Lecture URL</label>
              <Input
                placeholder="https://www.youtube.com/watch?v=..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Subject Tag</label>
              <Input
                placeholder="e.g., Machine Learning, Organic Chemistry"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Custom Lecture Title (Optional)</label>
              <Input
                placeholder="Auto-detected if left blank"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={extracting}>
              <Youtube className="h-4 w-4" />
              {extracting ? "Extracting Timestamped Transcript..." : "Extract Video Transcript"}
            </Button>
          </form>

          {hasGeminiKey === false && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <div className="flex items-start gap-2">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Add a free Gemini key for reliable extraction</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    When YouTube blocks server captions, a Gemini key (AIza... or AQ....) extracts the video directly.{" "}
                    <Link href="/settings" className="font-semibold underline">
                      Configure in Settings
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 border-t border-border/70 pt-3">
            <button
              type="button"
              onClick={() => setShowPasteFallback((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <span className="flex items-center gap-1.5">
                <ClipboardPaste className="h-3.5 w-3.5" />
                {showPasteFallback ? "Hide Manual Transcript Paste" : "Video restricted? Paste transcript manually"}
              </span>
              <span>{showPasteFallback ? "−" : "+"}</span>
            </button>

            {showPasteFallback && (
              <form onSubmit={handlePasteTranscript} className="mt-3 space-y-2.5">
                <Input
                  placeholder="Lecture Title (e.g., Neural Networks Ch 1)"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                />
                <Textarea
                  rows={4}
                  placeholder="Paste YouTube transcript or lecture notes here (min 20 characters)..."
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  required
                />
                <Button type="submit" variant="outline" size="sm" className="w-full" disabled={savingPaste}>
                  {savingPaste ? "Saving..." : "Save Transcript to Study Material"}
                </Button>
              </form>
            )}
          </div>
        </Card>

        {/* Right: Processed Video Lectures */}
        <div className="space-y-4 lg:col-span-7">
          {loading ? (
            <Card className="h-64 animate-pulse p-6" />
          ) : videos.length === 0 ? (
            <EmptyState
              icon={<PlayCircle className="h-6 w-6" />}
              title="No Video Lectures Extracted Yet"
              description="Paste a YouTube lecture link on the left to extract its timestamped transcript and convert it into handwritten notes, summaries, or Q&A."
            />
          ) : (
            <div className="space-y-3">
              {videos.map((vid) => (
                <Card key={vid.id} className="p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-semibold">{vid.title}</h3>
                        <Badge variant="danger">VIDEO</Badge>
                        {typeof vid.metadata?.extraction_method === "string" && (
                          <Badge variant="indigo">
                            {vid.metadata.extraction_method === "gemini_video"
                              ? "Gemini AI"
                              : vid.metadata.extraction_method === "groq_metadata"
                              ? "Groq Outline"
                              : "Captions"}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {vid.subject} · {vid.page_count} segments · {vid.word_count} words · {formatDate(vid.created_at)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => handleViewTranscript(vid.id)}>
                        <Eye className="h-3.5 w-3.5" /> Transcript
                      </Button>
                      <Link href={`/notes?doc=${vid.id}`}>
                        <Button variant="outline" size="sm">
                          <PenTool className="h-3.5 w-3.5" /> Notes
                        </Button>
                      </Link>
                      <Link href={`/summarizer?doc=${vid.id}`}>
                        <Button variant="outline" size="sm">
                          <FileText className="h-3.5 w-3.5" /> Summarize
                        </Button>
                      </Link>
                      <Link href={`/chat?doc=${vid.id}`}>
                        <Button variant="outline" size="sm">
                          <MessageSquareText className="h-3.5 w-3.5" /> Ask AI
                        </Button>
                      </Link>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(vid.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/35 p-4 backdrop-blur-sm">
          <Card className="flex max-h-[85vh] w-full max-w-3xl flex-col p-5">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-semibold">{previewDoc.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {previewDoc.subject} · {previewDoc.page_count} timestamped segment(s) · {previewDoc.word_count} words
                </p>
              </div>
              <button onClick={() => setPreviewDoc(null)} className="rounded-lg p-1.5 hover:bg-accent">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto whitespace-pre-wrap rounded-xl bg-secondary/40 p-4 text-xs leading-relaxed">
              {previewDoc.extracted_text || "No transcript text available."}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
