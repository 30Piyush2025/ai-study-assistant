"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  CheckCircle2,
  CircleDashed,
  CalendarDays,
  FileText,
  PenTool,
  MessageSquareText,
  CheckSquare,
  Layers,
  CalendarClock,
  ScanText,
  Youtube,
  FolderOpen,
  ArrowRight,
  Sparkles,
  BookOpen,
  History,
  Play,
  Upload,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { api, getAuthToken } from "@/lib/api";
import { DashboardData } from "@/lib/types";
import { Card, Badge, ProgressBar, Button, EmptyState, useToast } from "@/components/ui/primitives";
import { ScrollReveal } from "@/components/ui/ScrollEffects";
import { formatDate } from "@/lib/utils";

export default function DashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const loadDashboard = (silent = false) => {
    if (!silent) setLoading(true);
    api
      .get<DashboardData>("/api/dashboard")
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: Error) => {
        if (!silent) setError(err.message);
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  };

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace("/login");
      return;
    }
    loadDashboard();
  }, [router]);

  const toggleScheduleDone = async (id: number, currentStatus: string) => {
    if (togglingId === id) return;
    const nextStatus = currentStatus === "completed" ? "pending" : "completed";
    setTogglingId(id);
    // Optimistically reflect status without wiping page to skeleton
    setData((prev) =>
      prev
        ? {
            ...prev,
            today_schedule: prev.today_schedule.map((s) =>
              s.id === id ? { ...s, status: nextStatus } : s
            ),
          }
        : prev
    );
    try {
      await api.patch(`/api/schedule/${id}`, { status: nextStatus });
      toast(
        nextStatus === "completed" ? "Study session marked completed!" : "Marked pending.",
        "success"
      );
      loadDashboard(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update session", "error");
      loadDashboard(true);
    } finally {
      setTogglingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-40 animate-pulse rounded-xl bg-card/70" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="h-28 animate-pulse bg-card/60 p-5" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        icon={<Sparkles className="h-6 w-6" />}
        title="Unable to connect to Backend API"
        description={error || "Start the FastAPI backend on port 8000 and refresh this page."}
        action={<Button onClick={() => loadDashboard(false)}>Retry Connection</Button>}
      />
    );
  }

  const { kpis } = data;
  const recentSessions = data.recent_sessions || [];

  const quickTools = [
    {
      href: "/scanner",
      label: "Scan Books & PDFs",
      desc: "Upload textbooks or photo PDFs to extract readable text",
      icon: ScanText,
      color: "bg-primary/10 text-primary",
    },
    {
      href: "/video",
      label: "YouTube Notes",
      desc: "Paste any YouTube lecture to get instant text & notes",
      icon: Youtube,
      color: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    },
    {
      href: "/planner",
      label: "Exam Timetable",
      desc: "Turn your syllabus & exam date into a daily timetable",
      icon: CalendarClock,
      color: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    },
    {
      href: "/notes",
      label: "Handwritten Notes Maker",
      desc: "Create realistic notebook pages & printable PDFs",
      icon: PenTool,
      color: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    },
    {
      href: "/chat",
      label: "Ask Your Books",
      desc: "Ask doubts & get answers with exact textbook pages",
      icon: MessageSquareText,
      color: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
    },
    {
      href: "/summarizer",
      label: "Quick Revision & Formulas",
      desc: "Get 1-page summaries, key definitions & formulas",
      icon: FileText,
      color: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
    },
    {
      href: "/quiz",
      label: "Practice Tests",
      desc: "Take timed MCQs & chapter tests with solutions",
      icon: CheckSquare,
      color: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    },
    {
      href: "/flashcards",
      label: "Memory Flip Cards",
      desc: "Smart revision cards that remind you before forgetting",
      icon: Layers,
      color: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Gradient Bento Welcome Banner (Stitch Dashboard) */}
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#4F46E5] via-indigo-600 to-violet-600 p-6 text-white shadow-sm lg:p-8">
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex max-w-2xl flex-col gap-2">
            <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide backdrop-blur-sm">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>
                {kpis.upcoming_exam_date
                  ? `Upcoming Exam: ${kpis.upcoming_exam_title} on ${formatDate(kpis.upcoming_exam_date)} (${kpis.days_until_exam} days left)`
                  : "Academic Bento Workspace · Live Study Telemetry"}
              </span>
            </div>
            <h2 className="font-heading text-2xl font-bold tracking-tight lg:text-3xl">
              Welcome back, {data.user.name}. Ready to master today&apos;s goals?
            </h2>
            <p className="text-sm text-indigo-100 lg:text-base">
              You&apos;ve completed {kpis.overall_progress_percentage}% of your syllabus topics across{" "}
              {kpis.total_study_hours}h of logged study time.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link
              href="/focus"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#4F46E5] shadow-sm transition-all duration-200 hover:bg-indigo-50 active:scale-[0.98]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Focus Timer</span>
            </Link>
            <Link
              href="/scanner"
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition-all duration-200 hover:bg-white/25 active:scale-[0.98]"
            >
              <Upload className="h-4 w-4" />
              <span>Scan Book / PDF</span>
            </Link>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-indigo-300/20 blur-xl" />
      </section>

      {/* 2. 4 Crisp KPI Bento Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="bento-card flex flex-col justify-between gap-3 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Total Hours Studied
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-heading text-3xl font-bold text-foreground">
              {kpis.total_study_hours}h
            </span>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
              Logged Focus
            </span>
          </div>
        </Card>

        <Card className="bento-card flex flex-col justify-between gap-3 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Topics Progress
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="font-heading text-3xl font-bold text-foreground">
                {kpis.completed_topics}{" "}
                <span className="text-base font-medium text-muted-foreground">
                  / {kpis.completed_topics + kpis.pending_topics}
                </span>
              </span>
              <span className="text-xs font-bold text-primary">
                {kpis.overall_progress_percentage}%
              </span>
            </div>
            <ProgressBar value={kpis.overall_progress_percentage} />
          </div>
        </Card>

        <Card className="bento-card flex flex-col justify-between gap-3 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Quiz Performance
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <CheckSquare className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-heading text-3xl font-bold text-foreground">
              {kpis.avg_quiz_score}%
            </span>
            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
              {kpis.total_quizzes_taken} attempts
            </span>
          </div>
        </Card>

        <Card className="bento-card flex flex-col justify-between gap-3 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Exam Countdown
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <CalendarDays className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-heading text-3xl font-bold text-foreground">
              {kpis.days_until_exam !== null ? `${kpis.days_until_exam}d` : "Not set"}
            </span>
            <span className="truncate rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              {kpis.upcoming_exam_date ? formatDate(kpis.upcoming_exam_date) : "Set in Planner"}
            </span>
          </div>
        </Card>
      </section>

      {/* 3. Middle 2-Column Bento Row: Weekly Study Hours + Today's Schedule */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="flex flex-col justify-between gap-4 p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-heading text-lg font-bold text-foreground">
                Weekly Study Hours
              </h3>
              <p className="text-xs text-muted-foreground">
                Daily study momentum over the last 7 days
              </p>
            </div>
            <Link
              href="/progress"
              className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
            >
              Log Hours &amp; Analytics →
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly_activity}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="day" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} unit="h" />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                  }}
                />
                <Bar dataKey="hours" fill="#4F46E5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="flex flex-col gap-4 p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-heading text-lg font-bold text-foreground">
                Today&apos;s Study Schedule
              </h3>
              <p className="text-xs text-muted-foreground">
                {data.today_schedule.length} planned blocks · click to toggle done
              </p>
            </div>
            <Link href="/planner" className="text-xs font-semibold text-primary hover:underline">
              View Planner →
            </Link>
          </div>

          {data.today_schedule.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              <span>
                No sessions scheduled today. Add a syllabus in{" "}
                <Link href="/planner" className="font-semibold text-primary underline">
                  Study Planner
                </Link>
                .
              </span>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {data.today_schedule.map((item) => (
                <button
                  key={item.id}
                  onClick={() => toggleScheduleDone(item.id, item.status)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl bg-background/80 p-3 text-left transition-colors hover:bg-secondary"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {item.status === "completed" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                    ) : (
                      <CircleDashed className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={
                          item.status === "completed"
                            ? "truncate text-sm font-semibold text-muted-foreground line-through"
                            : "truncate text-sm font-semibold text-foreground"
                        }
                      >
                        {item.title}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.start_time} · {item.duration_hours}h
                      </div>
                    </div>
                  </div>
                  <Badge variant={item.session_type === "study" ? "indigo" : "warning"}>
                    {item.session_type}
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </Card>
      </section>

      {/* 4. 8-Card Bento Grid Quick Study Tool Launchers */}
      <ScrollReveal className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="font-heading text-lg font-bold text-foreground">
            Your Study Tools
          </h3>
          <span className="text-xs font-medium text-muted-foreground">
            8 AI-powered studio modules
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quickTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="bento-card group flex flex-col justify-between gap-4 border border-border/80 bg-card p-5 shadow-sm hover:border-primary/40 hover:shadow-md active:scale-[0.98]"
              >
                <div className="flex items-start justify-between">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tool.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground/50 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
                <div>
                  <h4 className="font-heading text-sm font-bold text-foreground group-hover:text-primary">
                    {tool.label}
                  </h4>
                  <p className="mt-1 text-xs text-muted-foreground">{tool.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </ScrollReveal>

      {/* 5. Bottom 3-Column Activity Bento Row */}
      <ScrollReveal delay={0.08} className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              <h3 className="font-heading text-base font-bold">Previously Studied</h3>
            </div>
            <Link href="/progress" className="text-xs font-semibold text-primary hover:underline">
              All History →
            </Link>
          </div>
          {recentSessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No study sessions logged yet. Log sessions in Progress Tracker.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recentSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between rounded-xl bg-background/80 p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">
                      {sess.topic_title || sess.subject_name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {sess.subject_name} · {formatDate(sess.session_date)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant="indigo">{sess.activity_type}</Badge>
                    <span className="text-xs font-bold">
                      {(sess.duration_minutes / 60).toFixed(1)}h
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-bold">Recent Scans &amp; Videos</h3>
            <Link
              href="/materials"
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <FolderOpen className="h-3.5 w-3.5" /> Library
            </Link>
          </div>
          {data.recent_documents.length === 0 ? (
            <p className="text-xs text-muted-foreground">No scanned documents or videos yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.recent_documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between rounded-xl bg-background/80 p-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {doc.source_type === "youtube" ? (
                      <Youtube className="h-4 w-4 shrink-0 text-rose-500" />
                    ) : (
                      <BookOpen className="h-4 w-4 shrink-0 text-primary" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{doc.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {doc.subject} · {doc.word_count} words
                      </div>
                    </div>
                  </div>
                  <Badge variant={doc.ocr_used ? "warning" : "default"}>
                    {doc.ocr_used ? "OCR" : doc.source_type.toUpperCase()}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-bold">Recent Handwritten Notes</h3>
            <Link
              href="/notes"
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Studio <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {data.recent_notes.length === 0 ? (
            <p className="text-xs text-muted-foreground">No handwritten notes generated yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.recent_notes.map((note) => (
                <div
                  key={note.id}
                  className="flex items-center justify-between rounded-xl bg-background/80 p-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PenTool className="h-4 w-4 shrink-0 text-violet-500" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{note.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {note.subject} · {note.paper_style}
                      </div>
                    </div>
                  </div>
                  <Badge variant="indigo">{note.language}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </ScrollReveal>
    </div>
  );
}
