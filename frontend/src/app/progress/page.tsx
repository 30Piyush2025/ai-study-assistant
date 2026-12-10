"use client";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Award,
  Play,
  Pause,
  RotateCcw,
  Edit3,
  Trash2,
  Save,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { ProgressData } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  ProgressBar,
  Select,
  useToast,
} from "@/components/ui/primitives";

export default function ProgressPage() {
  const { toast } = useToast();
  const [data, setData] = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);

  const [subjectName, setSubjectName] = useState("Operating Systems");
  const [topicTitle, setTopicTitle] = useState("");
  const [minutes, setMinutes] = useState("45");
  const [activityType, setActivityType] = useState("study");

  // Pomodoro Timer State
  const [pomodoroMode, setPomodoroMode] = useState<"focus" | "break">("focus");
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [pomodoroSeconds, setPomodoroSeconds] = useState(25 * 60);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const targetEndRef = React.useRef<number | null>(null);

  // Edit Logged Session State
  const [editingSessionId, setEditingSessionId] = useState<number | null>(null);
  const [editMinutes, setEditMinutes] = useState("30");
  const [editTopic, setEditTopic] = useState("");

  useEffect(() => {
    if (!pomodoroRunning) {
      targetEndRef.current = null;
      return;
    }
    targetEndRef.current = Date.now() + pomodoroSeconds * 1000;
    const id = window.setInterval(() => {
      if (!targetEndRef.current) return;
      const rem = Math.max(0, Math.ceil((targetEndRef.current - Date.now()) / 1000));
      setPomodoroSeconds(rem);
      if (rem <= 0) {
        setPomodoroRunning(false);
        targetEndRef.current = null;
        toast(
          pomodoroMode === "focus"
            ? "Focus block complete! Click 'Save Focus to Log' to record 25 mins."
            : "Break complete! Ready for the next focus sprint.",
          "success"
        );
      }
    }, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pomodoroRunning, pomodoroMode]);

  const switchPomodoroMode = (mode: "focus" | "break") => {
    setPomodoroRunning(false);
    targetEndRef.current = null;
    setPomodoroMode(mode);
    setPomodoroSeconds(mode === "focus" ? 25 * 60 : 5 * 60);
  };

  const logPomodoroSession = async () => {
    if (busyAction) return;
    setBusyAction(true);
    const total = pomodoroMode === "focus" ? 25 * 60 : 5 * 60;
    const elapsedSecs = total - pomodoroSeconds;
    const elapsedMins = elapsedSecs > 0 ? Math.max(1, Math.round(elapsedSecs / 60)) : (pomodoroMode === "focus" ? 25 : 5);
    try {
      await api.post("/api/progress/session", {
        subject_name: subjectName || "General",
        topic_title: topicTitle || "Pomodoro Focus Sprint",
        duration_minutes: elapsedMins,
        activity_type: "pomodoro",
      });
      toast(`Logged ${elapsedMins} min Pomodoro session!`, "success");
      switchPomodoroMode("focus");
      await loadProgress(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save Pomodoro session", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateSession = async (id: number) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await api.patch(`/api/progress/session/${id}`, {
        topic_title: editTopic,
        duration_minutes: Number(editMinutes),
      });
      toast("Study session updated.", "success");
      setEditingSessionId(null);
      await loadProgress(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update session", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteSession = async (id: number) => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await api.del(`/api/progress/session/${id}`);
      toast("Study session deleted.", "info");
      await loadProgress(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete session", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const loadProgress = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get<ProgressData>("/api/progress");
      setData(res);
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load progress";
      if (!silent) setError(msg);
      toast(msg, "error");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction(true);
    try {
      await api.post("/api/progress/session", {
        subject_name: subjectName,
        topic_title: topicTitle,
        duration_minutes: Number(minutes),
        activity_type: activityType,
      });
      toast("Study session logged & saved!", "success");
      setTopicTitle("");
      await loadProgress(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to log session", "error");
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) {
    return <Card className="h-64 animate-pulse p-6" />;
  }

  if (error || !data) {
    return (
      <Card className="flex flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-sm text-muted-foreground">{error || "Unable to load progress analytics."}</p>
        <Button size="sm" onClick={() => loadProgress(false)}>
          Retry
        </Button>
      </Card>
    );
  }

  const { summary } = data;

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>TOTAL STUDY TIME</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-3xl font-bold">{summary.total_study_hours}h</div>
          <div className="mt-1 text-xs text-muted-foreground">{summary.total_study_minutes} mins recorded</div>
        </Card>

        <Card className="p-5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>TOPICS COMPLETED</span>
            <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-2 text-3xl font-bold">
            {summary.completed_topics} / {summary.total_topics}
          </div>
          <ProgressBar value={summary.overall_completion_pct} className="mt-3" />
        </Card>

        <Card className="p-5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>AVG QUIZ SCORE</span>
            <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-3xl font-bold">{summary.avg_quiz_score}%</div>
          <div className="mt-1 text-xs text-muted-foreground">Across {data.quiz_history.length} attempts</div>
        </Card>

        <Card className="p-5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>REVISION COMPLETION</span>
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-3xl font-bold">{summary.revision_completion_pct}%</div>
          <div className="mt-1 text-xs text-muted-foreground">
            {summary.revision_completed} / {summary.revision_total} revision blocks done
          </div>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-1 text-base font-semibold">Weekly Study Hours</h3>
          <p className="mb-4 text-xs text-muted-foreground">Consistent daily momentum</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly_activity}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="day" fontSize={12} />
                <YAxis fontSize={12} unit="h" />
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

        <Card className="p-5">
          <h3 className="mb-1 text-base font-semibold">Quiz Performance Trend</h3>
          <p className="mb-4 text-xs text-muted-foreground">Percentage score across attempts</p>
          {data.quiz_history.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
              Complete a quiz in Quiz Generator to track your score trend.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.quiz_history}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis domain={[0, 100]} fontSize={12} unit="%" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                    }}
                  />
                  <Line type="monotone" dataKey="percentage" stroke="#0D9488" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Subject Progress + Weak Topics + Log Session */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4">
          <h3 className="mb-3 text-base font-semibold">Log Study Session</h3>
          <form onSubmit={handleLogSession} className="space-y-3">
            <Input
              placeholder="Subject name"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              required
            />
            <Input
              placeholder="Topic studied"
              value={topicTitle}
              onChange={(e) => setTopicTitle(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                type="number"
                min="1"
                max="720"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                required
              />
              <Select value={activityType} onChange={(e) => setActivityType(e.target.value)}>
                <option value="study">Deep Study</option>
                <option value="revision">Revision</option>
                <option value="notes">Notes Review</option>
                <option value="quiz">Quiz Practice</option>
                <option value="pomodoro">Pomodoro</option>
              </Select>
            </div>
            <Button type="submit" className="w-full">
              <Plus className="h-4 w-4" /> Log Session
            </Button>
          </form>

          {/* Live Pomodoro Study Timer */}
          <div className="mt-5 rounded-xl border border-border bg-secondary/40 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Live Pomodoro Timer
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => switchPomodoroMode("focus")}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    pomodoroMode === "focus" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                  }`}
                >
                  25m Focus
                </button>
                <button
                  type="button"
                  onClick={() => switchPomodoroMode("break")}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    pomodoroMode === "break" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                  }`}
                >
                  5m Break
                </button>
              </div>
            </div>
            <div className="my-2 text-center font-mono text-3xl font-bold tracking-wider">
              {String(Math.floor(pomodoroSeconds / 60)).padStart(2, "0")}:
              {String(pomodoroSeconds % 60).padStart(2, "0")}
            </div>
            <div className="flex items-center justify-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setPomodoroRunning((r) => !r)}>
                {pomodoroRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {pomodoroRunning ? "Pause" : "Start"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => switchPomodoroMode(pomodoroMode)}>
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              {pomodoroMode === "focus" && (
                <Button size="sm" onClick={logPomodoroSession}>
                  Save Log
                </Button>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-5 lg:col-span-4">
          <h3 className="mb-3 text-base font-semibold">Subject-wise Progress</h3>
          {data.subject_progress.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add a syllabus in Study Planner to track subjects.</p>
          ) : (
            <div className="space-y-3">
              {data.subject_progress.map((sp) => (
                <div key={sp.subject_id} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium">
                    <span>{sp.subject}</span>
                    <span>
                      {sp.completed}/{sp.total} ({sp.percentage}%)
                    </span>
                  </div>
                  <ProgressBar value={sp.percentage} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 lg:col-span-4">
          <h3 className="mb-3 text-base font-semibold">Weak Topics & Revision Advice</h3>
          {data.weak_topics.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="No Weak Topics Flagged"
              description="Topics scoring below 70% in quizzes automatically appear here with targeted revision advice."
            />
          ) : (
            <div className="space-y-2.5">
              {data.weak_topics.map((wt, i) => (
                <div key={i} className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      {wt.topic}
                    </span>
                    <Badge variant="warning">{wt.average_score}%</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{wt.recommendation}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Study Sessions with Edit / Delete */}
      <Card className="p-5">
        <h3 className="mb-3 text-base font-semibold">Recent Study Sessions</h3>
        {data.recent_sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No manual or Pomodoro study sessions logged yet.</p>
        ) : (
          <div className="space-y-2">
            {data.recent_sessions.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center"
              >
                {editingSessionId === sess.id ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <Input
                      className="max-w-xs"
                      value={editTopic}
                      onChange={(e) => setEditTopic(e.target.value)}
                      placeholder="Topic"
                    />
                    <Input
                      type="number"
                      className="w-24"
                      min="1"
                      max="720"
                      value={editMinutes}
                      onChange={(e) => setEditMinutes(e.target.value)}
                    />
                    <Button size="sm" onClick={() => handleUpdateSession(sess.id)}>
                      <Save className="h-3.5 w-3.5" /> Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingSessionId(null)}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{sess.subject_name}</span>
                        <Badge variant="indigo">{sess.activity_type}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {sess.topic_title || "General study"} · {sess.duration_minutes} mins · {sess.session_date}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingSessionId(sess.id);
                          setEditTopic(sess.topic_title || "");
                          setEditMinutes(String(sess.duration_minutes));
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDeleteSession(sess.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
