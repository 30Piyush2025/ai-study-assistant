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
} from "lucide-react";
import { api } from "@/lib/api";
import { UploadedDocument } from "@/lib/types";
import { Card, Button, Input, Badge, EmptyState, useToast } from "@/components/ui/primitives";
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
    } finally {
      setExtracting(false);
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
              <h2 className="text-base font-semibold">YouTube Video Lecture Studio</h2>
              <p className="text-xs text-muted-foreground">
                Extract timestamped transcripts to generate notes, summaries &amp; quizzes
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
              {extracting ? "Fetching Timestamped Transcript..." : "Extract Video Transcript"}
            </Button>
          </form>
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
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-semibold">{vid.title}</h3>
                        <Badge variant="danger">VIDEO</Badge>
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
