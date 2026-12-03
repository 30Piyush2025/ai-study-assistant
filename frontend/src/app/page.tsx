"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  ScanText,
  Youtube,
  CalendarClock,
  PenTool,
  MessageSquareText,
  FileText,
  CheckSquare,
  Layers,
  TrendingUp,
  ArrowRight,
  Sun,
  Moon,
  BookOpen,
  Clock,
  CheckCircle2,
  LogOut,
  LayoutDashboard,
} from "lucide-react";
import { Button, Card, Badge } from "@/components/ui/primitives";
import { useTheme } from "@/components/layout/ThemeProvider";
import { getAuthToken, setAuthToken } from "@/lib/api";

const FEATURES = [
  {
    icon: ScanText,
    title: "PDF & OCR Document Scanner",
    desc: "Upload textbooks or image-only scanned PDFs. Automatic Tesseract OCR extracts clean, searchable text page by page.",
    accent: "text-[#3B6CE8] bg-[#3B6CE8]/10",
    tag: "Dedicated /scanner page",
  },
  {
    icon: Youtube,
    title: "YouTube Video Lecture Studio",
    desc: "Paste any YouTube lecture URL to extract timestamped transcripts, clean insights, and study-ready material.",
    accent: "text-[#C04A44] bg-[#C04A44]/10",
    tag: "Dedicated /video page",
  },
  {
    icon: CalendarClock,
    title: "Syllabus-to-Timetable Planner",
    desc: "Convert your exam syllabus and target date into a daily timetable with difficulty weighting and revision buffers.",
    accent: "text-[#C96442] bg-[#C96442]/10",
    tag: "Dedicated /planner page",
  },
  {
    icon: PenTool,
    title: "AI Handwritten Notes Studio",
    desc: "Generate ruled, grid, or plain notebook pages with flowcharts, mind maps, formulas, and downloadable PDFs.",
    accent: "text-[#7C5BA6] bg-[#7C5BA6]/10",
    tag: "Dedicated /notes page",
  },
  {
    icon: MessageSquareText,
    title: "Grounded RAG Document Chat",
    desc: "Ask questions across your uploaded PDFs and video lectures and receive cited answers with exact pages and timestamps.",
    accent: "text-[#2F7D63] bg-[#2F7D63]/10",
    tag: "Dedicated /chat page",
  },
  {
    icon: FileText,
    title: "8-Mode AI Summarizer",
    desc: "Produce short briefs, chapter notes, formula sheets, or last-minute revision guides and export directly to PDF.",
    accent: "text-[#B4761E] bg-[#B4761E]/10",
    tag: "Dedicated /summarizer page",
  },
  {
    icon: CheckSquare,
    title: "Adaptive Quiz Generator",
    desc: "Practice timed MCQs, True/False, Fill-in-the-Blanks, and Short Answer questions with automatic grading.",
    accent: "text-[#C04A44] bg-[#C04A44]/10",
    tag: "Dedicated /quiz page",
  },
  {
    icon: Layers,
    title: "3D Active-Recall Flashcards",
    desc: "Flip through AI-generated study cards, filter by topic, and mark cards as Known or Need Revision.",
    accent: "text-[#2B7A78] bg-[#2B7A78]/10",
    tag: "Dedicated /flashcards page",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Create Your Student Account",
    desc: "Sign up or log in from the top right corner to keep your study hours, scanned materials, notes, and quiz progress saved in your personal workspace.",
  },
  {
    step: "02",
    title: "Scan PDFs or Add Video Lectures",
    desc: "Open the Scanner page to upload PDFs or scanned books with OCR, or open the Video page to pull transcripts from YouTube lectures.",
  },
  {
    step: "03",
    title: "Plan, Generate Notes & Practice",
    desc: "Build your syllabus timetable, generate handwritten notebook PDFs, chat with your documents, and test yourself with quizzes and flashcards.",
  },
  {
    step: "04",
    title: "Track Hours & Previously Studied Topics",
    desc: "Your personal Dashboard tracks total hours studied, weekly momentum, and everything you studied previously in one clear place.",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    setIsLoggedIn(Boolean(getAuthToken()));
  }, []);

  const handleLogout = () => {
    setAuthToken(null);
    setIsLoggedIn(false);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Public Header with Login / Sign Up in Right Upper Corner */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight sm:text-base">AI Study Assistant</span>
              <span className="hidden text-xs text-muted-foreground sm:block">Academic Workspace</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="transition-colors hover:text-foreground">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-foreground">
              How to Use
            </a>
            <a href="#dashboard-preview" className="transition-colors hover:text-foreground">
              Study Tracking
            </a>
          </nav>

          {/* Right Upper Corner Actions */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isLoggedIn ? (
              <>
                <Link href="/dashboard">
                  <Button size="sm" variant="primary">
                    <LayoutDashboard className="h-4 w-4" />
                    Dashboard
                  </Button>
                </Link>
                <Button size="sm" variant="outline" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Log Out</span>
                </Button>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Button size="sm" variant="outline">
                    Log In
                  </Button>
                </Link>
                <Link href="/signup">
                  <Button size="sm" variant="primary">
                    Sign Up
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="indigo" className="mb-4 px-3 py-1">
            Calm, Focused AI Academic Workspace
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl sm:leading-[1.12]">
            Organize your syllabus, scan notes, learn from videos, and track every study hour.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            AI Study Assistant brings document scanning, YouTube lecture transcripts, handwritten
            notebook PDFs, grounded Q&amp;A, quizzes, flashcards, and study-hour analytics into
            dedicated, distraction-free pages.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {isLoggedIn ? (
              <Button size="lg" onClick={() => router.push("/dashboard")}>
                Open My Dashboard <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <>
                <Link href="/signup">
                  <Button size="lg">
                    Get Started Free <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="lg" variant="outline">
                    Log In to Your Workspace
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Highlight Summary Strip */}
        <div
          id="dashboard-preview"
          className="mt-14 grid gap-4 rounded-2xl border border-border bg-card p-6 shadow-sm sm:grid-cols-3"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Study Hour Telemetry</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Log in to view total hours studied, weekly study graphs, and daily progress targets.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B6CE8]/10 text-[#3B6CE8]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Previous Study Memory</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Instantly resume what you read earlier — past topics, scanned PDFs, videos, and notes.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2F7D63]/10 text-[#2F7D63]">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Dedicated Multi-Page Tools</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Separate focused pages for Scanning, Video Lectures, Notes, Chat, Quizzes &amp; more.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="border-t border-border bg-sidebar/50 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Built with Dedicated Pages for Every Study Workflow
            </h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Once you sign in, each capability opens on its own clean page from the workspace sidebar.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title} className="flex flex-col justify-between p-5 transition-colors hover:border-primary/35">
                  <div>
                    <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${feat.accent}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-semibold">{feat.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{feat.desc}</p>
                  </div>
                  <div className="mt-4 pt-3 text-[11px] font-medium text-primary border-t border-border/60">
                    {feat.tag}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* How to Use Section */}
      <section id="how-it-works" className="border-t border-border py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">How You Can Use It</h2>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Go from raw textbooks and lecture links to exam readiness in four clear steps.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => (
              <Card key={item.step} className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                    STEP {item.step}
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-[#2F7D63]" />
                </div>
                <h3 className="text-sm font-semibold">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Footer */}
      <footer className="border-t border-border bg-sidebar/60 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="text-center sm:text-left">
            <div className="text-sm font-semibold">Ready to start your next study session?</div>
            <div className="text-xs text-muted-foreground">
              Sign in to access your study hours, past topics, scanner, and video tools.
            </div>
          </div>
          <div className="flex gap-2.5">
            {isLoggedIn ? (
              <Link href="/dashboard">
                <Button>Open Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="outline">Log In</Button>
                </Link>
                <Link href="/signup">
                  <Button>Create Free Account</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
