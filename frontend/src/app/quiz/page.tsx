"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckSquare,
  Clock,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { Quiz, QuizSubmitResult, UploadedDocument } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  ProgressBar,
  Select,
  Textarea,
  useToast,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export default function QuizPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<QuizSubmitResult | null>(null);

  // Timer
  const [useTimer, setUseTimer] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const autoSubmittedRef = useRef(false);

  // Generator form
  const [docId, setDocId] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [subject, setSubject] = useState("General");
  const [unit, setUnit] = useState("");
  const [topic, setTopic] = useState("");
  const [numQuestions, setNumQuestions] = useState("5");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [questionType, setQuestionType] = useState("mixed");
  const [timerMinutes, setTimerMinutes] = useState("10");
  const [generating, setGenerating] = useState(false);

  const loadData = async () => {
    try {
      const [dRes, qRes] = await Promise.all([
        api.get<{ documents: UploadedDocument[] }>("/api/documents"),
        api.get<{ quizzes: Quiz[] }>("/api/quiz"),
      ]);
      setDocs(dRes.documents);
      setQuizzes(qRes.quizzes);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load quizzes", "error");
    }
  };

  useEffect(() => {
    loadData();
    const params = new URLSearchParams(window.location.search);
    const d = params.get("doc");
    if (d && !Number.isNaN(Number(d))) setDocId(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeQuiz || result) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      if (useTimer) {
        setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeQuiz, result, useTimer]);

  useEffect(() => {
    if (
      activeQuiz &&
      !result &&
      useTimer &&
      secondsLeft === 0 &&
      elapsedSeconds > 0 &&
      !autoSubmittedRef.current
    ) {
      autoSubmittedRef.current = true;
      toast("Time is up! Submitting quiz automatically...", "info");
      handleSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, activeQuiz, result, useTimer, elapsedSeconds]);

  const startQuiz = (qz: Quiz) => {
    autoSubmittedRef.current = false;
    setActiveQuiz(qz);
    setQIndex(0);
    setAnswers({});
    setResult(null);
    setElapsedSeconds(0);
    setSecondsLeft((qz.timer_minutes || 10) * 60);
  };

  const viewLastAttempt = (qz: Quiz) => {
    const last = qz.attempts[qz.attempts.length - 1];
    if (!last || !last.results_detail) {
      startQuiz(qz);
      return;
    }
    autoSubmittedRef.current = true;
    setActiveQuiz(qz);
    setResult({
      attempt_id: last.id,
      quiz_id: qz.id,
      score: last.score,
      total_questions: last.total_questions,
      percentage: last.percentage,
      time_taken_seconds: last.time_taken_seconds,
      topic_breakdown: last.topic_breakdown,
      results_detail: last.results_detail,
    });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await api.post<{ quiz: Quiz }>("/api/quiz/generate", {
        document_id: docId ? Number(docId) : null,
        source_text: docId ? undefined : sourceText,
        subject,
        unit,
        topic,
        num_questions: Number(numQuestions),
        difficulty,
        question_type: questionType,
        timer_minutes: Number(timerMinutes),
      });
      toast("Quiz generated!", "success");
      await loadData();
      startQuiz(res.quiz);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Quiz generation failed", "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async () => {
    if (!activeQuiz) return;
    try {
      const res = await api.post<QuizSubmitResult>(`/api/quiz/${activeQuiz.id}/submit`, {
        answers,
        time_taken_seconds: elapsedSeconds,
      });
      setResult(res);
      toast(`Quiz submitted! Score: ${res.score}/${res.total_questions} (${res.percentage}%)`, "success");
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Submission failed", "error");
    }
  };

  const deleteQuiz = async (id: number) => {
    try {
      await api.del(`/api/quiz/${id}`);
      if (activeQuiz?.id === id) setActiveQuiz(null);
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete quiz", "error");
    }
  };

  const currentQ = activeQuiz?.questions[qIndex];
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Quiz Builder + Saved Quizzes */}
      <div className="space-y-4 lg:col-span-4">
        <Card className="p-5">
          <h2 className="text-base font-semibold">Practice Tests</h2>
          <form onSubmit={handleGenerate} className="mt-3 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Source Document</label>
              <Select value={docId} onChange={(e) => setDocId(e.target.value)}>
                <option value="">— Paste custom text below —</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </Select>
            </div>
            {!docId && (
              <Textarea
                rows={4}
                placeholder="Paste study material for quiz..."
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
              />
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
              <Input placeholder="Unit (opt)" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </div>
            <Input placeholder="Topic focus (optional)" value={topic} onChange={(e) => setTopic(e.target.value)} />
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs">Questions</label>
                <Input type="number" min="1" max="20" value={numQuestions} onChange={(e) => setNumQuestions(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs">Difficulty</label>
                <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs">Question Type</label>
                <Select value={questionType} onChange={(e) => setQuestionType(e.target.value)}>
                  <option value="mixed">Mixed</option>
                  <option value="mcq">Multiple Choice</option>
                  <option value="true_false">True / False</option>
                  <option value="short_answer">Short Answer</option>
                  <option value="fill_blank">Fill in the Blanks</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs">Timer (mins)</label>
                <Input type="number" min="1" max="120" value={timerMinutes} onChange={(e) => setTimerMinutes(e.target.value)} />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={useTimer} onChange={(e) => setUseTimer(e.target.checked)} />
              Enable countdown timer during quiz
            </label>

            <Button type="submit" className="w-full" disabled={generating}>
              <Sparkles className="h-4 w-4" />
              {generating ? "Generating Quiz..." : "Generate & Start Quiz"}
            </Button>
          </form>
        </Card>

        <Card className="p-4">
          <h3 className="mb-2.5 text-sm font-semibold">Saved Quizzes ({quizzes.length})</h3>
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {quizzes.map((qz) => (
              <div
                key={qz.id}
                onClick={() => startQuiz(qz)}
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-xl border p-2.5 text-xs",
                  activeQuiz?.id === qz.id ? "border-primary bg-primary/10" : "border-border hover:bg-accent/50"
                )}
              >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{qz.title}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {qz.questions.length} Qs · {qz.attempts.length} attempt(s)
                      {qz.attempts.length > 0 && (
                        <> · Last: {qz.attempts[qz.attempts.length - 1].percentage}%</>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {qz.attempts.length > 0 && qz.attempts[qz.attempts.length - 1].results_detail && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          viewLastAttempt(qz);
                        }}
                        className="rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10"
                      >
                        Review
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteQuiz(qz.id);
                      }}
                      className="p-1 text-muted-foreground hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Right: Interactive Quiz Runner or Results */}
      <div className="lg:col-span-8">
        {!activeQuiz ? (
          <EmptyState
            icon={<CheckSquare className="h-6 w-6" />}
            title="Ready for a Practice Test"
            description="Generate a customized quiz from any uploaded PDF or topic with MCQs, True/False, Fill-in-the-Blanks, and Short Answer questions."
          />
        ) : result ? (
          <Card className="space-y-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div>
                <Badge variant={result.percentage >= 70 ? "success" : "warning"}>Quiz Completed</Badge>
                <h3 className="mt-2 text-2xl font-bold">
                  Score: {result.score} / {result.total_questions} ({result.percentage}%)
                </h3>
                <p className="text-xs text-muted-foreground">Time taken: {result.time_taken_seconds}s</p>
              </div>
              <Button onClick={() => startQuiz(activeQuiz)}>Retake Quiz</Button>
            </div>

            {/* Topic Breakdown */}
            <div>
              <h4 className="mb-2 text-sm font-semibold">Topic-wise Performance</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(result.topic_breakdown).map(([tag, st]) => (
                  <div key={tag} className="rounded-xl border border-border p-3">
                    <div className="flex justify-between text-xs font-medium">
                      <span>{tag}</span>
                      <span>
                        {st.correct}/{st.total} ({st.percentage}%)
                      </span>
                    </div>
                    <ProgressBar value={st.percentage} className="mt-2" />
                  </div>
                ))}
              </div>
            </div>

            {/* Detailed Answers & Explanations */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold">Answer Review & Explanations</h4>
              {result.results_detail.map((item, idx) => (
                <div
                  key={item.question_id}
                  className={cn(
                    "rounded-xl border p-4 text-sm",
                    item.is_correct ? "border-teal-500/30 bg-teal-500/5" : "border-rose-500/30 bg-rose-500/5"
                  )}
                >
                  <div className="flex items-start gap-2 font-medium">
                    {item.is_correct ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    )}
                    <span>
                      Q{idx + 1}. {item.question_text}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 pl-6 text-xs">
                    <div>
                      Your answer:{" "}
                      <span className="font-semibold">{item.submitted_answer || "(Blank)"}</span>
                    </div>
                    <div>
                      Correct answer:{" "}
                      <span className="font-semibold text-teal-700 dark:text-teal-300">{item.correct_answer}</span>
                    </div>
                    <div className="text-muted-foreground">Explanation: {item.explanation}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : currentQ ? (
          <Card className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <div className="text-xs font-medium text-muted-foreground">{activeQuiz.title}</div>
                <div className="text-sm font-semibold">
                  Question {qIndex + 1} of {activeQuiz.questions.length}
                </div>
              </div>
              {useTimer && (
                <Badge variant={secondsLeft < 60 ? "danger" : "indigo"}>
                  <Clock className="h-3.5 w-3.5" />
                  {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
                </Badge>
              )}
            </div>

            <ProgressBar
              value={((qIndex + 1) / activeQuiz.questions.length) * 100}
              className="mb-6"
            />

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Badge>{currentQ.question_type.replace("_", " ").toUpperCase()}</Badge>
                <Badge variant="indigo">{currentQ.topic_tag}</Badge>
              </div>
              <h3 className="text-lg font-medium">{currentQ.question_text}</h3>

              {currentQ.options && currentQ.options.length > 0 ? (
                <div className="space-y-2.5">
                  {currentQ.options.map((opt, idx) => {
                    const selected = answers[String(currentQ.id)] === opt;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [String(currentQ.id)]: opt }))}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition-all",
                          selected
                            ? "border-primary bg-primary/12 font-medium"
                            : "border-border hover:bg-accent/50"
                        )}
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-xs">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <Input
                  placeholder="Type your answer..."
                  value={answers[String(currentQ.id)] || ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [String(currentQ.id)]: e.target.value }))
                  }
                />
              )}
            </div>

            <div className="mt-8 flex items-center justify-between">
              <Button
                variant="outline"
                disabled={qIndex === 0}
                onClick={() => setQIndex((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft className="h-4 w-4" /> Previous
              </Button>

              <div className="flex gap-2">
                {qIndex < activeQuiz.questions.length - 1 ? (
                  <Button onClick={() => setQIndex((i) => i + 1)}>
                    Next <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button variant="primary" onClick={handleSubmit}>
                    Submit Quiz
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
