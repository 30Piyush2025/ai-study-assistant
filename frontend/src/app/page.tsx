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
import {
  ScrollReveal,
  ParallaxLayer,
  PerspectiveUnfold,
  KineticTextReveal,
  VelocityMarquee,
} from "@/components/ui/ScrollEffects";
import { getAuthToken } from "@/lib/api";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Add Books or Videos",
    desc: "Upload textbooks, photo PDFs, or paste any YouTube lecture link in seconds.",
  },
  {
    step: "02",
    title: "Get Your Exam Timetable",
    desc: "Auto-build a balanced daily study plan with built-in revision & mock test days.",
  },
  {
    step: "03",
    title: "Make Notes & Clear Doubts",
    desc: "Create handwritten notebook PDFs, formula sheets, and ask your books any doubt.",
  },
  {
    step: "04",
    title: "Practice & Remember",
    desc: "Lock concepts into memory with timed practice tests and smart flip cards.",
  },
];

const MARQUEE_ROW_1 = [
  "Scan Books & PDFs",
  "YouTube Notes",
  "Exam Timetable",
  "Handwritten Notes Maker",
  "Ask Your Books (AI Tutor)",
];

const MARQUEE_ROW_2 = [
  "Quick Revision & Formulas",
  "Practice Tests",
  "Memory Flip Cards",
  "Focus Timer (Pomodoro)",
  "My Study Report",
];

export default function LandingPage() {
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    setIsLoggedIn(Boolean(getAuthToken()));
  }, []);

  return (
    <PublicShell>
      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-4 pb-10 pt-12 sm:px-6 lg:pb-16 lg:pt-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-primary">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              All-in-One Smart Study Workspace
            </div>

            <h1 className="font-heading text-4xl font-extrabold leading-[1.12] tracking-tight text-foreground sm:text-5xl lg:text-[3.25rem]">
              Study smarter with notes, timetables, and an AI tutor built for students.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Turn messy PDFs and YouTube lectures into handwritten notebook PDFs, clear your
              doubts directly from your books, and stay exam-ready without stress.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              {isLoggedIn ? (
                <Button size="lg" onClick={() => router.push("/dashboard")}>
                  Open Study Home <ArrowRight className="h-4 w-4" />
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
                      Explore Study Tools
                    </Button>
                  </Link>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-medium text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Private Student Account
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Works with PDFs &amp; YouTube
              </span>
            </div>
          </div>

          {/* 3D Scroll Perspective Unfold Hero Preview */}
          <div className="lg:col-span-6">
            <PerspectiveUnfold>
              <ParallaxLayer offset={28}>
                <div className="grid grid-cols-1 gap-4 rounded-2xl border border-border/80 bg-card/85 p-4 shadow-xl backdrop-blur-sm sm:grid-cols-2">
                  {/* Weekly Focus Card */}
                  <Link
                    href="/tracking"
                    className="bento-card block border border-border/80 bg-background p-5 shadow-sm hover:border-primary/40"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-semibold text-muted-foreground">Study Report</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                        <Flame className="h-3 w-3" />
                        12-day streak
                      </span>
                    </div>
                    <div className="mb-4 flex items-baseline gap-2">
                      <span className="font-heading text-3xl font-extrabold text-foreground">24.5h</span>
                      <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                        +18% this week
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
                        <span className="text-xs font-semibold text-muted-foreground">Exam Timetable</span>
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
                          Handwritten Notes Maker
                        </span>
                      </div>
                      <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                        Try Interactive Preview →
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
                        across resource allocation graphs &amp; flowcharts.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] font-semibold">
                        <span className="rounded bg-indigo-100 px-2 py-0.5 text-indigo-800">
                          Memory Flip Cards Linked
                        </span>
                        <span className="rounded bg-teal-100 px-2 py-0.5 text-teal-800">
                          Printable PDF Ready
                        </span>
                      </div>
                    </div>
                  </Link>
                </div>
              </ParallaxLayer>
            </PerspectiveUnfold>
          </div>
        </div>
      </section>

      {/* Dual-Direction Scroll-Velocity Marquee */}
      <section className="border-y border-border/60 bg-card/40 py-6">
        <VelocityMarquee items={MARQUEE_ROW_1} baseVelocity={4} />
        <VelocityMarquee items={MARQUEE_ROW_2} baseVelocity={4} reverse />
      </section>

      {/* Kinetic Word-by-Word Scrollytelling Statement */}
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="mb-3 text-xs font-bold uppercase tracking-widest text-primary">
          Built For Clarity
        </div>
        <KineticTextReveal
          text="Stop wasting hours jumping between messy PDFs, long lecture videos, and scattered notebooks. Scan your books, build an exam timetable, clear doubts with exact page numbers, and practice until every chapter sticks."
          className="font-heading text-2xl font-extrabold leading-snug tracking-tight text-foreground sm:text-4xl"
        />
      </section>

      {/* 8 Student-Friendly Study Tools Bento Grid */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <ScrollReveal className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Simple, Clear Study Tools
            </span>
            <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Everything a student needs in one organized workspace.
            </h2>
          </div>
          <Link href="/features">
            <Button variant="outline" size="sm">
              Open Horizontal Tool Reel <ArrowRight className="h-3.5 w-3.5" />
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
                <h3 className="font-heading text-lg font-bold text-foreground">
                  Scan Books &amp; PDFs
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Upload textbooks or photo PDFs to automatically extract clean, searchable text.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between rounded-lg border border-border/70 bg-background p-3 text-xs">
                <span className="font-medium text-foreground/80">Bio_Ch12_Scan.pdf</span>
                <span className="font-semibold text-teal-600 dark:text-teal-400">Text Ready</span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.08} className="md:col-span-4">
            <div className="bento-card flex h-full flex-col justify-between border border-border/80 bg-card p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <Youtube className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-foreground">YouTube Notes</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Paste any YouTube lecture link to get instant transcripts with timestamps.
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
                <h3 className="font-heading text-lg font-bold text-foreground">Exam Timetable</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Turn your syllabus &amp; exam date into a daily timetable with revision &amp; rest
                  days.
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
                    <span className="h-1.5 w-1.5 rounded-full bg-teal-500" /> Mock Revision Day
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
                  Handwritten Notes Maker
                </h3>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                  Create realistic ruled, grid, or plain notebook pages in English or Hinglish with
                  flowcharts, mind maps, and printable PDFs.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between rounded-lg border border-border/70 bg-background p-3.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <Highlighter className="h-4 w-4 text-primary" />
                  <span className="font-medium text-foreground/80">
                    Diagrams + inline editor + PDF export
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
                  Ask Your Books (AI Tutor)
                </h3>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                  Ask any doubt from your uploaded PDFs and video lectures and get answers with
                  exact page numbers.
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
                <h3 className="font-heading text-lg font-bold text-foreground">
                  Quick Revision &amp; Formulas
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Get 1-page chapter summaries, key definitions, or formula sheets in 1 click.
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
                  Short Notes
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
                <h3 className="font-heading text-lg font-bold text-foreground">Practice Tests</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Take timed MCQs, True/False, and short-answer drills with instant explanations.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between rounded-lg border border-border/70 bg-background p-3 text-xs">
                <span className="font-medium text-muted-foreground">Timed Mock</span>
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
                  Memory Flip Cards
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Smart flip cards that schedule revisions right before you forget a topic.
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
            How It Works
          </span>
          <h2 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            From raw textbooks to exam confidence in four simple steps.
          </h2>
          <div className="mt-4">
            <Link href="/workflow" className="text-sm font-semibold text-primary hover:underline">
              See the 3D Scroll Timeline →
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

      {/* Tracking & Focus CTA */}
      <section id="tracking" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <ScrollReveal>
          <div className="bento-card flex flex-col items-start justify-between gap-8 border border-border/80 bg-card p-8 shadow-sm sm:p-10 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                My Study Report &amp; Focus Timer
              </span>
              <h2 className="mt-2 font-heading text-2xl font-extrabold text-foreground sm:text-3xl">
                Track every study hour, focus sprint, and weak chapter effortlessly.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Use the built-in 25-minute Focus Timer with calming sounds and watch your weekly
                study chart grow automatically.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Link href="/tracking">
                <Button size="lg" variant="outline">
                  View Study Report Demo
                </Button>
              </Link>
              {isLoggedIn ? (
                <Link href="/dashboard">
                  <Button size="lg">
                    Open Study Home <ArrowRight className="h-4 w-4" />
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
