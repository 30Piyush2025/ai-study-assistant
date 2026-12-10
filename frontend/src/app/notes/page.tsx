"use client";

import React, { useEffect, useState } from "react";
import {
  PenTool,
  Download,
  RefreshCw,
  Edit3,
  Save,
  Trash2,
  Sparkles,
  BookMarked,
  GitBranch,
  Network,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  GeneratedNoteSummary,
  NoteStyle,
  StructuredNoteContent,
  UploadedDocument,
} from "@/lib/types";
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
import { FlowchartSvg, MindMapSvg } from "@/components/ui/DiagramSvg";
import { cn } from "@/lib/utils";

const NOTE_STYLE_OPTIONS: Array<{
  value: NoteStyle;
  label: string;
  hint: string;
  swatches: [string, string];
}> = [
  {
    value: "style_dotted_technical",
    label: "Dotted Technical Notes",
    hint: "Off-white dot grid, teal & yellow highlights, timestamp badges, derivations & PRO TIP boxes.",
    swatches: ["#4DB6AC", "#FFF176"],
  },
  {
    value: "style_bujo_mindmap",
    label: "Bullet-Journal Mind-Map",
    hint: "Ivory dot grid, terracotta & sage pastel accents, central concept mind-map & solving guide.",
    swatches: ["#E07A5F", "#81B29A"],
  },
  {
    value: "style_lined_visual",
    label: "Ruled Lined Visual Notes",
    hint: "Ruled paper with pink margin, olive & mustard accents, flowcharts, tables & KEY TAKEAWAYS.",
    swatches: ["#606C38", "#DDA15E"],
  },
  {
    value: "style_cream_sketchnote",
    label: "Cream Sketchnote Summary",
    hint: "Smooth cream unlined paper, warm amber banners, framed formulas & GOLDEN RULE callouts.",
    swatches: ["#F59E0B", "#FBBF24"],
  },
];

const NOTE_STYLE_LABELS: Record<string, string> = Object.fromEntries(
  NOTE_STYLE_OPTIONS.map((opt) => [opt.value, opt.label])
);

function formatNoteStyleLabel(style?: string): string {
  if (!style) return NOTE_STYLE_LABELS.style_dotted_technical;
  return NOTE_STYLE_LABELS[style] || style.replace(/_/g, " ");
}

function resolveNoteStyle(note: GeneratedNoteSummary): NoteStyle | undefined {
  const raw = note.note_style || note.structured_content?.note_style;
  if (
    raw === "style_dotted_technical" ||
    raw === "style_bujo_mindmap" ||
    raw === "style_lined_visual" ||
    raw === "style_cream_sketchnote"
  ) {
    return raw;
  }
  return undefined;
}

function highlightText(text: string, keywords: string[], enabled: boolean) {
  if (!enabled || !keywords.length || !text) return text;
  const escaped = keywords
    .filter((k) => k.trim().length > 2)
    .slice(0, 8)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!escaped.length) return text;
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    regex.test(part) ? (
      <mark key={idx} className="rounded bg-yellow-200/90 px-1 text-slate-900">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export default function NotesStudioPage() {
  const { toast } = useToast();
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [library, setLibrary] = useState<GeneratedNoteSummary[]>([]);
  const [activeNote, setActiveNote] = useState<GeneratedNoteSummary | null>(null);
  const [generating, setGenerating] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Customization controls
  const [documentId, setDocumentId] = useState<string>("");
  const [sourceText, setSourceText] = useState("");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("General");
  const [noteMode, setNoteMode] = useState<"diagram_theory" | "theory_only" | "diagram_only">("diagram_theory");
  const [noteStyle, setNoteStyle] = useState<NoteStyle>("style_dotted_technical");
  const [customInstructions, setCustomInstructions] = useState("");
  const [detailLevel, setDetailLevel] = useState<"short" | "detailed">("detailed");
  const [targetPages, setTargetPages] = useState<string>("18");
  const [libraryFilter, setLibraryFilter] = useState<"all" | "detailed" | "short">("all");
  const [language, setLanguage] = useState<"English" | "Hinglish">("English");
  const [paperStyle, setPaperStyle] = useState<"ruled" | "plain" | "grid">("ruled");
  const [inkColor, setInkColor] = useState<"blue" | "black">("blue");

  const [highlightKeywords, setHighlightKeywords] = useState(true);
  const [includeFormulas, setIncludeFormulas] = useState(true);
  const [includeExamples, setIncludeExamples] = useState(true);
  const [includeDiagrams, setIncludeDiagrams] = useState(true);
  const [includeFlowcharts, setIncludeFlowcharts] = useState(true);
  const [includeMindmaps, setIncludeMindmaps] = useState(true);
  const [includeExamQuestions, setIncludeExamQuestions] = useState(true);

  // Editor state
  const [editMode, setEditMode] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDraft, setEditDraft] = useState<StructuredNoteContent | null>(null);

  const syncNoteControls = (note: GeneratedNoteSummary) => {
    const matchedStyle = resolveNoteStyle(note);
    if (matchedStyle) setNoteStyle(matchedStyle);
    const optCustom = note.options?.custom_instructions;
    setCustomInstructions(
      note.custom_instructions ||
        note.structured_content?.custom_instructions ||
        (typeof optCustom === "string" ? optCustom : "") ||
        ""
    );
  };

  const loadNotesOnly = async () => {
    try {
      const notesRes = await api.get<{ notes: GeneratedNoteSummary[] }>("/api/notes");
      setLibrary(notesRes.notes);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to refresh notes library", "error");
    }
  };

  const loadAll = async () => {
    try {
      const [docsRes, notesRes] = await Promise.all([
        api.get<{ documents: UploadedDocument[] }>("/api/documents"),
        api.get<{ notes: GeneratedNoteSummary[] }>("/api/notes"),
      ]);
      setDocs(docsRes.documents);
      setLibrary(notesRes.notes);
      if (!activeNote && notesRes.notes.length > 0) {
        const firstNote = notesRes.notes[0];
        setActiveNote(firstNote);
        syncNoteControls(firstNote);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load notes studio", "error");
    }
  };

  useEffect(() => {
    loadAll();
    const params = new URLSearchParams(window.location.search);
    const docParam = params.get("doc");
    if (docParam) setDocumentId(docParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buildPayload = () => ({
    document_id: documentId ? Number(documentId) : null,
    source_text: documentId ? undefined : sourceText,
    title: title || undefined,
    subject,
    note_mode: noteMode,
    note_style: noteStyle,
    custom_instructions: customInstructions.trim() || undefined,
    detail_level: detailLevel,
    target_pages: detailLevel === "detailed" ? Number(targetPages) : 4,
    language,
    paper_style: paperStyle,
    ink_color: inkColor,
    highlight_keywords: highlightKeywords,
    include_formulas: includeFormulas,
    include_examples: includeExamples,
    include_diagrams: includeDiagrams,
    include_flowcharts: includeFlowcharts,
    include_mindmaps: includeMindmaps,
    include_exam_questions: includeExamQuestions,
  });

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await api.post<{
        note: GeneratedNoteSummary;
        provider?: string;
        provider_note?: string | null;
      }>("/api/notes/generate", buildPayload());
      setActiveNote(res.note);
      setEditMode(false);
      if (res.provider === "local_fallback" && res.provider_note) {
        toast(`Notes generated via local fallback (${res.provider_note})`, "info");
      } else {
        toast("Handwritten notebook notes & PDF generated!", "success");
      }
      await loadNotesOnly();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to generate notes", "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activeNote || generating) return;
    setGenerating(true);
    try {
      const res = await api.post<{
        note: GeneratedNoteSummary;
        provider?: string;
        provider_note?: string | null;
      }>(`/api/notes/${activeNote.id}/regenerate`, buildPayload());
      setActiveNote(res.note);
      if (res.provider === "local_fallback" && res.provider_note) {
        toast(`Notes regenerated via local fallback (${res.provider_note})`, "info");
      } else {
        toast("Notes regenerated with updated settings!", "success");
      }
      await loadNotesOnly();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Regeneration failed", "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeNote || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const safeName = `${activeNote.title.replace(/[^a-z0-9]/gi, "_").slice(0, 40)}.pdf`;
      await api.downloadBlob(`/api/notes/${activeNote.id}/pdf`, safeName);
      toast("Downloading handwritten PDF...", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "PDF download failed", "error");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const startEdit = () => {
    if (!activeNote?.structured_content) return;
    setEditTitle(activeNote.title);
    setEditDraft(JSON.parse(JSON.stringify(activeNote.structured_content)));
    setEditMode(true);
  };

  const saveEdit = async () => {
    if (!activeNote || !editDraft || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await api.put<{ note: GeneratedNoteSummary }>(`/api/notes/${activeNote.id}`, {
        title: editTitle,
        paper_style: paperStyle,
        ink_color: inkColor,
        structured_content: editDraft,
      });
      setActiveNote(res.note);
      setEditMode(false);
      toast("Saved edited notes & updated PDF!", "success");
      await loadNotesOnly();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save edits", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const deleteNote = async (id: number) => {
    try {
      await api.del(`/api/notes/${id}`);
      toast("Note deleted from library.", "info");
      if (activeNote?.id === id) setActiveNote(null);
      await loadNotesOnly();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const sc = activeNote?.structured_content;
  const activeStyle = activeNote?.note_style || sc?.note_style || noteStyle;
  const activePaper = activeNote?.paper_style || paperStyle;
  const activeInk = activeNote?.ink_color || inkColor;
  const paperClass =
    activeStyle === "style_dotted_technical"
      ? "notebook-paper-dotted-tech"
      : activeStyle === "style_bujo_mindmap"
      ? "notebook-paper-bujo"
      : activeStyle === "style_lined_visual"
      ? "notebook-paper-lined-visual"
      : activeStyle === "style_cream_sketchnote"
      ? "notebook-paper-cream-sketch"
      : activePaper === "grid"
      ? "notebook-paper-grid"
      : activePaper === "plain"
      ? "notebook-paper-plain"
      : "notebook-paper-ruled";
  const inkTextClass = activeInk === "black" ? "text-[#1F2937]" : "text-[#1B263B]";
  const filteredLibrary =
    libraryFilter === "all"
      ? library
      : library.filter((n) => (n.detail_level || n.structured_content?.detail_level || "detailed") === libraryFilter);

  return (
    <div className="flex flex-col items-start gap-6 lg:flex-row">
      {/* Left Pane: Stitch Studio Controls (~380px) + Saved Notes Library */}
      <div className="w-full shrink-0 space-y-5 lg:w-[380px]">
        <Card className="p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-lg font-bold text-foreground">
                Handwritten Notes Maker
              </h2>
              <p className="text-xs text-muted-foreground">
                Customize your notebook pages &amp; printable PDF
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <PenTool className="h-4 w-4" />
            </div>
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                Source Document
              </label>
              <Select value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
                <option value="">— Paste custom study text below —</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.source_type.toUpperCase()})
                  </option>
                ))}
              </Select>
            </div>

            {!documentId && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                  Paste Study Content
                </label>
                <Textarea
                  rows={4}
                  placeholder="Paste chapter notes, definitions, or formulas..."
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                  Topic / Title
                </label>
                <Input
                  placeholder="Auto from source"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                  Subject
                </label>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
            </div>

            {/* Stitch Segmented Mode Pills */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                Content Mode
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1">
                {(
                  [
                    ["diagram_theory", "Diagram + Theory"],
                    ["theory_only", "Theory Only"],
                    ["diagram_only", "Diagram Only"],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setNoteMode(val)}
                    className={cn(
                      "rounded-lg px-2 py-2 text-[11px] font-semibold transition-all",
                      noteMode === val
                        ? "bg-card text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Visual Handwritten Note Style Selector (4 PDF Guide Styles) */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                Handwritten Visual Style
              </label>
              <div className="grid grid-cols-1 gap-1.5">
                {NOTE_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNoteStyle(opt.value)}
                    className={cn(
                      "flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all",
                      noteStyle === opt.value
                        ? "border-primary bg-primary/10 text-foreground shadow-sm"
                        : "border-border/80 bg-background/60 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-xs font-semibold",
                          noteStyle === opt.value ? "text-primary" : "text-foreground"
                        )}
                      >
                        {opt.label}
                      </span>
                      <span className="flex items-center gap-1">
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: opt.swatches[0] }}
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: opt.swatches[1] }}
                        />
                      </span>
                    </div>
                    <span className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {opt.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Custom Focus Instructions */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                Custom Focus Instructions{" "}
                <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                placeholder="Focus on numericals, edge cases, or comparison tables"
                maxLength={500}
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                  Notes Length Mode
                </label>
                <Select
                  value={detailLevel}
                  onChange={(e) => setDetailLevel(e.target.value as "short" | "detailed")}
                >
                  <option value="detailed">Detailed Notes (15-20+ Pages)</option>
                  <option value="short">Short Notes (3-5 Pages)</option>
                </Select>
              </div>
              {detailLevel === "detailed" ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                    Detailed Pages Target
                  </label>
                  <Select value={targetPages} onChange={(e) => setTargetPages(e.target.value)}>
                    <option value="15">15 Pages (Minimum)</option>
                    <option value="18">18 Pages (Recommended)</option>
                    <option value="20">20 Pages (Full Lecture)</option>
                    <option value="24">24 Pages (Deep Book/4h)</option>
                  </Select>
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                    Language
                  </label>
                  <div className="grid grid-cols-2 rounded-xl bg-secondary p-1">
                    {(["English", "Hinglish"] as const).map((langOpt) => (
                      <button
                        key={langOpt}
                        type="button"
                        onClick={() => setLanguage(langOpt)}
                        className={cn(
                          "rounded-lg py-1.5 text-xs font-semibold transition-all",
                          language === langOpt
                            ? "bg-card text-primary shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {langOpt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {detailLevel === "detailed" && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                  Language
                </label>
                <div className="grid grid-cols-2 rounded-xl bg-secondary p-1">
                  {(["English", "Hinglish"] as const).map((langOpt) => (
                    <button
                      key={langOpt}
                      type="button"
                      onClick={() => setLanguage(langOpt)}
                      className={cn(
                        "rounded-lg py-1.5 text-xs font-semibold transition-all",
                        language === langOpt
                          ? "bg-card text-primary shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {langOpt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Stitch Visual Paper Style Selector */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                Paper Style
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["ruled", "Ruled"],
                    ["grid", "Grid"],
                    ["plain", "Plain"],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPaperStyle(val)}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs transition-all",
                      paperStyle === val
                        ? "border-2 border-primary bg-primary/5 font-bold text-primary"
                        : "border-border bg-background/60 font-medium text-muted-foreground hover:bg-secondary"
                    )}
                  >
                    <span className="text-[11px] uppercase tracking-wider">{lbl}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Stitch Pen Ink Swatches */}
            <div className="flex items-center justify-between rounded-xl bg-background/70 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-foreground/80">Pen Ink Color</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setInkColor("blue")}
                  title="Midnight Blue Ink"
                  aria-label="Midnight Blue Ink"
                  className={cn(
                    "h-7 w-7 rounded-full bg-[#1E3A8A] transition-all",
                    inkColor === "blue"
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                      : "opacity-75 hover:opacity-100"
                  )}
                />
                <button
                  type="button"
                  onClick={() => setInkColor("black")}
                  title="Charcoal Black Ink"
                  aria-label="Charcoal Black Ink"
                  className={cn(
                    "h-7 w-7 rounded-full bg-[#1F2937] transition-all",
                    inkColor === "black"
                      ? "ring-2 ring-primary ring-offset-2 ring-offset-background"
                      : "opacity-75 hover:opacity-100"
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-border/80 bg-background/50 p-3 text-xs">
              <div className="mb-1 font-semibold text-muted-foreground">Notebook Enhancements</div>
              {[
                ["Highlight important keywords", highlightKeywords, setHighlightKeywords],
                ["Add formulas", includeFormulas, setIncludeFormulas],
                ["Add examples", includeExamples, setIncludeExamples],
                ["Add labelled diagrams", includeDiagrams, setIncludeDiagrams],
                ["Add flowcharts", includeFlowcharts, setIncludeFlowcharts],
                ["Add mind maps", includeMindmaps, setIncludeMindmaps],
                ["Add important exam questions", includeExamQuestions, setIncludeExamQuestions],
              ].map(([lbl, checked, setter], i) => (
                <label key={i} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked as boolean}
                    onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                    className="rounded border-border text-primary accent-primary"
                  />
                  <span>{lbl as string}</span>
                </label>
              ))}
            </div>

            <Button type="submit" className="w-full" disabled={generating}>
              <Sparkles className="h-4 w-4" />
              {generating ? "Crafting Handwritten Notes..." : "Generate Notes"}
            </Button>
          </form>
        </Card>

        {/* Saved Notes Library with Detailed vs Short Filter */}
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-heading text-sm font-bold">
              <BookMarked className="h-4 w-4 text-primary" />
              My Notes Library ({filteredLibrary.length})
            </div>
            <div className="flex gap-1">
              {(
                [
                  ["all", "All"],
                  ["detailed", "Detailed"],
                  ["short", "Short"],
                ] as const
              ).map(([fKey, fLbl]) => (
                <button
                  key={fKey}
                  type="button"
                  onClick={() => setLibraryFilter(fKey)}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                    libraryFilter === fKey
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground hover:text-foreground"
                  )}
                >
                  {fLbl}
                </button>
              ))}
            </div>
          </div>
          {filteredLibrary.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {library.length === 0
                ? "Generated notes appear here automatically."
                : `No ${libraryFilter} notes found yet.`}
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {filteredLibrary.map((n) => {
                const lvl = n.detail_level || n.structured_content?.detail_level || "detailed";
                const pages = n.page_count || n.structured_content?.total_pages || n.structured_content?.sections?.length || 1;
                return (
                <div
                  key={n.id}
                  onClick={() => {
                    setActiveNote(n);
                    setEditMode(false);
                    syncNoteControls(n);
                  }}
                  className={cn(
                    "flex cursor-pointer items-center justify-between rounded-xl border p-2.5 text-xs transition-all",
                    activeNote?.id === n.id
                      ? "border-primary bg-primary/10"
                      : "border-border/80 bg-background/60 hover:bg-secondary"
                  )}
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold">{n.title}</span>
                      <Badge variant={lvl === "detailed" ? "indigo" : "success"} className="shrink-0 px-1.5 py-0 text-[10px]">
                        {lvl === "detailed" ? `Detailed · ${pages}p` : `Short · ${pages}p`}
                      </Badge>
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatNoteStyleLabel(n.note_style || n.structured_content?.note_style)} · {n.language}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNote(n.id);
                    }}
                    className="p-1 text-muted-foreground hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Right Pane: Live Notebook Preview & Editor */}
      <div className="min-w-0 flex-1 space-y-4">
        {!activeNote || !sc ? (
          <EmptyState
            icon={<PenTool className="h-6 w-6" />}
            title="Handwritten Notebook Preview"
            description="Select a source document or paste notes on the left to generate realistic ruled, grid, or plain notebook notes with diagrams and PDF export."
          />
        ) : (
          <>
            <Card className="flex flex-wrap items-center justify-between gap-2 p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="indigo">
                  {formatNoteStyleLabel(activeNote.note_style || sc.note_style)}
                </Badge>
                <Badge>{activeNote.note_mode.replace("_", " ")}</Badge>
                <Badge>{activePaper} paper</Badge>
                <Badge>{activeInk} ink</Badge>
                <Badge variant="success">{activeNote.language}</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {editMode ? (
                  <>
                    <Button size="sm" onClick={saveEdit} disabled={savingEdit}>
                      <Save className="h-3.5 w-3.5" /> {savingEdit ? "Saving..." : "Save & Rebuild PDF"}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditMode(false)} disabled={savingEdit}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <Button size="sm" variant="outline" onClick={startEdit}>
                      <Edit3 className="h-3.5 w-3.5" /> Edit Notes
                    </Button>
                    <Button size="sm" variant="outline" onClick={handleRegenerate} disabled={generating}>
                      <RefreshCw className="h-3.5 w-3.5" /> {generating ? "Regenerating..." : "Regenerate"}
                    </Button>
                    <Button size="sm" onClick={handleDownloadPdf} disabled={downloadingPdf}>
                      <Download className="h-3.5 w-3.5" /> {downloadingPdf ? "Preparing PDF..." : "Download PDF"}
                    </Button>
                  </>
                )}
              </div>
            </Card>

            {editMode && editDraft ? (
              <Card className="space-y-4 p-5">
                <div>
                  <label className="mb-1 block text-xs font-medium">Notebook Title</label>
                  <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                </div>
                {editDraft.sections.map((sec, idx) => (
                  <div key={idx} className="space-y-2 rounded-xl border border-border p-3.5">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        placeholder="Section heading"
                        value={sec.heading}
                        onChange={(e) => {
                          const next = { ...editDraft };
                          next.sections[idx].heading = e.target.value;
                          setEditDraft(next);
                        }}
                      />
                      <Input
                        placeholder="Margin note (optional)"
                        value={sec.margin_note || ""}
                        onChange={(e) => {
                          const next = { ...editDraft };
                          next.sections[idx].margin_note = e.target.value;
                          setEditDraft(next);
                        }}
                      />
                    </div>
                    <Input
                      placeholder="Definition (optional)"
                      value={sec.definition || ""}
                      onChange={(e) => {
                        const next = { ...editDraft };
                        next.sections[idx].definition = e.target.value;
                        setEditDraft(next);
                      }}
                    />
                    <Textarea
                      rows={3}
                      placeholder="Summary"
                      value={sec.summary}
                      onChange={(e) => {
                        const next = { ...editDraft };
                        next.sections[idx].summary = e.target.value;
                        setEditDraft(next);
                      }}
                    />
                    <Textarea
                      rows={2}
                      placeholder="Key points (one per line)"
                      value={(sec.key_points || []).join("\n")}
                      onChange={(e) => {
                        const next = { ...editDraft };
                        next.sections[idx].key_points = e.target.value.split("\n").filter(Boolean);
                        setEditDraft(next);
                      }}
                    />
                    <Input
                      placeholder="Worked example (optional)"
                      value={sec.example || ""}
                      onChange={(e) => {
                        const next = { ...editDraft };
                        next.sections[idx].example = e.target.value;
                        setEditDraft(next);
                      }}
                    />
                  </div>
                ))}
                <div className="space-y-2 rounded-xl border border-border p-3.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold">Formulas & Relations</label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditDraft({
                          ...editDraft,
                          formulas: [...(editDraft.formulas || []), { name: "New Formula", formula: "y = f(x)" }],
                        })
                      }
                    >
                      + Add Formula
                    </Button>
                  </div>
                  {(editDraft.formulas || []).map((fm, fIdx) => (
                    <div key={fIdx} className="grid gap-2 sm:grid-cols-2">
                      <Input
                        placeholder="Formula name"
                        value={fm.name}
                        onChange={(e) => {
                          const next = { ...editDraft, formulas: [...(editDraft.formulas || [])] };
                          next.formulas[fIdx] = { ...fm, name: e.target.value };
                          setEditDraft(next);
                        }}
                      />
                      <Input
                        placeholder="Expression"
                        value={fm.formula}
                        onChange={(e) => {
                          const next = { ...editDraft, formulas: [...(editDraft.formulas || [])] };
                          next.formulas[fIdx] = { ...fm, formula: e.target.value };
                          setEditDraft(next);
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div className="space-y-2 rounded-xl border border-border p-3.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold">Important Exam Questions</label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditDraft({
                          ...editDraft,
                          exam_questions: [
                            ...(editDraft.exam_questions || []),
                            { question: "Explain the core principle with an example.", hint: "Focus on definition + steps." },
                          ],
                        })
                      }
                    >
                      + Add Question
                    </Button>
                  </div>
                  {(editDraft.exam_questions || []).map((eq, qIdx) => (
                    <div key={qIdx} className="grid gap-2 sm:grid-cols-2">
                      <Input
                        placeholder="Question"
                        value={eq.question}
                        onChange={(e) => {
                          const next = { ...editDraft, exam_questions: [...(editDraft.exam_questions || [])] };
                          next.exam_questions[qIdx] = { ...eq, question: e.target.value };
                          setEditDraft(next);
                        }}
                      />
                      <Input
                        placeholder="Hint"
                        value={eq.hint}
                        onChange={(e) => {
                          const next = { ...editDraft, exam_questions: [...(editDraft.exam_questions || [])] };
                          next.exam_questions[qIdx] = { ...eq, hint: e.target.value };
                          setEditDraft(next);
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">Quick Exam Recap</label>
                  <Input
                    placeholder="Quick revision tip"
                    value={editDraft.quick_recap || ""}
                    onChange={(e) => setEditDraft({ ...editDraft, quick_recap: e.target.value })}
                  />
                </div>
              </Card>
            ) : (
              /* Realistic Notebook Sheet */
              <div
                className={cn(
                  "relative overflow-hidden rounded-2xl border border-amber-200/70 p-5 pl-6 shadow-xl sm:p-10 sm:pl-24",
                  paperClass,
                  inkTextClass
                )}
              >
                {/* Spiral Notebook Holes */}
                <div className="pointer-events-none absolute inset-y-6 left-4 hidden flex-col justify-between sm:flex">
                  {Array.from({ length: 14 }).map((_, i) => (
                    <span
                      key={i}
                      className="h-3.5 w-3.5 rounded-full border border-slate-300 bg-slate-200 shadow-inner"
                    />
                  ))}
                </div>

                {/* Notebook Title Header */}
                <div className="border-b-2 border-blue-500/40 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-hand-body">
                    <span>Subject: {sc.subject}</span>
                    <span>
                      {sc.detail_level?.toUpperCase()} · {sc.language}
                    </span>
                  </div>
                  <h2 className="mt-1 font-hand-heading text-3xl font-bold underline decoration-wavy decoration-blue-500/50 sm:text-4xl">
                    {activeNote.title}
                  </h2>
                </div>

                {/* Sections (Rendered Page-by-Page with PDF Guide Visual Elements) */}
                <div className="mt-6 space-y-7 font-hand-body text-[17px] leading-[28px]">
                  {sc.sections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="relative space-y-2.5 rounded-2xl border border-slate-300/60 bg-white/55 p-4 shadow-sm sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-teal-500/40 bg-teal-500/15 px-2 py-0.5 font-mono font-bold text-teal-900">
                            {sec.timestamp_badge || `Page ${sec.page_number || idx + 1}`}
                          </span>
                          {sec.subtitle_or_weightage && (
                            <span className="font-semibold text-slate-600">{sec.subtitle_or_weightage}</span>
                          )}
                        </div>
                        <span className="font-semibold text-slate-500">
                          PAGE {sec.page_number || idx + 1}/{sec.total_pages || sc.total_pages || sc.sections.length}
                        </span>
                      </div>

                      {sec.margin_note && (
                        <div className="mb-1 text-xs font-semibold text-rose-600 sm:absolute sm:-left-20 sm:top-4 sm:w-16 sm:text-right sm:leading-tight">
                          ★ {sec.margin_note}
                        </div>
                      )}

                      <h3 className="font-hand-heading text-2xl font-bold underline decoration-teal-500/50">
                        {idx + 1}. {sec.heading}
                      </h3>

                      {sec.definition && (
                        <div className="rounded-xl border border-blue-400/50 bg-blue-50/70 px-4 py-2.5 text-[16px]">
                          <span className="font-bold">Def: </span>
                          {highlightText(sec.definition, sc.keywords || [], highlightKeywords)}
                        </div>
                      )}

                      {sec.summary && (
                        <p>{highlightText(sec.summary, sc.keywords || [], highlightKeywords)}</p>
                      )}

                      {sec.key_points?.length > 0 && (
                        <ul className="space-y-1 pl-2">
                          {sec.key_points.map((pt, pIdx) => (
                            <li key={pIdx} className="flex items-start gap-2">
                              <span className="font-bold text-teal-600">→</span>
                              <span>{highlightText(pt, sc.keywords || [], highlightKeywords)}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {sec.example && (
                        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50/70 px-4 py-2 text-[15px] text-emerald-950">
                          {sec.example}
                        </div>
                      )}

                      {sec.comparison_table && sec.comparison_table.rows && sec.comparison_table.rows.length > 0 && (
                        <div className="overflow-x-auto rounded-xl border border-teal-500/40 bg-white/80">
                          <table className="w-full text-left text-sm">
                            {sec.comparison_table.headers && sec.comparison_table.headers.length > 0 && (
                              <thead className="bg-teal-500/15 font-bold text-teal-950">
                                <tr>
                                  {sec.comparison_table.headers.map((h, hIdx) => (
                                    <th key={hIdx} className="border-b border-teal-500/30 px-3 py-1.5">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                            )}
                            <tbody>
                              {sec.comparison_table.rows.map((row, rIdx) => (
                                <tr key={rIdx} className="border-b border-slate-200/70 last:border-b-0">
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="px-3 py-1.5">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {sec.callout_tip && (
                        <div className="rounded-xl border-2 border-dashed border-amber-400/80 bg-yellow-100/75 px-4 py-2 text-[15px] font-semibold text-amber-950">
                          {sec.callout_tip}
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Formulas Box */}
                  {sc.formulas?.length > 0 && (
                    <div className="rounded-2xl border-2 border-dashed border-indigo-400/60 bg-indigo-50/70 p-4">
                      <div className="mb-2 font-hand-heading text-2xl font-bold text-indigo-900">
                        ∑ Key Formulas & Relations
                      </div>
                      <div className="space-y-1.5 text-[16px]">
                        {sc.formulas.map((f, i) => (
                          <div key={i} className="flex flex-wrap gap-2">
                            <span className="font-bold">• {f.name}:</span>
                            <code className="rounded bg-white/80 px-2 py-0.5 font-mono text-sm text-indigo-950">
                              {f.formula}
                            </code>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Labelled Concept Diagrams (SVG) */}
                  {sc.diagrams?.length > 0 && (
                    <div className="space-y-3">
                      {sc.diagrams.map((diag, dIdx) => (
                        <FlowchartSvg
                          key={dIdx}
                          title={diag.title || "Concept Diagram"}
                          caption={diag.caption}
                          nodes={diag.nodes}
                          mermaid={diag.mermaid}
                          accent="#4f46e5"
                        />
                      ))}
                    </div>
                  )}

                  {/* Hand-Drawn Style Flowchart (SVG) */}
                  {sc.flowchart && sc.flowchart.nodes?.length > 0 && (
                    <FlowchartSvg
                      title={sc.flowchart.title || "Process Flowchart"}
                      nodes={sc.flowchart.nodes}
                      mermaid={sc.flowchart.mermaid}
                      accent="#2563eb"
                    />
                  )}

                  {/* Visual Mind Map (SVG) */}
                  {sc.mindmap && sc.mindmap.branches?.length > 0 && (
                    <MindMapSvg center={sc.mindmap.center} branches={sc.mindmap.branches} />
                  )}

                  {/* Important Exam Questions */}
                  {sc.exam_questions?.length > 0 && (
                    <div className="rounded-2xl border border-rose-300 bg-rose-50/60 p-4 text-slate-900">
                      <div className="mb-2 font-hand-heading text-2xl font-bold text-rose-900">
                        Important Exam Questions
                      </div>
                      <div className="space-y-2 text-[16px]">
                        {sc.exam_questions.map((eq, i) => (
                          <div key={i}>
                            <div className="font-bold">{eq.question}</div>
                            {eq.hint && <div className="pl-4 text-sm text-slate-600">Hint: {eq.hint}</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {sc.quick_recap && (
                    <div className="rounded-xl border border-yellow-400 bg-yellow-100/90 px-4 py-2.5 text-[16px] font-semibold text-slate-900">
                      {sc.quick_recap}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
