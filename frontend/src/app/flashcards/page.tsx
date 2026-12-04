"use client";

import React, { useEffect, useState } from "react";
import {
  Layers,
  Shuffle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { Flashcard, UploadedDocument } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  ProgressBar,
  Select,
  Textarea,
  useToast,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default function FlashcardsPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Generator
  const [docId, setDocId] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [subject, setSubject] = useState("General");
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState("8");
  const [generating, setGenerating] = useState(false);

  const loadCards = async () => {
    try {
      const [dRes, fRes] = await Promise.all([
        api.get<{ documents: UploadedDocument[] }>("/api/documents"),
        api.get<{ flashcards: Flashcard[] }>("/api/flashcards"),
      ]);
      setDocs(dRes.documents);
      setCards(fRes.flashcards);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load flashcards", "error");
    }
  };

  useEffect(() => {
    loadCards();
    const params = new URLSearchParams(window.location.search);
    const d = params.get("doc");
    if (d && !Number.isNaN(Number(d))) setDocId(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await api.post("/api/flashcards/generate", {
        document_id: docId ? Number(docId) : null,
        source_text: docId ? undefined : sourceText,
        subject,
        topic,
        count: Number(count),
      });
      toast("Flashcards generated!", "success");
      setIndex(0);
      setFlipped(false);
      await loadCards();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Generation failed", "error");
    } finally {
      setGenerating(false);
    }
  };

  const visibleCards =
    filterStatus === "all"
      ? cards
      : filterStatus === "due"
      ? cards.filter((c) => c.is_due !== false && c.status !== "known")
      : cards.filter((c) => c.status === filterStatus);

  const current = visibleCards[index] || visibleCards[0] || null;

  const reviewCard = async (opts: { status?: "known" | "need_revision"; quality?: number; label: string }) => {
    if (!current) return;
    try {
      await api.patch(`/api/flashcards/${current.id}`, {
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.quality !== undefined ? { quality: opts.quality } : {}),
      });
      toast(opts.label, "success");
      await loadCards();
      setFlipped(false);
      if (index < visibleCards.length - 1) setIndex((i) => i + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Update failed", "error");
    }
  };

  const shuffleDeck = () => {
    setCards((prev) => [...prev].sort(() => Math.random() - 0.5));
    setIndex(0);
    setFlipped(false);
    toast("Deck shuffled!", "info");
  };

  const deleteCard = async (id: number) => {
    try {
      await api.del(`/api/flashcards/${id}`);
      await loadCards();
      setIndex(0);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const knownCount = cards.filter((c) => c.status === "known").length;
  const revCount = cards.filter((c) => c.status === "need_revision").length;
  const dueCount = cards.filter((c) => c.is_due !== false && c.status !== "known").length;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="h-fit p-5 lg:col-span-4">
        <h2 className="text-base font-semibold">Generate Flashcards</h2>
        <form onSubmit={handleGenerate} className="mt-3 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Source Material</label>
            <Select value={docId} onChange={(e) => setDocId(e.target.value)}>
              <option value="">— Paste text below —</option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </Select>
          </div>
          {!docId && (
            <Textarea
              rows={4}
              placeholder="Paste definitions, concepts, or formulas..."
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
            />
          )}
          <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <Input placeholder="Topic (e.g., Process Scheduling)" value={topic} onChange={(e) => setTopic(e.target.value)} />
          <div>
            <label className="mb-1 block text-xs">Number of Cards</label>
            <Input type="number" min="1" max="30" value={count} onChange={(e) => setCount(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={generating}>
            <Sparkles className="h-4 w-4" />
            {generating ? "Creating Deck..." : "Generate Flashcards"}
          </Button>
        </form>

        <div className="mt-5 space-y-2 border-t border-border pt-4 text-xs">
          <div className="flex justify-between">
            <span>Deck Mastery</span>
            <span>
              {knownCount} / {cards.length} Known
            </span>
          </div>
          <ProgressBar value={cards.length ? (knownCount / cards.length) * 100 : 0} />
          <div className="flex justify-between text-muted-foreground">
            <span>Need Revision: {revCount}</span>
            <span>New: {cards.length - knownCount - revCount}</span>
          </div>
        </div>
      </Card>

      <div className="space-y-4 lg:col-span-8">
        <Card className="flex flex-wrap items-center justify-between gap-2 p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${cards.length})`],
                ["due", `Due (${dueCount})`],
                ["new", "New"],
                ["known", `Known (${knownCount})`],
                ["need_revision", `Revision (${revCount})`],
              ] as const
            ).map(([k, lbl]) => (
              <Button
                key={k}
                size="sm"
                variant={filterStatus === k ? "primary" : "outline"}
                onClick={() => {
                  setFilterStatus(k);
                  setIndex(0);
                  setFlipped(false);
                }}
              >
                {lbl}
              </Button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={shuffleDeck} disabled={cards.length < 2}>
            <Shuffle className="h-3.5 w-3.5" /> Shuffle
          </Button>
        </Card>

        {!current ? (
          <EmptyState
            icon={<Layers className="h-6 w-6" />}
            title="No Flashcards in This View"
            description="Generate active-recall flashcards from any study document or switch filter above."
          />
        ) : (
          <div className="space-y-4">
            {/* 3D Flip Card */}
            <div
              onClick={() => setFlipped(!flipped)}
              className="perspective-1000 h-80 w-full cursor-pointer"
            >
              <div
                className={cn(
                  "preserve-3d relative h-full w-full transition-transform duration-500",
                  flipped && "rotate-y-180"
                )}
              >
                {/* Front */}
                <Card className="backface-hidden absolute inset-0 flex flex-col justify-between p-8">
                  <div className="flex items-center justify-between">
                    <Badge variant="indigo">{current.topic}</Badge>
                    <div className="flex items-center gap-2">
                      <Badge variant={current.status === "known" ? "success" : current.status === "need_revision" ? "warning" : "default"}>
                        {current.status.replace("_", " ")}
                      </Badge>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteCard(current.id);
                        }}
                        className="text-muted-foreground hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">
                      Question / Term
                    </div>
                    <p className="text-xl font-semibold leading-relaxed">{current.front}</p>
                  </div>
                  <div className="text-center text-xs text-muted-foreground">
                    Click card to flip for answer ({index + 1} / {visibleCards.length})
                  </div>
                </Card>

                {/* Back */}
                <Card className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between border-primary/35 bg-primary/5 p-8">
                  <div className="flex items-center justify-between">
                    <Badge variant="success">Answer / Explanation</Badge>
                    <span className="text-xs text-muted-foreground">
                      Reviewed {current.review_count}x · Interval {current.interval_days || 0}d · EF {(current.ease_factor || 2.5).toFixed(2)}
                    </span>
                  </div>
                  <div className="text-center">
                    <p className="text-base leading-relaxed">{current.back}</p>
                  </div>
                  <div className="text-center text-xs text-muted-foreground">Click to flip back</div>
                </Card>
              </div>
            </div>

            {/* Navigation & Mastery Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setFlipped(false);
                    setIndex((i) => (i - 1 + visibleCards.length) % visibleCards.length);
                  }}
                >
                  <ArrowLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setFlipped(false);
                    setIndex((i) => (i + 1) % visibleCards.length);
                  }}
                >
                  Next <ArrowRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => reviewCard({ quality: 2, label: "SM-2: Again (review tomorrow)" })}
                >
                  <RotateCcw className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" /> Again (1d)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => reviewCard({ quality: 3, label: "SM-2: Hard scheduled" })}
                >
                  Hard
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => reviewCard({ quality: 4, label: "SM-2: Good — scheduled!" })}
                >
                  Good
                </Button>
                <Button
                  size="sm"
                  onClick={() => reviewCard({ quality: 5, label: "SM-2: Easy — interval extended!" })}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Easy
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
