"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  Trash2,
  FileText,
  Sparkles,
  Bot,
  User as UserIcon,
  AlertCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { ChatMessage, ChatSource, UploadedDocument } from "@/lib/types";
import { MarkdownText } from "@/components/ui/MarkdownText";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  useToast,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default function ChatPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadInitial = async () => {
    try {
      const [docsRes, histRes] = await Promise.all([
        api.get<{ documents: UploadedDocument[] }>("/api/documents"),
        api.get<{ messages: ChatMessage[] }>("/api/chat/history?session_id=default"),
      ]);
      setDocs(docsRes.documents);
      setMessages(histRes.messages);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load chat", "error");
    }
  };

  useEffect(() => {
    loadInitial();
    const params = new URLSearchParams(window.location.search);
    const d = params.get("doc");
    if (d && !Number.isNaN(Number(d))) {
      setSelectedDocIds([Number(d)]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const toggleDoc = (id: number) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleClear = async () => {
    try {
      await api.del("/api/chat/history?session_id=default");
      setMessages([]);
      toast("Conversation cleared.", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to clear history", "error");
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || streaming) return;

    setQuestion("");
    setMessages((prev) => [
      ...prev,
      { role: "user", message: q, sources: [] },
      { role: "assistant", message: "", sources: [], grounded: true },
    ]);
    setStreaming(true);

    try {
      await api.streamChat(
        { question: q, document_ids: selectedDocIds, session_id: "default" },
        (tok) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = { ...last, message: last.message + tok };
            }
            return next;
          });
        },
        (meta) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant") {
              next[next.length - 1] = {
                ...last,
                sources: meta.sources as ChatSource[],
                grounded: meta.grounded,
              };
            }
            return next;
          });
        }
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to get answer", "error");
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setStreaming(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Document Scope Selector */}
      <Card className="h-fit p-4 lg:col-span-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Document Knowledge Scope</h2>
          <Badge variant="indigo">
            {selectedDocIds.length === 0 ? "All Docs" : `${selectedDocIds.length} Selected`}
          </Badge>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          Select specific materials or leave unselected to search across your entire study library.
        </p>

        {docs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
            No uploaded materials yet. Upload PDFs or YouTube lectures in My Materials.
          </div>
        ) : (
          <div className="max-h-96 space-y-2 overflow-y-auto">
            {docs.map((doc) => {
              const checked = selectedDocIds.includes(doc.id);
              return (
                <label
                  key={doc.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors",
                    checked ? "border-primary bg-primary/10" : "border-border hover:bg-accent/50"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDoc(doc.id)}
                    className="mt-0.5 rounded border-border accent-primary"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{doc.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {doc.subject} · {doc.page_count} page/seg
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        {selectedDocIds.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-3 w-full"
            onClick={() => setSelectedDocIds([])}
          >
            Search Across All Materials
          </Button>
        )}
      </Card>

      {/* Right: Streaming RAG Chat */}
      <Card className="flex h-[75vh] flex-col lg:col-span-8">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-primary" />
            <div>
              <h3 className="text-sm font-semibold">Ask Your Books (AI Tutor)</h3>
              <p className="text-[11px] text-muted-foreground">
                Ask doubts &amp; get answers strictly from your uploaded material with exact page numbers.
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={handleClear}>
            <Trash2 className="h-3.5 w-3.5" /> Clear
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <EmptyState
              icon={<Bot className="h-6 w-6" />}
              title="Ask Anything About Your Study Materials"
              description="Try asking for a definition, formula explanation, or summary from your uploaded PDFs and YouTube transcripts. Out-of-scope questions are safely refused."
            />
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={cn("flex gap-3", msg.role === "user" ? "justify-end" : "justify-start")}
              >
                {msg.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={cn(
                    "max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-sm",
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-secondary/45"
                  )}
                >
                  {msg.role === "assistant" && msg.message ? (
                    <MarkdownText content={msg.message} />
                  ) : (
                    <div className="whitespace-pre-wrap leading-relaxed">
                      {msg.message || (streaming && idx === messages.length - 1 ? "Thinking..." : "")}
                    </div>
                  )}

                  {msg.role === "assistant" && msg.grounded === false && (
                    <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                      <AlertCircle className="h-3.5 w-3.5" /> Insufficient source coverage in uploaded documents
                    </div>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="border-t border-border/60 pt-2">
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Cited Sources
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src, sIdx) => (
                          <div
                            key={sIdx}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px]"
                            title={src.content}
                          >
                            <FileText className="h-3 w-3 text-primary" />
                            <span className="max-w-[160px] truncate font-medium">
                              {src.document_title}
                            </span>
                            <span className="text-muted-foreground">
                              {src.timestamp_str
                                ? `@ ${src.timestamp_str}`
                                : src.page_number
                                ? `p.${src.page_number}`
                                : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
                    <UserIcon className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="flex gap-2 border-t border-border p-4">
          <Input
            placeholder="Ask a question about your PDFs, notes, or YouTube transcripts..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={streaming}
          />
          <Button type="submit" disabled={streaming || !question.trim()}>
            <Send className="h-4 w-4" />
            Send
          </Button>
        </form>
      </Card>
    </div>
  );
}
