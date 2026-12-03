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
import { formatDate } from "@/lib/utils";

export default function DashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = () => {
    setLoading(true);
    api
      .get<DashboardData>("/api/dashboard")
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace("/login");
      return;
    }
    loadDashboard();
  }, [router]);

  const toggleScheduleDone = async (id: number, currentStatus: string) => {
    const nextStatus = currentStatus === "completed" ? "pending" : "completed";
    try {
      await api.patch(`/api/schedule/${id}`, { status: nextStatus });
      toast(nextStatus === "completed" ? "Study session marked completed!" : "Marked pending.", "success");
      loadDashboard();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update session", "error");
    }
  };

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="h-28 animate-pulse bg-card/60 p-5" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        icon={<Sparkles className="h-6 w-6" />}
        title="Unable to connect to Backend API"
        description={error || "Start the FastAPI backend on port 8000 and refresh this page."}
        action={<Button onClick={loadDashboard}>Retry Connection</Button>}
      />
    );
  }

  const { kpis } = data;
  const recentSessions = data.recent_sessions || [];

  const quickTools = [
    { href: "/scanner", label: "Doc Scanner", desc: "PDF & OCR scan", icon: ScanText, color: "text-[#3B6CE8] bg-[#3B6CE8]/10" },
    { href: "/video", label: "Video Lectures", desc: "YouTube transcripts", icon: Youtube, color: "text-[#C04A44] bg-[#C04A44]/10" },
    { href: "/planner", label: "Study Planner", desc: "Syllabus timetable", icon: CalendarClock, color: "text-[#C96442] bg-[#C96442]/10" },
    { href: "/notes", label: "Handwritten Notes", desc: "Notebook PDF studio", icon: PenTool, color: "text-[#7C5BA6] bg-[#7C5BA6]/10" },
    { href: "/chat", label: "Ask Documents", desc: "Grounded RAG chat", icon: MessageSquareText, color: "text-[#2F7D63] bg-[#2F7D63]/10" },
    { href: "/summarizer", label: "AI Summarizer", desc: "8 revision formats", icon: FileText, color: "text-[#B4761E] bg-[#B4761E]/10" },
    { href: "/quiz", label: "Quiz Generator", desc: "MCQs & exam prep", icon: CheckSquare, color: "text-[#C04A44] bg-[#C04A44]/10" },
    { href: "/flashcards", label: "Flashcards", desc: "Active recall deck", icon: Layers, color: "text-[#2B7A78] bg-[#2B7A78]/10" },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-gradient-to-r from-[#C96442]/8 via-[#3B6CE8]/5 to-card p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <Badge variant="indigo">Personal Study Dashboard</Badge>
          <h2 className="mt-2 text-2xl font-bold tracking-tight">
            Welcome back, {data.user.name}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {kpis.upcoming_exam_date
              ? `Next exam (${kpis.upcoming_exam_title}): ${formatDate(kpis.upcoming_exam_date)} (${kpis.days_until_exam} days remaining)`
              : "Review your study hours, pick up where you left off, or launch a dedicated study tool below."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/scanner">
            <Button variant="primary">
              <ScanText className="h-4 w-4" />
              Scan Document
            </Button>
          </Link>
          <Link href="/video">
            <Button variant="outline">
              <Youtube className="h-4 w-4" />
              Study Video
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>TOTAL HOURS STUDIED</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-3xl font-bold">{kpis.total_study_hours}h</div>
          <p className="mt-1 text-xs text-muted-foreground">Logged across sessions &amp; completed blocks</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>TOPICS PROGRESS</span>
            <CheckCircle2 className="h-4 w-4 text-[#2F7D63]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold">{kpis.overall_progress_percentage}%</span>
            <span className="text-xs text-muted-foreground">
              ({kpis.completed_topics} done / {kpis.pending_topics} pending)
            </span>
          </div>
          <ProgressBar value={kpis.overall_progress_percentage} className="mt-3" />
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>QUIZ PERFORMANCE</span>
            <CheckSquare className="h-4 w-4 text-[#B4761E]" />
          </div>
          <div className="mt-2 text-3xl font-bold">{kpis.avg_quiz_score}%</div>
          <p className="mt-1 text-xs text-muted-foreground">
            Across {kpis.total_quizzes_taken} recorded quiz attempt(s)
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>UPCOMING EXAM</span>
            <CalendarDays className="h-4 w-4 text-[#C04A44]" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {kpis.days_until_exam !== null ? `${kpis.days_until_exam} days` : "Not set"}
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {kpis.upcoming_exam_date ? formatDate(kpis.upcoming_exam_date) : "Add syllabus in Study Planner"}
          </p>
        </Card>
      </div>

      {/* Quick Access Feature Pages */}
      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Feature Pages
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-4">
          {quickTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link key={tool.href} href={tool.href}>
                <Card className="group flex h-full items-center gap-3.5 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tool.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold group-hover:text-primary">{tool.label}</div>
                    <div className="truncate text-xs text-muted-foreground">{tool.desc}</div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Weekly Chart + What You Studied Previously */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold">How Many Hours You&apos;re Studying</h3>
              <p className="text-xs text-muted-foreground">Daily study hours over the last 7 days</p>
            </div>
            <Link href="/progress" className="text-xs font-medium text-primary hover:underline">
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
                <Bar dataKey="hours" fill="#C96442" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              <div>
                <h3 className="text-base font-semibold">Previously Studied Topics</h3>
                <p className="text-xs text-muted-foreground">Your recent study sessions</p>
              </div>
            </div>
            <Link href="/progress" className="text-xs font-medium text-primary hover:underline">
              All History →
            </Link>
          </div>

          {recentSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No study sessions logged yet. Log what you studied in{" "}
              <Link href="/progress" className="text-primary underline">
                Progress Tracker
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between rounded-xl border border-border p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {sess.topic_title || sess.subject_name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {sess.subject_name} · {formatDate(sess.session_date)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant="indigo">{sess.activity_type}</Badge>
                    <span className="text-xs font-semibold">
                      {(sess.duration_minutes / 60).toFixed(1)}h
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Today's Schedule + Recent Materials + Recent Notes */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold">Today&apos;s Schedule</h3>
              <p className="text-xs text-muted-foreground">Click to toggle done</p>
            </div>
            <Link href="/planner" className="text-xs font-medium text-primary hover:underline">
              Planner →
            </Link>
          </div>

          {data.today_schedule.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
              No sessions scheduled today. Add a syllabus in{" "}
              <Link href="/planner" className="text-primary underline">
                Study Planner
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-2">
              {data.today_schedule.map((item) => (
                <button
                  key={item.id}
                  onClick={() => toggleScheduleDone(item.id, item.status)}
                  className="flex w-full items-start gap-2.5 rounded-xl border border-border p-3 text-left transition-colors hover:bg-accent/60"
                >
                  {item.status === "completed" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F7D63]" />
                  ) : (
                    <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className={
                        item.status === "completed"
                          ? "truncate text-sm font-medium line-through opacity-60"
                          : "truncate text-sm font-medium"
                      }
                    >
                      {item.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{item.start_time}</span>
                      <span>·</span>
                      <span>{item.duration_hours}h</span>
                      <Badge variant={item.session_type === "study" ? "indigo" : "warning"}>
                        {item.session_type}
                      </Badge>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold">Recent Scans &amp; Videos</h3>
            <Link href="/materials" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              <FolderOpen className="h-3.5 w-3.5" /> Library
            </Link>
          </div>
          {data.recent_documents.length === 0 ? (
            <p className="text-xs text-muted-foreground">No scanned documents or videos yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.recent_documents.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {doc.source_type === "youtube" ? (
                      <Youtube className="h-4 w-4 shrink-0 text-[#C04A44]" />
                    ) : (
                      <BookOpen className="h-4 w-4 shrink-0 text-[#3B6CE8]" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{doc.title}</div>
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
            <h3 className="text-base font-semibold">Recent Handwritten Notes</h3>
            <Link href="/notes" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Studio <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {data.recent_notes.length === 0 ? (
            <p className="text-xs text-muted-foreground">No handwritten notes generated yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.recent_notes.map((note) => (
                <div key={note.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PenTool className="h-4 w-4 shrink-0 text-[#7C5BA6]" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{note.title}</div>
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
      </div>
    </div>
  );
}
