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
  Flame,
  BookOpen,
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

const DIFFICULTY_META: Record<
  "easy" | "medium" | "hard",
  { label: string; hint: string; badgeVariant: "success" | "warning" | "danger" }
> = {
  easy: {
    label: "Easy",
    hint: "Quick foundational terms & crisp 1-2 line answers.",
    badgeVariant: "success",
  },
  medium: {
    label: "Medium",
    hint: "Conceptual workflows, comparisons & practical applications.",
    badgeVariant: "warning",
  },
  hard: {
    label: "Hard (Most Repeated)",
    hint: "Most repeated tough exam questions with detailed long answers.",
    badgeVariant: "danger",
  },
};

export default function FlashcardsPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterDifficulty, setFilterDifficulty] = useState<string>("all");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Generator
  const [docId, setDocId] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [subject, setSubject] = useState("General");
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState("8");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [generating, setGenerating] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const loadOnlyCards = async () => {
    const fRes = await api.get<{ flashcards: Flashcard[] }>("/api/flashcards");
    setCards(fRes.flashcards);
  };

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
        difficulty,
      });
      toast(`${DIFFICULTY_META[difficulty].label} flashcards generated!`, "success");
      setFilterStatus("all");
      setFilterDifficulty(difficulty);
      setIndex(0);
      setFlipped(false);
      await loadOnlyCards();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Generation failed", "error");
    } finally {
      setGenerating(false);
    }
  };

  const statusFiltered =
    filterStatus === "all"
      ? cards
      : filterStatus === "due"
      ? cards.filter((c) => c.is_due !== false && c.status !== "known")
      : cards.filter((c) => c.status === filterStatus);

  const visibleCards =
    filterDifficulty === "all"
      ? statusFiltered
      : statusFiltered.filter((c) => (c.difficulty || "medium") === filterDifficulty);

  const safeIdx = visibleCards.length > 0 ? Math.min(index, visibleCards.length - 1) : 0;
  const current = visibleCards[safeIdx] || null;

  const reviewCard = async (opts: { status?: "known" | "need_revision"; quality?: number; label: string }) => {
    if (!current || reviewing) return;
    setReviewing(true);
    const shouldAdvance = filterStatus === "all" || (filterStatus === "due" && opts.quality !== undefined && opts.quality < 3);
    try {
      await api.patch(`/api/flashcards/${current.id}`, {
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.quality !== undefined ? { quality: opts.quality } : {}),
      });
      toast(opts.label, "success");
      await loadOnlyCards();
      setFlipped(false);
      if (shouldAdvance && safeIdx < visibleCards.length - 1) setIndex((i) => i + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setReviewing(false);
    }
  };

  const shuffleDeck = () => {
    setCards((prev) => [...prev].sort(() => Math.random() - 0.5));
    setIndex(0);
    setFlipped(false);
    toast("Deck shuffled!", "info");
  };

  const deleteCard = async (id: number) => {
    if (reviewing) return;
    setReviewing(true);
    try {
      await api.del(`/api/flashcards/${id}`);
      await loadOnlyCards();
      setIndex(0);
      setFlipped(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setReviewing(false);
    }
  };

  const knownCount = cards.filter((c) => c.status === "known").length;
  const revCount = cards.filter((c) => c.status === "need_revision").length;
  const dueCount = cards.filter((c) => c.is_due !== false && c.status !== "known").length;
  const hardCount = cards.filter((c) => (c.difficulty || "medium") === "hard").length;

  const currentDiff = ((current?.difficulty || "medium") as "easy" | "medium" | "hard");
  const diffMeta = DIFFICULTY_META[currentDiff] || DIFFICULTY_META.medium;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="h-fit p-5 lg:col-span-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Memory Flip Cards</h2>
            <p className="text-[11px] text-muted-foreground">
              Easy definitions, Medium concepts, or Hard repeated exam Q&amp;As
            </p>
          </div>
          <Layers className="h-5 w-5 text-primary" />
        </div>

        <form onSubmit={handleGenerate} className="mt-4 space-y-3">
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
          <div className="grid grid-cols-2 gap-2.5">
            <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
            <Input placeholder="Topic (opt)" value={topic} onChange={(e) => setTopic(e.target.value)} />
          </div>

          {/* Flashcard Difficulty Mode Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-medium">Flashcard Mode</label>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-secondary p-1">
              {(["easy", "medium", "hard"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={cn(
                    "rounded-lg py-1.5 text-xs font-semibold capitalize transition-all",
                    difficulty === lvl
                      ? lvl === "hard"
                        ? "bg-rose-600 text-white shadow-sm"
                        : lvl === "medium"
                        ? "bg-amber-500 text-white shadow-sm"
                        : "bg-emerald-600 text-white shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {lvl === "hard" ? "Hard ★" : lvl}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
              {DIFFICULTY_META[difficulty].hint}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Number of Cards</label>
            <Input type="number" min="1" max="30" value={count} onChange={(e) => setCount(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={generating}>
            <Sparkles className="h-4 w-4" />
            {generating ? "Creating Deck..." : `Generate ${difficulty.toUpperCase()} Flashcards`}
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
            <span>Revision: {revCount}</span>
            <span>Hard Qs: {hardCount}</span>
            <span>New: {cards.length - knownCount - revCount}</span>
          </div>
        </div>
      </Card>

      <div className="space-y-4 lg:col-span-8">
        <Card className="space-y-3 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Mode:
            </span>
            {(
              [
                ["all", "All Levels"],
                ["easy", "Easy"],
                ["medium", "Medium"],
                ["hard", "Hard · Most Repeated"],
              ] as const
            ).map(([dKey, dLbl]) => (
              <button
                key={dKey}
                type="button"
                onClick={() => {
                  setFilterDifficulty(dKey);
                  setIndex(0);
                  setFlipped(false);
                }}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                  filterDifficulty === dKey
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {dLbl}
              </button>
            ))}
          </div>
        </Card>

        {!current ? (
          <EmptyState
            icon={<Layers className="h-6 w-6" />}
            title="No Flashcards in This View"
            description="Generate Easy, Medium, or Hard (Most Repeated + Long Answer) flashcards from any material or switch filters above."
          />
        ) : (
          <div className="space-y-4">
            {/* Redesigned Spacious 3D Flip Card */}
            <div
              onClick={() => setFlipped(!flipped)}
              className="perspective-1000 min-h-[25rem] w-full cursor-pointer"
            >
              <div
                className={cn(
                  "preserve-3d relative min-h-[25rem] w-full transition-transform duration-500",
                  flipped && "rotate-y-180"
                )}
              >
                {/* Front */}
                <Card
                  className={cn(
                    "backface-hidden absolute inset-0 flex flex-col justify-between overflow-hidden border-t-4 p-6 sm:p-8",
                    currentDiff === "hard"
                      ? "border-t-rose-500 bg-gradient-to-br from-card via-card to-rose-500/5"
                      : currentDiff === "medium"
                      ? "border-t-amber-500 bg-gradient-to-br from-card via-card to-amber-500/5"
                      : "border-t-emerald-500 bg-gradient-to-br from-card via-card to-emerald-500/5"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={diffMeta.badgeVariant}>
                        {currentDiff === "hard" && <Flame className="h-3 w-3" />}
                        {diffMeta.label}
                      </Badge>
                      {current.importance_tag && (
                        <Badge variant="indigo">{current.importance_tag}</Badge>
                      )}
                      <Badge variant="default">{current.topic}</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={current.status === "known" ? "success" : current.status === "need_revision" ? "warning" : "default"}>
                        {current.status.replace("_", " ")}
                      </Badge>
                      <button
                        type="button"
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

                  <div className="my-auto max-h-[14rem] overflow-y-auto px-2 py-3 text-center">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                      {currentDiff === "hard" ? "High-Yield Exam Question" : "Question / Concept Prompt"}
                    </div>
                    <p className="text-lg font-semibold leading-relaxed sm:text-xl">{current.front}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
                    <span>Click card to flip for {currentDiff === "hard" ? "detailed long answer" : "answer"}</span>
                    <span className="font-semibold text-foreground">
                      {safeIdx + 1} / {visibleCards.length}
                    </span>
                  </div>
                </Card>

                {/* Back */}
                <Card
                  className={cn(
                    "backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between overflow-hidden border-2 p-6 sm:p-8",
                    currentDiff === "hard"
                      ? "border-rose-500/40 bg-rose-500/[0.04]"
                      : "border-primary/35 bg-primary/5"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="success">
                        <BookOpen className="h-3 w-3" />
                        {currentDiff === "hard" ? "Detailed Long Answer" : "Answer & Explanation"}
                      </Badge>
                      <Badge variant={diffMeta.badgeVariant}>{currentDiff.toUpperCase()}</Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Reviewed {current.review_count}x · Interval {current.interval_days || 0}d · EF {(current.ease_factor || 2.5).toFixed(2)}
                    </span>
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="my-3 flex-1 overflow-y-auto rounded-xl border border-border/70 bg-card/85 p-4 text-left"
                  >
                    <p className="whitespace-pre-line text-sm leading-relaxed text-foreground sm:text-[15px]">
                      {current.back}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Scroll inside box for long answers · Click outside to flip back</span>
                    <span className="font-medium text-primary">Flip Back ↺</span>
                  </div>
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
                  disabled={reviewing}
                  onClick={() => reviewCard({ quality: 2, label: "SM-2: Again (review tomorrow)" })}
                >
                  <RotateCcw className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" /> Again (1d)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reviewing}
                  onClick={() => reviewCard({ quality: 3, label: "SM-2: Hard scheduled" })}
                >
                  Hard
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={reviewing}
                  onClick={() => reviewCard({ quality: 4, label: "SM-2: Good — scheduled!" })}
                >
                  Good
                </Button>
                <Button
                  size="sm"
                  disabled={reviewing}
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
