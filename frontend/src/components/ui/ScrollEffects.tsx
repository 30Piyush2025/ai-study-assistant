"use client";

import React, { useRef, useState } from "react";
import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  useMotionValueEvent,
  useReducedMotion,
} from "framer-motion";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

/** Top compositor-thread scroll progress bar driven by Framer Motion useScroll. */
export function ScrollProgressBar({ className }: { className?: string }) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      className={cn(
        "fixed left-0 right-0 top-0 z-[60] h-[3px] origin-left bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#0D9488]",
        className
      )}
      style={{ scaleX }}
    />
  );
}

/** Floating circular SVG scroll gauge with scroll-to-top action. */
export function CircularScrollGauge() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 200, damping: 28 });
  const [pct, setPct] = useState(0);
  const [visible, setVisible] = useState(false);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    setPct(Math.round(latest * 100));
    setVisible(latest > 0.06);
  });

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll to top"
      title={`Scroll progress: ${pct}% (click for top)`}
      className="fixed bottom-5 right-5 z-50 flex h-12 w-12 items-center justify-center rounded-full border border-border/80 bg-card/90 text-foreground shadow-lg backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
    >
      <svg className="h-10 w-10 -rotate-90" viewBox="0 0 36 36">
        <circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="text-secondary"
        />
        <motion.circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          stroke="#4F46E5"
          strokeWidth="2.5"
          strokeLinecap="round"
          style={{ pathLength: smoothProgress }}
        />
      </svg>
      <span className="absolute flex items-center justify-center text-[10px] font-bold text-primary">
        {pct >= 96 ? <ArrowUp className="h-3.5 w-3.5" /> : `${pct}%`}
      </span>
    </button>
  );
}

/** Smooth viewport-triggered Bento card/section reveal honoring prefers-reduced-motion. */
export function ScrollReveal({
  children,
  className,
  delay = 0,
  y = 24,
  scale = 0.98,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  scale?: number;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y, scale }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.45,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** Compositor-only vertical parallax wrapper linked to scroll progress. */
export function ParallaxLayer({
  children,
  className,
  offset = 36,
}: {
  children: React.ReactNode;
  className?: string;
  offset?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], [offset, -offset]);

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y, willChange: "transform" }}>{children}</motion.div>
    </div>
  );
}

/** 3D Pinned Stack Card (Apple / Linear Style) driven by scroll position. */
export function PinnedStackCard({
  children,
  index,
  total,
  className,
}: {
  children: React.ReactNode;
  index: number;
  total: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 80%", "end 20%"],
  });

  const targetScale = 1 - Math.max(0, total - 1 - index) * 0.035;
  const scale = useTransform(scrollYProgress, [0.35, 1], [1, targetScale]);
  const opacity = useTransform(scrollYProgress, [0.75, 1], [1, index === total - 1 ? 1 : 0.88]);

  return (
    <div
      ref={ref}
      className="sticky"
      style={{
        top: `calc(88px + ${index * 18}px)`,
        perspective: "1200px",
      }}
    >
      <motion.div
        style={
          prefersReduced
            ? undefined
            : {
                scale,
                opacity,
                transformOrigin: "center top",
                willChange: "transform, opacity",
              }
        }
        className={cn(
          "rounded-2xl border border-border/90 bg-card shadow-lg transition-shadow",
          className
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}
