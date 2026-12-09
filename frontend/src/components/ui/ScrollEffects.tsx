"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  useAnimationFrame,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useInView,
} from "framer-motion";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  gsap.registerPlugin(ScrollTrigger);
}

/** Lenis inertial smooth-scroll provider synced with GSAP ScrollTrigger. */
export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (prefersReduced || typeof window === "undefined") return;

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
    });

    lenis.on("scroll", ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [prefersReduced]);

  return <>{children}</>;
}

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

/** Floating circular SVG scroll gauge with live percentage & scroll-to-top. */
export function CircularScrollGauge() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 200, damping: 28 });
  const [pct, setPct] = useState(0);
  const [visible, setVisible] = useState(false);

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    setPct(Math.round(latest * 100));
    setVisible(latest > 0.04);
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

/** Smooth viewport-triggered Bento card/section reveal (re-triggers cleanly on scroll or stays snappy). */
export function ScrollReveal({
  children,
  className,
  delay = 0,
  y = 28,
  scale = 0.96,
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
      viewport={{ once: false, amount: 0.15 }}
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

/** Compositor-only vertical parallax wrapper linked continuously to scroll progress. */
export function ParallaxLayer({
  children,
  className,
  offset = 56,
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

/** Apple / Aceternity-style 3D Perspective Container Unfold driven continuously by scroll. */
export function PerspectiveUnfold({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 92%", "center 42%"],
  });

  const rotateX = useTransform(scrollYProgress, [0, 1], [18, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1.02]);
  const y = useTransform(scrollYProgress, [0, 1], [44, 0]);
  const smoothRotateX = useSpring(rotateX, { stiffness: 160, damping: 24 });
  const smoothScale = useSpring(scale, { stiffness: 160, damping: 24 });
  const smoothY = useSpring(y, { stiffness: 160, damping: 24 });

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={containerRef} style={{ perspective: "1200px" }} className={className}>
      <motion.div
        style={{
          rotateX: smoothRotateX,
          scale: smoothScale,
          y: smoothY,
          transformStyle: "preserve-3d",
          willChange: "transform",
        }}
      >
        {children}
      </motion.div>
    </div>
  );
}

function KineticWord({
  word,
  index,
  total,
  progress,
}: {
  word: string;
  index: number;
  total: number;
  progress: ReturnType<typeof useScroll>["scrollYProgress"];
}) {
  const start = index / total;
  const end = Math.min(1, start + 1.6 / total);
  const opacity = useTransform(progress, [start, end], [0.16, 1]);
  const y = useTransform(progress, [start, end], [8, 0]);

  return (
    <motion.span style={{ opacity, y }} className="inline-block will-change-transform">
      {word}
    </motion.span>
  );
}

/** Linear / Stripe-style word-by-word kinetic text illumination tied directly to scroll. */
export function KineticTextReveal({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 85%", "center 35%"],
  });

  const words = text.split(" ");

  if (prefersReduced) {
    return <p className={className}>{text}</p>;
  }

  return (
    <div ref={ref}>
      <p className={cn("flex flex-wrap gap-x-2.5 gap-y-1.5", className)}>
        {words.map((word, idx) => (
          <KineticWord
            key={`${word}-${idx}`}
            word={word}
            index={idx}
            total={words.length}
            progress={scrollYProgress}
          />
        ))}
      </p>
    </div>
  );
}

/** Magic UI / React Bits-style Scroll-Velocity Marquee that speeds up as you scroll. */
export function VelocityMarquee({
  items,
  baseVelocity = 4.2,
  reverse = false,
  className,
}: {
  items: string[];
  baseVelocity?: number;
  reverse?: boolean;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [isPaused, setIsPaused] = useState(false);
  const baseX = useMotionValue(0);
  const { scrollY } = useScroll();
  const scrollVelocity = useVelocity(scrollY);
  const smoothVelocity = useSpring(scrollVelocity, { damping: 50, stiffness: 350 });
  const velocityFactor = useTransform(smoothVelocity, [-2000, 0, 2000], [-3.5, 0, 3.5]);
  const dir = reverse ? -1 : 1;

  useAnimationFrame((_, delta) => {
    if (prefersReduced || isPaused) return;
    const boost = velocityFactor.get();
    const moveBy = dir * (baseVelocity + Math.min(4, Math.abs(boost) * 1.4)) * (delta / 1000);
    let next = baseX.get() - moveBy;
    if (next <= -50) next += 50;
    if (next >= 0) next -= 50;
    baseX.set(next);
  });

  const x = useTransform(baseX, (v) => `${v}%`);
  const doubled = [...items, ...items, ...items, ...items];

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      data-paused={isPaused ? "true" : "false"}
      className={cn("overflow-hidden whitespace-nowrap py-2", className)}
    >
      <motion.div
        style={prefersReduced ? undefined : { x }}
        className="inline-flex items-center gap-3 will-change-transform"
      >
        {doubled.map((item, idx) => (
          <span
            key={idx}
            className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/90 px-4 py-2 text-xs font-semibold text-foreground/85 shadow-sm"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            {item}
          </span>
        ))}
      </motion.div>
    </div>
  );
}

/** 3D Pinned Stack Card (Apple / Linear Style) with noticeable scale + rotateX + dim on scroll. */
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
    offset: ["start 80%", "end 15%"],
  });

  const targetScale = 1 - Math.max(0, total - 1 - index) * 0.045;
  const scale = useTransform(scrollYProgress, [0.3, 1], [1, targetScale]);
  const rotateX = useTransform(scrollYProgress, [0.3, 1], [0, index === total - 1 ? 0 : 4]);
  const opacity = useTransform(scrollYProgress, [0.65, 1], [1, index === total - 1 ? 1 : 0.78]);

  return (
    <div
      ref={ref}
      className="sticky"
      style={{
        top: `calc(88px + ${index * 20}px)`,
        perspective: "1200px",
      }}
    >
      <motion.div
        style={
          prefersReduced
            ? undefined
            : {
                scale,
                rotateX,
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

/** GSAP ScrollTrigger Pinned Horizontal Reel (vertical scroll -> horizontal glide + velocity tilt). */
export function HorizontalPinnedReel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (prefersReduced || typeof window === "undefined") return;
    if (window.innerWidth < 1024) return; // Clean vertical stack on mobile/tablet

    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return;

    const ctx = gsap.context(() => {
      const getScrollAmount = () => -(track.scrollWidth - section.clientWidth + 48);

      gsap.to(track, {
        x: getScrollAmount,
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top 82px",
          end: () => `+=${Math.max(900, track.scrollWidth - section.clientWidth)}`,
          pin: true,
          scrub: 0.9,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const vel = Math.max(-6, Math.min(6, self.getVelocity() / 420));
            gsap.to(track, { skewX: -vel, duration: 0.25, overwrite: "auto" });
          },
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReduced]);

  return (
    <div ref={sectionRef} className={cn("overflow-hidden", className)}>
      <div
        ref={trackRef}
        className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:flex lg:w-max lg:flex-nowrap lg:items-stretch lg:gap-6 lg:px-6"
      >
        {children}
      </div>
    </div>
  );
}

/** Smooth animated number counter triggered when scrolled into view. */
export function AnimatedCounter({
  value,
  suffix = "",
  decimals = 0,
}: {
  value: number;
  suffix?: string;
  decimals?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: false, amount: 0.5 });
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(prefersReduced ? value : 0);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    if (!inView) return;

    let rafId = 0;
    const start = performance.now();
    const duration = 900;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(value * eased);
      if (t < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [inView, value, prefersReduced]);

  return (
    <span ref={ref}>
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}
