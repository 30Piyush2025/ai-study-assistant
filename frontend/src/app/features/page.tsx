"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ScanText,
  Youtube,
  CalendarClock,
  PenTool,
  MessageSquareText,
  FileText,
  CheckSquare,
  Layers,
  ArrowRight,
  CheckCircle2,
  Play,
  Bookmark,
  ChevronRight,
} from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { ScrollReveal, HorizontalPinnedReel } from "@/components/ui/ScrollEffects";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Category = "all" | "capture" | "organize" | "synthesis" | "recall";

const CATEGORIES: Array<{ id: Category; label: string }> = [
  { id: "all", label: "All 8 Tools (Scroll Reel)" },
  { id: "capture", label: "Add Material" },
  { id: "organize", label: "Plan & Notes" },
  { id: "synthesis", label: "AI Help & Revision" },
  { id: "recall", label: "Tests & Memory" },
];

export default function FeaturesPage() {
  const [filter, setFilter] = useState<Category>("all");

  const show = (cat: Category) => filter === "all" || filter === cat;

  const cards = (
    <>
      {show("capture") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ScanText className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">Scan Books &amp; PDFs</h2>
                  <p className="text-xs font-medium text-muted-foreground">Add Material</p>
                </div>
              </div>
              <Badge variant="indigo">Auto OCR</Badge>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Upload textbooks or photo PDFs to automatically extract clean, searchable text page
              by page.
            </p>
            <div className="mb-5 rounded-lg border border-border/70 bg-background p-4">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-semibold text-foreground/80">Linear_Algebra_Ch4.pdf</span>
                <span>Page 112</span>
              </div>
              <div className="rounded-lg border border-primary/30 bg-card p-3">
                <div className="rounded bg-primary/5 px-3 py-2 font-mono text-xs font-semibold text-primary">
                  A v = λ v ⇒ det(A - λI) = 0
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                  <span>Page numbers saved for instant lookup</span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              Multi-PDF Upload
            </span>
            <Link
              href="/scanner"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}

      {show("capture") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <Youtube className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">YouTube Notes</h2>
                  <p className="text-xs font-medium text-muted-foreground">Add Material</p>
                </div>
              </div>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Paste any YouTube lecture link to get instant transcripts with timestamps for notes
              and quick tests.
            </p>
            <div className="mb-5 rounded-lg border border-border/70 bg-background p-4">
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Play className="h-4 w-4 fill-current" />
                </div>
                <div className="flex-1">
                  <div className="text-xs font-bold">Lecture 21 — Matrices</div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="h-full w-2/5 rounded-full bg-primary" />
                  </div>
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between rounded border border-primary/30 bg-card px-3 py-1.5">
                  <span className="font-mono font-bold text-primary">04:18</span>
                  <span className="font-semibold">Eigenvalues Intro</span>
                  <Bookmark className="h-3.5 w-3.5 text-primary" />
                </div>
                <div className="flex items-center justify-between rounded bg-card/60 px-3 py-1.5 text-muted-foreground">
                  <span className="font-mono">12:45</span>
                  <span>Solved Example</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              Timestamped Text
            </span>
            <Link
              href="/video"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}

      {show("organize") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <CalendarClock className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">Exam Timetable</h2>
                  <p className="text-xs font-medium text-muted-foreground">Plan &amp; Notes</p>
                </div>
              </div>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Turn your syllabus and exam date into a balanced daily schedule with rest days and
              revision buffers.
            </p>
            <div className="mb-5 rounded-lg border border-border/70 bg-background p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold">Daily Study Plan</span>
                <Badge variant="indigo">Exam in 5d</Badge>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-3 py-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span className="text-muted-foreground line-through">Ch. 3–4 Practice</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-3 py-2">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-primary" />
                  <span className="font-medium">Final Mock Revision</span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              Auto-Reschedule
            </span>
            <Link
              href="/planner"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}

      {show("organize") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                  <PenTool className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">Handwritten Notes Maker</h2>
                  <p className="text-xs font-medium text-muted-foreground">Plan &amp; Notes</p>
                </div>
              </div>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Create realistic ruled, grid, or plain notebook pages in English or Hinglish and
              download printable PDFs.
            </p>
            <div className="notebook-paper-ruled mb-5 rounded-lg border border-amber-200/70 p-4 pl-16 text-slate-900">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-hand-heading text-lg font-bold text-[#1E3A8A]">
                  SN2 Reaction Notes
                </span>
                <span className="font-mono text-[11px] text-slate-500">PDF Ready</span>
              </div>
              <p className="font-hand-body text-sm leading-relaxed">
                • Backside attack →{" "}
                <span className="rounded bg-yellow-200/80 px-1 font-semibold">
                  inversion of configuration
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              English &amp; Hinglish
            </span>
            <Link
              href="/notes"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}

      {show("synthesis") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <MessageSquareText className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">Ask Your Books (AI Tutor)</h2>
                  <p className="text-xs font-medium text-muted-foreground">AI Help &amp; Revision</p>
                </div>
              </div>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Ask doubts from your uploaded PDFs and video lectures and get answers with exact page
              numbers.
            </p>
            <div className="mb-5 space-y-2.5 rounded-lg border border-border/70 bg-background p-4">
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-xl rounded-tr-sm bg-primary px-3.5 py-2 text-xs text-primary-foreground">
                  Why does ATP release energy?
                </div>
              </div>
              <div className="rounded-xl rounded-tl-sm border border-border/80 bg-card px-3.5 py-2.5 text-xs leading-relaxed">
                Phosphate repulsion is relieved on cleavage
                <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary">
                  [p. 42]
                </span>
                .
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              Exact Page Sources
            </span>
            <Link
              href="/chat"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}

      {show("synthesis") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <FileText className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">Quick Revision &amp; Formulas</h2>
                  <p className="text-xs font-medium text-muted-foreground">AI Help &amp; Revision</p>
                </div>
              </div>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Get 1-page chapter summaries, key definitions, and formula sheets exported to PDF in 1
              click.
            </p>
            <div className="mb-5 rounded-lg border border-border/70 bg-background p-4">
              <div className="mb-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className="rounded-full bg-primary px-2.5 py-1 text-primary-foreground">
                  Formula Sheet
                </span>
                <span className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">
                  Definitions
                </span>
              </div>
              <div className="rounded-lg border border-border/70 bg-card p-3 text-xs">
                <span className="font-bold text-primary">Bayes Rule: </span>
                <span className="text-muted-foreground">P(A|B) = P(B|A)·P(A) / P(B)</span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              8 Revision Styles
            </span>
            <Link
              href="/summarizer"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}

      {show("recall") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <CheckSquare className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">Practice Tests</h2>
                  <p className="text-xs font-medium text-muted-foreground">Tests &amp; Memory</p>
                </div>
              </div>
              <Badge variant="success">Instant Check</Badge>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Take timed MCQs, True/False, and short-answer chapter tests with automatic grading and
              solutions.
            </p>
            <div className="mb-5 rounded-lg border border-border/70 bg-background p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold">Question 10 / 10</span>
                <Badge variant="indigo">08:42 left</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded border border-border bg-card px-3 py-1.5 text-muted-foreground">
                  Quicksort
                </div>
                <div className="rounded border border-primary bg-primary/10 px-3 py-1.5 font-bold text-primary">
                  Merge Sort
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              Timed Practice
            </span>
            <Link
              href="/quiz"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}

      {show("recall") && (
        <article className="bento-card flex h-full w-full flex-col justify-between rounded-xl border border-border/80 bg-card p-7 shadow-sm lg:w-[440px] lg:shrink-0">
          <div>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <Layers className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-bold">Memory Flip Cards</h2>
                  <p className="text-xs font-medium text-muted-foreground">Tests &amp; Memory</p>
                </div>
              </div>
            </div>
            <p className="mb-5 text-sm leading-relaxed text-muted-foreground">
              Interactive 3D flip cards that schedule revisions right before you forget a concept.
            </p>
            <div className="mb-5 rounded-lg border border-border/70 bg-background p-4">
              <div className="mb-3 rounded-lg border border-border bg-card p-3.5 text-center shadow-sm">
                <div className="text-xs font-semibold">
                  What is the Heisenberg Uncertainty Principle?
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
                <span className="rounded-lg border border-border bg-card py-1.5 text-muted-foreground">
                  Again (1d)
                </span>
                <span className="rounded-lg border border-primary/30 bg-primary/10 py-1.5 text-primary">
                  Good (3d)
                </span>
                <span className="rounded-lg bg-primary py-1.5 text-primary-foreground">
                  Easy (7d)
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-4">
            <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold">
              Smart Reminders
            </span>
            <Link
              href="/flashcards"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
            >
              <span>Open Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>
      )}
    </>
  );

  return (
    <PublicShell>
      <section className="mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 lg:pt-16">
        <ScrollReveal className="mx-auto mb-10 max-w-3xl text-center">
          <Badge variant="indigo" className="mb-4 px-3.5 py-1">
            8 Simple Student Tools
          </Badge>
          <h1 className="font-heading text-4xl font-extrabold leading-tight tracking-tight text-foreground sm:text-5xl">
            Every study tool explained in plain English
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            {filter === "all"
              ? "Scroll down on desktop to glide smoothly through all 8 modules in our pinned horizontal reel, or filter by category below."
              : "Explore your selected tools and jump straight into any module."}
          </p>
        </ScrollReveal>

        {/* Interactive Category Filter Pills */}
        <div
          aria-label="Module category filters"
          className="mb-10 flex flex-wrap justify-center gap-2.5"
        >
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={cn(
                "rounded-full px-5 py-2.5 text-sm font-semibold transition-all duration-150 active:scale-95",
                filter === cat.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "border border-border/80 bg-card text-muted-foreground hover:text-primary"
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </section>

      {/* Pinned Horizontal Velocity Reel when viewing All 8 Modules; clean grid when filtered */}
      <section className="pb-20">
        {filter === "all" ? (
          <HorizontalPinnedReel className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
            {cards}
          </HorizontalPinnedReel>
        ) : (
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 sm:px-6 md:grid-cols-2">
            {cards}
          </div>
        )}
      </section>
    </PublicShell>
  );
}
