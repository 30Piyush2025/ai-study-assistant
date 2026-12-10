"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Waves,
  CloudRain,
  Bell,
  CheckCircle2,
  BookmarkCheck,
  Coffee,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";
import { ProgressData } from "@/lib/types";
import { ScrollReveal } from "@/components/ui/ScrollEffects";
import { Badge, Button, Card, Input, useToast } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type FocusMode = "focus" | "short" | "long";

const MODE_CONFIG: Record<FocusMode, { label: string; minutes: number; activity: string }> = {
  focus: { label: "Deep Focus 25m", minutes: 25, activity: "pomodoro" },
  short: { label: "Short Break 5m", minutes: 5, activity: "break" },
  long: { label: "Long Break 15m", minutes: 15, activity: "break" },
};

export default function FocusStudioPage() {
  const { toast } = useToast();
  const [mode, setMode] = useState<FocusMode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [subject, setSubject] = useState("Operating Systems");
  const [topic, setTopic] = useState("Deadlocks & Banker's Algorithm");
  const [saving, setSaving] = useState(false);
  const [recentSessions, setRecentSessions] = useState<ProgressData["recent_sessions"]>([]);

  // WebAudio Ambient Soundscape Mixer (zero external assets)
  const [rainOn, setRainOn] = useState(false);
  const [rainVol, setRainVol] = useState(55);
  const [brownOn, setBrownOn] = useState(false);
  const [brownVol, setBrownVol] = useState(40);
  const [chimeOn, setChimeOn] = useState(true);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const rainGainRef = useRef<GainNode | null>(null);
  const brownGainRef = useRef<GainNode | null>(null);

  const loadSessions = () => {
    api
      .get<ProgressData>("/api/progress")
      .then((res) => setRecentSessions(res.recent_sessions || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadSessions();
    return () => {
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const ensureAudioNodes = () => {
    if (typeof window === "undefined") return;
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;

      // Rain (band-passed noise)
      const bufSize = ctx.sampleRate * 2;
      const rainBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const rainData = rainBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) rainData[i] = Math.random() * 2 - 1;
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = rainBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = "bandpass";
      rainFilter.frequency.value = 1100;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(rGain).connect(ctx.destination);
      rainSrc.start();
      rainGainRef.current = rGain;

      // Brown noise (integrated white noise)
      const brownBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const brownData = brownBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        brownData[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = brownData[i];
        brownData[i] *= 3.2;
      }
      const brownSrc = ctx.createBufferSource();
      brownSrc.buffer = brownBuf;
      brownSrc.loop = true;
      const bGain = ctx.createGain();
      bGain.gain.value = 0;
      brownSrc.connect(bGain).connect(ctx.destination);
      brownSrc.start();
      brownGainRef.current = bGain;
    }
    if (audioCtxRef.current?.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
  };

  useEffect(() => {
    if (rainGainRef.current) {
      rainGainRef.current.gain.value = rainOn ? (rainVol / 100) * 0.14 : 0;
    }
  }, [rainOn, rainVol]);

  useEffect(() => {
    if (brownGainRef.current) {
      brownGainRef.current.gain.value = brownOn ? (brownVol / 100) * 0.2 : 0;
    }
  }, [brownOn, brownVol]);

  const playChime = () => {
    if (!chimeOn || typeof window === "undefined") return;
    try {
      ensureAudioNodes();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
      g.gain.setValueAtTime(0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.15);
    } catch {
      // ignore autoplay blocks
    }
  };

  useEffect(() => {
    if (!running) return;
    const targetEndMs = Date.now() + secondsLeft * 1000;
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((targetEndMs - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem <= 0) {
        setRunning(false);
        playChime();
        toast(
          mode === "focus"
            ? "Deep Focus sprint complete! Click 'Save Session to Progress Tracker' to log it."
            : "Break complete! Ready for your next focus sprint.",
          "success"
        );
      }
    }, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode]);

  const switchMode = (next: FocusMode) => {
    setRunning(false);
    setMode(next);
    setSecondsLeft(MODE_CONFIG[next].minutes * 60);
  };

  const handleSaveSession = async () => {
    if (saving) return;
    const totalSecs = MODE_CONFIG[mode].minutes * 60;
    const elapsedSecs = totalSecs - secondsLeft;
    if (elapsedSecs < 30 && running === false && secondsLeft === totalSecs) {
      toast("Start the focus timer first (or wait at least 30s) before saving.", "info");
      return;
    }
    const elapsedMins = Math.max(1, Math.round(elapsedSecs / 60));
    setSaving(true);
    try {
      await api.post("/api/progress/session", {
        subject_name: subject.trim() || "General",
        topic_title: topic.trim() || MODE_CONFIG[mode].label,
        duration_minutes: elapsedMins,
        activity_type: MODE_CONFIG[mode].activity,
      });
      toast(`Synced ${elapsedMins}m session to Progress Tracker!`, "success");
      switchMode("focus");
      loadSessions();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save focus session", "error");
    } finally {
      setSaving(false);
    }
  };

  const totalSeconds = MODE_CONFIG[mode].minutes * 60;
  const pct = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  const todayMins = recentSessions.slice(0, 5).reduce((acc, s) => acc + s.duration_minutes, 0);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* Left Large Bento Card: Glowing Circular SVG Countdown Timer */}
      <ScrollReveal className="lg:col-span-7 xl:col-span-8">
        <Card className="flex flex-col items-center justify-between gap-7 p-6 sm:p-8">
          {/* Mode Pills */}
          <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-secondary p-1.5">
            {(Object.keys(MODE_CONFIG) as FocusMode[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => switchMode(key)}
                className={cn(
                  "rounded-full px-4 py-2 text-xs font-semibold transition-all sm:text-sm",
                  mode === key
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {MODE_CONFIG[key].label}
              </button>
            ))}
          </div>

          {/* Glowing Circular SVG Timer */}
          <div className="relative my-2 flex items-center justify-center">
            <svg
              className="h-64 w-64 -rotate-90 drop-shadow-[0_0_18px_rgba(79,70,229,0.28)] sm:h-72 sm:w-72"
              viewBox="0 0 240 240"
            >
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-secondary"
              />
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke="#4F46E5"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span className="mb-1 text-xs font-bold uppercase tracking-widest text-primary">
                {running ? "In Deep Focus" : "Ready to Focus"}
              </span>
              <div className="font-heading text-5xl font-extrabold tabular-nums tracking-tight sm:text-6xl">
                {mm}:{ss}
              </div>
              <span className="mt-2 text-xs font-medium text-muted-foreground">
                {MODE_CONFIG[mode].label}
              </span>
            </div>
          </div>

          {/* Subject & Topic Inputs */}
          <div className="grid w-full max-w-lg grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                Subject
              </label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                Focus Topic
              </label>
              <Input value={topic} onChange={(e) => setTopic(e.target.value)} />
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              size="lg"
              onClick={() => {
                ensureAudioNodes();
                setRunning((r) => !r);
              }}
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? "Pause" : "Start Focus"}
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => switchMode(mode)}
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
          </div>
        </Card>
      </ScrollReveal>

      {/* Right Column Bento Cards */}
      <div className="flex flex-col gap-6 lg:col-span-5 xl:col-span-4">
        {/* 1. Ambient Focus Soundscape */}
        <ScrollReveal delay={0.05}>
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Volume2 className="h-4 w-4" />
                </div>
                <h2 className="font-heading text-base font-bold">Ambient Soundscape</h2>
              </div>
              <Badge>WebAudio</Badge>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-border/70 bg-background/70 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <CloudRain className="h-4 w-4 text-primary" /> Soft Rain
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={rainOn ? "primary" : "outline"}
                    onClick={() => {
                      ensureAudioNodes();
                      setRainOn((v) => !v);
                    }}
                  >
                    {rainOn ? "On" : "Off"}
                  </Button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={rainVol}
                  onChange={(e) => setRainVol(Number(e.target.value))}
                  aria-label="Soft Rain volume"
                  className="h-1.5 w-full cursor-pointer accent-primary"
                />
              </div>

              <div className="rounded-xl border border-border/70 bg-background/70 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <Waves className="h-4 w-4 text-teal-600 dark:text-teal-400" /> Brown Noise
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={brownOn ? "primary" : "outline"}
                    onClick={() => {
                      ensureAudioNodes();
                      setBrownOn((v) => !v);
                    }}
                  >
                    {brownOn ? "On" : "Off"}
                  </Button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={brownVol}
                  onChange={(e) => setBrownVol(Number(e.target.value))}
                  aria-label="Brown Noise volume"
                  className="h-1.5 w-full cursor-pointer accent-primary"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border/70 bg-background/70 p-3.5">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Bell className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Completion Chime
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant={chimeOn ? "primary" : "outline"}
                  onClick={() => setChimeOn((v) => !v)}
                >
                  {chimeOn ? "On" : "Off"}
                </Button>
              </div>
            </div>
          </Card>
        </ScrollReveal>

        {/* 2. Recent Focus Sprints */}
        <ScrollReveal delay={0.1}>
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-heading text-base font-bold">Recent Focus Sprints</h2>
              <Badge variant="indigo">{todayMins}m logged</Badge>
            </div>
            {recentSessions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Complete a sprint and sync it below to see your focus history.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {recentSessions.slice(0, 4).map((s) => (
                  <li
                    key={s.id}
                    className="flex items-start gap-2.5 rounded-xl bg-background/80 p-3 text-xs"
                  >
                    {s.activity_type === "break" ? (
                      <Coffee className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-semibold">
                        {s.subject_name} ({s.duration_minutes}m)
                      </div>
                      <div className="truncate text-muted-foreground">
                        {s.topic_title || s.activity_type} · {s.session_date}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </ScrollReveal>

        {/* 3. Progress Tracker Sync */}
        <ScrollReveal delay={0.14}>
          <Card className="border-primary/25 bg-primary/5 p-6">
            <div className="mb-2 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h2 className="font-heading text-base font-bold">Save to My Study Report</h2>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-muted-foreground">
              Save your current focus sprint directly into your PostgreSQL / SQLite study log and
              weekly bar chart.
            </p>
            <Button className="w-full" onClick={handleSaveSession} disabled={saving}>
              <BookmarkCheck className="h-4 w-4" />
              {saving ? "Saving..." : "Save Session to My Study Report"}
            </Button>
            <Link
              href="/progress"
              className="mt-3 block text-center text-xs font-semibold text-primary hover:underline"
            >
              View Full Study Report →
            </Link>
          </Card>
        </ScrollReveal>
      </div>
    </div>
  );
}
