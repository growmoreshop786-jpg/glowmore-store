"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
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
    image: "",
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
    image: "",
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
    image: "",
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
    image: "",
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
    image: "",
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

function extractFirstImage(rawPath?: string | null): string {
  if (!rawPath || !rawPath.trim()) return "";
  const trimmed = rawPath.trim();

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (
            typeof item === "string" &&
            item.trim() &&
            !/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(item.trim())
          ) {
            return item.trim();
          }
        }
      }
    } catch {
      // fallback
    }
  }

  if (trimmed.includes(",")) {
    for (const part of trimmed.split(",").map((s) => s.trim())) {
      if (part && !/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(part)) {
        return part;
      }
    }
  }

  if (!/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(trimmed)) {
    return trimmed;
  }

  return "";
}

function normalizeArticles(raw: unknown): NewsArticleItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const list: NewsArticleItem[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === "string" ? obj.title.trim() : "";
    if (!title) continue;

    const points = Array.isArray(obj.points)
      ? obj.points.filter(
          (p): p is string => typeof p === "string" && Boolean(p.trim())
        )
      : [];

    list.push({
      id: typeof obj.id === "string" && obj.id.trim() ? obj.id : `news-${i}`,
      title,
      tag:
        typeof obj.tag === "string" && obj.tag.trim()
          ? obj.tag.trim()
          : "Store Update",
      readTime:
        typeof obj.readTime === "string" && obj.readTime.trim()
          ? obj.readTime.trim()
          : "3 min read",
      image: typeof obj.image === "string" ? obj.image.trim() : "",
      summary:
        typeof obj.summary === "string" && obj.summary.trim()
          ? obj.summary.trim()
          : "Latest guide and update from GlowMore.",
      points,
      ctaHref:
        typeof obj.ctaHref === "string" && obj.ctaHref.trim()
          ? obj.ctaHref.trim()
          : "/collections/all",
      ctaLabel:
        typeof obj.ctaLabel === "string" && obj.ctaLabel.trim()
          ? obj.ctaLabel.trim()
          : "Explore Store",
    });
  }

  return list;
}

export default function LatestNewsSlider({ products = [] }: LatestNewsSliderProps) {
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const loopSetRef = useRef<HTMLDivElement | null>(null);
  const [articles, setArticles] = useState<NewsArticleItem[]>(DEFAULT_ARTICLES);
  const [dbProductImages, setDbProductImages] = useState<string[]>([]);
  const [retryCountByKey, setRetryCountByKey] = useState<
    Record<string, number>
  >({});
  const [activeArticle, setActiveArticle] = useState<NewsArticleItem | null>(
    null
  );

  useEffect(() => {
    let isMounted = true;

    const readLocalArticles = () => {
      try {
        const raw = localStorage.getItem(LATEST_NEWS_STORAGE_KEY);
        if (!raw) return;
        const parsed = normalizeArticles(JSON.parse(raw));
        if (parsed.length > 0 && isMounted) {
          setArticles(parsed);
          setRetryCountByKey({});
        }
      } catch {
        // ignore storage errors
      }
    };

    const syncFromSupabase = async () => {
      readLocalArticles();
      if (!supabase) return;

      try {
        const { data: newsRows, error: newsErr } = await supabase
          .from("latest_news")
          .select("*")
          .order("sort_order", { ascending: true });

        if (!newsErr && Array.isArray(newsRows) && newsRows.length > 0) {
          const normalized = normalizeArticles(newsRows);
          if (normalized.length > 0 && isMounted) {
            setArticles(normalized);
            setRetryCountByKey({});
          }
        } else {
          const { data: settingRow } = await supabase
            .from("site_settings")
            .select("value")
            .eq("key", "latest_news")
            .maybeSingle();

          if (settingRow && typeof settingRow.value === "string") {
            try {
              const parsed = normalizeArticles(JSON.parse(settingRow.value));
              if (parsed.length > 0 && isMounted) {
                setArticles(parsed);
                setRetryCountByKey({});
              }
            } catch {
              // ignore parse error
            }
          }
        }

        const { data: prodRows } = await supabase
          .from("products")
          .select("image_path");

        if (Array.isArray(prodRows) && isMounted) {
          const urls: string[] = [];
          for (const row of prodRows as Array<{
            image_path?: string | null;
          }>) {
            const rawImg = extractFirstImage(row.image_path);
            if (rawImg) {
              const resolved = resolveMediaUrl(rawImg, "");
              if (resolved && !urls.includes(resolved)) {
                urls.push(resolved);
              }
            }
          }
          if (urls.length > 0) {
            setDbProductImages(urls);
          }
        }
      } catch {
        // ignore network errors
      }
    };

    void syncFromSupabase();

    window.addEventListener("growmore-news-updated", readLocalArticles);
    window.addEventListener("storage", readLocalArticles);

    let channel:
      | ReturnType<NonNullable<typeof supabase>["channel"]>
      | null = null;

    if (supabase) {
      channel = supabase
        .channel("latest-news-mobile-supabase")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "latest_news" },
          () => {
            void syncFromSupabase();
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "products" },
          () => {
            void syncFromSupabase();
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "site_settings" },
          () => {
            void syncFromSupabase();
          }
        )
        .subscribe();
    }

    return () => {
      isMounted = false;
      window.removeEventListener("growmore-news-updated", readLocalArticles);
      window.removeEventListener("storage", readLocalArticles);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, []);

  const productImagePool = useMemo(() => {
    const urls: string[] = [];

    for (const p of products) {
      const rawImg = extractFirstImage(p.imagePath);
      if (rawImg) {
        const resolved = resolveMediaUrl(rawImg, "");
        if (resolved && !urls.includes(resolved)) {
          urls.push(resolved);
        }
      }
    }

    for (const dbUrl of dbProductImages) {
      if (dbUrl && !urls.includes(dbUrl)) {
        urls.push(dbUrl);
      }
    }

    if (urls.length === 0) {
      urls.push("/banner.png");
    }

    return urls;
  }, [products, dbProductImages]);

  const activeArticles = articles.length > 0 ? articles : DEFAULT_ARTICLES;

  // Continuous right-to-left loop scroll (never pauses on cursor hover or click)
  useEffect(() => {
    const el = sliderRef.current;
    const setEl = loopSetRef.current;
    if (!el || !setEl || activeArticles.length <= 1) {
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
      if (setWidth > 0 && container.scrollWidth > container.clientWidth) {
        if (Math.abs(container.scrollLeft - currentScroll) > 4) {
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
  }, [activeArticles.length]);

  const scrollByAmount = (direction: "left" | "right") => {
    const el = sliderRef.current;
    if (!el) return;
    const distance = direction === "left" ? -320 : 320;
    el.scrollTo({
      left: Math.max(0, el.scrollLeft + distance),
      behavior: "smooth",
    });
  };

  const renderCard = (
    article: NewsArticleItem,
    idx: number,
    keyPrefix: string
  ) => {
    const uniqueKey = `${keyPrefix}-${article.id}-${idx}`;
    const baseIdx = idx % Math.max(1, activeArticles.length);
    const retries = retryCountByKey[uniqueKey] || 0;

    const primaryProductImg =
      productImagePool[baseIdx % productImagePool.length] || "";
    const customArticleImg =
      article.image && !article.image.startsWith("/news/")
        ? resolveMediaUrl(extractFirstImage(article.image), "")
        : "";

    const candidates: string[] = [];
    if (primaryProductImg) candidates.push(primaryProductImg);
    if (customArticleImg && !candidates.includes(customArticleImg)) {
      candidates.push(customArticleImg);
    }
    for (const pUrl of productImagePool) {
      if (!candidates.includes(pUrl)) candidates.push(pUrl);
    }
    if (!candidates.includes("/banner.png")) {
      candidates.push("/banner.png");
    }

    const displayImage =
      candidates[Math.min(retries, candidates.length - 1)] || "/banner.png";
    const isProductShot = displayImage !== "/banner.png";

    return (
      <article
        key={uniqueKey}
        className="shrink-0 w-[265px] sm:w-[310px] lg:w-[325px] bg-[#1C243B] rounded-2xl border border-slate-700/80 hover:border-[#38BDF8] shadow-md hover:shadow-[0_12px_28px_rgba(37,99,235,0.22)] transition-all duration-300 overflow-hidden flex flex-col justify-between p-3.5"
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
              loading="eager"
              onError={() =>
                setRetryCountByKey((prev) => ({
                  ...prev,
                  [uniqueKey]: (prev[uniqueKey] || 0) + 1,
                }))
              }
              className={`w-full h-full transition-transform duration-500 group-hover:scale-105 ${
                isProductShot
                  ? "object-contain p-3 bg-white"
                  : "object-cover"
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
    <section
      id="latest-news-section"
      aria-label="Latest News"
      className="w-full pt-2 pb-4 space-y-6"
    >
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
          {activeArticles.map((article, idx) =>
            renderCard(article, idx, "set-a")
          )}
        </div>
        {activeArticles.length > 1 && (
          <div className="flex gap-5 shrink-0" aria-hidden="true">
            {activeArticles.map((article, idx) =>
              renderCard(article, idx, "set-b")
            )}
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