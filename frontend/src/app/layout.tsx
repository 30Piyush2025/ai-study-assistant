import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { ToastProvider } from "@/components/ui/primitives";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "AI Study Assistant — Intelligent Academic Workspace",
  description:
    "Syllabus-to-timetable planner, OCR & YouTube RAG assistant, handwritten notebook PDF generator, summarizer, quizzes, flashcards, and progress analytics.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">
        <ThemeProvider>
          <ToastProvider>
            <AppShell>{children}</AppShell>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
