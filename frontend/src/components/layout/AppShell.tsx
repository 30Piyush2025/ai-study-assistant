"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  CalendarClock,
  FolderOpen,
  FileSearch,
  ScanText,
  Youtube,
  PenTool,
  MessageSquareText,
  FileText,
  CheckSquare,
  Layers,
  TrendingUp,
  Timer,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Sun,
  Moon,
  Sparkles,
  LogOut,
  User as UserIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "./ThemeProvider";
import { api, getAuthToken, setAuthToken } from "@/lib/api";
import { UserSettingsData, User } from "@/lib/types";

const PUBLIC_ROUTES = ["/", "/features", "/workflow", "/notes-showcase", "/tracking", "/login", "/signup"];

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ href: string; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Study Home", icon: LayoutDashboard },
      { href: "/planner", label: "Exam Timetable", icon: CalendarClock },
    ],
  },
  {
    title: "Add Material",
    items: [
      { href: "/scanner", label: "Scan Books & PDFs", icon: ScanText },
      { href: "/video", label: "YouTube Notes", icon: Youtube },
      { href: "/papers", label: "Exam Papers & PYQs", icon: FileSearch },
      { href: "/materials", label: "My Study Material", icon: FolderOpen },
    ],
  },
  {
    title: "Learn & Revise",
    items: [
      { href: "/notes", label: "Handwritten Notes Maker", icon: PenTool },
      { href: "/chat", label: "Ask Your Books", icon: MessageSquareText },
      { href: "/summarizer", label: "Quick Revision & Formulas", icon: FileText },
    ],
  },
  {
    title: "Test & Track",
    items: [
      { href: "/quiz", label: "Practice Tests", icon: CheckSquare },
      { href: "/flashcards", label: "Memory Flip Cards", icon: Layers },
      { href: "/focus", label: "Focus Timer", icon: Timer },
      { href: "/progress", label: "My Study Report", icon: TrendingUp },
    ],
  },
];

const NAV_ITEMS = [
  ...NAV_GROUPS.flatMap((g) => g.items),
  { href: "/settings", label: "Settings & AI Keys", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC_ROUTES.includes(pathname);
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [providerLabel, setProviderLabel] = useState("Checking AI...");
  const [providerOnline, setProviderOnline] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (isPublic) return;

    if (!getAuthToken()) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const fetchProviderStatus = (allowRetry: boolean) => {
      api
        .getCached<UserSettingsData>("settings", "/api/settings")
        .then((res) => {
          if (cancelled) return;
          setProviderOnline(true);
          const eff = res.provider_status?.effective_provider || res.ai_provider;
          setProviderLabel(
            eff === "local_fallback"
              ? "Local Engine (Add API Key)"
              : `${eff.toUpperCase()} · ${res.provider_status?.model || ""}`
          );
        })
        .catch(() => {
          if (cancelled) return;
          if (allowRetry) {
            setProviderLabel("Waking Backend...");
            retryTimer = setTimeout(() => fetchProviderStatus(false), 3500);
          } else {
            setProviderOnline(false);
            setProviderLabel("Offline / Backend Disconnected");
          }
        });
    };

    fetchProviderStatus(true);

    api
      .getCached<User>("user", "/api/auth/me")
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch(() => {});

    const onCacheChange = () => {
      if (!cancelled) fetchProviderStatus(false);
    };
    window.addEventListener("session-cache-updated", onCacheChange);

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("session-cache-updated", onCacheChange);
    };
  }, [isPublic, router]);

  if (isPublic) {
    return <>{children}</>;
  }

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    router.push("/");
  };

  const currentNav = NAV_ITEMS.find((n) => n.href === pathname) || NAV_ITEMS[0];

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex h-full flex-col justify-between px-3 py-5">
      <div className="flex flex-col gap-5 overflow-y-auto no-scrollbar">
        {/* Stitch Brand Header */}
        <div className="flex items-center justify-between px-1.5">
          <Link href="/dashboard" className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            {(!collapsed || isMobile) && (
              <div className="min-w-0">
                <div className="truncate font-heading text-sm font-bold tracking-tight text-foreground">
                  AI Study Assistant
                </div>
                <div className="truncate text-[11px] font-medium text-muted-foreground">
                  Academic Bento Studio
                </div>
              </div>
            )}
          </Link>
          {!isMobile && (
            <button
              onClick={() => setCollapsed(!collapsed)}
              aria-label="Toggle sidebar"
              className="hidden rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:flex"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* 4 Plain-English Student Nav Groups */}
        <nav aria-label="Study Modules" className="flex flex-col gap-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-1">
              {(!collapsed || isMobile) && (
                <div className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/75">
                  {group.title}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-200 active:scale-[0.98]",
                      active
                        ? "bg-primary/10 font-bold text-primary"
                        : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                    title={collapsed && !isMobile ? item.label : undefined}
                  >
                    <Icon
                      className={cn(
                        "h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-105",
                        active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                      )}
                    />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
          <div className="border-t border-border/60 pt-2">
            <Link
              href="/settings"
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-200 active:scale-[0.98]",
                pathname === "/settings"
                  ? "bg-primary/10 font-bold text-primary"
                  : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
              title={collapsed && !isMobile ? "Settings & AI Keys" : undefined}
            >
              <Settings
                className={cn(
                  "h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-105",
                  pathname === "/settings" ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                )}
              />
              {(!collapsed || isMobile) && <span className="truncate">Settings &amp; AI Keys</span>}
            </Link>
          </div>
        </nav>
      </div>

      {/* Bottom Student Profile Card */}
      <div className="mt-3 pt-3">
        <Link
          href="/settings"
          className="flex items-center gap-3 rounded-xl bg-background/80 p-2.5 transition-all duration-200 hover:bg-secondary"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <UserIcon className="h-4 w-4" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-foreground">
                {user?.name || "Student Profile"}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                {user?.email || "Manage Account"}
              </div>
            </div>
          )}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop Collapsible Sidebar (Stitch rounded-r-xl surface) */}
      <aside
        className={cn(
          "sticky top-0 z-30 hidden h-screen shrink-0 rounded-r-xl border-r border-border/70 bg-sidebar shadow-sm transition-all duration-200 dark:shadow-none lg:block",
          collapsed ? "w-[74px]" : "w-64"
        )}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed inset-y-0 left-0 z-50 w-72 rounded-r-xl border-r border-border bg-sidebar shadow-xl lg:hidden"
            >
              <SidebarContent isMobile />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Frosted Glass TopNavBar */}
        <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border/60 bg-card/80 px-4 shadow-sm backdrop-blur-md dark:bg-background/80 dark:shadow-none sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-xl border border-border p-2 text-muted-foreground hover:bg-secondary lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5">
              <h1 className="font-heading text-lg font-bold tracking-tight text-foreground sm:text-xl">
                {currentNav.label}
              </h1>
              <span className="hidden rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground sm:inline-flex">
                Studio
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/settings"
              className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/15 sm:gap-2 sm:px-3 sm:text-xs"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  providerOnline ? "animate-pulse bg-teal-500" : "bg-rose-500"
                )}
              />
              <span className="max-w-[115px] truncate sm:max-w-none">{providerLabel}</span>
            </Link>

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/70 text-muted-foreground transition-all hover:bg-secondary hover:text-foreground active:scale-95"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              href="/settings"
              className="flex h-9 items-center gap-2 rounded-full bg-secondary/80 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-primary">
                <UserIcon className="h-3.5 w-3.5" />
              </div>
              <span className="hidden sm:inline">{user?.name?.split(" ")[0] || "Account"}</span>
            </Link>

            <button
              onClick={handleSignOut}
              aria-label="Log out"
              title="Log out"
              className="flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Log Out</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
