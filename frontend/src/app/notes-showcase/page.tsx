"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform, useSpring } from "framer-motion";
import { PenTool, ArrowRight, Sparkles, Download, Layers } from "lucide-react";
import { PublicShell } from "@/components/layout/PublicShell";
import { ScrollReveal, ParallaxLayer } from "@/components/ui/ScrollEffects";
import { Button, Badge } from "@/components/ui/primitives";
import { FlowchartSvg, MindMapSvg } from "@/components/ui/DiagramSvg";
import { cn } from "@/lib/utils";

export default function NotesShowcasePage() {
  const [paper, setPaper] = useState<"ruled" | "grid" | "plain">("ruled");
  const [ink, setInk] = useState<"blue" | "black">("blue");
  const [lang, setLang] = useState<"English" | "Hinglish">("English");

  const sheetRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sheetRef,
    offset: ["start 85%", "center 40%"],
  });
  const drawProgress = useSpring(scrollYProgress, { stiffness: 160, damping: 24 });
  const highlightScale = useTransform(drawProgress, [0.1, 0.75], [0, 1]);

  const paperClass =
    paper === "grid"
      ? "notebook-paper-grid"
      : paper === "plain"
      ? "notebook-paper-plain"
      : "notebook-paper-ruled";

  const inkClass = ink === "black" ? "text-[#1F2937]" : "text-[#1E3A8A]";

  return (
    <PublicShell>
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 lg:pt-16">
        <ScrollReveal className="max-w-3xl space-y-4">
          <Badge variant="indigo">Handwritten Notes Maker</Badge>
          <h1 className="font-heading text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            Turn dense chapters into realistic handwritten notebooks.
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
            Scroll down to watch the SVG ink strokes and keyword highlights animate live, and try
            switching paper style, pen ink, and English/Hinglish mode.
          </p>
        </ScrollReveal>

        <div className="mt-10 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Interactive Controls */}
          <ScrollReveal className="space-y-5 rounded-2xl border border-border/80 bg-card p-6 shadow-sm lg:sticky lg:top-24 lg:col-span-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-heading text-lg font-bold">Customize Notebook</h2>
                <p className="text-xs text-muted-foreground">Live preview controls</p>
              </div>
              <PenTool className="h-5 w-5 text-primary" />
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-foreground/80">Language</div>
              <div className="grid grid-cols-2 rounded-xl bg-secondary p-1">
                {(["English", "Hinglish"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setLang(opt)}
                    className={cn(
                      "rounded-lg py-2 text-xs font-semibold transition-all",
                      lang === opt
                        ? "bg-card text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-foreground/80">Paper Texture</div>
              <div className="grid grid-cols-3 gap-2">
                {(["ruled", "grid", "plain"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPaper(p)}
                    className={cn(
                      "rounded-xl border py-2.5 text-xs font-semibold capitalize transition-all",
                      paper === p
                        ? "border-2 border-primary bg-primary/5 text-primary"
                        : "border-border bg-background/60 text-muted-foreground hover:bg-secondary"
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-background/70 px-3.5 py-3">
              <span className="text-xs font-semibold text-foreground/80">Pen Ink Color</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setInk("blue")}
                  aria-label="Midnight Blue Ink"
                  className={cn(
                    "h-7 w-7 rounded-full bg-[#1E3A8A] transition-all",
                    ink === "blue" ? "ring-2 ring-primary ring-offset-2" : "opacity-75"
                  )}
                />
                <button
                  type="button"
                  onClick={() => setInk("black")}
                  aria-label="Charcoal Black Ink"
                  className={cn(
                    "h-7 w-7 rounded-full bg-[#1F2937] transition-all",
                    ink === "black" ? "ring-2 ring-primary ring-offset-2" : "opacity-75"
                  )}
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <Link href="/notes" className="block">
                <Button className="w-full">
                  <Sparkles className="h-4 w-4" />
                  Open Handwritten Notes Maker
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/signup" className="block">
                <Button variant="outline" className="w-full">
                  <Download className="h-4 w-4" />
                  Sign Up to Export PDF
                </Button>
              </Link>
            </div>
          </ScrollReveal>

          {/* Live Notebook Sheet with Scroll-Scrubbed SVG Ink Draw & Highlighter Sweep */}
          <ParallaxLayer offset={22} className="lg:col-span-8">
            <div ref={sheetRef}>
              <div
                className={cn(
                  "relative overflow-hidden rounded-2xl border border-amber-200/70 p-6 pl-20 shadow-xl sm:p-10 sm:pl-24",
                  paperClass,
                  inkClass
                )}
              >
                <div className="pointer-events-none absolute inset-y-6 left-4 flex flex-col justify-between">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-3.5 rounded-full border border-slate-300 bg-slate-200 shadow-inner"
                    />
                  ))}
                </div>

                <div className="border-b-2 border-blue-500/40 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-hand-body text-xs text-slate-500">
                    <span>Subject: Operating Systems · Unit 2</span>
                    <span>DETAILED · {lang.toUpperCase()}</span>
                  </div>
                  <h2 className="mt-1 font-hand-heading text-3xl font-bold sm:text-4xl">
                    Process Scheduling &amp; Deadlock Prevention
                  </h2>
                  {/* Scroll-Scrubbed Hand-Drawn Underline */}
                  <svg className="mt-1 h-3 w-64 max-w-full" viewBox="0 0 260 12" fill="none">
                    <motion.path
                      d="M2 7 C 60 2, 160 11, 258 5"
                      stroke="#4F46E5"
                      strokeWidth="3"
                      strokeLinecap="round"
                      style={{ pathLength: drawProgress }}
                    />
                  </svg>
                </div>

                <div className="mt-6 space-y-6 font-hand-body text-[17px] leading-[28px]">
                  <div className="space-y-2">
                    <h3 className="font-hand-heading text-2xl font-bold underline decoration-blue-500/40">
                      1. Core Concept &amp; Definition
                    </h3>
                    <div className="rounded-xl border border-blue-400/50 bg-blue-50/70 px-4 py-2.5 text-[16px]">
                      <span className="font-bold">Def: </span>
                      {lang === "English"
                        ? "Deadlock happens when processes hold resources while waiting indefinitely for resources held by others."
                        : "Deadlock tab hota hai jab processes ek resource pakad kar doosre resource ka wait karte rehte hain (circular wait)."}
                    </div>
                    <p>
                      {lang === "English" ? (
                        <>
                          Break any of the four Coffman conditions—especially{" "}
                          <span className="relative inline-block px-1 font-semibold text-slate-900">
                            <motion.span
                              style={{ scaleX: highlightScale }}
                              className="absolute inset-0 -z-0 origin-left rounded bg-yellow-300/80"
                            />
                            <span className="relative z-10">Circular Wait</span>
                          </span>{" "}
                          or{" "}
                          <span className="relative inline-block px-1 font-semibold text-slate-900">
                            <motion.span
                              style={{ scaleX: highlightScale }}
                              className="absolute inset-0 -z-0 origin-left rounded bg-yellow-300/80"
                            />
                            <span className="relative z-10">Hold &amp; Wait</span>
                          </span>
                          —to guarantee system safety.
                        </>
                      ) : (
                        <>
                          Agar aap{" "}
                          <span className="relative inline-block px-1 font-semibold text-slate-900">
                            <motion.span
                              style={{ scaleX: highlightScale }}
                              className="absolute inset-0 -z-0 origin-left rounded bg-yellow-300/80"
                            />
                            <span className="relative z-10">Circular Wait</span>
                          </span>{" "}
                          ko resource ordering se tod dein, toh system hamesha{" "}
                          <span className="relative inline-block px-1 font-semibold text-slate-900">
                            <motion.span
                              style={{ scaleX: highlightScale }}
                              className="absolute inset-0 -z-0 origin-left rounded bg-yellow-300/80"
                            />
                            <span className="relative z-10">Safe State</span>
                          </span>{" "}
                          mein rehta hai.
                        </>
                      )}
                    </p>
                  </div>

                  {/* Scroll-Drawn SVG Flowchart */}
                  <div className="rounded-xl border border-indigo-200 bg-white/80 p-4">
                    <div className="mb-2 text-xs font-sans font-bold text-primary">
                      Scroll-Animated Flow Sketch (Draws as you scroll)
                    </div>
                    <svg className="h-24 w-full" viewBox="0 0 560 90" fill="none">
                      <rect x="8" y="20" width="140" height="48" rx="10" stroke="#4F46E5" strokeWidth="2" fill="#EEF2FF" />
                      <text x="78" y="49" textAnchor="middle" fill="#1E3A8A" fontSize="13" fontWeight="700">Request</text>
                      <motion.path
                        d="M150 44 L205 44"
                        stroke="#4F46E5"
                        strokeWidth="3"
                        strokeLinecap="round"
                        style={{ pathLength: drawProgress }}
                      />
                      <rect x="208" y="20" width="144" height="48" rx="10" stroke="#0D9488" strokeWidth="2" fill="#F0FDFA" />
                      <text x="280" y="49" textAnchor="middle" fill="#115E59" fontSize="13" fontWeight="700">Safety Check</text>
                      <motion.path
                        d="M354 44 L409 44"
                        stroke="#0D9488"
                        strokeWidth="3"
                        strokeLinecap="round"
                        style={{ pathLength: drawProgress }}
                      />
                      <rect x="412" y="20" width="140" height="48" rx="10" stroke="#4F46E5" strokeWidth="2" fill="#EEF2FF" />
                      <text x="482" y="49" textAnchor="middle" fill="#1E3A8A" fontSize="13" fontWeight="700">Safe State</text>
                    </svg>
                  </div>

                  <FlowchartSvg
                    title="Banker's Algorithm Safety Check"
                    caption="Vector SVG diagram exported directly to printable PDF"
                    mermaid={"flowchart LR\nA[Request] --> B[Need <= Available]\nB --> C[Simulate Allocation]\nC --> D[Safe Sequence Found]"}
                    accent="#4F46E5"
                  />

                  <MindMapSvg
                    center="Deadlock Handling"
                    branches={[
                      { branch: "Prevention", leaves: ["No Hold & Wait", "Resource Order"] },
                      { branch: "Avoidance", leaves: ["Banker's Algo", "Safe State"] },
                      { branch: "Recovery", leaves: ["Preemption", "Process Abort"] },
                    ]}
                  />

                  <div className="flex items-center justify-between rounded-xl border border-indigo-300/60 bg-indigo-50/80 px-4 py-3 text-sm text-indigo-950">
                    <span className="flex items-center gap-2 font-sans text-xs font-semibold">
                      <Layers className="h-4 w-4 text-primary" />
                      Includes inline section/formula editing + multi-page printable PDF
                    </span>
                    <Link href="/notes" className="font-sans text-xs font-bold text-primary hover:underline">
                      Try Live →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </ParallaxLayer>
        </div>
      </section>
    </PublicShell>
  );
}
