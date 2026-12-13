"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import HeroSlider from "@/components/landing/HeroSlider";
import { motion, useInView, useMotionValue, useSpring, AnimatePresence, type Variants } from "framer-motion";
import {
  GraduationCap, BookOpen, Users, Award, Phone, Mail, MapPin,
  ArrowRight, Calendar, Camera, Target, Eye, Menu, X,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Program {
  id: number; title: string; description: string | null;
  icon: string | null; image_url: string | null; grade_levels: string | null;
}
interface GalleryItem {
  id: number; title: string; description: string | null;
  image_url: string; category: string | null;
}
interface NewsItem {
  id: number; title: string; excerpt: string | null; content?: string | null;
  category: string | null; featured_image: string | null; publish_date: string;
}
export interface LandingData {
  settings: Record<string, string | null>;
  programs: Program[];
  gallery: GalleryItem[];
  news: NewsItem[];
  heroBannerImages: string[];
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

// ─── Animation variants ───────────────────────────────────────────────────────
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 32 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};
const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show:   { opacity: 1, transition: { duration: 0.5 } },
};
const stagger = (delayChildren = 0.08): Variants => ({
  hidden: {},
  show:   { transition: { staggerChildren: delayChildren } },
});
const cardVariant: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.97 },
  show:   { opacity: 1, y: 0, scale: 1, transition: { duration: 0.45, ease: EASE } },
};

// ─── Scroll-triggered section wrapper ────────────────────────────────────────
function ScrollReveal({
  children, className = "", delay = 0,
}: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px 0px" });
  return (
    <motion.div
      ref={ref}
      initial="hidden"
      animate={inView ? "show" : "hidden"}
      variants={fadeUp}
      transition={{ delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ─── Animated counter for stats ───────────────────────────────────────────────
function AnimatedStat({ value, label, icon: Icon }: { value: string; label: string; icon: React.ElementType }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  // Extract leading number from strings like "500+", "95%", "10+"
  const numMatch = value.match(/^(\d+)/);
  const suffix = numMatch ? value.slice(numMatch[1].length) : "";
  const target = numMatch ? parseInt(numMatch[1], 10) : null;

  const motionVal = useMotionValue(0);
  const spring = useSpring(motionVal, { stiffness: 60, damping: 18 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (inView && target !== null) {
      motionVal.set(target);
    }
  }, [inView, target, motionVal]);

  useEffect(() => {
    return spring.on("change", (v) => setDisplay(Math.round(v)));
  }, [spring]);

  return (
    <motion.div
      ref={ref}
      variants={fadeUp}
      className="text-center"
    >
      <Icon className="w-7 h-7 mx-auto mb-2 text-white/70" />
      <p className="text-2xl font-bold">
        {target !== null ? `${display}${suffix}` : value}
      </p>
      <p className="text-white/80 text-sm mt-0.5">{label}</p>
    </motion.div>
  );
}

// ─── Social icon helper ───────────────────────────────────────────────────────
function SocialIcon({ platform }: { platform: string }) {
  const p = platform.toLowerCase();
  if (p === "facebook") return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>
    </svg>
  );
  if (p === "twitter" || p === "x") return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  );
  if (p === "instagram") return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
      <circle cx="12" cy="12" r="4"/>
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" stroke="none"/>
    </svg>
  );
  if (p === "youtube") return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
      <path d="M22.54 6.42a2.78 2.78 0 0 0-1.95-1.96C18.88 4 12 4 12 4s-6.88 0-8.59.46A2.78 2.78 0 0 0 1.46 6.42 29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58 2.78 2.78 0 0 0 1.95 1.96C5.12 20 12 20 12 20s6.88 0 8.59-.46a2.78 2.78 0 0 0 1.95-1.96A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58z"/>
      <polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02" fill="white"/>
    </svg>
  );
  if (p === "telegram") return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
    </svg>
  );
  // Generic link icon fallback
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
    </svg>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function brandTint(hex: string, alpha = 0.12) {
  const h = hex.replace("#", "");
  if (h.length !== 6) return `rgba(16,185,129,${alpha})`;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function LandingClient({ settings, programs, gallery, news, heroBannerImages }: LandingData) {
  const s = settings;
  const school    = s.school_name    || "Our School";
  const logo      = s.logo_url       || null;
  const tagline   = s.school_tagline || "";
  const brand     = s.primary_color  || "#10b981";
  const hero      = s.hero_headline  || `Welcome to ${school}`;
  const heroSub   = s.hero_subtitle  || "";
  const ctaText   = s.hero_cta_text  || "Student / Teacher Login";
  const ctaLink   = s.hero_cta_link  || "/login";
  const aboutTitle = s.about_title   || "About Us";
  const about      = s.about_content || "";
  const aboutImg   = s.about_image_url || "";
  const vision     = s.vision_statement || "";
  const mission    = s.mission_statement || "";
  const phone      = s.contact_phone || "";
  const phoneAlt   = s.contact_phone_alt || "";
  const email      = s.contact_email || "";
  const address    = s.contact_address || "";
  const footer     = s.footer_tagline || `© ${new Date().getFullYear()} ${school}. All rights reserved.`;
  const socials = [
    { label: "Facebook", href: s.facebook_url },
    { label: "Twitter",  href: s.twitter_url  },
    { label: "Instagram",href: s.instagram_url },
    { label: "YouTube",  href: s.youtube_url  },
    { label: "Telegram", href: s.telegram_url },
  ].filter((x) => x.href);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Enable smooth scrolling on mount
  useEffect(() => {
    document.documentElement.style.scrollBehavior = 'smooth';
    return () => {
      document.documentElement.style.scrollBehavior = '';
    };
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  // Smooth scroll to section helper
  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      const navbarHeight = 64; // h-16 = 64px
      const elementPosition = element.getBoundingClientRect().top + window.pageYOffset;
      const offsetPosition = elementPosition - navbarHeight;
      
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  };

  return (
    <div className="min-h-screen bg-white text-gray-900">

      {/* ── Navbar ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            {/* Mobile menu button - LEFT SIDE */}
            <button
              className="md:hidden p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors flex-shrink-0"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0"
              style={{ backgroundColor: brand }}
            >
              {logo ? (
                <Image src={logo} alt={school} width={36} height={36} className="w-full h-full object-cover" unoptimized />
              ) : (
                <GraduationCap className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="hidden sm:block min-w-0">
              <span className="text-base sm:text-lg font-bold text-gray-900 leading-tight block truncate">{school}</span>
              {tagline ? <span className="text-[10px] sm:text-[11px] text-gray-500 truncate block">{tagline}</span> : null}
            </div>
          </div>

          {/* Desktop/Tablet nav */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium text-gray-700">
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="relative hover:text-gray-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Home
            </button>
            {["about", "programs", "news", "gallery", "contact"].map((id) => (
              <button
                key={id}
                onClick={() => scrollToSection(id)}
                className="relative hover:text-gray-900 transition-colors cursor-pointer whitespace-nowrap capitalize"
              >
                {id === "about" ? "About" : id.charAt(0).toUpperCase() + id.slice(1)}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <Link
              href="/login"
              className="hidden md:inline-flex items-center gap-2 text-white px-3 py-2 lg:px-4 rounded-lg text-sm font-semibold transition-all hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: brand }}
            >
              Login <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </motion.div>

        {/* Mobile menu overlay with smooth slide - Matches system sidebar style */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="fixed inset-0 bg-black/40 backdrop-blur-sm md:hidden z-[60]"
                style={{ touchAction: 'none' }}
                onClick={() => setMobileMenuOpen(false)}
              />
              
              {/* Slide-out menu drawer */}
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", damping: 28, stiffness: 300 }}
                className="fixed top-0 left-0 bottom-0 w-[280px] max-w-[85vw] bg-white shadow-2xl md:hidden z-[70] flex flex-col overflow-hidden"
                style={{ maxHeight: '100vh', maxHeight: '100dvh' }}
              >
                {/* Menu header - Logo always visible */}
                <div className="p-4 sm:p-6 border-b border-gray-200 flex-shrink-0 bg-gray-50">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center overflow-hidden flex-shrink-0" style={{ backgroundColor: brand }}>
                        {logo ? (
                          <Image src={logo} alt={school} width={40} height={40} className="w-full h-full object-cover" unoptimized />
                        ) : (
                          <GraduationCap className="w-5 h-5 text-white" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-sm sm:text-base font-bold text-gray-900 leading-tight truncate">{school}</h2>
                        {tagline && <p className="text-[11px] sm:text-xs text-gray-600 mt-0.5 truncate">{tagline}</p>}
                      </div>
                    </div>
                    <button
                      onClick={() => setMobileMenuOpen(false)}
                      className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors flex-shrink-0"
                      aria-label="Close menu"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Scrollable menu content */}
                <nav className="flex-1 p-4 space-y-1 overflow-y-auto overscroll-contain min-h-0 bg-white" style={{ WebkitOverflowScrolling: 'touch' }}>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors text-gray-700 w-full text-left hover:bg-gray-100 active:bg-gray-200"
                  >
                    <GraduationCap className="w-5 h-5 flex-shrink-0" style={{ color: brand }} />
                    Home
                  </button>
                  {[
                    { id: "about", icon: Target, label: "About" },
                    { id: "programs", icon: BookOpen, label: "Programs" },
                    { id: "news", icon: Calendar, label: "News" },
                    { id: "gallery", icon: Camera, label: "Gallery" },
                    { id: "contact", icon: Phone, label: "Contact" },
                  ].map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        scrollToSection(id);
                      }}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors text-gray-700 w-full text-left hover:bg-gray-100 active:bg-gray-200"
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" style={{ color: brand }} />
                      {label}
                    </button>
                  ))}
                </nav>

                {/* Divider */}
                <div className="border-t border-gray-200 flex-shrink-0" />

                {/* Menu footer with login button */}
                <div className="p-3 flex-shrink-0 bg-white">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-2 text-white px-4 py-3 rounded-lg text-sm font-semibold w-full transition-all hover:opacity-90 active:scale-95 cursor-pointer"
                    style={{ backgroundColor: brand }}
                  >
                    <span>Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </header>

      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <HeroSlider
        images={heroBannerImages}
        brand={brand}
        tagline={tagline}
        hero={hero}
        heroSub={heroSub}
        ctaText={ctaText}
        ctaLink={ctaLink}
      />

      {/* ── Stats bar ──────────────────────────────────────────────────── */}
      <section className="text-white py-10 scroll-mt-16" style={{ backgroundColor: brand }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={stagger(0.1)}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-60px" }}
            className="grid grid-cols-2 md:grid-cols-4 gap-6"
          >
            <AnimatedStat icon={Users}        value={s.stats_students || "—"} label="Students" />
            <AnimatedStat icon={BookOpen}     value={s.stats_subjects || "—"} label="Subjects" />
            <AnimatedStat icon={Award}        value={s.stats_pass_rate || "—"} label="Pass Rate" />
            <AnimatedStat icon={GraduationCap} value={s.stats_years || "—"}   label="Years" />
          </motion.div>
        </div>
      </section>

      {/* ── About ──────────────────────────────────────────────────────── */}
      <section id="about" className="py-20 scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className={`grid gap-10 items-center ${aboutImg ? "md:grid-cols-2" : ""}`}>
            {aboutImg ? (
              <ScrollReveal>
                <div className="rounded-2xl overflow-hidden shadow-sm border border-gray-100 transition-shadow duration-300 hover:shadow-lg">
                  <Image src={aboutImg} alt={aboutTitle} width={800} height={560} className="w-full h-full object-cover" unoptimized />
                </div>
              </ScrollReveal>
            ) : null}
            <ScrollReveal delay={aboutImg ? 0.1 : 0} className={aboutImg ? "" : "max-w-3xl mx-auto text-center"}>
              <h2 className="text-3xl font-bold text-gray-900 mb-4">{aboutTitle}</h2>
              <div className={`w-16 h-1 mb-6 rounded-full ${aboutImg ? "" : "mx-auto"}`} style={{ backgroundColor: brand }} />
              {about ? <p className="text-gray-600 text-lg leading-relaxed">{about}</p> : null}
            </ScrollReveal>
          </div>

          {(vision || mission) && (
            <motion.div
              variants={stagger(0.12)}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-60px" }}
              className="grid md:grid-cols-2 gap-6 mt-12"
            >
              {vision ? (
                <motion.div
                  variants={cardVariant}
                  className="rounded-2xl p-6 border border-gray-100 transition-shadow duration-300 hover:shadow-md"
                  style={{ backgroundColor: brandTint(brand, 0.08) }}
                >
                  <div className="flex items-center gap-2 mb-3 font-semibold" style={{ color: brand }}>
                    <Eye className="w-5 h-5" /> Vision
                  </div>
                  <p className="text-gray-700 leading-relaxed">{vision}</p>
                </motion.div>
              ) : null}
              {mission ? (
                <motion.div
                  variants={cardVariant}
                  className="rounded-2xl p-6 border border-gray-100 transition-shadow duration-300 hover:shadow-md"
                  style={{ backgroundColor: brandTint(brand, 0.08) }}
                >
                  <div className="flex items-center gap-2 mb-3 font-semibold" style={{ color: brand }}>
                    <Target className="w-5 h-5" /> Mission
                  </div>
                  <p className="text-gray-700 leading-relaxed">{mission}</p>
                </motion.div>
              ) : null}
            </motion.div>
          )}
        </div>
      </section>

      {/* ── Programs ───────────────────────────────────────────────────── */}
      <section id="programs" className="py-20 bg-gray-50 scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Academic Programs</h2>
            <div className="w-16 h-1 mx-auto rounded-full" style={{ backgroundColor: brand }} />
          </ScrollReveal>

          {programs.length > 0 ? (
            <motion.div
              variants={stagger(0.09)}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-60px" }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {programs.map((prog) => (
                <motion.div
                  key={prog.id}
                  variants={cardVariant}
                  whileHover={{ y: -4, boxShadow: "0 12px 32px rgba(0,0,0,0.10)" }}
                  transition={{ duration: 0.2 }}
                  className="bg-white rounded-2xl p-6 border border-gray-100 cursor-default"
                >
                  <div
                    className="w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-110"
                    style={{ backgroundColor: brandTint(brand, 0.15) }}
                  >
                    {prog.image_url ? (
                      <Image src={prog.image_url} alt={prog.title} width={48} height={48} className="w-full h-full object-cover" unoptimized />
                    ) : (
                      <BookOpen className="w-6 h-6" style={{ color: brand }} />
                    )}
                  </div>
                  <h3 className="font-bold text-gray-900 text-lg mb-2">{prog.title}</h3>
                  {prog.description ? <p className="text-gray-500 text-sm leading-relaxed">{prog.description}</p> : null}
                  {prog.grade_levels ? (
                    <span
                      className="inline-block mt-3 text-xs font-semibold px-2.5 py-1 rounded-full"
                      style={{ backgroundColor: brandTint(brand, 0.12), color: brand }}
                    >
                      {prog.grade_levels}
                    </span>
                  ) : null}
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <motion.p variants={fadeIn} initial="hidden" animate="show" className="text-center text-gray-400">
              Academic programs will appear here once published in the CMS.
            </motion.p>
          )}
        </div>
      </section>

      {/* ── News ───────────────────────────────────────────────────────── */}
      <section id="news" className="py-20 scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">News & Notices</h2>
            <div className="w-16 h-1 mx-auto rounded-full" style={{ backgroundColor: brand }} />
          </ScrollReveal>

          {news.length > 0 ? (
            <motion.div
              variants={stagger(0.08)}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-60px" }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {news.map((item) => (
                <motion.article
                  key={item.id}
                  variants={cardVariant}
                  whileHover={{ y: -4, boxShadow: "0 12px 32px rgba(0,0,0,0.10)" }}
                  transition={{ duration: 0.2 }}
                  className="bg-white rounded-2xl overflow-hidden border border-gray-100 cursor-default"
                >
                  {item.featured_image ? (
                    <div className="h-40 bg-gray-100 overflow-hidden">
                      <motion.div
                        whileHover={{ scale: 1.04 }}
                        transition={{ duration: 0.35 }}
                        className="h-full"
                      >
                        <Image src={item.featured_image} alt={item.title} width={400} height={160} className="w-full h-full object-cover" unoptimized />
                      </motion.div>
                    </div>
                  ) : (
                    <div
                      className="h-40 flex items-center justify-center"
                      style={{ background: `linear-gradient(135deg, ${brandTint(brand, 0.2)}, ${brandTint(brand, 0.08)})` }}
                    >
                      <Calendar className="w-10 h-10" style={{ color: brand }} />
                    </div>
                  )}
                  <div className="p-5">
                    {item.category ? (
                      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: brand }}>{item.category}</span>
                    ) : null}
                    <h3 className="font-bold text-gray-900 mt-1 mb-2">{item.title}</h3>
                    {(item.excerpt || item.content) ? (
                      <p className="text-gray-500 text-sm line-clamp-3">{item.excerpt || item.content}</p>
                    ) : null}
                    {item.publish_date ? (
                      <p className="text-xs text-gray-400 mt-3">
                        {new Date(item.publish_date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                      </p>
                    ) : null}
                  </div>
                </motion.article>
              ))}
            </motion.div>
          ) : (
            <p className="text-center text-gray-400">News and notices will appear here once published in the CMS.</p>
          )}
        </div>
      </section>

      {/* ── Gallery ────────────────────────────────────────────────────── */}
      <section id="gallery" className="py-20 bg-gray-50 scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Photo Gallery</h2>
            <div className="w-16 h-1 mx-auto rounded-full" style={{ backgroundColor: brand }} />
          </ScrollReveal>

          {gallery.length > 0 ? (
            <motion.div
              variants={stagger(0.06)}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-60px" }}
              className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
            >
              {gallery.map((item) => (
                <motion.div
                  key={item.id}
                  variants={cardVariant}
                  whileHover={{ scale: 1.02, boxShadow: "0 8px 24px rgba(0,0,0,0.13)" }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl overflow-hidden bg-white cursor-default flex flex-col"
                >
                  <div className="overflow-hidden aspect-square relative">
                    <motion.div
                      whileHover={{ scale: 1.06 }}
                      transition={{ duration: 0.4 }}
                      className="w-full h-full"
                    >
                      <Image
                        src={item.image_url}
                        alt={item.title}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </motion.div>
                  </div>
                  {item.title ? (
                    <p className="text-xs text-gray-600 px-3 py-2">{item.title}</p>
                  ) : null}
                </motion.div>
              ))}
            </motion.div>
          ) : (
            <div className="text-center">
              <Camera className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-400">Gallery photos will appear here once added in the CMS.</p>
            </div>
          )}
        </div>
      </section>

      {/* ── Contact ────────────────────────────────────────────────────── */}
      <section id="contact" className="py-20 scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Contact Us</h2>
            <div className="w-16 h-1 mx-auto rounded-full" style={{ backgroundColor: brand }} />
          </ScrollReveal>

          <motion.div
            variants={stagger(0.1)}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-60px" }}
            className="flex flex-col sm:flex-row gap-6 justify-center items-stretch flex-wrap"
          >
            {phone ? (
              <motion.div
                variants={cardVariant}
                whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-3 px-6 py-4 rounded-2xl cursor-default"
                style={{ backgroundColor: brandTint(brand, 0.1) }}
              >
                <Phone className="w-5 h-5" style={{ color: brand }} />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Phone</p>
                  <p className="text-gray-800 font-semibold">{phone}{phoneAlt ? ` · ${phoneAlt}` : ""}</p>
                </div>
              </motion.div>
            ) : null}
            {email ? (
              <motion.div
                variants={cardVariant}
                whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-3 px-6 py-4 rounded-2xl cursor-default"
                style={{ backgroundColor: brandTint(brand, 0.1) }}
              >
                <Mail className="w-5 h-5" style={{ color: brand }} />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Email</p>
                  <p className="text-gray-800 font-semibold">{email}</p>
                </div>
              </motion.div>
            ) : null}
            {address ? (
              <motion.div
                variants={cardVariant}
                whileHover={{ y: -3, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}
                transition={{ duration: 0.2 }}
                className="flex items-center gap-3 px-6 py-4 rounded-2xl cursor-default"
                style={{ backgroundColor: brandTint(brand, 0.1) }}
              >
                <MapPin className="w-5 h-5" style={{ color: brand }} />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Address</p>
                  <p className="text-gray-800 font-semibold">{address}</p>
                </div>
              </motion.div>
            ) : null}
            {!phone && !email && !address ? (
              <p className="text-gray-400">Contact details will appear here once set in the CMS.</p>
            ) : null}
          </motion.div>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="bg-gray-950 text-gray-400">
        {/* Top section */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">

            {/* Brand column */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0 shadow-md"
                  style={{ backgroundColor: brand }}
                >
                  {logo ? (
                    <Image src={logo} alt={school} width={40} height={40} className="w-full h-full object-cover" unoptimized />
                  ) : (
                    <GraduationCap className="w-5 h-5 text-white" />
                  )}
                </div>
                <span className="text-white font-bold text-lg leading-tight">{school}</span>
              </div>
              {tagline ? (
                <p className="text-sm leading-relaxed text-gray-500">{tagline}</p>
              ) : null}
              {/* Social icons */}
              {socials.length > 0 && (
                <div className="flex items-center gap-3 mt-1">
                  {socials.map((so) => (
                    <a
                      key={so.label}
                      href={so.href!}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={so.label}
                      className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center transition-colors text-gray-400 hover:text-white"
                      title={so.label}
                    >
                      <SocialIcon platform={so.label} />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Quick links */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-4">Quick Links</p>
              <ul className="space-y-2.5">
                {[
                  { label: "Home",         href: "#" },
                  { label: "About Us",     href: "#about" },
                  { label: "Programs",     href: "#programs" },
                  { label: "News",         href: "#news" },
                  { label: "Gallery",      href: "#gallery" },
                  { label: "Contact",      href: "#contact" },
                ].map(({ label, href }) => (
                  <li key={label}>
                    <a
                      href={href}
                      className="text-sm text-gray-400 hover:text-white transition-colors inline-flex items-center gap-1.5 group"
                    >
                      <span
                        className="w-1 h-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        style={{ backgroundColor: brand }}
                      />
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Contact summary */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-4">Contact</p>
              <ul className="space-y-3">
                {phone ? (
                  <li className="flex items-start gap-2.5 text-sm">
                    <Phone className="w-4 h-4 mt-0.5 flex-shrink-0 text-gray-500" />
                    <span className="text-gray-400">{phone}{phoneAlt ? ` · ${phoneAlt}` : ""}</span>
                  </li>
                ) : null}
                {email ? (
                  <li className="flex items-start gap-2.5 text-sm">
                    <Mail className="w-4 h-4 mt-0.5 flex-shrink-0 text-gray-500" />
                    <a href={`mailto:${email}`} className="text-gray-400 hover:text-white transition-colors">{email}</a>
                  </li>
                ) : null}
                {address ? (
                  <li className="flex items-start gap-2.5 text-sm">
                    <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-gray-500" />
                    <span className="text-gray-400 leading-relaxed">{address}</span>
                  </li>
                ) : null}
                {!phone && !email && !address ? (
                  <li className="text-sm text-gray-600">Contact details coming soon.</li>
                ) : null}
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div
          className="border-t border-white/5"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-gray-600 text-center sm:text-left">
              {footer}
            </p>
            <Link
              href="/login"
              className="text-xs font-semibold transition-colors hover:opacity-90 whitespace-nowrap"
              style={{ color: brand }}
            >
              Portal Login →
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
