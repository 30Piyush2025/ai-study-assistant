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
import { ScrollReveal } from "@/components/ui/ScrollEffects";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Category = "all" | "capture" | "organize" | "synthesis" | "recall";

const CATEGORIES: Array<{ id: Category; label: string }> = [
  { id: "all", label: "All Modules" },
  { id: "capture", label: "Capture & Scan" },
  { id: "organize", label: "Organize & Plan" },
  { id: "synthesis", label: "Synthesis & Chat" },
  { id: "recall", label: "Active Recall" },
];

export default function FeaturesPage() {
  const [filter, setFilter] = useState<Category>("all");

  const show = (cat: Category) => filter === "all" || filter === cat;

  return (
    <PublicShell>
      <section className="mx-auto max-w-7xl px-4 pb-24 pt-12 sm:px-6 lg:pt-16">
        {/* Hero */}
        <ScrollReveal className="mx-auto mb-10 max-w-3xl text-center">
          <Badge variant="indigo" className="mb-4 px-3.5 py-1">
            8 Specialized AI Modules
          </Badge>
          <h1 className="font-heading text-4xl font-extrabold leading-tight tracking-tight text-foreground sm:text-5xl">
            Deep-dive into every AI study module
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Each module works together seamlessly to turn raw lectures, dense PDFs, and
            handwritten notes into structured, exam-ready mastery.
          </p>
        </ScrollReveal>

        {/* Interactive Stitch Category Filter Pills */}
        <div
          aria-label="Module category filters"
          className="mb-12 flex flex-wrap justify-center gap-2.5"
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

        {/* Rich 2-Column Stitch Bento Showcase */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* 1) OCR PDF Scanner */}
          {show("capture") && (
            <ScrollReveal>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <ScanText className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">OCR PDF Scanner</h2>
                        <p className="text-xs font-medium text-muted-foreground">Capture &amp; Scan</p>
                      </div>
                    </div>
                    <Badge variant="indigo">Tesseract OCR</Badge>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Convert scanned textbooks, multi-column research papers, and image-only pages
                    into clean, searchable indexed text chunks.
                  </p>
                  <div className="mb-6 rounded-lg border border-border/70 bg-background p-4">
                    <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground/80">Linear_Algebra_Ch4.pdf</span>
                      <span>Page 112 • Text Extracted</span>
                    </div>
                    <div className="rounded-lg border border-primary/30 bg-card p-3.5">
                      <div className="mb-1.5 text-xs text-muted-foreground">Extracted Formula Block</div>
                      <div className="rounded bg-primary/5 px-3 py-2 font-mono text-xs font-semibold text-primary sm:text-sm">
                        A v = λ v ⇒ det(A - λI) = 0
                      </div>
                      <div className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                        <span>Page numbers preserved for RAG citations</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Multi-PDF Upload
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Per-UUID Vault
                    </span>
                  </div>
                  <Link
                    href="/scanner"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}

          {/* 2) YouTube Video Studio */}
          {show("capture") && (
            <ScrollReveal delay={0.05}>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                        <Youtube className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">YouTube Video Studio</h2>
                        <p className="text-xs font-medium text-muted-foreground">Capture &amp; Scan</p>
                      </div>
                    </div>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Paste any lecture URL to pull timestamped transcripts with automatic caption
                    fallbacks and convert them into notes or quizzes.
                  </p>
                  <div className="mb-6 rounded-lg border border-border/70 bg-background p-4">
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                        <Play className="h-4 w-4 fill-current" />
                      </div>
                      <div className="flex-1">
                        <div className="text-xs font-bold">MIT 18.06 — Lecture 21</div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div className="h-full w-2/5 rounded-full bg-primary" />
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between rounded border border-primary/30 bg-card px-3 py-1.5 text-xs">
                        <span className="font-mono font-bold text-primary">04:18</span>
                        <span className="font-semibold">Eigenvalues &amp; Characteristic Eq.</span>
                        <Bookmark className="h-3.5 w-3.5 text-primary" />
                      </div>
                      <div className="flex items-center justify-between rounded bg-card/60 px-3 py-1.5 text-xs text-muted-foreground">
                        <span className="font-mono">12:45</span>
                        <span>Diagonalization Proof</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Timestamp Citations
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Caption Fallbacks
                    </span>
                  </div>
                  <Link
                    href="/video"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}

          {/* 3) Syllabus Planner */}
          {show("organize") && (
            <ScrollReveal>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <CalendarClock className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">Syllabus Planner</h2>
                        <p className="text-xs font-medium text-muted-foreground">Organize &amp; Plan</p>
                      </div>
                    </div>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Upload syllabus PDFs or build multi-subject/multi-unit plans with rest days,
                    ~18% revision buffers, and automatic missed-topic rescheduling.
                  </p>
                  <div className="mb-6 rounded-lg border border-border/70 bg-background p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold">Week 6 Study Roadmap</span>
                      <Badge variant="indigo">Midterm in 5d</Badge>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-3 py-2">
                        <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                        <span className="text-muted-foreground line-through">
                          Review Ch. 3–4 Problem Sets
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-card px-3 py-2">
                        <span className="h-3.5 w-3.5 rounded-full border-2 border-primary" />
                        <span className="font-medium">Complete Timed Practice Exam</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Multi-Subject
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Auto-Reschedule
                    </span>
                  </div>
                  <Link
                    href="/planner"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}

          {/* 4) Handwritten Notes Studio */}
          {show("organize") && (
            <ScrollReveal delay={0.05}>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                        <PenTool className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">
                          Handwritten Notes Studio
                        </h2>
                        <p className="text-xs font-medium text-muted-foreground">Organize &amp; Plan</p>
                      </div>
                    </div>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Transform chapters into ruled, grid, or plain notebook sheets with pure SVG
                    flowcharts, radial mind maps, and vector PDF export.
                  </p>
                  <div className="notebook-paper-ruled mb-6 rounded-lg border border-amber-200/70 p-4 pl-16 text-slate-900">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-hand-heading text-lg font-bold text-[#1E3A8A]">
                        Organic Chem — SN2 Mechanism
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">Vector PDF</span>
                    </div>
                    <p className="font-hand-body text-sm leading-relaxed">
                      • Backside attack →{" "}
                      <span className="rounded bg-yellow-200/80 px-1 font-semibold">
                        inversion of configuration
                      </span>
                    </p>
                    <div className="mt-2 flex items-center gap-2 font-mono text-xs text-primary">
                      <span className="rounded bg-indigo-100 px-2 py-0.5">Nu⁻</span>
                      <span>→</span>
                      <span className="rounded border border-indigo-400 px-2 py-0.5">R–X</span>
                      <span>→</span>
                      <span className="rounded bg-indigo-100 px-2 py-0.5">R–Nu + X⁻</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Vector PDF Export
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      English &amp; Hinglish
                    </span>
                  </div>
                  <Link
                    href="/notes"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}

          {/* 5) Grounded RAG Chat */}
          {show("synthesis") && (
            <ScrollReveal>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                        <MessageSquareText className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">Grounded RAG Chat</h2>
                        <p className="text-xs font-medium text-muted-foreground">Synthesis &amp; Chat</p>
                      </div>
                    </div>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Ask questions across your uploaded PDFs and video lectures with pgvector hybrid
                    retrieval, streaming SSE, and exact page citations.
                  </p>
                  <div className="mb-6 space-y-2.5 rounded-lg border border-border/70 bg-background p-4">
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-xl rounded-tr-sm bg-primary px-3.5 py-2 text-xs text-primary-foreground">
                        Why does ATP hydrolysis release free energy?
                      </div>
                    </div>
                    <div className="flex justify-start">
                      <div className="max-w-[92%] rounded-xl rounded-tl-sm border border-border/80 bg-card px-3.5 py-2.5 text-xs leading-relaxed">
                        Electrostatic repulsion between negatively charged phosphate groups is
                        relieved upon cleavage
                        <span className="ml-1 inline-flex rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary">
                          [p. 42]
                        </span>
                        .
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      100% Cited Answers
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Out-of-Scope Guard
                    </span>
                  </div>
                  <Link
                    href="/chat"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}

          {/* 6) 8-Mode Summarizer */}
          {show("synthesis") && (
            <ScrollReveal delay={0.05}>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <FileText className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">8-Mode Summarizer</h2>
                        <p className="text-xs font-medium text-muted-foreground">Synthesis &amp; Chat</p>
                      </div>
                    </div>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Instantly distill chapters into Short, Detailed, Chapter-wise, Unit-wise,
                    Definitions, Key Concepts, Formula Sheet, or Revision Sheet.
                  </p>
                  <div className="mb-6 rounded-lg border border-border/70 bg-background p-4">
                    <div className="mb-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span className="rounded-full bg-primary px-2.5 py-1 text-primary-foreground">
                        Formula Sheet
                      </span>
                      <span className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">
                        Definitions
                      </span>
                      <span className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">
                        Revision
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 rounded-lg border border-border/70 bg-card p-3 text-xs">
                      <div className="col-span-1 border-r border-border pr-2 font-bold text-primary">
                        Bayes Rule
                      </div>
                      <div className="col-span-2 text-muted-foreground">
                        P(A|B) = P(B|A)·P(A) / P(B) — updates prior belief with new evidence.
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      8 Output Modes
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      PDF Export
                    </span>
                  </div>
                  <Link
                    href="/summarizer"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}

          {/* 7) Adaptive Quiz */}
          {show("recall") && (
            <ScrollReveal>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                        <CheckSquare className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">Adaptive Quiz</h2>
                        <p className="text-xs font-medium text-muted-foreground">Active Recall</p>
                      </div>
                    </div>
                    <Badge variant="success">Auto-Graded</Badge>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Practice timed MCQs, True/False, Fill-in-the-Blanks, and Short Answer drills
                    with full answer review and topic breakdown.
                  </p>
                  <div className="mb-6 rounded-lg border border-border/70 bg-background p-4">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-bold">Question 10 of 10</span>
                      <Badge variant="indigo">Timed: 08:42</Badge>
                    </div>
                    <p className="mb-2.5 text-xs font-medium">
                      Which sorting algorithm guarantees O(n log n) worst-case time complexity?
                    </p>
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
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Countdown Timer
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      Weak-Topic Radar
                    </span>
                  </div>
                  <Link
                    href="/quiz"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}

          {/* 8) 3D SM-2 Flashcards */}
          {show("recall") && (
            <ScrollReveal delay={0.05}>
              <article className="bento-card flex h-full flex-col justify-between rounded-xl border border-border/80 bg-card p-8 shadow-sm hover:shadow-md">
                <div>
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                        <Layers className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-heading text-xl font-bold">3D SM-2 Flashcards</h2>
                        <p className="text-xs font-medium text-muted-foreground">Active Recall</p>
                      </div>
                    </div>
                  </div>
                  <p className="mb-6 text-sm leading-relaxed text-muted-foreground">
                    Lock facts into long-term memory with 3D flip cards powered by SuperMemo-2
                    spaced-repetition scheduling and Due Now queues.
                  </p>
                  <div className="mb-6 rounded-lg border border-border/70 bg-background p-4">
                    <div className="mb-3 rounded-lg border border-border bg-card p-4 text-center shadow-sm">
                      <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                        Definition
                      </div>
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
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      SM-2 Algorithm
                    </span>
                    <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/80">
                      3D Flip Motion
                    </span>
                  </div>
                  <Link
                    href="/flashcards"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          )}
        </div>
      </section>
    </PublicShell>
  );
}
