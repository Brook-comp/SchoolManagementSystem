"use client";

/**
 * HeroSlider
 * ----------
 * Animated full-section hero background slideshow.
 *
 * - Auto-advances every 5 s (pauses on hover)
 * - Framer Motion AnimatePresence crossfade + subtle Ken-Burns zoom
 * - Dot indicators + prev/next arrow controls
 * - Falls back gracefully to a single image or brand-tint gradient
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { GraduationCap, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  images: string[];           // ordered list of banner URLs
  brand: string;              // hex brand color
  tagline: string;
  hero: string;
  heroSub: string;
  ctaText: string;
  ctaLink: string;
}

const INTERVAL_MS = 5000;

function brandTint(hex: string, alpha: number) {
  const h = hex.replace("#", "");
  if (h.length !== 6) return `rgba(16,185,129,${alpha})`;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export default function HeroSlider({ images, brand, tagline, hero, heroSub, ctaText, ctaLink }: Props) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1); // 1 = forward, -1 = backward
  const paused = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const hasImages = images.length > 0;

  const advance = useCallback((dir: 1 | -1) => {
    setDirection(dir);
    setIndex((i) => (i + dir + images.length) % images.length);
  }, [images.length]);

  // Auto-advance
  useEffect(() => {
    if (!hasImages || images.length < 2) return;
    timerRef.current = setInterval(() => {
      if (!paused.current) advance(1);
    }, INTERVAL_MS);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [hasImages, images.length, advance]);

  const goTo = (i: number) => {
    setDirection(i > index ? 1 : -1);
    setIndex(i);
  };

  // Slide variants — horizontal slide + fade
  const variants = {
    enter: (dir: number) => ({
      x: dir > 0 ? "8%" : "-8%",
      opacity: 0,
      scale: 1.04,
    }),
    center: {
      x: 0,
      opacity: 1,
      scale: 1,
      transition: { duration: 1.1, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
    },
    exit: (dir: number) => ({
      x: dir > 0 ? "-6%" : "6%",
      opacity: 0,
      scale: 0.98,
      transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
    }),
  };

  return (
    <section
      className="relative overflow-hidden"
      style={{ minHeight: "520px" }}
      onMouseEnter={() => { paused.current = true; }}
      onMouseLeave={() => { paused.current = false; }}
    >
      {/* ── Background layer ─────────────────────────────────────────── */}
      <div className="absolute inset-0">
        {hasImages ? (
          <AnimatePresence initial={false} custom={direction}>
            <motion.div
              key={images[index]}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              className="absolute inset-0 will-change-transform"
              style={{
                backgroundImage: `linear-gradient(rgba(10,18,35,0.52), rgba(10,18,35,0.52)), url(${images[index]})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />
          </AnimatePresence>
        ) : (
          /* No images — brand gradient fallback */
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(135deg, ${brandTint(brand, 0.18)} 0%, #ffffff 50%, ${brandTint(brand, 0.10)} 100%)`,
            }}
          />
        )}
      </div>

      {/* ── Hero content ─────────────────────────────────────────────── */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center py-24 sm:py-32">
        {tagline ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-6 uppercase tracking-wide"
            style={
              hasImages
                ? { backgroundColor: "rgba(255,255,255,0.15)", color: "#fff" }
                : { backgroundColor: brandTint(brand, 0.18), color: brand }
            }
          >
            <GraduationCap className="w-3.5 h-3.5" />
            {tagline}
          </motion.div>
        ) : null}

        <motion.h1
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className={`text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-tight mb-6 ${hasImages ? "text-white" : "text-gray-900"}`}
        >
          {hero}
        </motion.h1>

        {heroSub ? (
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.35 }}
            className={`text-lg sm:text-xl max-w-2xl mx-auto mb-10 ${hasImages ? "text-white/90" : "text-gray-600"}`}
          >
            {heroSub}
          </motion.p>
        ) : null}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center"
        >
          <Link
            href={ctaLink}
            className="inline-flex items-center justify-center gap-2 text-white px-4 py-2.5 sm:px-6 sm:py-3 rounded-xl text-sm sm:text-base font-semibold shadow-lg transition-all duration-200 hover:scale-105 hover:shadow-xl active:scale-95"
            style={{ backgroundColor: brand }}
          >
            {ctaText} <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <a
            href="#about"
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:px-6 sm:py-3 rounded-xl text-sm sm:text-base font-semibold transition-all duration-200 hover:scale-105 active:scale-95 ${
              hasImages
                ? "bg-white/15 text-white border border-white/30 hover:bg-white/25"
                : "bg-white text-gray-700 border border-gray-200 hover:border-gray-300 hover:shadow-md"
            }`}
          >
            Learn More
          </a>
        </motion.div>
      </div>

      {/* ── Prev / Next arrows (only with 2+ images) ─────────────────── */}
      {images.length > 1 && (
        <>
          <button
            onClick={() => advance(-1)}
            aria-label="Previous slide"
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors backdrop-blur-sm"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => advance(1)}
            aria-label="Next slide"
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors backdrop-blur-sm"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* ── Dot indicators ───────────────────────────────────────────── */}
      {images.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          {images.map((_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              aria-label={`Go to slide ${i + 1}`}
              className="transition-all duration-300"
              style={{
                width: i === index ? "24px" : "8px",
                height: "8px",
                borderRadius: "9999px",
                backgroundColor: i === index ? "#fff" : "rgba(255,255,255,0.45)",
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}
