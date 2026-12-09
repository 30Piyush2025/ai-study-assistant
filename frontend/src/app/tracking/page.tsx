"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform, useSpring } from "framer-motion";
import {
  TrendingUp,
  Clock,
  Flame,
  Target,
  Timer,
  Layers,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { ScrollReveal, ParallaxLayer, AnimatedCounter } from "@/components/ui/ScrollEffects";
import { Badge, Button, ProgressBar } from "@/components/ui/primitives";

const WEEKLY_DATA = [
  { day: "Mon", hrs: 2.8, pct: 54 },
  { day: "Tue", hrs: 3.4, pct: 65 },
  { day: "Wed", hrs: 2.1, pct: 40 },
  { day: "Thu", hrs: 5.2, pct: 100, peak: true },
  { day: "Fri", hrs: 4.0, pct: 77 },
  { day: "Sat", hrs: 3.8, pct: 73 },
  { day: "Sun", hrs: 3.2, pct: 62 },
];

function ScrollBarColumn({
  day,
  hrs,
  pct,
  peak,
  progress,
}: {
  day: string;
  hrs: number;
  pct: number;
  peak?: boolean;
  progress: ReturnType<typeof useSpring>;
}) {
  const scaleY = useTransform(progress, [0, 1], [0.15, 1]);

  return (
    <div className="flex h-full flex-col items-center justify-end gap-2">
      <span className={peak ? "text-xs font-bold text-primary" : "text-xs text-muted-foreground"}>
        {hrs}h
      </span>
      <div className="flex h-full w-full items-end justify-center">
        <motion.div
          style={{ height: `${pct}%`, scaleY, transformOrigin: "bottom" }}
          className={
            peak
              ? "w-full max-w-[40px] rounded-lg bg-primary shadow-sm"
              : "w-full max-w-[40px] rounded-lg bg-primary/25 transition-colors hover:bg-primary/45"
          }
        />
      </div>
      <span className={peak ? "text-xs font-bold text-primary" : "text-xs text-muted-foreground"}>
        {day}
      </span>
    </div>
  );
}

export default function TrackingShowcasePage() {
  const chartRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: chartRef,
    offset: ["start 90%", "center 45%"],
  });
  const smoothChartProgress = useSpring(scrollYProgress, { stiffness: 150, damping: 24 });

  return (
    <PublicShell>
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 lg:pt-16">
        <ScrollReveal className="max-w-3xl space-y-4">
          <Badge variant="success">My Study Report &amp; Focus Timer</Badge>
          <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            Every study hour, test score, and flip card tracked cleanly.
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
            Scroll down to see your numbers roll up and weekly study bars grow dynamically—stay
            ahead of exam deadlines with Focus Timer sprints and weak-chapter alerts.
          </p>
        </ScrollReveal>

        {/* Top KPI Bento Row with Animated Counters */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScrollReveal delay={0}>
            <div className="bento-card flex flex-col justify-between gap-3 border border-border/80 bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Weekly Focus
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-heading text-3xl font-extrabold">
                  <AnimatedCounter value={24.5} decimals={1} suffix="h" />
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  +18% trend
                </span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.06}>
            <div className="bento-card flex flex-col justify-between gap-3 border border-border/80 bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Active Streak
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Flame className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-heading text-3xl font-extrabold">
                  <AnimatedCounter value={12} suffix=" days" />
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  Best: 19 days
                </span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.12}>
            <div className="bento-card flex flex-col justify-between gap-3 border border-border/80 bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Syllabus Ready
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <Target className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-heading text-3xl font-extrabold">
                  <AnimatedCounter value={84} suffix="%" />
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  18% mock buffer
                </span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.18}>
            <div className="bento-card flex flex-col justify-between gap-3 border border-border/80 bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Memory Recall
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
                  <Layers className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-heading text-3xl font-extrabold">
                  <AnimatedCounter value={92} suffix="%" />
                </span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  Flip cards due
                </span>
              </div>
            </div>
          </ScrollReveal>
        </div>

        {/* Scroll-Driven Bar Growth + Weak-Topic Radar */}
        <div ref={chartRef} className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm lg:col-span-7">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="font-heading text-lg font-bold">Weekly Study Momentum</h2>
                <p className="text-xs text-muted-foreground">
                  Bars grow dynamically as you scroll (Peak: Thursday 5.2h)
                </p>
              </div>
              <Badge variant="indigo">Live Telemetry</Badge>
            </div>

            <div className="grid h-56 grid-cols-7 items-end gap-3 pt-4">
              {WEEKLY_DATA.map((d) => (
                <ScrollBarColumn
                  key={d.day}
                  day={d.day}
                  hrs={d.hrs}
                  pct={d.pct}
                  peak={d.peak}
                  progress={smoothChartProgress}
                />
              ))}
            </div>
          </div>

          <ParallaxLayer offset={24} className="lg:col-span-5">
            <ScrollReveal delay={0.1} className="space-y-4 rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Timer className="h-5 w-5 text-primary" />
                  <h2 className="font-heading text-lg font-bold">Focus Timer &amp; Weak Chapters</h2>
                </div>
              </div>

              <div className="space-y-3 rounded-xl bg-background/80 p-4">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Operating Systems · Deadlocks</span>
                  <span className="text-teal-600 dark:text-teal-400">88% mastery</span>
                </div>
                <ProgressBar value={88} />

                <div className="flex items-center justify-between pt-2 text-xs font-semibold">
                  <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5" /> Dynamic Programming (&lt;70% alert)
                  </span>
                  <span>62%</span>
                </div>
                <ProgressBar value={62} />
              </div>

              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>25m / 5m Focus Timer saves directly to My Study Report</span>
                </div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  <span>Full session edit/delete and Practice Test score trend chart</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <Link href="/focus" className="flex-1">
                  <Button className="w-full">
                    Open Focus Timer <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/progress" className="flex-1">
                  <Button variant="outline" className="w-full">
                    Open My Study Report
                  </Button>
                </Link>
              </div>
            </ScrollReveal>
          </ParallaxLayer>
        </div>
      </section>
    </PublicShell>
  );
}
