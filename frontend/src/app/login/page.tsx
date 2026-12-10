"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, LogIn, ArrowLeft, Sun, Moon, ShieldCheck } from "lucide-react";
import { api, setAuthToken } from "@/lib/api";
import { User } from "@/lib/types";
import { Badge, Button, Card, Input, useToast } from "@/components/ui/primitives";
import { useTheme } from "@/components/layout/ThemeProvider";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const showDemoLogin = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; user: User }>("/api/auth/login", {
        email: loginEmail,
        password: loginPassword,
      });
      setAuthToken(res.access_token);
      toast(`Welcome back, ${res.user.name}!`, "success");
      router.push("/dashboard");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Invalid email or password", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const handleDemoLogin = async () => {
    await performLogin("student@aistudyassistant.local", "StudyPass123!");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md shadow-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground hover:bg-secondary"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link href="/signup">
              <Button size="sm" variant="primary">
                Sign Up
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center p-4">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(79,70,229,0.09),transparent_55%)]" />
        <Card className="relative z-10 w-full max-w-md border-border/80 p-6 shadow-md sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-heading text-xl font-bold tracking-tight">
                Log in to AI Study Assistant
              </h1>
              <p className="text-xs text-muted-foreground">
                Access your Academic Bento Studio &amp; UUID vault
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                Email Address
              </label>
              <Input
                type="email"
                placeholder="student@college.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground/80">
                Password
              </label>
              <Input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              <LogIn className="h-4 w-4" />
              {loading ? "Signing In..." : "Log In"}
            </Button>
          </form>

          {showDemoLogin && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <div className="h-px flex-1 bg-border" />
                <span>or</span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleDemoLogin}
                disabled={loading}
              >
                Continue with Demo Student Account
              </Button>
            </>
          )}

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            <span>Per-User UUID &amp; Row-Level Security Protected</span>
          </div>

          <p className="mt-4 text-center text-xs text-muted-foreground">
            New here?{" "}
            <Link href="/signup" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
