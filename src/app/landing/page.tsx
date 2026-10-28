import Link from "next/link";
import Image from "next/image";
import {
  GraduationCap, BookOpen, Users, Award, Phone, Mail, MapPin,
  ArrowRight, Calendar, Camera,
} from "lucide-react";

interface Program {
  id: number;
  title: string;
  description: string | null;
  icon: string | null;
  grade_levels: string | null;
  display_order: number;
}

interface GalleryItem {
  id: number;
  title: string;
  description: string | null;
  image_url: string;
  category: string | null;
  display_order: number;
}

interface NewsItem {
  id: number;
  title: string;
  excerpt: string | null;
  category: string | null;
  featured_image: string | null;
  publish_date: string;
}

interface CmsData {
  settings: Record<string, string | null>;
  programs: Program[];
  gallery: GalleryItem[];
  news: NewsItem[];
}

async function getCmsData(): Promise<CmsData> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
    const res = await fetch(`${baseUrl}/api/public/cms`, {
      next: { revalidate: 300 }, // revalidate every 5 minutes
    });
    if (!res.ok) throw new Error("CMS fetch failed");
    return res.json();
  } catch {
    return {
      settings: {},
      programs: [],
      gallery:  [],
      news:     [],
    };
  }
}

export default async function LandingPage() {
  const data    = await getCmsData();
  const s       = data.settings;
  const school  = s.schoolName   ?? "Our School";
  const logo    = s.logoUrl      ?? null;
  const hero    = s.heroHeadline ?? `Welcome to ${school}`;
  const heroSub = s.heroSubheadline ?? "Empowering students with quality education and modern learning.";
  const about   = s.aboutContent ?? "We are committed to providing a world-class education in a nurturing environment.";
  const phone   = s.contactPhone   ?? null;
  const email   = s.contactEmail   ?? null;
  const address = s.contactAddress ?? null;
  const footer  = s.footerTagline  ?? `© ${new Date().getFullYear()} ${school}. All rights reserved.`;

  return (
    <div className="min-h-screen bg-white text-gray-900">

      {/* ── Navbar ── */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-gray-100 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center overflow-hidden flex-shrink-0">
              {logo ? (
                <Image src={logo} alt={school} width={36} height={36} className="w-full h-full object-cover" unoptimized />
              ) : (
                <GraduationCap className="w-5 h-5 text-white" />
              )}
            </div>
            <span className="text-lg font-bold text-gray-900">{school}</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
            <a href="#about"    className="hover:text-emerald-600 transition-colors">About</a>
            <a href="#programs" className="hover:text-emerald-600 transition-colors">Programs</a>
            <a href="#news"     className="hover:text-emerald-600 transition-colors">News</a>
            <a href="#gallery"  className="hover:text-emerald-600 transition-colors">Gallery</a>
            <a href="#contact"  className="hover:text-emerald-600 transition-colors">Contact</a>
          </nav>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-emerald-700 transition-colors"
          >
            Login <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="bg-gradient-to-br from-emerald-50 via-white to-teal-50 py-20 sm:py-28">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-full text-xs font-semibold mb-6 uppercase tracking-wide">
            <GraduationCap className="w-3.5 h-3.5" />
            Excellence in Education
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-gray-900 leading-tight mb-6">
            {hero}
          </h1>
          <p className="text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto mb-10">
            {heroSub}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 bg-emerald-600 text-white px-8 py-3.5 rounded-xl text-base font-semibold hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-200"
            >
              Student / Teacher Login <ArrowRight className="w-5 h-5" />
            </Link>
            <a
              href="#about"
              className="inline-flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-200 px-8 py-3.5 rounded-xl text-base font-semibold hover:bg-gray-50 transition-colors"
            >
              Learn More
            </a>
          </div>
        </div>
      </section>

      {/* ── Stats bar ── */}
      <section className="bg-emerald-600 text-white py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {[
              { icon: Users,        label: "Students", value: "500+" },
              { icon: BookOpen,     label: "Subjects",  value: "20+"  },
              { icon: Award,        label: "Pass Rate", value: "95%"  },
              { icon: GraduationCap, label: "Years",    value: "10+"  },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label}>
                <Icon className="w-7 h-7 mx-auto mb-2 text-emerald-200" />
                <p className="text-2xl font-bold">{value}</p>
                <p className="text-emerald-100 text-sm mt-0.5">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── About ── */}
      <section id="about" className="py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              {s.aboutTitle ?? "About Our School"}
            </h2>
            <div className="w-16 h-1 bg-emerald-500 mx-auto mb-6 rounded-full" />
            <p className="text-gray-600 text-lg leading-relaxed">{about}</p>
          </div>
        </div>
      </section>

      {/* ── Programs ── */}
      {data.programs.length > 0 && (
        <section id="programs" className="py-20 bg-gray-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h2 className="text-3xl font-bold text-gray-900 mb-3">Academic Programs</h2>
              <div className="w-16 h-1 bg-emerald-500 mx-auto rounded-full" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {data.programs.map(prog => (
                <div key={prog.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                  <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center mb-4">
                    <BookOpen className="w-6 h-6 text-emerald-600" />
                  </div>
                  <h3 className="font-bold text-gray-900 text-lg mb-2">{prog.title}</h3>
                  {prog.description && (
                    <p className="text-gray-500 text-sm leading-relaxed">{prog.description}</p>
                  )}
                  {prog.grade_levels && (
                    <span className="inline-block mt-3 text-xs font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full">
                      {prog.grade_levels}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── News ── */}
      {data.news.length > 0 && (
        <section id="news" className="py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h2 className="text-3xl font-bold text-gray-900 mb-3">Latest News</h2>
              <div className="w-16 h-1 bg-emerald-500 mx-auto rounded-full" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {data.news.map(item => (
                <article key={item.id} className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
                  {item.featured_image ? (
                    <div className="h-40 bg-gray-100 overflow-hidden">
                      <Image
                        src={item.featured_image}
                        alt={item.title}
                        width={400}
                        height={160}
                        className="w-full h-full object-cover"
                        unoptimized
                      />
                    </div>
                  ) : (
                    <div className="h-40 bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center">
                      <Calendar className="w-10 h-10 text-emerald-400" />
                    </div>
                  )}
                  <div className="p-5">
                    {item.category && (
                      <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wide">{item.category}</span>
                    )}
                    <h3 className="font-bold text-gray-900 mt-1 mb-2 line-clamp-2">{item.title}</h3>
                    {item.excerpt && (
                      <p className="text-gray-500 text-sm line-clamp-3">{item.excerpt}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-3">
                      {new Date(item.publish_date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Gallery ── */}
      {data.gallery.length > 0 && (
        <section id="gallery" className="py-20 bg-gray-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12">
              <h2 className="text-3xl font-bold text-gray-900 mb-3">Photo Gallery</h2>
              <div className="w-16 h-1 bg-emerald-500 mx-auto rounded-full" />
            </div>
            <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
              {data.gallery.map(item => (
                <div key={item.id} className="break-inside-avoid rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                  <Image
                    src={item.image_url}
                    alt={item.title}
                    width={400}
                    height={300}
                    className="w-full h-auto object-cover"
                    unoptimized
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Gallery empty state ── */}
      {data.gallery.length === 0 && (
        <section id="gallery" className="py-20 bg-gray-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <Camera className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <h2 className="text-2xl font-bold text-gray-400">Gallery coming soon</h2>
          </div>
        </section>
      )}

      {/* ── Contact ── */}
      <section id="contact" className="py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">Contact Us</h2>
            <div className="w-16 h-1 bg-emerald-500 mx-auto rounded-full" />
          </div>
          <div className="flex flex-col sm:flex-row gap-6 justify-center items-center">
            {phone && (
              <div className="flex items-center gap-3 bg-emerald-50 px-6 py-4 rounded-2xl">
                <Phone className="w-5 h-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Phone</p>
                  <p className="text-gray-800 font-semibold">{phone}</p>
                </div>
              </div>
            )}
            {email && (
              <div className="flex items-center gap-3 bg-emerald-50 px-6 py-4 rounded-2xl">
                <Mail className="w-5 h-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Email</p>
                  <p className="text-gray-800 font-semibold">{email}</p>
                </div>
              </div>
            )}
            {address && (
              <div className="flex items-center gap-3 bg-emerald-50 px-6 py-4 rounded-2xl">
                <MapPin className="w-5 h-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Address</p>
                  <p className="text-gray-800 font-semibold">{address}</p>
                </div>
              </div>
            )}
            {!phone && !email && !address && (
              <p className="text-gray-400">Contact information not yet configured.</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="bg-gray-900 text-gray-400 py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center overflow-hidden flex-shrink-0">
              {logo ? (
                <Image src={logo} alt={school} width={32} height={32} className="w-full h-full object-cover" unoptimized />
              ) : (
                <GraduationCap className="w-4 h-4 text-white" />
              )}
            </div>
            <span className="text-white font-bold">{school}</span>
          </div>
          <p className="text-sm text-center">{footer}</p>
          <Link
            href="/login"
            className="text-sm text-emerald-400 hover:text-emerald-300 font-semibold transition-colors"
          >
            Portal Login &rarr;
          </Link>
        </div>
      </footer>

    </div>
  );
}
