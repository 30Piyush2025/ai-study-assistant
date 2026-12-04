"use client";

import React from "react";
import Link from "next/link";
import {
  ScanText,
  CalendarClock,
  Verified,
  Brain,
  ArrowDown,
  ArrowRight,
  Edit3,
  CheckCircle2,
} from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { ScrollReveal, PinnedStackCard } from "@/components/ui/ScrollEffects";
import { Badge, Button } from "@/components/ui/primitives";

const STAGES = [
  {
    id: "stage-01",
    step: "01",
    title: "Capture & OCR Scan",
    subtitle: "PDFs, OCR & YouTube transcripts",
    badge: "Tesseract OCR + Transcripts",
    icon: ScanText,
    before: "Hours manually retyping equations and multi-column notes from scanned PDFs.",
    after: "Instant OCR extraction and timestamped lecture indexing in seconds.",
  },
  {
    id: "stage-02",
    step: "02",
    title: "AI Syllabus Allocation",
    subtitle: "Dynamic exam roadmaps",
    badge: "18% Revision Buffer",
    icon: CalendarClock,
    before: "Static calendars, missed deadlines, and stressful last-minute cramming.",
    after: "Multi-subject study blocks balanced around exam dates and rest days.",
  },
  {
    id: "stage-03",
    step: "03",
    title: "Handwritten Notes & Grounded RAG",
    subtitle: "100% page-cited answers",
    badge: "Vector PDF + Citations",
    icon: Verified,
    before: "Scattered paper notebooks and unverified AI answers that hallucinate.",
    after: "Vector-clean ruled study sheets and page-cited answers from your textbook.",
  },
  {
    id: "stage-04",
    step: "04",
    title: "SM-2 Recall & Timed Mock Quizzes",
    subtitle: "Spaced-repetition mastery",
    badge: "SuperMemo-2 Engine",
    icon: Brain,
    before: "Forgetting 70% of studied topics days before finals due to passive re-reading.",
    after: "Adaptive timed quizzes and SM-2 spaced repetition timed right before forgetting.",
  },
];

export default function WorkflowPage() {
  return (
    <PublicShell>
      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-12 pt-14 text-center sm:px-6 lg:pt-20">
        <ScrollReveal>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/80 bg-card px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
            <span>4-Stage Academic Workflow</span>
          </div>
          <h1 className="mx-auto max-w-4xl font-heading text-4xl font-extrabold leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            From raw textbooks to <span className="text-primary">exam mastery</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Scroll through our 4-stage pipeline—each card stacks smoothly as your study workflow
            moves from raw ingestion to active recall.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a href="#stage-01">
              <Button size="lg">
                Explore Stacked Timeline <ArrowDown className="h-4 w-4" />
              </Button>
            </a>
            <Link href="/features">
              <Button size="lg" variant="outline">
                Explore All 8 Modules
              </Button>
            </Link>
          </div>
        </ScrollReveal>
      </section>

      {/* 4-Stage Pinned 3D Stacked Bento Card Timeline */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-20">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Sticky Step-Indicator Rail */}
          <aside className="space-y-6 lg:sticky lg:top-24 lg:col-span-4">
            <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
              <p className="mb-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Pipeline Stages
              </p>
              <nav className="space-y-2">
                {STAGES.map((st, idx) => (
                  <a
                    key={st.id}
                    href={`#${st.id}`}
                    className={
                      idx === 0
                        ? "flex items-center gap-3.5 rounded-xl bg-primary/10 p-3 font-semibold text-primary transition-all"
                        : "flex items-center gap-3.5 rounded-xl p-3 font-medium text-muted-foreground transition-all hover:bg-secondary hover:text-foreground"
                    }
                  >
                    <span
                      className={
                        idx === 0
                          ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-extrabold text-primary-foreground"
                          : "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-extrabold text-foreground/80"
                      }
                    >
                      {st.step}
                    </span>
                    <div>
                      <div className="text-sm leading-tight">{st.title}</div>
                      <div className="mt-0.5 text-xs opacity-75">{st.subtitle}</div>
                    </div>
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          {/* Right 3D Pinned Stacked Bento Cards */}
          <div className="space-y-12 pb-16 lg:col-span-8">
            {STAGES.map((st, idx) => {
              const Icon = st.icon;
              return (
                <div key={st.id} id={st.id} className="scroll-mt-24">
                  <PinnedStackCard index={idx} total={STAGES.length} className="p-6 sm:p-8">
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <span className="rounded-lg bg-primary px-3 py-1.5 text-sm font-extrabold text-primary-foreground">
                          {st.step}
                        </span>
                        <h2 className="font-heading text-2xl font-bold text-foreground">
                          {st.title}
                        </h2>
                      </div>
                      <Badge variant="indigo">
                        <Icon className="h-3.5 w-3.5" />
                        <span>{st.badge}</span>
                      </Badge>
                    </div>

                    {/* Stage-specific Visual Preview */}
                    {idx === 0 && (
                      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-border/80 bg-background p-4">
                          <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                            <span>Linear_Algebra_Ch4.pdf</span>
                            <span className="font-semibold text-primary">Page 112</span>
                          </div>
                          <div className="space-y-2 rounded-lg border border-border/70 bg-card p-4 shadow-sm">
                            <div className="h-2.5 w-3/4 rounded bg-secondary" />
                            <div className="my-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-center font-mono text-xs font-semibold text-primary">
                              A v = λ v ⇒ det(A - λI) = 0
                            </div>
                            <div className="h-2.5 w-5/6 rounded bg-secondary" />
                          </div>
                        </div>
                        <div className="flex flex-col justify-between rounded-xl bg-slate-900 p-4 font-mono text-xs text-slate-100">
                          <div className="mb-3 flex items-center justify-between text-slate-400">
                            <span>Extracted Chunks + OCR</span>
                            <span className="font-semibold text-teal-400">Indexed</span>
                          </div>
                          <div className="space-y-2 text-slate-300">
                            <p>
                              <span className="font-bold text-indigo-400">##</span> Eigenvalue Equation
                            </p>
                            <p className="rounded border border-slate-700 bg-slate-800/80 p-2 text-indigo-300">
                              det(A - λI) = 0 (chunk #14, p.112)
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {idx === 1 && (
                      <div className="mb-6 rounded-xl border border-border/80 bg-background p-5">
                        <div className="mb-4 flex items-center justify-between text-xs font-bold">
                          <span>Auto-Extracted Syllabus Roadmap</span>
                          <span className="text-primary">3 Courses Balanced</span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
                            <div className="mb-2 flex justify-between text-xs font-bold">
                              <span>Week 1</span>
                              <span className="text-primary">4.5h</span>
                            </div>
                            <p className="text-xs text-muted-foreground">Eigenvalues &amp; Proofs</p>
                            <div className="mt-3 h-1.5 w-full rounded-full bg-primary" />
                          </div>
                          <div className="rounded-xl border border-primary/40 bg-card p-3.5 shadow-sm ring-2 ring-primary/10">
                            <div className="mb-2 flex justify-between text-xs font-bold text-primary">
                              <span>Week 2 (Now)</span>
                              <span>6.0h</span>
                            </div>
                            <p className="text-xs font-semibold">Orthogonality &amp; Least Squares</p>
                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                              <div className="h-full w-2/3 rounded-full bg-primary" />
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm">
                            <div className="mb-2 flex justify-between text-xs font-bold">
                              <span>Exam Buffer</span>
                              <span className="text-teal-600 dark:text-teal-400">18%</span>
                            </div>
                            <p className="text-xs text-muted-foreground">Revision &amp; Mock Finals</p>
                            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                              <div className="h-full w-1/4 rounded-full bg-teal-500" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {idx === 2 && (
                      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="notebook-paper-ruled rounded-xl border border-amber-200/70 p-4 pl-16 text-slate-900 shadow-sm">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="font-hand-heading text-lg font-bold text-[#1E3A8A]">
                              Vector-Clean Study Sheet
                            </span>
                            <Edit3 className="h-4 w-4 text-slate-500" />
                          </div>
                          <p className="font-hand-body text-sm leading-relaxed">
                            Spectral Theorem: Every real symmetric matrix A is orthogonally
                            diagonalizable.
                          </p>
                        </div>
                        <div className="flex flex-col justify-between gap-3 rounded-xl border border-border/80 bg-background p-4">
                          <div className="self-end rounded-xl rounded-tr-sm bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground">
                            Why must A be symmetric?
                          </div>
                          <div className="rounded-xl rounded-tl-sm border border-border bg-card p-3 text-xs leading-relaxed">
                            Because if <code className="font-semibold">A = PDPᵀ</code>, taking the
                            transpose yields <code className="font-semibold">Aᵀ = A</code>.
                            <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 font-bold text-primary">
                              [p. 42]
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {idx === 3 && (
                      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-border/80 bg-background p-4">
                          <div className="mb-2 flex items-center justify-between text-xs font-bold">
                            <span>SM-2 Spaced Repetition</span>
                            <Badge variant="success">Due Queue</Badge>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5 pt-2 text-center text-[11px] font-semibold">
                            <span className="rounded-lg border border-border bg-card py-2">Again</span>
                            <span className="rounded-lg border border-border bg-card py-2">Hard</span>
                            <span className="rounded-lg bg-primary/10 py-2 text-primary">Good (3d)</span>
                            <span className="rounded-lg bg-primary py-2 text-primary-foreground">
                              Easy (7d)
                            </span>
                          </div>
                        </div>
                        <div className="rounded-xl border border-border/80 bg-background p-4">
                          <div className="mb-2 flex items-center justify-between text-xs font-bold">
                            <span>Timed Exam Readiness</span>
                            <span className="flex items-center gap-1 text-teal-600 dark:text-teal-400">
                              <CheckCircle2 className="h-3.5 w-3.5" /> 92% Score
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Weak topics below 70% automatically feed back into your daily planner.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Before vs With AI Study Assistant */}
                    <div className="grid grid-cols-1 gap-3 border-t border-border/60 pt-4 sm:grid-cols-2">
                      <div className="rounded-xl border border-border/70 bg-background/70 p-3.5">
                        <div className="mb-1 text-xs font-bold text-muted-foreground">Before</div>
                        <p className="text-sm text-muted-foreground">{st.before}</p>
                      </div>
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5">
                        <div className="mb-1 text-xs font-bold text-primary">
                          With AI Study Assistant
                        </div>
                        <p className="text-sm font-medium text-foreground">{st.after}</p>
                      </div>
                    </div>
                  </PinnedStackCard>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom CTA */}
        <ScrollReveal className="mt-8 text-center">
          <Link href="/signup">
            <Button size="lg">
              Start Your 4-Stage Workflow <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </ScrollReveal>
      </section>
    </PublicShell>
  );
}
