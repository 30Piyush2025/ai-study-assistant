"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Flame,
  CalendarDays,
  Highlighter,
} from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { PublicShell } from "@/components/layout/PublicShell";
import { ScrollReveal, ParallaxLayer } from "@/components/ui/ScrollEffects";
import { getAuthToken } from "@/lib/api";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Upload & Scan",
    desc: "Drop in PDFs, scanned textbooks with automatic OCR, or YouTube lecture links.",
  },
  {
    step: "02",
    title: "Organize & Plan",
    desc: "Auto-extract subjects, units, and exam dates into a collision-free study roadmap.",
  },
  {
    step: "03",
    title: "Synthesize & Chat",
    desc: "Generate handwritten notebook PDFs, 8-mode summaries, and citation-grounded RAG answers.",
  },
  {
    step: "04",
    title: "Practice & Retain",
    desc: "Lock in long-term recall with adaptive timed quizzes and SM-2 spaced-repetition decks.",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    setIsLoggedIn(Boolean(getAuthToken()));
  }, []);

  return (
    <PublicShell>
      {/* Hero Section with Stitch Kinetic Parallax */}
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:pb-24 lg:pt-20">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Column */}
          <ScrollReveal className="space-y-6 lg:col-span-6" y={20}>
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-primary">
              <span className="h-2 w-2 rounded-full bg-primary" />
              Intelligent Academic Workspace
            </div>

            <h1 className="font-heading text-4xl font-extrabold leading-[1.12] tracking-tight text-foreground sm:text-5xl lg:text-[3.2rem]">
              Master your coursework with an intelligent academic workspace.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Unify dense PDFs, YouTube lectures, handwritten notebook PDFs, and SM-2 active
              recall into one calm, structured Bento studio built for deep focus and exam
              readiness.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              {isLoggedIn ? (
                <Button size="lg" onClick={() => router.push("/dashboard")}>
                  Open My Dashboard <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <>
                  <Link href="/signup">
                    <Button size="lg" variant="primary">
                      Get Started Free <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href="/features">
                    <Button size="lg" variant="outline">
                      Explore All Modules
                    </Button>
                  </Link>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Per-User UUID Data Isolation
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Syncs PDFs, OCR &amp; YouTube
              </span>
            </div>
          </ScrollReveal>

          {/* Right Column: Parallax Multi-Part Bento Preview */}
          <ParallaxLayer offset={24} className="lg:col-span-6">
            <ScrollReveal delay={0.1} y={28}>
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-border/80 bg-card/75 p-4 shadow-sm backdrop-blur-sm sm:grid-cols-2">
                {/* Weekly Focus Card */}
                <Link
                  href="/tracking"
                  className="bento-card block border border-border/80 bg-background p-5 shadow-sm hover:border-primary/40"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Weekly Focus</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                      <Flame className="h-3 w-3" />
                      12-day streak
                    </span>
                  </div>
                  <div className="mb-4 flex items-baseline gap-2">
                    <span className="font-heading text-3xl font-extrabold text-foreground">24.5h</span>
                    <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                      +18% vs last wk
                    </span>
                  </div>
                  <div className="flex h-16 items-end justify-between gap-1.5 pt-2">
                    {[
                      { d: "M", h: "h-7", cls: "bg-primary/20" },
                      { d: "T", h: "h-10", cls: "bg-primary/35" },
                      { d: "W", h: "h-8", cls: "bg-primary/25" },
                      { d: "T", h: "h-14", cls: "bg-primary" },
                      { d: "F", h: "h-11", cls: "bg-primary/60" },
                      { d: "S", h: "h-9", cls: "bg-primary/40" },
                      { d: "S", h: "h-6", cls: "bg-primary/20" },
                    ].map((bar, idx) => (
                      <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                        <div className={`w-full rounded-sm ${bar.h} ${bar.cls}`} />
                        <span className="text-[10px] font-medium text-muted-foreground">{bar.d}</span>
                      </div>
                    ))}
                  </div>
                </Link>

                {/* Exam Countdown Card */}
                <Link
                  href="/workflow"
                  className="bento-card flex flex-col justify-between border border-border/80 bg-background p-5 shadow-sm hover:border-primary/40"
                >
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-semibold text-muted-foreground">Exam Countdown</span>
                      <CalendarDays className="h-4 w-4 text-primary" />
                    </div>
                    <h3 className="font-heading text-base font-bold text-foreground">
                      Operating Systems
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Midterm • Units 1–4
                    </p>
                  </div>
                  <div className="mt-4">
                    <div className="mb-2 flex items-baseline justify-between">
                      <span className="font-heading text-2xl font-extrabold text-primary">6 days</span>
                      <span className="text-xs font-semibold text-foreground/80">84% ready</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div className="h-full w-[84%] rounded-full bg-gradient-to-r from-primary to-teal-500" />
                    </div>
                  </div>
                </Link>

                {/* Handwritten Notes Preview Card */}
                <Link
                  href="/notes-showcase"
                  className="bento-card block border border-border/80 bg-background p-5 shadow-sm hover:border-primary/40 sm:col-span-2"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <PenTool className="h-4 w-4 text-primary" />
                      <span className="text-xs font-semibold text-foreground/80">
                        Handwritten Notes Studio Preview
                      </span>
                    </div>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      Explore Studio →
                    </span>
                  </div>
                  <div className="notebook-paper-ruled space-y-2 rounded-lg border border-amber-200/70 p-4 pl-16 text-slate-900">
                    <div className="flex items-center justify-between">
                      <span className="font-hand-heading text-lg font-bold text-[#1E3A8A] underline decoration-primary/50 decoration-2 underline-offset-4">
                        Banker&apos;s Algorithm &amp; Deadlock
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">Page 14</span>
                    </div>
                    <p className="font-hand-body text-sm leading-relaxed text-slate-800">
                      Safe state guarantees{" "}
                      <span className="rounded bg-yellow-200/80 px-1 font-medium text-slate-900">
                        no circular wait
                      </span>{" "}
                      across resource allocation graphs &amp; SVG flowcharts.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] font-semibold">
                      <span className="rounded bg-indigo-100 px-2 py-0.5 text-indigo-800">
                        SM-2 Flashcards Linked
                      </span>
                      <span className="rounded bg-teal-100 px-2 py-0.5 text-teal-800">
                        Exportable Vector PDF
                      </span>
                    </div>
                  </div>
                </Link>
              </div>
            </ScrollReveal>
          </ParallaxLayer>
        </div>
      </section>

      {/* Asymmetric Bento Grid of 8 AI Study Tools */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <ScrollReveal className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Workspace Suite
            </span>
            <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Eight specialized AI tools in one cohesive Bento grid.
            </h2>
            <p className="mt-3 text-base text-muted-foreground">
              Every stage of the academic workflow—from raw capture to long-term retention—lives in
              its own distraction-free studio page.
            </p>
          </div>
          <Link href="/features">
            <Button variant="outline" size="sm">
              Deep-Dive Features <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </ScrollReveal>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
          <ScrollReveal delay={0.04} className="md:col-span-4">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <ScanText className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">OCR PDF Scanner</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Upload textbooks or image-only scanned PDFs. Automatic Tesseract OCR extracts
                  clean, searchable pages.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between rounded-lg border border-border/70 bg-background p-3 text-xs">
                <span className="font-medium text-foreground/80">Bio_Ch12_Scan.pdf</span>
                <span className="font-semibold text-teal-600 dark:text-teal-400">OCR Ready</span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08} className="md:col-span-4">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <Youtube className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">
                  YouTube Video Studio
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Turn hour-long recorded lectures into timestamped transcripts, clean chapters, and
                  indexed study material.
                </p>
              </div>
              <div className="mt-5 flex items-center gap-2 text-xs">
                <span className="rounded-md bg-primary/10 px-2.5 py-1 font-semibold text-primary">
                  04:18
                </span>
                <span className="truncate text-muted-foreground">
                  Eigenvalues &amp; Diagonalization
                </span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.12} className="md:col-span-4">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">Syllabus Planner</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Multi-subject timetable generator with ~18% revision reserve, rest days, and
                  missed-topic rescheduling.
                </p>
              </div>
              <div className="mt-5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-foreground/80">
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" /> AVL Tree Rotations
                  </span>
                  <span className="text-muted-foreground">Thu</span>
                </div>
                <div className="flex items-center justify-between text-foreground/80">
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal-500" /> Mock Revision Block
                  </span>
                  <span className="text-muted-foreground">Sun</span>
                </div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.06} className="md:col-span-6">
            <Link
              href="/notes-showcase"
              className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm hover:border-primary/40"
            >
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
                  <PenTool className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">
                  Handwritten Notes PDF Studio
                </h3>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                  Generate ruled, grid, or plain notebook pages in English or Hinglish with pure SVG
                  flowcharts, radial mind maps, and ReportLab vector PDF export.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between rounded-lg border border-border/70 bg-background p-3.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <Highlighter className="h-4 w-4 text-primary" />
                  <span className="font-medium text-foreground/80">
                    SVG diagrams + inline editor + PDF parity
                  </span>
                </div>
                <span className="font-semibold text-primary">Interactive Demo →</span>
              </div>
            </Link>
          </ScrollReveal>

          <ScrollReveal delay={0.1} className="md:col-span-6">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <MessageSquareText className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">
                  Grounded RAG Chat
                </h3>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                  Ask questions across your uploaded PDFs and video transcripts with streaming SSE
                  responses, inline page citations, and out-of-scope refusal.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background p-3.5 text-xs">
                <span className="truncate text-muted-foreground">
                  &ldquo;Explain Banker&apos;s Algorithm safety check with page sources...&rdquo;
                </span>
                <span className="shrink-0 rounded bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                  [p. 42]
                </span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.04} className="md:col-span-4">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">8-Mode Summarizer</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Distill any material into short briefs, chapter notes, formula sheets, or
                  last-minute revision guides.
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className="rounded-md bg-primary px-2.5 py-1 text-primary-foreground">
                  Formula Sheet
                </span>
                <span className="rounded-md bg-secondary px-2.5 py-1 text-muted-foreground">
                  Definitions
                </span>
                <span className="rounded-md bg-secondary px-2.5 py-1 text-muted-foreground">
                  Revision
                </span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08} className="md:col-span-4">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <CheckSquare className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">Adaptive Quiz</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Timed MCQs, True/False, and Short Answer drills with automatic grading and topic
                  breakdown.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between rounded-lg border border-border/70 bg-background p-3 text-xs">
                <span className="font-medium text-muted-foreground">Timed Mode</span>
                <span className="font-semibold text-primary">9/10 Correct</span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.12} className="md:col-span-4">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <Layers className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">
                  3D SM-2 Flashcards
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Spaced-repetition decks powered by SuperMemo-2 to schedule cards right before
                  forgetting.
                </p>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
                <span className="rounded-md bg-secondary py-1.5 text-muted-foreground">Again</span>
                <span className="rounded-md bg-primary/10 py-1.5 text-primary">Good (3d)</span>
                <span className="rounded-md bg-secondary py-1.5 text-muted-foreground">
                  Easy (7d)
                </span>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 4-Step Workflow Preview */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <ScrollReveal className="mx-auto mb-12 max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-primary">
            How it works
          </span>
          <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            From raw materials to exam mastery in four steps.
          </h2>
          <div className="mt-4">
            <Link href="/workflow" className="text-sm font-semibold text-primary hover:underline">
              Experience the interactive 3D Workflow Stack →
            </Link>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item, idx) => (
            <ScrollReveal key={item.step} delay={idx * 0.06}>
              <div className="bento-card h-full border border-border/80 bg-card p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-xs font-extrabold text-primary">
                    STEP {item.step}
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                </div>
                <h3 className="mt-3 font-heading text-base font-bold text-foreground">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* Tracking & Mastery CTA Band */}
      <section id="tracking" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <ScrollReveal>
          <div className="bento-card flex flex-col items-start justify-between gap-8 border border-border/80 bg-card p-8 shadow-sm sm:p-10 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Progress Tracking &amp; Focus Studio
              </span>
              <h2 className="mt-2 font-heading text-2xl font-extrabold text-foreground sm:text-3xl">
                Built to keep your study streaks and exam readiness visible.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Monitor weekly focus hours, built-in Pomodoro sprints, spaced-repetition due
                queues, and weak-topic analytics in one calm dashboard.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link href="/tracking">
                <Button size="lg" variant="outline">
                  Preview Analytics
                </Button>
              </Link>
              {isLoggedIn ? (
                <Link href="/dashboard">
                  <Button size="lg">
                    Open Dashboard <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <Link href="/signup">
                  <Button size="lg" variant="primary">
                    Start Studying Free <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </ScrollReveal>
      </section>
    </PublicShell>
  );
}
