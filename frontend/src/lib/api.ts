export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("study_assistant_token");
}

function getToken(): string | null {
  return getAuthToken();
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("study_assistant_token", token);
  else localStorage.removeItem("study_assistant_token");
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const resp = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!resp.ok) {
    if (resp.status === 401 && typeof window !== "undefined") {
      setAuthToken(null);
      const pathName = window.location.pathname;
      if (pathName !== "/login" && pathName !== "/signup" && pathName !== "/") {
        window.location.href = "/login";
      }
    }
    let detail = `Request failed (${resp.status})`;
    try {
      const errData = await resp.json();
      detail = errData.detail || errData.message || detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return resp.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),

  async downloadBlob(path: string, filename: string, init?: RequestInit) {
    const token = getToken();
    const headers = new Headers(init?.headers || {});
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const resp = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    if (!resp.ok) {
      throw new Error(`Failed to download PDF (${resp.status})`);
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
    onDone: (meta: { sources: unknown[]; grounded: boolean }) => void
  ) {
    const token = getToken();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const resp = await fetch(`${API_BASE_URL}/api/chat/ask`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...payload, stream: true }),
    });
    if (!resp.ok || !resp.body) {
      throw new Error(`Chat stream error (${resp.status})`);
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
