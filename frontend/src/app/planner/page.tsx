"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  FileUp,
  Plus,
  RefreshCw,
  Trash2,
  Edit3,
  Save,
  X,
  AlertTriangle,
} from "lucide-react";
import { api } from "@/lib/api";
import { ScheduleItem, Syllabus } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Textarea,
  useToast,
} from "@/components/ui/primitives";
import { cn, formatDate } from "@/lib/utils";

export default function PlannerPage() {
  const { toast } = useToast();
  const [syllabi, setSyllabi] = useState<Syllabus[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [activeSyllabusId, setActiveSyllabusId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Input mode
  const [inputMode, setInputMode] = useState<"text" | "pdf" | "manual">("text");
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [examDate, setExamDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().split("T")[0];
  });
  const [dailyHours, setDailyHours] = useState("3");
  const [defaultDiff, setDefaultDiff] = useState<"easy" | "medium" | "hard">("medium");

  // Multi-Subject / Multi-Unit Manual Builder State
  const [manualSubjects, setManualSubjects] = useState<
    Array<{
      name: string;
      units: Array<{
        title: string;
        topics: Array<{ title: string; difficulty: "easy" | "medium" | "hard" }>;
      }>;
    }>
  >([
    {
      name: "Data Structures & Algorithms",
      units: [
        {
          title: "Unit 1: Trees & Graphs",
          topics: [
            { title: "Binary Search Trees & AVL Rotations", difficulty: "hard" },
            { title: "BFS & DFS Graph Traversals", difficulty: "medium" },
          ],
        },
      ],
    },
  ]);
  const [restWeekdays, setRestWeekdays] = useState<number[]>([]);
  const [draftTopicInputs, setDraftTopicInputs] = useState<Record<string, { title: string; difficulty: "easy" | "medium" | "hard" }>>({});

  // Views & editing
  const [viewTab, setViewTab] = useState<"daily" | "weekly" | "calendar" | "topics">("daily");
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editHours, setEditHours] = useState("");
  const [editStatus, setEditStatus] = useState("pending");

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [sylRes, schedRes] = await Promise.all([
        api.get<{ syllabi: Syllabus[] }>("/api/syllabus"),
        api.get<{ items: ScheduleItem[] }>("/api/schedule"),
      ]);
      setSyllabi(sylRes.syllabi);
      setSchedule(schedRes.items);
      if (sylRes.syllabi.length > 0 && !activeSyllabusId) {
        setActiveSyllabusId(sylRes.syllabi[0].id);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load planner", "error");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast("Please enter an exam or plan title.", "error");
      return;
    }
    setSubmitting(true);
    try {
      if (inputMode === "pdf") {
        if (!pdfFile) {
          toast("Please choose a syllabus PDF file.", "error");
          setSubmitting(false);
          return;
        }
        let pdfBlob: Blob;
        try {
          const bytes = await pdfFile.arrayBuffer();
          pdfBlob = new Blob([bytes], { type: "application/pdf" });
        } catch {
          toast("Could not read the selected PDF file. Please pick it again from local device storage.", "error");
          setSubmitting(false);
          return;
        }
        const fd = new FormData();
        fd.append("file", pdfBlob, pdfFile.name || "syllabus.pdf");
        fd.append("title", title.trim());
        fd.append("exam_date", examDate);
        fd.append("daily_hours", dailyHours);
        fd.append("default_difficulty", defaultDiff);
        const res = await api.post<{ syllabus: Syllabus; schedule_summary: { total_sessions: number; revision_days: number } }>(
          "/api/syllabus/upload-pdf",
          fd
        );
        setActiveSyllabusId(res.syllabus.id);
        toast(`Generated ${res.schedule_summary.total_sessions} sessions (${res.schedule_summary.revision_days} revision days)!`, "success");
      } else if (inputMode === "manual") {
        const cleanedSubjects = manualSubjects
          .map((s) => ({
            name: s.name.trim() || "Core Subject",
            units: s.units
              .map((u) => ({
                title: u.title.trim() || "Unit 1",
                topics: u.topics.map((t) => ({ title: t.title, subtopics: [], difficulty: t.difficulty })),
              }))
              .filter((u) => u.topics.length > 0),
          }))
          .filter((s) => s.units.length > 0);
        if (cleanedSubjects.length === 0) {
          toast("Add at least one subject, unit, and topic.", "error");
          setSubmitting(false);
          return;
        }
        const res = await api.post<{ syllabus: Syllabus; schedule_summary: { total_sessions: number; revision_days: number } }>(
          "/api/syllabus",
          {
            title: title.trim(),
            exam_date: examDate,
            daily_hours: Number(dailyHours),
            default_difficulty: defaultDiff,
            subjects: cleanedSubjects,
            rest_weekdays: restWeekdays,
          }
        );
        setActiveSyllabusId(res.syllabus.id);
        toast(`Created multi-subject plan with ${res.schedule_summary.total_sessions} sessions!`, "success");
      } else {
        if (!rawText.trim()) {
          toast("Please paste your syllabus text.", "error");
          setSubmitting(false);
          return;
        }
        const res = await api.post<{ syllabus: Syllabus; schedule_summary: { total_sessions: number; revision_days: number } }>(
          "/api/syllabus",
          {
            title: title.trim(),
            raw_text: rawText,
            exam_date: examDate,
            daily_hours: Number(dailyHours),
            default_difficulty: defaultDiff,
            rest_weekdays: restWeekdays,
          }
        );
        setActiveSyllabusId(res.syllabus.id);
        toast(`Extracted syllabus & scheduled ${res.schedule_summary.total_sessions} sessions!`, "success");
      }
      await loadData(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to generate study plan";
      toast(
        msg === "Failed to fetch"
          ? "Network or upload timeout reaching API. Please re-select the PDF file or paste syllabus text."
          : msg,
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReschedule = async () => {
    try {
      const res = await api.post<{ rescheduled_count: number; message: string }>("/api/schedule/reschedule", {
        syllabus_id: activeSyllabusId,
      });
      toast(res.message, res.rescheduled_count > 0 ? "success" : "info");
      await loadData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to reschedule", "error");
    }
  };

  const toggleTopic = async (topicId: number) => {
    try {
      await api.patch(`/api/syllabus/topics/${topicId}/toggle`, {});
      await loadData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to toggle topic", "error");
    }
  };

  const toggleSessionStatus = async (item: ScheduleItem, status: "pending" | "completed" | "missed") => {
    try {
      await api.patch(`/api/schedule/${item.id}`, { status });
      toast(`Marked "${item.title}" as ${status}.`, "success");
      await loadData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update session", "error");
    }
  };

  const openEditor = (item: ScheduleItem) => {
    setEditingItem(item);
    setEditDate(item.scheduled_date || "");
    setEditTime(item.start_time || "09:00");
    setEditHours(String(item.duration_hours));
    setEditStatus(item.status);
  };

  const saveEdit = async () => {
    if (!editingItem) return;
    try {
      await api.patch(`/api/schedule/${editingItem.id}`, {
        scheduled_date: editDate,
        start_time: editTime,
        duration_hours: Number(editHours),
        status: editStatus,
      });
      toast("Timetable entry updated.", "success");
      setEditingItem(null);
      await loadData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save edit", "error");
    }
  };

  const deleteSyllabus = async (id: number) => {
    try {
      await api.del(`/api/syllabus/${id}`);
      toast("Syllabus plan deleted.", "info");
      if (activeSyllabusId === id) setActiveSyllabusId(null);
      await loadData(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const activeSyllabus = useMemo(
    () => syllabi.find((s) => s.id === activeSyllabusId) || syllabi[0] || null,
    [syllabi, activeSyllabusId]
  );

  const filteredSchedule = useMemo(() => {
    if (!activeSyllabus) return schedule;
    return schedule.filter((s) => s.syllabus_id === activeSyllabus.id);
  }, [schedule, activeSyllabus]);

  const groupedByDate = useMemo(() => {
    const map: Record<string, ScheduleItem[]> = {};
    for (const item of filteredSchedule) {
      const d = item.scheduled_date || "Unscheduled";
      if (!map[d]) map[d] = [];
      map[d].push(item);
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredSchedule]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Syllabus Input Form */}
        <Card className="p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Exam Timetable</h2>
              <p className="text-xs text-muted-foreground">
                Turn your syllabus &amp; exam date into a daily timetable with revision &amp; mock days.
              </p>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl bg-secondary p-1">
            {(["text", "pdf", "manual"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setInputMode(m)}
                className={cn(
                  "rounded-lg py-1.5 text-xs font-medium transition-colors",
                  inputMode === m ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                {m === "text" ? "Paste Text" : m === "pdf" ? "Upload PDF" : "Manual Entry"}
              </button>
            ))}
          </div>

          <form onSubmit={handleGeneratePlan} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Exam / Plan Title</label>
              <Input
                placeholder="e.g., Semester 5 Operating Systems Final"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Examination Date</label>
                <Input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} required />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Hours / Day</label>
                <Input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="14"
                  value={dailyHours}
                  onChange={(e) => setDailyHours(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Default Difficulty</label>
              <Select
                value={defaultDiff}
                onChange={(e) => setDefaultDiff(e.target.value as "easy" | "medium" | "hard")}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </div>

            {inputMode === "text" && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium">Syllabus Content</label>
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(title || "Operating Systems End-Sem");
                      setRawText(
                        "Subject: Operating Systems\nUnit 1: Process Scheduling\n- FCFS, SJF, Round Robin [medium]\n- Deadlock Detection & Banker's Algorithm [hard]\nUnit 2: Memory & Storage\n- Paging & Virtual Memory [hard]\n- File System Allocation [easy]"
                      );
                    }}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Insert Sample Syllabus
                  </button>
                </div>
                <Textarea
                  rows={6}
                  placeholder="Paste Subject, Units, Topics (optionally tag [easy], [medium], [hard])..."
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                />
              </div>
            )}

            {inputMode === "pdf" && (
              <div>
                <label className="mb-1 block text-xs font-medium">Syllabus PDF</label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border p-6 text-center hover:bg-accent/40">
                  <FileUp className="mb-2 h-6 w-6 text-primary" />
                  <span className="text-xs font-medium">
                    {pdfFile ? pdfFile.name : "Click to select syllabus PDF (supports scanned OCR)"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium">Weekly Rest Days (Optional)</label>
              <div className="flex flex-wrap gap-1.5">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((dayLbl, wIdx) => {
                  const active = restWeekdays.includes(wIdx);
                  return (
                    <button
                      key={dayLbl}
                      type="button"
                      onClick={() =>
                        setRestWeekdays((prev) =>
                          prev.includes(wIdx) ? prev.filter((d) => d !== wIdx) : [...prev, wIdx]
                        )
                      }
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {dayLbl}
                    </button>
                  );
                })}
              </div>
            </div>

            {inputMode === "manual" && (
              <div className="space-y-3 rounded-xl border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Subjects & Units</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setManualSubjects((prev) => [
                        ...prev,
                        {
                          name: `Subject ${prev.length + 1}`,
                          units: [{ title: "Unit 1: Core Topics", topics: [] }],
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Subject
                  </Button>
                </div>

                {manualSubjects.map((subj, sIdx) => (
                  <div key={sIdx} className="space-y-2.5 rounded-xl border border-border/80 bg-secondary/20 p-2.5">
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Subject name"
                        value={subj.name}
                        onChange={(e) => {
                          const next = [...manualSubjects];
                          next[sIdx] = { ...subj, name: e.target.value };
                          setManualSubjects(next);
                        }}
                      />
                      {manualSubjects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setManualSubjects((prev) => prev.filter((_, i) => i !== sIdx))}
                          className="text-muted-foreground hover:text-rose-600"
                          title="Remove subject"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {subj.units.map((unit, uIdx) => {
                      const key = `${sIdx}-${uIdx}`;
                      const draft = draftTopicInputs[key] || { title: "", difficulty: "medium" as const };
                      return (
                        <div key={uIdx} className="space-y-2 rounded-lg border border-border/70 bg-card p-2.5">
                          <div className="flex items-center gap-2">
                            <Input
                              placeholder="Unit title"
                              value={unit.title}
                              onChange={(e) => {
                                const next = [...manualSubjects];
                                next[sIdx].units[uIdx] = { ...unit, title: e.target.value };
                                setManualSubjects(next);
                              }}
                            />
                            {subj.units.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...manualSubjects];
                                  next[sIdx].units = next[sIdx].units.filter((_, i) => i !== uIdx);
                                  setManualSubjects(next);
                                }}
                                className="text-muted-foreground hover:text-rose-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="flex gap-1.5">
                            <Input
                              placeholder="Add topic..."
                              value={draft.title}
                              onChange={(e) =>
                                setDraftTopicInputs((prev) => ({
                                  ...prev,
                                  [key]: { ...draft, title: e.target.value },
                                }))
                              }
                            />
                            <Select
                              className="w-24"
                              value={draft.difficulty}
                              onChange={(e) =>
                                setDraftTopicInputs((prev) => ({
                                  ...prev,
                                  [key]: { ...draft, difficulty: e.target.value as "easy" | "medium" | "hard" },
                                }))
                              }
                            >
                              <option value="easy">Easy</option>
                              <option value="medium">Medium</option>
                              <option value="hard">Hard</option>
                            </Select>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                if (!draft.title.trim()) return;
                                const next = [...manualSubjects];
                                next[sIdx].units[uIdx].topics = [
                                  ...unit.topics,
                                  { title: draft.title.trim(), difficulty: draft.difficulty },
                                ];
                                setManualSubjects(next);
                                setDraftTopicInputs((prev) => ({
                                  ...prev,
                                  [key]: { title: "", difficulty: draft.difficulty },
                                }));
                              }}
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>

                          <div className="space-y-1">
                            {unit.topics.map((t, tIdx) => (
                              <div
                                key={tIdx}
                                className="flex items-center justify-between rounded-lg bg-secondary px-2.5 py-1 text-xs"
                              >
                                <span>{t.title}</span>
                                <div className="flex items-center gap-2">
                                  <Badge
                                    variant={
                                      t.difficulty === "hard"
                                        ? "danger"
                                        : t.difficulty === "easy"
                                        ? "success"
                                        : "indigo"
                                    }
                                  >
                                    {t.difficulty}
                                  </Badge>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = [...manualSubjects];
                                      next[sIdx].units[uIdx].topics = unit.topics.filter((_, i) => i !== tIdx);
                                      setManualSubjects(next);
                                    }}
                                    className="text-muted-foreground hover:text-rose-600"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const next = [...manualSubjects];
                        next[sIdx].units.push({
                          title: `Unit ${subj.units.length + 1}: New Unit`,
                          topics: [],
                        });
                        setManualSubjects(next);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Unit to {subj.name || "Subject"}
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              <CalendarClock className="h-4 w-4" />
              {submitting ? "Generating Personalized Plan..." : "Generate Study Timetable"}
            </Button>
          </form>
        </Card>

        {/* Right: Generated Timeline & Controls */}
        <div className="space-y-4 lg:col-span-7">
          {syllabi.length > 0 && (
            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    className="w-60"
                    value={activeSyllabus?.id || ""}
                    onChange={(e) => setActiveSyllabusId(Number(e.target.value))}
                  >
                    {syllabi.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} (Exam: {formatDate(s.exam_date)})
                      </option>
                    ))}
                  </Select>
                  {activeSyllabus && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteSyllabus(activeSyllabus.id)}
                      title="Delete Plan"
                    >
                      <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                    </Button>
                  )}
                </div>

                <Button variant="outline" size="sm" onClick={handleReschedule}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reschedule Missed Topics
                </Button>
              </div>
            </Card>
          )}

          {/* View Switcher */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["daily", "Daily Schedule"],
                ["weekly", "Weekly Breakdown"],
                ["calendar", "Calendar Grid"],
                ["topics", "Syllabus Topics"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                variant={viewTab === key ? "primary" : "outline"}
                size="sm"
                onClick={() => setViewTab(key)}
              >
                {label}
              </Button>
            ))}
          </div>

          {loading ? (
            <Card className="h-64 animate-pulse p-6" />
          ) : !activeSyllabus ? (
            <EmptyState
              icon={<CalendarClock className="h-6 w-6" />}
              title="No Study Timetable Yet"
              description="Submit your syllabus on the left to automatically distribute topics, breaks, and revision days before your exam."
            />
          ) : viewTab === "topics" ? (
            <Card className="space-y-4 p-5">
              {activeSyllabus.subjects.map((subj) => (
                <div key={subj.id} className="space-y-3">
                  <h3 className="text-base font-semibold text-primary">{subj.name}</h3>
                  {subj.units.map((unit) => (
                    <div key={unit.id} className="rounded-xl border border-border p-3.5">
                      <div className="mb-2 text-sm font-semibold">{unit.title}</div>
                      <div className="space-y-2">
                        {unit.topics.map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-secondary/40 px-3 py-2"
                          >
                            <button
                              onClick={() => toggleTopic(t.id)}
                              className="flex items-center gap-2.5 text-left text-sm"
                            >
                              {t.is_completed ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                              ) : (
                                <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
                              )}
                              <span className={t.is_completed ? "line-through opacity-60" : ""}>
                                {t.title}
                              </span>
                            </button>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground">{t.estimated_hours}h</span>
                              <Badge
                                variant={
                                  t.difficulty === "hard"
                                    ? "danger"
                                    : t.difficulty === "easy"
                                    ? "success"
                                    : "indigo"
                                }
                              >
                                {t.difficulty}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </Card>
          ) : viewTab === "calendar" ? (
            <Card className="p-5">
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {groupedByDate.map(([d, items]) => {
                  const hasRevision = items.some((i) => i.session_type !== "study");
                  return (
                    <div
                      key={d}
                      className={cn(
                        "rounded-xl border p-3",
                        hasRevision ? "border-amber-500/35 bg-amber-500/5" : "border-border"
                      )}
                    >
                      <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                        <span>{formatDate(d)}</span>
                        {hasRevision && <Badge variant="warning">Revision</Badge>}
                      </div>
                      <div className="space-y-1.5">
                        {items.map((it) => (
                          <div
                            key={it.id}
                            onClick={() => openEditor(it)}
                            className="cursor-pointer rounded-lg bg-secondary/70 p-2 text-xs hover:bg-secondary"
                          >
                            <div className="truncate font-medium">{it.title}</div>
                            <div className="mt-0.5 flex justify-between text-[11px] text-muted-foreground">
                              <span>{it.start_time} · {it.duration_hours}h</span>
                              <span>{it.status}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {(viewTab === "weekly" ? groupedByDate.slice(0, 7) : groupedByDate).map(([d, items]) => (
                <Card key={d} className="p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-border pb-2">
                    <div className="text-sm font-semibold">{formatDate(d)}</div>
                    <div className="text-xs text-muted-foreground">
                      Total: {items.reduce((acc, x) => acc + x.duration_hours, 0).toFixed(1)}h
                    </div>
                  </div>
                  <div className="space-y-2">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <button
                            onClick={() =>
                              toggleSessionStatus(
                                item,
                                item.status === "completed" ? "pending" : "completed"
                              )
                            }
                          >
                            {item.status === "completed" ? (
                              <CheckCircle2 className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                            ) : item.status === "missed" ? (
                              <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                            ) : (
                              <Circle className="h-5 w-5 text-muted-foreground" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <div
                              className={cn(
                                "truncate text-sm font-medium",
                                item.status === "completed" && "line-through opacity-60"
                              )}
                            >
                              {item.title}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <span>{item.start_time}</span>
                              <span>·</span>
                              <span>{item.duration_hours}h (+{item.break_minutes || 15}m break)</span>
                              <span>·</span>
                              <span>{item.subject_name}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              item.session_type === "mock_test"
                                ? "danger"
                                : item.session_type === "revision"
                                ? "warning"
                                : "indigo"
                            }
                          >
                            {item.session_type.replace("_", " ")}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleSessionStatus(item, "missed")}
                            title="Mark missed to reschedule"
                          >
                            Missed
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEditor(item)}>
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Schedule Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/35 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">Edit Study Session</h3>
              <button onClick={() => setEditingItem(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="text-sm font-medium">{editingItem.title}</div>
              <div>
                <label className="mb-1 block text-xs">Date</label>
                <Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs">Start Time</label>
                  <Input value={editTime} onChange={(e) => setEditTime(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs">Duration (hrs)</label>
                  <Input type="number" step="0.25" value={editHours} onChange={(e) => setEditHours(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs">Status</label>
                <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>
                  <option value="pending">Pending</option>
                  <option value="completed">Completed</option>
                  <option value="missed">Missed</option>
                </Select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEditingItem(null)}>
                  Cancel
                </Button>
                <Button onClick={saveEdit}>
                  <Save className="h-4 w-4" />
                  Save Changes
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
