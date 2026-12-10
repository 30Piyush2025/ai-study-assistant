"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileSearch,
  Search,
  ExternalLink,
  DownloadCloud,
  Sparkles,
  CheckCircle2,
  Trash2,
  Clock,
  PenTool,
  CheckSquare,
  MessageSquareText,
  Globe,
  Flame,
  FileText,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  PaperImportResult,
  PaperSearchRecord,
} from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  useToast,
} from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

const QUICK_PROMPTS = [
  {
    label: "Class 10 CBSE Science (Last 4 yrs)",
    query: "Class 10 CBSE Science last 4 years question paper PDF",
    level: "Class 10",
    board: "CBSE",
    subject: "Science",
    years: 4,
  },
  {
    label: "Class 9 CBSE Maths Sample Papers",
    query: "Class 9 CBSE Mathematics previous year and sample papers",
    level: "Class 9",
    board: "CBSE",
    subject: "Mathematics",
    years: 4,
  },
  {
    label: "Class 12 CBSE Physics PYQs",
    query: "Class 12 CBSE Physics last 5 years board question papers",
    level: "Class 12",
    board: "CBSE",
    subject: "Physics",
    years: 5,
  },
  {
    label: "B.Tech Operating Systems PYQs",
    query: "B.Tech AKTU Operating Systems last 4 years question paper",
    level: "B.Tech",
    board: "AKTU",
    subject: "Operating Systems",
    years: 4,
  },
];

export default function ExamPapersPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [educationLevel, setEducationLevel] = useState("");
  const [boardOrUniversity, setBoardOrUniversity] = useState("");
  const [subject, setSubject] = useState("");
  const [yearsRequested, setYearsRequested] = useState("4");

  const [searching, setSearching] = useState(false);
  const [history, setHistory] = useState<PaperSearchRecord[]>([]);
  const [activeSearch, setActiveSearch] = useState<PaperSearchRecord | null>(null);
  const [providerNote, setProviderNote] = useState<string | null>(null);

  const [importingUrls, setImportingUrls] = useState<Record<string, boolean>>({});
  const [importedByUrl, setImportedByUrl] = useState<Record<string, PaperImportResult>>({});
  const [creatingPack, setCreatingPack] = useState<"quiz" | "notes" | null>(null);

  const loadHistory = async (selectLatest = false) => {
    try {
      const res = await api.get<{ searches: PaperSearchRecord[] }>("/api/papers/history");
      setHistory(res.searches);
      if (selectLatest && res.searches.length > 0 && !activeSearch) {
        setActiveSearch(res.searches[0]);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load paper history", "error");
    }
  };

  useEffect(() => {
    loadHistory(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setProviderNote(null);
    try {
      const res = await api.post<{
        search: PaperSearchRecord;
        provider_note?: string | null;
      }>("/api/papers/search", {
        query: query.trim(),
        education_level: educationLevel.trim(),
        board_or_university: boardOrUniversity.trim(),
        subject: subject.trim(),
        years_requested: Number(yearsRequested) || 4,
      });
      setActiveSearch(res.search);
      setProviderNote(res.provider_note || null);
      if (res.search.provider === "local_fallback" && res.provider_note) {
        toast(res.provider_note, "info");
      } else {
        toast(`Found ${res.search.papers.length} exam paper resources!`, "success");
      }
      await loadHistory(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Search failed", "error");
    } finally {
      setSearching(false);
    }
  };

  const handleQuickFill = (preset: (typeof QUICK_PROMPTS)[number]) => {
    setQuery(preset.query);
    setEducationLevel(preset.level);
    setBoardOrUniversity(preset.board);
    setSubject(preset.subject);
    setYearsRequested(String(preset.years));
  };

  const handleImportUrl = async (url: string, title: string) => {
    if (importingUrls[url]) return;
    setImportingUrls((prev) => ({ ...prev, [url]: true }));
    try {
      const res = await api.post<PaperImportResult>("/api/papers/import", {
        url,
        title,
        subject: activeSearch?.subject || subject || activeSearch?.board_or_university || "Exam PYQs",
      });
      setImportedByUrl((prev) => ({ ...prev, [url]: res }));
      if (res.is_pdf && res.document) {
        toast(`Imported '${res.document.title}' (${res.document.page_count} pages) into Study Material!`, "success");
      } else if (res.discovered_pdfs.length > 0) {
        toast(`Found ${res.discovered_pdfs.length} downloadable PDF link(s) on this page!`, "success");
      } else if (res.document) {
        toast(`Saved page content '${res.document.title}' into Study Material!`, "success");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not import this link", "error");
    } finally {
      setImportingUrls((prev) => ({ ...prev, [url]: false }));
    }
  };

  const handleCreateStudyPack = async (packType: "quiz" | "notes") => {
    if (!activeSearch) return;
    setCreatingPack(packType);
    try {
      const res = await api.post<{
        pack_type: "quiz" | "notes";
        quiz_id?: number;
        note_id?: number;
      }>("/api/papers/create-study-pack", {
        search_id: activeSearch.id,
        pack_type: packType,
        num_questions: 5,
        difficulty: "medium",
        language: "English",
      });
      if (res.pack_type === "quiz") {
        toast("PYQ Mock Quiz created! Opening Practice Tests...", "success");
        router.push("/quiz");
      } else {
        toast("PYQ Revision Notes generated! Opening Notes Studio...", "success");
        router.push("/notes");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to generate study pack", "error");
    } finally {
      setCreatingPack(null);
    }
  };

  const handleDeleteHistory = async (id: number) => {
    try {
      await api.del(`/api/papers/history/${id}`);
      if (activeSearch?.id === id) setActiveSearch(null);
      toast("Search removed from history.", "info");
      await loadHistory(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Search Header Card */}
      <Card className="p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileSearch className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-lg font-bold text-foreground">
                AI Exam Papers &amp; PYQ Finder
              </h2>
              <p className="text-xs text-muted-foreground">
                Type your Class, Board, or University (e.g. &ldquo;Class 10 CBSE last 4 years paper&rdquo;) — AI searches Google for verified papers and lets you import them directly.
              </p>
            </div>
          </div>
          <Badge variant="indigo">Google Search Grounded</Badge>
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Input
              className="flex-1"
              placeholder="e.g., Class 10 CBSE Science last 4 years paper, Class 9 CBSE Maths, AKTU B.Tech OS PYQ..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              required
            />
            <Button type="submit" disabled={searching} className="shrink-0">
              <Search className="h-4 w-4" />
              {searching ? "Searching Google..." : "Find Exam Papers"}
            </Button>
          </div>

          {/* Optional Filters */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Input
              placeholder="Class / Course (e.g. Class 10)"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value)}
            />
            <Input
              placeholder="Board / Univ (e.g. CBSE)"
              value={boardOrUniversity}
              onChange={(e) => setBoardOrUniversity(e.target.value)}
            />
            <Input
              placeholder="Subject (e.g. Science)"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <Select value={yearsRequested} onChange={(e) => setYearsRequested(e.target.value)}>
              <option value="2">Last 2 Years</option>
              <option value="3">Last 3 Years</option>
              <option value="4">Last 4 Years</option>
              <option value="5">Last 5 Years</option>
              <option value="10">Last 10 Years</option>
            </Select>
          </div>

          {/* Quick-fill Student Examples */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-muted-foreground">Try:</span>
            {QUICK_PROMPTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleQuickFill(preset)}
                className="rounded-full border border-border/80 bg-secondary/60 px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-primary/10 hover:text-primary"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </form>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Results Area */}
        <div className="space-y-5 lg:col-span-8">
          {!activeSearch ? (
            <Card className="p-8">
              <EmptyState
                icon={<Globe className="h-10 w-10" />}
                title="Search Previous-Year Question Papers"
                description="Enter your class, board, or university above to fetch verified official links, direct PDF imports, and repeated exam topics."
              />
            </Card>
          ) : (
            <>
              {/* Overview & 1-Click Study Actions */}
              <Card className="p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-base font-bold text-foreground">
                      {activeSearch.query}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {activeSearch.education_level && (
                        <Badge variant="default">{activeSearch.education_level}</Badge>
                      )}
                      {activeSearch.board_or_university && (
                        <Badge variant="indigo">{activeSearch.board_or_university}</Badge>
                      )}
                      {activeSearch.subject && (
                        <Badge variant="success">{activeSearch.subject}</Badge>
                      )}
                      <Badge variant={activeSearch.provider === "gemini_google_search" ? "success" : "warning"}>
                        {activeSearch.provider === "gemini_google_search"
                          ? "Google Search Verified"
                          : "Fallback Mode"}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCreateStudyPack("notes")}
                      disabled={creatingPack !== null}
                    >
                      <PenTool className="h-3.5 w-3.5" />
                      {creatingPack === "notes" ? "Creating Notes..." : "Make PYQ Notes"}
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleCreateStudyPack("quiz")}
                      disabled={creatingPack !== null}
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                      {creatingPack === "quiz" ? "Building Quiz..." : "Mock PYQ Quiz"}
                    </Button>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-foreground/90">{activeSearch.summary}</p>

                {providerNote && (
                  <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
                    {providerNote}
                  </div>
                )}

                {activeSearch.web_search_queries.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Searched Google for:
                    </span>
                    {activeSearch.web_search_queries.map((wq, idx) => (
                      <span
                        key={idx}
                        className="rounded-md bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground"
                      >
                        {wq}
                      </span>
                    ))}
                  </div>
                )}
              </Card>

              {/* Paper Cards */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">
                    Discovered Papers &amp; Direct Links ({activeSearch.papers.length})
                  </h4>
                </div>

                {activeSearch.papers.map((paper, idx) => {
                  const imported = importedByUrl[paper.url];
                  const isBusy = !!importingUrls[paper.url];

                  return (
                    <Card key={`${paper.url}-${idx}`} className="p-4">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-foreground">{paper.title}</span>
                            <Badge variant="indigo">{paper.year}</Badge>
                            <Badge variant="default">{paper.paper_type}</Badge>
                            {paper.is_pdf_likely && <Badge variant="success">PDF</Badge>}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Source: <span className="font-medium text-foreground/80">{paper.source_name}</span>
                          </div>
                          {paper.description && (
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {paper.description}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <a
                            href={paper.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open Paper
                          </a>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleImportUrl(paper.url, paper.title)}
                            disabled={isBusy}
                          >
                            <DownloadCloud className="h-3.5 w-3.5" />
                            {isBusy ? "Importing..." : imported?.document ? "Imported" : "Import to Library"}
                          </Button>
                        </div>
                      </div>

                      {/* Imported Document Quick Links */}
                      {imported?.document && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3 py-2 text-xs">
                          <div className="flex items-center gap-2 font-medium text-teal-700 dark:text-teal-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>
                              Saved &ldquo;{imported.document.title}&rdquo; ({imported.document.page_count} page(s), {imported.document.word_count} words)
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Link
                              href={`/notes?doc=${imported.document.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-card px-2.5 py-1 font-semibold text-primary shadow-sm hover:bg-secondary"
                            >
                              <PenTool className="h-3 w-3" /> Notes
                            </Link>
                            <Link
                              href={`/chat?doc=${imported.document.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-card px-2.5 py-1 font-semibold text-primary shadow-sm hover:bg-secondary"
                            >
                              <MessageSquareText className="h-3 w-3" /> Ask AI
                            </Link>
                            <Link
                              href={`/quiz?doc=${imported.document.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-card px-2.5 py-1 font-semibold text-primary shadow-sm hover:bg-secondary"
                            >
                              <CheckSquare className="h-3 w-3" /> Quiz
                            </Link>
                          </div>
                        </div>
                      )}

                      {/* Discovered PDF Links inside Webpage */}
                      {imported && imported.discovered_pdfs.length > 0 && (
                        <div className="mt-3 space-y-1.5 rounded-xl border border-border/70 bg-secondary/40 p-3">
                          <div className="text-[11px] font-semibold text-foreground/80">
                            PDFs found on this page (click to import directly):
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {imported.discovered_pdfs.map((pdf, pIdx) => (
                              <button
                                key={`${pdf.url}-${pIdx}`}
                                type="button"
                                onClick={() => handleImportUrl(pdf.url, pdf.title)}
                                disabled={!!importingUrls[pdf.url]}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/10"
                              >
                                <FileText className="h-3 w-3" />
                                <span className="max-w-[220px] truncate">{pdf.title}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Right Sidebar: Repeated Topics + Grounding Sources + Search History */}
        <div className="space-y-5 lg:col-span-4">
          {activeSearch && activeSearch.repeated_topics.length > 0 && (
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                <h3 className="font-heading text-sm font-bold text-foreground">
                  Most Repeated Exam Topics
                </h3>
              </div>
              <div className="space-y-2.5">
                {activeSearch.repeated_topics.map((rt, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-border/70 bg-secondary/40 p-3"
                  >
                    <div className="text-xs font-semibold text-foreground">{rt.topic}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge variant="warning">{rt.frequency}</Badge>
                      <Badge variant="default">{rt.weightage_hint}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {activeSearch && activeSearch.grounding_sources.length > 0 && (
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h3 className="font-heading text-sm font-bold text-foreground">
                  Google Grounding Sources
                </h3>
              </div>
              <div className="space-y-2">
                {activeSearch.grounding_sources.map((src, idx) => (
                  <a
                    key={idx}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs font-medium text-primary transition-colors hover:bg-secondary"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <h3 className="font-heading text-sm font-bold text-foreground">
                Saved Paper Searches ({history.length})
              </h3>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Your searched boards, universities, and question paper sets will appear here.
              </p>
            ) : (
              <div className="space-y-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-start justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                      activeSearch?.id === item.id
                        ? "border-primary bg-primary/10"
                        : "border-border/70 bg-background/60 hover:bg-secondary/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSearch(item);
                        setProviderNote(null);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-semibold text-foreground">
                        {item.query}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {item.papers.length} link(s) · {formatDate(item.created_at)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistory(item.id)}
                      aria-label="Delete search"
                      className="rounded-lg p-1 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
