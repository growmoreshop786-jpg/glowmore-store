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
      "Which power bank fits daily commuting, work, or power outages best? A clear comparison of capacity, weight, and charging cycles.",
    points: [
      "20,000mAh: Lightweight and pocket-friendly, typically charging a smartphone 3 to 4 times.",
      "50,000mAh: Ideal for heavy users and multi-device charging across phones, earbuds, and tablets.",
      "Look for 22.5W or USB-C PD fast charging with built-in overcharge protection.",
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
      "Understanding wattage (W), USB-C PD ports, and safety protections helps you pick a reliable fast-charging power bank.",
    points: [
      "USB-C Power Delivery (PD) ports can charge compatible phones up to around 50% in about 30 minutes.",
      "Dual or triple output ports let you top up earbuds and a phone at the same time.",
      "A clear battery percentage indicator helps you plan ahead before heading out.",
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
      "Simple habits to get clear sound, dependable call quality, and steady battery life from your wireless earbuds or neckband.",
    points: [
      "Charge the case and buds fully before first use for consistent battery performance.",
      "Choose properly fitted ear tips to improve seal, comfort, and bass response.",
      "Wipe charging contacts gently with a dry soft cloth every week to prevent connection drops.",
    ],
    ctaHref: "/collections/earbuds-and-headphones",
    ctaLabel: "Browse Earbuds & Audio",
  },
  {
    id: "fast-charger-safety",
    title: "GaN Fast Chargers vs Standard Chargers: How to Keep Battery Healthy",
    tag: "Charging Guide",
    readTime: "3 min read",
    image: "/news/charger-guide.jpg",
    summary:
      "Certified wall chargers and well-rated cables help manage heat and protect your phone battery over time.",
    points: [
      "Smart power-management chips regulate current safely as your phone nears full charge.",
      "Pair high-wattage chargers with properly rated USB-C cables for steady speed.",
      "Avoid heavy gaming while fast charging to keep temperatures lower.",
    ],
    ctaHref: "/collections/chargers-and-cables",
    ctaLabel: "View Chargers & Cables",
  },
  {
    id: "smartwatch-features",
    title: "Top Smart Watch Features to Check Before Buying",
    tag: "Wearables",
    readTime: "4 min read",
    image: "/news/smartwatch-guide.jpg",
    summary:
      "Display brightness, calling support, water resistance, and battery life are key factors when choosing a smartwatch.",
    points: [
      "A bright display keeps notifications and watch faces easy to read outdoors.",
      "Built-in mic and speaker support quick wrist calls when your phone is out of reach.",
      "Splash and sweat resistance adds everyday durability for workouts and commutes.",
    ],
    ctaHref: "/collections/smart-watches",
    ctaLabel: "Shop Smart Watches",
  },
];

export default function LatestNewsSlider({ products = [] }: LatestNewsSliderProps) {
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const loopSetRef = useRef<HTMLDivElement | null>(null);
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

  const loopArticles = useMemo(() => {
    if (articles.length <= 1) return articles;
    return [...articles, ...articles];
  }, [articles]);

  // Continuous right-to-left loop scroll (never pauses on cursor hover or click)
  useEffect(() => {
    const el = sliderRef.current;
    const setEl = loopSetRef.current;
    if (!el || !setEl || articles.length <= 1) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTime = performance.now();
    let currentScroll = el.scrollLeft;
    const speedPxPerSecond = 42;

    const tick = (now: number) => {
      const container = sliderRef.current;
      const singleSet = loopSetRef.current;
      if (!container || !singleSet) return;

      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const setWidth = singleSet.scrollWidth + 20;
      if (setWidth > 0) {
        if (Math.abs(container.scrollLeft - currentScroll) > 3) {
          currentScroll = container.scrollLeft % setWidth;
        }
        currentScroll += speedPxPerSecond * dt;
        if (currentScroll >= setWidth) {
          currentScroll -= setWidth;
        }
        container.scrollLeft = currentScroll;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [articles.length]);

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
    const el = sliderRef.current;
    if (!el) return;
    const distance = direction === "left" ? -340 : 340;
    el.scrollTo({
      left: Math.max(0, el.scrollLeft + distance),
      behavior: "smooth",
    });
  };

  if (articles.length === 0) return null;

  const renderCard = (
    article: NewsArticleItem,
    idx: number,
    keyPrefix: string
  ) => {
    const baseIdx = idx % Math.max(1, articles.length);
    const resolvedSrc = article.image
      ? resolveMediaUrl(article.image, "")
      : "";
    const useFallback = !resolvedSrc || failedImages[article.id];
    const displayImage = useFallback
      ? fallbackProductImages[
          baseIdx % Math.max(1, fallbackProductImages.length)
        ] || "/banner.png"
      : resolvedSrc;

    return (
      <article
        key={`${keyPrefix}-${article.id}-${idx}`}
        className="shrink-0 w-[275px] sm:w-[310px] lg:w-[325px] bg-[#1C243B] rounded-2xl border border-slate-700/80 hover:border-[#38BDF8] shadow-md hover:shadow-[0_12px_28px_rgba(37,99,235,0.22)] transition-all duration-300 overflow-hidden flex flex-col justify-between p-3.5"
      >
        <div className="space-y-3.5">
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

          <h3
            onClick={() => setActiveArticle(article)}
            className="text-sm sm:text-[15px] font-extrabold text-white hover:text-[#38BDF8] leading-snug line-clamp-2 min-h-[2.6rem] px-0.5 cursor-pointer transition"
          >
            {article.title}
          </h3>
        </div>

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
  };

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

      {/* Continuous Right-to-Left Loop Track */}
      <div
        ref={sliderRef}
        className="flex gap-5 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div ref={loopSetRef} className="flex gap-5 shrink-0">
          {articles.map((article, idx) => renderCard(article, idx, "set-a"))}
        </div>
        {loopArticles.length > articles.length && (
          <div className="flex gap-5 shrink-0" aria-hidden="true">
            {articles.map((article, idx) => renderCard(article, idx, "set-b"))}
          </div>
        )}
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