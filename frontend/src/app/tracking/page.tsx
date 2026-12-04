"use client";

import React from "react";
import Link from "next/link";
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
import { ScrollReveal, ParallaxLayer } from "@/components/ui/ScrollEffects";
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

export default function TrackingShowcasePage() {
  return (
    <PublicShell>
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 lg:pt-16">
        <ScrollReveal className="max-w-3xl space-y-4">
          <Badge variant="success">Study Analytics &amp; Focus Telemetry</Badge>
          <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            Every study hour, quiz attempt, and SM-2 card tracked cleanly.
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
            Stay ahead of exam deadlines with live study-hour charts, built-in Pomodoro sprints,
            weak-topic detection below 70%, and SuperMemo-2 retention intervals.
          </p>
        </ScrollReveal>

        {/* Top KPI Bento Row */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Weekly Focus", val: "24.5h", badge: "+18% trend", icon: Clock, tone: "bg-primary/10 text-primary" },
            { label: "Active Streak", val: "12 days", badge: "Personal best: 19", icon: Flame, tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
            { label: "Syllabus Ready", val: "84%", badge: "18% revision buffer", icon: Target, tone: "bg-teal-500/10 text-teal-600 dark:text-teal-400" },
            { label: "SM-2 Retention", val: "92%", badge: "Due cards queued", icon: Layers, tone: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
          ].map((kpi, idx) => {
            const Icon = kpi.icon;
            return (
              <ScrollReveal key={kpi.label} delay={idx * 0.06}>
                <div className="bento-card flex flex-col justify-between gap-3 border border-border/80 bg-card p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {kpi.label}
                    </span>
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${kpi.tone}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-heading text-3xl font-extrabold">{kpi.val}</span>
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {kpi.badge}
                    </span>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>

        {/* Middle Telemetry Grid */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <ScrollReveal className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm lg:col-span-7">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="font-heading text-lg font-bold">Weekly Study Momentum</h2>
                <p className="text-xs text-muted-foreground">
                  Peak focus logged on Thursday (5.2h)
                </p>
              </div>
              <Badge variant="indigo">Live Telemetry</Badge>
            </div>

            <div className="grid h-52 grid-cols-7 items-end gap-3 pt-4">
              {WEEKLY_DATA.map((d) => (
                <div key={d.day} className="flex h-full flex-col items-center justify-end gap-2">
                  <span className={d.peak ? "text-xs font-bold text-primary" : "text-xs text-muted-foreground"}>
                    {d.hrs}h
                  </span>
                  <div
                    className={
                      d.peak
                        ? "w-full max-w-[40px] rounded-lg bg-primary shadow-sm transition-all"
                        : "w-full max-w-[40px] rounded-lg bg-primary/20 transition-all hover:bg-primary/40"
                    }
                    style={{ height: `${d.pct}%` }}
                  />
                  <span className={d.peak ? "text-xs font-bold text-primary" : "text-xs text-muted-foreground"}>
                    {d.day}
                  </span>
                </div>
              ))}
            </div>
          </ScrollReveal>

          <ParallaxLayer offset={20} className="lg:col-span-5">
            <ScrollReveal delay={0.1} className="space-y-4 rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Timer className="h-5 w-5 text-primary" />
                  <h2 className="font-heading text-lg font-bold">Focus Studio &amp; Weak-Topic Radar</h2>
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
                    <AlertTriangle className="h-3.5 w-3.5" /> Dynamic Programming (Flagged &lt;70%)
                  </span>
                  <span>62%</span>
                </div>
                <ProgressBar value={62} />
              </div>

              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>25m / 5m Pomodoro Focus Studio saves directly to your log</span>
                </div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  <span>Full session edit/delete CRUD and quiz trend line chart</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <Link href="/focus" className="flex-1">
                  <Button className="w-full">
                    Launch Focus Studio <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/progress" className="flex-1">
                  <Button variant="outline" className="w-full">
                    Open Progress Tracker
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
