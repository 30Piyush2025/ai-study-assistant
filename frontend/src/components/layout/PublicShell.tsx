"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Sun,
  Moon,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/primitives";
import {
  SmoothScrollProvider,
  ScrollProgressBar,
  CircularScrollGauge,
} from "@/components/ui/ScrollEffects";
import { useTheme } from "@/components/layout/ThemeProvider";
import { getAuthToken, setAuthToken } from "@/lib/api";
import { cn } from "@/lib/utils";

const PUBLIC_NAV = [
  { href: "/", label: "Home" },
  { href: "/features", label: "Study Tools" },
  { href: "/workflow", label: "How It Works" },
  { href: "/notes-showcase", label: "Notes Maker" },
  { href: "/tracking", label: "Study Report" },
];

export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsLoggedIn(Boolean(getAuthToken()));
    setMobileMenuOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    setAuthToken(null);
    setIsLoggedIn(false);
  };

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-background text-foreground">
        <ScrollProgressBar />

      {/* Stitch Glassmorphic Sticky Multi-Page Header */}
      <header className="sticky top-0 z-50 w-full border-b border-border/60 bg-background/85 backdrop-blur-md shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <span className="font-heading text-lg font-extrabold tracking-tight text-foreground">
                AI Study Assistant
              </span>
              <span className="hidden text-[11px] font-medium text-muted-foreground sm:block">
                Academic Bento Studio
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1.5 md:flex">
            {PUBLIC_NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary/10 font-semibold text-primary"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground transition-all hover:bg-secondary hover:text-foreground active:scale-95"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isLoggedIn ? (
              <>
                <Link href="/dashboard" className="hidden sm:inline-flex">
                  <Button size="sm" variant="primary">
                    <LayoutDashboard className="h-4 w-4" />
                    Dashboard
                  </Button>
                </Link>
                <Button size="sm" variant="outline" onClick={handleLogout} className="hidden sm:inline-flex">
                  <LogOut className="h-4 w-4" />
                  <span>Log Out</span>
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden items-center justify-center px-3 py-2 text-sm font-semibold text-foreground/80 transition-colors hover:text-primary sm:inline-flex"
                >
                  Login
                </Link>
                <Link href="/signup" className="hidden sm:inline-flex">
                  <Button size="sm" variant="primary">
                    Get Started
                  </Button>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle public navigation"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Multi-Page Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-border/60 bg-background/95 px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {PUBLIC_NAV.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium",
                      active
                        ? "bg-primary/10 font-semibold text-primary"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="mt-2 flex gap-2 border-t border-border/60 pt-2">
                {isLoggedIn ? (
                  <Link href="/dashboard" className="flex-1">
                    <Button size="sm" className="w-full">
                      Open Dashboard
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link href="/login" className="flex-1">
                      <Button size="sm" variant="outline" className="w-full">
                        Login
                      </Button>
                    </Link>
                    <Link href="/signup" className="flex-1">
                      <Button size="sm" className="w-full">
                        Get Started
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main>{children}</main>

      <CircularScrollGauge />

      {/* Stitch Clean Multi-Page Footer */}
      <footer className="border-t border-border/70 bg-card/50">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-4 px-4 py-10 sm:px-6 md:flex-row">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-sm font-medium text-muted-foreground">
              AI Study Assistant · Academic Bento Studio
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-muted-foreground">
            {PUBLIC_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
            <Link href="/login" className="transition-colors hover:text-foreground">
              Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
    </SmoothScrollProvider>
  );
}
