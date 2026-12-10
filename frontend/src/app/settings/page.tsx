"use client";

import React, { useEffect, useState } from "react";
import { Save, KeyRound, UserCheck, LogOut, ShieldCheck, CheckCircle2, AlertCircle } from "lucide-react";

const GEMINI_MODEL_OPTIONS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-3.5-pro",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
];

const GROQ_MODEL_OPTIONS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-120b",
  "mixtral-8x7b-32768",
];
import { api, setAuthToken } from "@/lib/api";
import { User, UserSettingsData } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  useToast,
} from "@/components/ui/primitives";
import { useTheme } from "@/components/layout/ThemeProvider";

export default function SettingsPage() {
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [settings, setSettings] = useState<UserSettingsData | null>(null);
  const [user, setUser] = useState<User | null>(null);

  // Settings form
  const [aiProvider, setAiProvider] = useState<"gemini" | "groq">("gemini");
  const [geminiModel, setGeminiModel] = useState("gemini-3.5-flash-lite");
  const [groqModel, setGroqModel] = useState("llama-3.3-70b-versatile");
  const [availableGeminiModels, setAvailableGeminiModels] = useState<string[] | null>(null);
  const [availableGroqModels, setAvailableGroqModels] = useState<string[] | null>(null);
  const [keyEndpointLabel, setKeyEndpointLabel] = useState("");
  const [customGeminiKey, setCustomGeminiKey] = useState("");
  const [customGroqKey, setCustomGroqKey] = useState("");
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    detail: string;
    available_models?: string[];
    endpoint_label?: string;
  } | null>(null);
  const [dailyGoal, setDailyGoal] = useState("3");
  const [prefLang, setPrefLang] = useState<"English" | "Hinglish">("English");
  const [prefPaper, setPrefPaper] = useState<"ruled" | "plain" | "grid">("ruled");
  const [prefInk, setPrefInk] = useState<"blue" | "black">("blue");

  // Auth form
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const loadAll = async () => {
    try {
      const [sRes, uRes] = await Promise.all([
        api.get<UserSettingsData>("/api/settings"),
        api.get<User>("/api/auth/me"),
      ]);
      setSettings(sRes);
      setUser(uRes);
      setAiProvider(sRes.ai_provider);
      setGeminiModel(
        sRes.gemini_model && sRes.gemini_model !== "gemini"
          ? sRes.gemini_model
          : "gemini-3.5-flash-lite"
      );
      setGroqModel(sRes.groq_model || "llama-3.3-70b-versatile");
      setDailyGoal(String(sRes.daily_study_goal_hours));
      setPrefLang(sRes.preferred_note_language);
      setPrefPaper(sRes.preferred_paper_style);
      setPrefInk(sRes.preferred_ink_color);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load settings", "error");
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: Record<string, unknown> = {
        ai_provider: aiProvider,
        gemini_model: geminiModel,
        groq_model: groqModel,
        daily_study_goal_hours: Number(dailyGoal),
        theme,
        preferred_note_language: prefLang,
        preferred_paper_style: prefPaper,
        preferred_ink_color: prefInk,
      };
      if (customGeminiKey.trim()) payload.custom_gemini_key = customGeminiKey.trim();
      if (customGroqKey.trim()) payload.custom_groq_key = customGroqKey.trim();

      const updated = await api.put<UserSettingsData>("/api/settings", payload);
      setSettings(updated);
      setAiProvider(updated.ai_provider);
      setGeminiModel(updated.gemini_model);
      setGroqModel(updated.groq_model);
      setCustomGeminiKey("");
      setCustomGroqKey("");
      setTestResult(null);
      toast("AI Provider & study settings saved!", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save settings", "error");
    }
  };

  const handleTestKey = async () => {
    setTestingKey(true);
    setTestResult(null);
    try {
      const apiKey = aiProvider === "gemini" ? customGeminiKey.trim() : customGroqKey.trim();
      const model = aiProvider === "gemini" ? geminiModel : groqModel;
      const res = await api.post<{
        ok: boolean;
        detail: string;
        available_models?: string[];
        endpoint_label?: string;
      }>("/api/settings/test-key", {
        provider: aiProvider,
        api_key: apiKey || undefined,
        model,
      });
      if (Array.isArray(res.available_models) && res.available_models.length > 0) {
        if (aiProvider === "gemini") {
          setAvailableGeminiModels(res.available_models);
          setKeyEndpointLabel(res.endpoint_label || "Gemini");
        } else {
          setAvailableGroqModels(res.available_models);
          setKeyEndpointLabel(res.endpoint_label || "Groq");
        }
      }
      setTestResult(res);
      toast(res.detail, res.ok ? "success" : "error");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Key verification failed";
      setTestResult({ ok: false, detail: msg });
      toast(msg, "error");
    } finally {
      setTestingKey(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const body = authMode === "register" ? { name, email, password } : { email, password };
      const res = await api.post<{ access_token: string; user: User }>(endpoint, body);
      setAuthToken(res.access_token);
      toast(`Signed in as ${res.user.name}!`, "success");
      setPassword("");
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Authentication failed", "error");
    }
  };

  const handleClearKey = async (providerKey: "gemini" | "groq") => {
    try {
      const payload =
        providerKey === "gemini" ? { clear_gemini_key: true } : { clear_groq_key: true };
      const updated = await api.put<UserSettingsData>("/api/settings", payload);
      setSettings(updated);
      if (providerKey === "gemini") setAvailableGeminiModels(null);
      if (providerKey === "groq") setAvailableGroqModels(null);
      setTestResult(null);
      toast(`Cleared custom ${providerKey.toUpperCase()} key.`, "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to clear key", "error");
    }
  };

  const handleThemeSelect = async (nextTheme: "dark" | "light") => {
    setTheme(nextTheme);
    try {
      const updated = await api.put<UserSettingsData>("/api/settings", { theme: nextTheme });
      setSettings(updated);
    } catch {
      // local theme is still applied
    }
  };
  const handleSignOut = async () => {
    setAuthToken(null);
    toast("Switched back to default local student profile.", "info");
    await loadAll();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* AI Provider & Study Preferences */}
      <Card className="p-6 lg:col-span-7">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-base font-semibold">AI Provider & Notebook Preferences</h2>
              <p className="text-xs text-muted-foreground">
                Configure Google Gemini (primary) or Groq (optional alternative).
              </p>
            </div>
          </div>
          {settings && (
            <Badge variant={settings.provider_status.effective_provider === "local_fallback" ? "warning" : "success"}>
              Active: {settings.provider_status.effective_provider}
            </Badge>
          )}
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Primary AI Provider</label>
              <Select value={aiProvider} onChange={(e) => setAiProvider(e.target.value as "gemini" | "groq")}>
                <option value="gemini">Google Gemini</option>
                <option value="groq">Groq (Llama / Mixtral)</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Daily Study Goal (Hours)</label>
              <Input type="number" step="0.5" min="0.5" max="16" value={dailyGoal} onChange={(e) => setDailyGoal(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium">Gemini Model</label>
                {availableGeminiModels && availableGeminiModels.length > 0 && (
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    {availableGeminiModels.length} verified ({keyEndpointLabel || "Gemini"})
                  </span>
                )}
              </div>
              {(() => {
                const choices =
                  availableGeminiModels && availableGeminiModels.length > 0
                    ? availableGeminiModels
                    : GEMINI_MODEL_OPTIONS;
                const selectedUnavailable =
                  Boolean(availableGeminiModels?.length) && !choices.includes(geminiModel);
                return (
                  <Select
                    value={geminiModel}
                    onChange={(e) => {
                      setGeminiModel(e.target.value);
                      if (testResult && !testResult.ok) setTestResult(null);
                    }}
                  >
                    {!choices.includes(geminiModel) && geminiModel && (
                      <option value={geminiModel}>
                        {selectedUnavailable ? `${geminiModel} (Unavailable — pick another below)` : geminiModel}
                      </option>
                    )}
                    {choices.map((mdl) => (
                      <option key={mdl} value={mdl}>
                        {mdl}
                      </option>
                    ))}
                  </Select>
                );
              })()}
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium">Groq Model</label>
                {availableGroqModels && availableGroqModels.length > 0 && (
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    {availableGroqModels.length} verified (Groq)
                  </span>
                )}
              </div>
              {(() => {
                const choices =
                  availableGroqModels && availableGroqModels.length > 0
                    ? availableGroqModels
                    : GROQ_MODEL_OPTIONS;
                const selectedUnavailable =
                  Boolean(availableGroqModels?.length) && !choices.includes(groqModel);
                return (
                  <Select
                    value={groqModel}
                    onChange={(e) => {
                      setGroqModel(e.target.value);
                      if (testResult && !testResult.ok) setTestResult(null);
                    }}
                  >
                    {!choices.includes(groqModel) && groqModel && (
                      <option value={groqModel}>
                        {selectedUnavailable ? `${groqModel} (Unavailable — pick another below)` : groqModel}
                      </option>
                    )}
                    {choices.map((mdl) => (
                      <option key={mdl} value={mdl}>
                        {mdl}
                      </option>
                    ))}
                  </Select>
                );
              })()}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium">
                  Gemini API Key {settings?.has_gemini_key ? "(Configured)" : "(Recommended for YouTube)"}
                </label>
                {settings?.has_gemini_key && (
                  <button
                    type="button"
                    onClick={() => handleClearKey("gemini")}
                    className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Clear custom key
                  </button>
                )}
              </div>
              <Input
                type="password"
                placeholder={settings?.has_gemini_key ? "••••••••••••" : "Paste AIza... or AQ.... Gemini key"}
                value={customGeminiKey}
                onChange={(e) => {
                  setCustomGeminiKey(e.target.value);
                  setAvailableGeminiModels(null);
                  setTestResult(null);
                }}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Supports both Google AI Studio (AIza...) and Vertex AI Express (AQ....) keys.
              </p>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium">
                  Groq API Key {settings?.has_groq_key ? "(Configured)" : "(Optional)"}
                </label>
                {settings?.has_groq_key && (
                  <button
                    type="button"
                    onClick={() => handleClearKey("groq")}
                    className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Clear custom key
                  </button>
                )}
              </div>
              <Input
                type="password"
                placeholder={settings?.has_groq_key ? "••••••••••••" : "Paste gsk_... Groq key"}
                value={customGroqKey}
                onChange={(e) => {
                  setCustomGroqKey(e.target.value);
                  setAvailableGroqModels(null);
                  setTestResult(null);
                }}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Great for fast notes, summaries &amp; chat (add Gemini for direct YouTube video extraction).
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Default Notes Language</label>
              <Select value={prefLang} onChange={(e) => setPrefLang(e.target.value as "English" | "Hinglish")}>
                <option value="English">English</option>
                <option value="Hinglish">Hinglish</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Default Paper</label>
              <Select value={prefPaper} onChange={(e) => setPrefPaper(e.target.value as "ruled" | "plain" | "grid")}>
                <option value="ruled">Ruled</option>
                <option value="plain">Plain</option>
                <option value="grid">Grid</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Default Ink</label>
              <Select value={prefInk} onChange={(e) => setPrefInk(e.target.value as "blue" | "black")}>
                <option value="blue">Blue</option>
                <option value="black">Black</option>
              </Select>
            </div>
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                testResult.ok
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              {testResult.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
              <span>{testResult.detail}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => handleThemeSelect("dark")}>
                Dark Theme
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => handleThemeSelect("light")}>
                Light Theme
              </Button>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={handleTestKey} disabled={testingKey}>
                {testingKey ? "Checking Key & Models..." : "Test Key & Models"}
              </Button>
              <Button type="submit">
                <Save className="h-4 w-4" /> Save Settings
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {/* Student Profile & JWT Account Auth */}
      <Card className="h-fit p-6 lg:col-span-5">
        <div className="mb-4 flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          <div>
            <h2 className="text-base font-semibold">Student Account</h2>
            <p className="text-xs text-muted-foreground">
              Isolate study materials, notes, and quiz progress per student.
            </p>
          </div>
        </div>

        {user && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-border bg-secondary/40 p-3.5">
            <div>
              <div className="text-sm font-semibold">{user.name}</div>
              <div className="text-xs text-muted-foreground">{user.email}</div>
            </div>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="h-3.5 w-3.5" /> Reset
            </Button>
          </div>
        )}

        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-secondary p-1">
          <button
            type="button"
            onClick={() => setAuthMode("login")}
            className={`rounded-lg py-1.5 text-xs font-medium ${authMode === "login" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setAuthMode("register")}
            className={`rounded-lg py-1.5 text-xs font-medium ${authMode === "register" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleAuth} className="space-y-3">
          {authMode === "register" && (
            <Input placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
          )}
          <Input type="email" placeholder="student@college.edu" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input type="password" placeholder="Password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <Button type="submit" className="w-full">
            <ShieldCheck className="h-4 w-4" />
            {authMode === "register" ? "Register & Sign In" : "Sign In"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
