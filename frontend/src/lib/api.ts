export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

let authRedirecting = false;
const sessionCache: {
  user?: { data: unknown; ts: number };
  settings?: { data: unknown; ts: number };
} = {};

export function invalidateSessionCache(key?: "user" | "settings") {
  if (!key || key === "user") delete sessionCache.user;
  if (!key || key === "settings") delete sessionCache.settings;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("session-cache-updated", { detail: { key } }));
  }
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("study_assistant_token");
}

function getToken(): string | null {
  return getAuthToken();
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  invalidateSessionCache();
  if (token) {
    authRedirecting = false;
    localStorage.setItem("study_assistant_token", token);
  } else {
    localStorage.removeItem("study_assistant_token");
  }
}

function _handle401() {
  if (typeof window === "undefined") return;
  setAuthToken(null);
  const pathName = window.location.pathname;
  if (pathName !== "/login" && pathName !== "/signup" && pathName !== "/" && !authRedirecting) {
    authRedirecting = true;
    window.location.href = "/login";
  }
}

function _defaultTimeoutFor(path: string, body?: BodyInit | null): number {
  if (
    body instanceof FormData ||
    path.includes("/youtube") ||
    path.includes("/notes/") ||
    path.includes("/notes/generate") ||
    path.includes("/papers/") ||
    path.includes("/quiz/generate") ||
    path.includes("/flashcards/generate") ||
    path.includes("/summarizer/") ||
    path.includes("/syllabus")
  ) {
    return 120_000;
  }
  return 25_000;
}

async function _parseErrorDetail(resp: Response, fallbackPrefix = "Request failed"): Promise<string> {
  let detail = `${fallbackPrefix} (${resp.status})`;
  try {
    const errData = await resp.json();
    detail = errData.detail || errData.message || detail;
  } catch {
    // ignore parse failure
  }
  return detail;
}

async function _fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Request timed out while waiting for the server. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs?: number): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const method = (init.method || "GET").toUpperCase();
  const maxAttempts = method === "GET" ? 3 : 1;
  const effectiveTimeout = timeoutMs ?? _defaultTimeoutFor(path, init.body);

  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const resp = await _fetchWithTimeout(`${API_BASE_URL}${path}`, { ...init, headers }, effectiveTimeout);
      if (resp.ok) {
        return (await resp.json()) as T;
      }
      if (resp.status === 401) {
        _handle401();
      }
      if (method === "GET" && (resp.status === 502 || resp.status === 503 || resp.status === 504) && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      throw new Error(await _parseErrorDetail(resp));
    } catch (err) {
      lastErr = err;
      const isRetryableNetwork = method === "GET" && attempt < maxAttempts - 1 && !(err instanceof Error && err.message.startsWith("Request failed (4"));
      if (isRetryableNetwork) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Network error");
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }).then((res) => {
      if (path === "/api/settings") invalidateSessionCache("settings");
      return res;
    }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),

  async getCached<T>(key: "user" | "settings", path: string, ttlMs = 60_000): Promise<T> {
    const hit = sessionCache[key];
    if (hit && Date.now() - hit.ts < ttlMs) {
      return hit.data as T;
    }
    const fresh = await request<T>(path);
    sessionCache[key] = { data: fresh, ts: Date.now() };
    return fresh;
  },

  async downloadBlob(path: string, filename: string, init?: RequestInit) {
    const token = getToken();
    const headers = new Headers(init?.headers || {});
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const resp = await _fetchWithTimeout(`${API_BASE_URL}${path}`, { ...init, headers }, 120_000);
    if (!resp.ok) {
      if (resp.status === 401) _handle401();
      throw new Error(await _parseErrorDetail(resp, "Failed to download PDF"));
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async streamChat(
    payload: { question: string; document_ids: number[]; session_id: string },
    onToken: (token: string) => void,
    onDone: (meta: { sources: unknown[]; grounded: boolean }) => void,
    signal?: AbortSignal
  ) {
    const token = getToken();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const resp = await _fetchWithTimeout(
      `${API_BASE_URL}/api/chat/ask`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ ...payload, stream: true }),
        signal,
      },
      120_000
    );
    if (!resp.ok || !resp.body) {
      if (resp.status === 401) _handle401();
      throw new Error(await _parseErrorDetail(resp, "Chat stream error"));
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        try {
          const parsed = JSON.parse(line.slice(6));
          if (parsed.token) onToken(parsed.token);
          if (parsed.done) onDone({ sources: parsed.sources || [], grounded: Boolean(parsed.grounded) });
        } catch {
          // ignore malformed SSE fragment
        }
      }
    }
  },
};
