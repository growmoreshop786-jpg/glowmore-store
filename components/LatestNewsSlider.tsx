"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Product } from "@/data/storeData";
import { resolveMediaUrl } from "@/data/storeConfig";

const LATEST_NEWS_STORAGE_KEY = "growmore_latest_news_v1";

export interface NewsArticleItem {
  id: string;
  title: string;
  tag: string;
  readTime: string;
  image: string;
  summary: string;
  points: string[];
  ctaHref: string;
  ctaLabel: string;
}

interface LatestNewsSliderProps {
  products?: Product[];
}

const DEFAULT_ARTICLES: NewsArticleItem[] = [
  {
    id: "powerbank-comparison",
    title: "50,000mAh vs 20,000mAh Power Bank: Which One Should You Buy?",
    tag: "Buying Guide",
    readTime: "3 min read",
    image: "/news/powerbank-compare.jpg",
    summary:
      "Rozana safar, office ya load-shedding ke liye kaunsa power bank behtar rehta hai? Capacity, weight aur charging cycles ka asaan mawazna.",
    points: [
      "20,000mAh: Lightweight aur pocket-friendly, aik smartphone ko 3 se 4 martaba full charge karta hai.",
      "50,000mAh: Heavy users aur multi-device charging ke liye ideal — phones, earbuds aur tablets ko bar-bar charge karein.",
      "Hamesha 22.5W ya PD Fast Charging support aur built-in overcharge protection wala model chunein.",
    ],
    ctaHref: "/collections/power-banks",
    ctaLabel: "Explore Power Banks",
  },
  {
    id: "powerbank-charge-cycles",
    title: "Power Bank Buying Guide: Capacity, Speed, Ports & Safety Explained",
    tag: "Tech Tips",
    readTime: "4 min read",
    image: "/news/powerbank-guide.jpg",
    summary:
      "Fast charging power bank kharidte waqt Wattage (W), USB-C PD ports aur battery safety certifications ko samajhna bohot zaroori hai.",
    points: [
      "USB-C Power Delivery (PD) ports modern smartphones ko 30 minute mein 50% tak charge kar sakte hain.",
      "Dual ya Triple output ports se aap aik hi waqt mein earbuds aur phone dono charge kar sakte hain.",
      "Digital LED display exact battery percentage dikhata hai taake aap safar se pehle ready rahein.",
    ],
    ctaHref: "/collections/power-banks",
    ctaLabel: "Shop Fast Power Banks",
  },
  {
    id: "wireless-earbuds-guide",
    title: "Wireless Earbuds & Neckband User Guide: Pairing, Controls & Tips",
    tag: "Audio Care",
    readTime: "3 min read",
    image: "/news/earbuds-guide.jpg",
    summary:
      "Apne wireless earbuds aur neckbands se crystal-clear bass, behtar call mic aur lambi battery timing hasil karne ke aasan tareeqe.",
    points: [
      "Pehli martaba istemal se pehle charging case ko 100% full charge karein taake battery calibrate ho jaye.",
      "Sahi size ke ear-tips lagane se passive noise isolation aur deep bass dono behtar ho jate hain.",
      "Charging pins ko haftay mein aik baar dry soft cloth se saaf karein taake charging disconnect na ho.",
    ],
    ctaHref: "/collections/earbuds-and-headphones",
    ctaLabel: "Browse Earbuds & Audio",
  },
  {
    id: "fast-charger-safety",
    title: "GaN Fast Chargers vs Standard Chargers: Phone Battery Safe Kaise Rakhein?",
    tag: "Charging Guide",
    readTime: "3 min read",
    image: "/news/charger-guide.jpg",
    summary:
      "Original certified wall chargers aur braided cables aapke smartphone ki battery health ko overheating se bachate hain.",
    points: [
      "Smart IC chip wale chargers phone full hone par current khud-ba-khud regulate kar dete hain.",
      "High-wattage charging ke liye hamesha 3A ya 5A rated Type-C data cable ka istemal karein.",
      "Charging ke dauran heavy gaming se guraiz karein taake device cool aur safe rahe.",
    ],
    ctaHref: "/collections/chargers-and-cables",
    ctaLabel: "View Chargers & Cables",
  },
  {
    id: "smartwatch-features",
    title: "Top Smart Watch Features to Check Before Buying in Pakistan",
    tag: "Wearables",
    readTime: "4 min read",
    image: "/news/smartwatch-guide.jpg",
    summary:
      "AMOLED display, Bluetooth calling, water resistance aur multi-day battery life — ek mukammal smartwatch mein kya hona chahiye.",
    points: [
      "High-brightness HD/AMOLED screen tez dhoop mein bhi notifications aur watch faces saaf dikhati hai.",
      "Built-in HD mic aur speaker se aap direct wrist se calls receive kar sakte hain.",
      "IP67/IP68 rating paseenay aur halki barish se watch ko mehfooz rakhti hai.",
    ],
    ctaHref: "/collections/smart-watches",
    ctaLabel: "Shop Smart Watches",
  },
];

export default function LatestNewsSlider({ products = [] }: LatestNewsSliderProps) {
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const [articles, setArticles] = useState<NewsArticleItem[]>(DEFAULT_ARTICLES);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [activeArticle, setActiveArticle] = useState<NewsArticleItem | null>(
    null
  );

  useEffect(() => {
    const syncNewsFromStorage = () => {
      try {
        const raw = localStorage.getItem(LATEST_NEWS_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setArticles(parsed);
          setFailedImages({});
        }
      } catch {
        // ignore storage errors
      }
    };

    syncNewsFromStorage();
    window.addEventListener("growmore-news-updated", syncNewsFromStorage);
    window.addEventListener("storage", syncNewsFromStorage);
    return () => {
      window.removeEventListener("growmore-news-updated", syncNewsFromStorage);
      window.removeEventListener("storage", syncNewsFromStorage);
    };
  }, []);

  // Agar custom/default image mojood na ho to store products ki real photos fallback ke taur par use hongi
  const fallbackProductImages = useMemo(() => {
    const urls: string[] = [];
    for (const p of products) {
      if (p.imagePath) {
        const resolved = resolveMediaUrl(p.imagePath, "");
        if (resolved && !/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(resolved)) {
          urls.push(resolved);
        }
      }
      if (urls.length >= articles.length) break;
    }
    return urls;
  }, [products, articles.length]);

  const scrollByAmount = (direction: "left" | "right") => {
    if (!sliderRef.current) return;
    const distance = direction === "left" ? -340 : 340;
    sliderRef.current.scrollBy({ left: distance, behavior: "smooth" });
  };

  if (articles.length === 0) return null;

  return (
    <section aria-label="Latest News" className="w-full pt-2 pb-4 space-y-6">
      {/* Centered Heading + Left/Right Controls */}
      <div className="relative flex items-center justify-center">
        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight text-center">
          Latest <span className="text-[#38BDF8]">News</span>
        </h2>

        <div className="hidden sm:flex items-center gap-2 absolute right-0">
          <button
            type="button"
            onClick={() => scrollByAmount("left")}
            aria-label="Scroll news left"
            className="w-9 h-9 rounded-full bg-[#1C243B] hover:bg-[#2563EB] border border-slate-700 hover:border-[#38BDF8] text-slate-200 hover:text-white flex items-center justify-center text-sm font-bold cursor-pointer transition"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount("right")}
            aria-label="Scroll news right"
            className="w-9 h-9 rounded-full bg-[#1C243B] hover:bg-[#2563EB] border border-slate-700 hover:border-[#38BDF8] text-slate-200 hover:text-white flex items-center justify-center text-sm font-bold cursor-pointer transition"
          >
            →
          </button>
        </div>
      </div>

      {/* Horizontal Cards Row */}
      <div
        ref={sliderRef}
        className="flex gap-5 overflow-x-auto scroll-smooth pb-3 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {articles.map((article, idx) => {
          const resolvedSrc = article.image
            ? resolveMediaUrl(article.image, "")
            : "";
          const useFallback = !resolvedSrc || failedImages[article.id];
          const displayImage = useFallback
            ? fallbackProductImages[
                idx % Math.max(1, fallbackProductImages.length)
              ] || "/banner.png"
            : resolvedSrc;

          return (
            <article
              key={article.id}
              className="snap-start shrink-0 w-[275px] sm:w-[310px] lg:w-[325px] bg-[#1C243B] rounded-2xl border border-slate-700/80 hover:border-[#38BDF8] shadow-md hover:shadow-[0_12px_28px_rgba(37,99,235,0.22)] transition-all duration-300 overflow-hidden flex flex-col justify-between p-3.5"
            >
              <div className="space-y-3.5">
                {/* Top Rounded Image */}
                <button
                  type="button"
                  onClick={() => setActiveArticle(article)}
                  className="relative block w-full h-44 sm:h-48 rounded-xl bg-white overflow-hidden cursor-pointer group"
                >
                  <img
                    src={displayImage}
                    alt={article.title}
                    onError={() =>
                      setFailedImages((prev) => ({
                        ...prev,
                        [article.id]: true,
                      }))
                    }
                    className={`w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                      useFallback ? "object-contain p-3 bg-white" : "object-cover"
                    }`}
                  />
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#131A2C]/90 text-[#38BDF8] text-[10px] font-extrabold uppercase tracking-wide border border-[#38BDF8]/30">
                    {article.tag}
                  </span>
                </button>

                {/* 2-Line Title */}
                <h3 className="text-sm sm:text-[15px] font-extrabold text-white leading-snug line-clamp-2 min-h-[2.6rem] px-0.5">
                  {article.title}
                </h3>
              </div>

              {/* Bottom Pill Button ("Read more ↗") */}
              <div className="pt-3.5 px-0.5">
                <button
                  type="button"
                  onClick={() => setActiveArticle(article)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F172A] hover:bg-[#2563EB] text-white border border-slate-600/80 hover:border-[#38BDF8] text-xs font-bold cursor-pointer transition shadow-xs"
                >
                  <span>Read more</span>
                  <span className="text-[11px]">↗</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Article Reader Modal */}
      {activeArticle && (
        <div
          onClick={() => setActiveArticle(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#1C243B] text-slate-100 border border-slate-600/80 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#38BDF8]">
                <span>{activeArticle.tag}</span>
                <span className="text-slate-500">•</span>
                <span className="text-slate-300">{activeArticle.readTime}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="w-8 h-8 rounded-full bg-[#131A2C] hover:bg-slate-700 text-slate-200 font-bold cursor-pointer transition"
              >
                ✕
              </button>
            </div>

            <h3 className="text-lg sm:text-xl font-black text-white leading-snug">
              {activeArticle.title}
            </h3>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {activeArticle.summary}
            </p>

            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-[13px] text-slate-200 leading-relaxed bg-[#131A2C]/80 border border-slate-700/80 rounded-2xl p-4">
              {activeArticle.points.map((pt, i) => (
                <li key={i}>{pt}</li>
              ))}
            </ul>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                className="px-4 py-2 rounded-full bg-[#131A2C] hover:bg-slate-800 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer transition"
              >
                Close
              </button>
              <Link
                href={activeArticle.ctaHref}
                onClick={() => setActiveArticle(null)}
                className="px-5 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition shadow-[0_6px_18px_rgba(37,99,235,0.4)]"
              >
                {activeArticle.ctaLabel} →
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}