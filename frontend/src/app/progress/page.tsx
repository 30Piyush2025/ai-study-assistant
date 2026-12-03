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

  const loadProgress = async () => {
    setLoading(true);
    try {
      const res = await api.get<ProgressData>("/api/progress");
      setData(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load progress", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/api/progress/session", {
        subject_name: subjectName,
        topic_title: topicTitle,
        duration_minutes: Number(minutes),
        activity_type: activityType,
      });
      toast("Study session logged & saved!", "success");
      setTopicTitle("");
      await loadProgress();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to log session", "error");
    }
  };

  if (loading || !data) {
    return <Card className="h-64 animate-pulse p-6" />;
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
            <CheckCircle2 className="h-4 w-4 text-[#2F7D63]" />
          </div>
          <div className="mt-2 text-3xl font-bold">
            {summary.completed_topics} / {summary.total_topics}
          </div>
          <ProgressBar value={summary.overall_completion_pct} className="mt-3" />
        </Card>

        <Card className="p-5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>AVG QUIZ SCORE</span>
            <Award className="h-4 w-4 text-[#B4761E]" />
          </div>
          <div className="mt-2 text-3xl font-bold">{summary.avg_quiz_score}%</div>
          <div className="mt-1 text-xs text-muted-foreground">Across {data.quiz_history.length} attempts</div>
        </Card>

        <Card className="p-5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>REVISION COMPLETION</span>
            <TrendingUp className="h-4 w-4 text-[#3B6CE8]" />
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
                <Bar dataKey="hours" fill="#C96442" radius={[8, 8, 0, 0]} />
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
                  <Line type="monotone" dataKey="percentage" stroke="#2F7D63" strokeWidth={2.5} dot={{ r: 4 }} />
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
              </Select>
            </div>
            <Button type="submit" className="w-full">
              <Plus className="h-4 w-4" /> Log Session
            </Button>
          </form>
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
                <div key={i} className="rounded-xl border border-[#B4761E]/30 bg-[#B4761E]/5 p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <AlertTriangle className="h-4 w-4 text-[#B4761E]" />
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
    </div>
  );
}
