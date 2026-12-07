"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Product } from "@/data/storeData";
import {
  fetchStoreDataFromSupabase,
  getCachedStoreData,
  normalizeFanZScreens,
  resolveMediaUrl,
  FanZScreenSlot,
  FANZ_VIDEOS_STORAGE_KEY,
} from "@/data/storeConfig";

interface ProductGridProps {
  products: Product[];
  selectedCollection: string;
  onSelectCollection: (col: string) => void;
  onResetFilters: () => void;
  wishlistIds: number[];
  onToggleWishlist: (id: number) => void;
  onAddToCart: (product: Product) => void;
  fanzScreens?: FanZScreenSlot[];
}

function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

function hasBestSellerBadge(product: Product): boolean {
  const badgeText = (product.badge ?? "").trim().toLowerCase();
  if (!badgeText) return false;
  return (
    badgeText.includes("best seller") ||
    badgeText.includes("bestseller") ||
    badgeText.includes("best-seller")
  );
}

function parseProductMediaList(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((u): u is string => typeof u === "string" && !!u.trim())
          .map((u) => resolveMediaUrl(u.trim(), ""));
      }
    } catch {
      return [resolveMediaUrl(trimmed, "")];
    }
  }

  if (trimmed.includes(",")) {
    return trimmed
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean)
      .map((u) => resolveMediaUrl(u, ""));
  }

  return [resolveMediaUrl(trimmed, "")];
}

function readFanZScreensFromStorage(): FanZScreenSlot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FANZ_VIDEOS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeFanZScreens(raw);
  } catch {
    return [];
  }
}

function formatCardHeadline(product: Product): string {
  const name = (product.name ?? "").trim();
  const sub = (product.subtitle ?? "").trim();
  if (!sub || sub.toLowerCase() === "official grow more product") {
    return name;
  }
  if (name.toLowerCase().includes(sub.toLowerCase())) {
    return name;
  }
  return `${name} – ${sub}`;
}

export default function ProductGrid({
  products,
  selectedCollection,
  onSelectCollection,
  onResetFilters,
  wishlistIds,
  onToggleWishlist,
  onAddToCart,
  fanzScreens,
}: ProductGridProps) {
  const [hoveredProductId, setHoveredProductId] = useState<number | null>(null);
  const [hoverSlideIdx, setHoverSlideIdx] = useState<number>(0);
  const [isFading, setIsFading] = useState<boolean>(false);
  const [brokenVideoIndices, setBrokenVideoIndices] = useState<
    Record<number, boolean>
  >({});

  // Keep initial state identical between SSR and initial client hydration
  const [savedFanZSlots, setSavedFanZSlots] = useState<FanZScreenSlot[]>(() =>
    Array.isArray(fanzScreens) && fanzScreens.length > 0
      ? normalizeFanZScreens(fanzScreens)
      : []
  );

  const syncFanZFromSupabase = useCallback(async () => {
    try {
      const storeData = await fetchStoreDataFromSupabase();
      if (
        Array.isArray(storeData.fanzScreens) &&
        storeData.fanzScreens.length > 0
      ) {
        const normalized = normalizeFanZScreens(storeData.fanzScreens);
        setBrokenVideoIndices({});
        setSavedFanZSlots(normalized);
        return;
      }

      if (supabase) {
        const { data: settingsRow } = await supabase
          .from("store_settings")
          .select("fanz_screens")
          .eq("id", "main")
          .maybeSingle();

        const rawSlots = (settingsRow as { fanz_screens?: unknown } | null)
          ?.fanz_screens;
        if (rawSlots) {
          const normalized = normalizeFanZScreens(rawSlots);
          if (normalized.length > 0) {
            setBrokenVideoIndices({});
            setSavedFanZSlots(normalized);
            try {
              localStorage.setItem(
                FANZ_VIDEOS_STORAGE_KEY,
                JSON.stringify(normalized)
              );
            } catch {
              // ignore storage errors
            }
          }
        }
      }
    } catch {
      // keep existing state/storage fallback
    }
  }, []);

  useEffect(() => {
    if (Array.isArray(fanzScreens) && fanzScreens.length > 0) {
      setBrokenVideoIndices({});
      setSavedFanZSlots(normalizeFanZScreens(fanzScreens));
    }
  }, [fanzScreens]);

  useEffect(() => {
    const localSlots = readFanZScreensFromStorage();
    if (localSlots.length > 0) {
      setSavedFanZSlots(localSlots);
    } else {
      const cached = getCachedStoreData();
      if (Array.isArray(cached?.fanzScreens) && cached.fanzScreens.length > 0) {
        setSavedFanZSlots(normalizeFanZScreens(cached.fanzScreens));
      }
    }

    void syncFanZFromSupabase();

    const handleLocalUpdate = () => {
      setBrokenVideoIndices({});
      const latest = readFanZScreensFromStorage();
      if (latest.length > 0) {
        setSavedFanZSlots(latest);
      }
      void syncFanZFromSupabase();
    };

    window.addEventListener("growmore-fanz-updated", handleLocalUpdate);
    window.addEventListener("storage", handleLocalUpdate);

    if (!supabase) {
      return () => {
        window.removeEventListener("growmore-fanz-updated", handleLocalUpdate);
        window.removeEventListener("storage", handleLocalUpdate);
      };
    }

    const client = supabase;
    const channel = client
      .channel("glowmore-fanz-grid-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "store_settings" },
        () => {
          void syncFanZFromSupabase();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener("growmore-fanz-updated", handleLocalUpdate);
      window.removeEventListener("storage", handleLocalUpdate);
      client.removeChannel(channel);
    };
  }, [syncFanZFromSupabase]);

  const sliderRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const isFiltered =
    selectedCollection !== "" && selectedCollection !== "All";

  const displayedProducts = useMemo(() => {
    const safeProducts = Array.isArray(products) ? products : [];
    if (isFiltered) {
      return safeProducts;
    }
    return safeProducts.filter((p) => hasBestSellerBadge(p));
  }, [products, isFiltered]);

  const fanShowcaseItems = useMemo(() => {
    const safe = Array.isArray(products) ? products : [];
    const bestSellers = safe.filter((p) => hasBestSellerBadge(p));
    const pool = bestSellers.length > 0 ? bestSellers : safe;

    const fallbackCaptions = [
      {
        caption: "Everyday Gym & Power Backup",
        gradient:
          "linear-gradient(160deg, #111827 0%, #1E3A8A 65%, #2563EB 100%)",
      },
      {
        caption: "Crisp Sound on the Move",
        gradient:
          "linear-gradient(160deg, #1E293B 0%, #0F172A 60%, #1D4ED8 100%)",
      },
      {
        caption: "Fast Charge Anywhere You Go",
        gradient:
          "linear-gradient(160deg, #091124 0%, #163685 60%, #0284C7 100%)",
      },
      {
        caption: "Smart Style for Every Day",
        gradient:
          "linear-gradient(160deg, #172038 0%, #1E336B 60%, #2563EB 100%)",
      },
    ];

    return fallbackCaptions.map((item, idx) => {
      const slotCfg = savedFanZSlots[idx];
      const explicitProd =
        slotCfg?.productId != null
          ? safe.find((p) => p.id === slotCfg.productId)
          : undefined;
      const prod =
        explicitProd || (pool.length > 0 ? pool[idx % pool.length] : null);

      const media = parseProductMediaList(prod?.imagePath);
      const nonVideoMedia = media.filter((u) => !isVideoUrl(u));
      const primaryMedia = nonVideoMedia[0] || media[0] || "";
      const secondaryMedia = nonVideoMedia[1] || primaryMedia;

      const resolvedVideoUrl = slotCfg?.videoUrl
        ? resolveMediaUrl(slotCfg.videoUrl, "")
        : "";

      return {
        id: prod?.id ?? idx + 1,
        product: prod,
        name: prod?.name ?? `GrowMore Gear #0${idx + 1}`,
        salePrice: prod?.salePrice ?? 2499,
        originalPrice: prod?.originalPrice ?? 0,
        emoji: prod?.emoji ?? "🎧",
        videoUrl: resolvedVideoUrl,
        tallImage: secondaryMedia,
        thumbImage: primaryMedia,
        caption: slotCfg?.caption || item.caption,
        gradient: item.gradient,
      };
    });
  }, [products, savedFanZSlots]);

  const updateScrollButtons = () => {
    const el = sliderRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollButtons();
    const handleResize = () => updateScrollButtons();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [displayedProducts]);

  const handleSlide = (direction: "left" | "right") => {
    const el = sliderRef.current;
    if (!el) return;
    const step = Math.max(el.clientWidth * 0.85, 290);
    el.scrollBy({
      left: direction === "left" ? -step : step,
      behavior: "smooth",
    });
  };

  useEffect(() => {
    if (hoveredProductId === null) {
      setIsFading(false);
      setHoverSlideIdx(0);
      return;
    }

    const hoveredProduct = displayedProducts.find(
      (item) => item.id === hoveredProductId
    );
    const mediaItems = parseProductMediaList(hoveredProduct?.imagePath);

    if (!hoveredProduct || mediaItems.length <= 1) {
      setIsFading(false);
      setHoverSlideIdx(0);
      return;
    }

    let fadeTimeout: ReturnType<typeof setTimeout> | undefined;

    const switchWithSlowCrossfade = (nextIndex: number) => {
      setIsFading(true);
      fadeTimeout = setTimeout(() => {
        setHoverSlideIdx(nextIndex);
        setIsFading(false);
      }, 360);
    };

    const initialTimer = setTimeout(() => {
      switchWithSlowCrossfade(1 % mediaItems.length);
    }, 550);

    const timer = setInterval(() => {
      setHoverSlideIdx((prev) => {
        const nextIdx = (prev + 1) % mediaItems.length;
        switchWithSlowCrossfade(nextIdx);
        return prev;
      });
    }, 2400);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
      if (fadeTimeout) clearTimeout(fadeTimeout);
    };
  }, [hoveredProductId, displayedProducts]);

  return (
    <section id="products-section" className="space-y-8">
      {/* Best Sellers / All Products Header with View All */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="w-1.5 h-8 rounded-full mt-0.5 bg-[#2563EB] shadow-[0_0_12px_rgba(37,99,235,0.85)]" />
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-white leading-tight tracking-tight">
              {isFiltered ? (
                selectedCollection
              ) : (
                <>
                  Best <span className="text-[#38BDF8]">Sellers</span>
                </>
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {isFiltered
                ? "Filtered products"
                : "Top picks marked as Best Seller"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectCollection("All")}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1E263D] border border-slate-600/80 hover:border-[#38BDF8] hover:bg-[#2563EB] hover:text-white text-slate-100 text-xs font-bold cursor-pointer transition"
        >
          <span>View All Products</span>
          <span>→</span>
        </button>
      </div>

      {/* Horizontal Products Slider with Side Middle Circular < > Controls */}
      {displayedProducts.length === 0 ? (
        <div className="bg-[#1C243B] rounded-2xl border border-slate-700/80 p-10 text-center space-y-3">
          <p className="text-sm text-slate-200">
            {isFiltered
              ? "No products found for this collection or search filter."
              : "No products are currently marked as Best Seller."}
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold px-5 py-2.5 rounded-xl cursor-pointer transition"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="relative px-4 sm:px-6">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => handleSlide("left")}
              aria-label="Previous products"
              className="flex items-center justify-center w-11 h-11 rounded-full bg-white text-neutral-900 hover:bg-[#2563EB] hover:text-white hover:border-[#38BDF8] hover:shadow-[0_0_20px_rgba(37,99,235,0.65)] shadow-[0_8px_24px_rgba(0,0,0,0.35)] border border-slate-200 cursor-pointer transition-all duration-200 absolute -left-2 sm:-left-4 top-1/2 -translate-y-1/2 z-20"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}

          {canScrollRight && (
            <button
              type="button"
              onClick={() => handleSlide("right")}
              aria-label="Next products"
              className="flex items-center justify-center w-11 h-11 rounded-full bg-white text-neutral-900 hover:bg-[#2563EB] hover:text-white hover:border-[#38BDF8] hover:shadow-[0_0_20px_rgba(37,99,235,0.65)] shadow-[0_8px_24px_rgba(0,0,0,0.35)] border border-slate-200 cursor-pointer transition-all duration-200 absolute -right-2 sm:-right-4 top-1/2 -translate-y-1/2 z-20"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          )}

          <div
            ref={sliderRef}
            onScroll={updateScrollButtons}
            className="flex gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {displayedProducts.map((p) => {
              const topBadge =
                p.badge ||
                (p.originalPrice > p.salePrice
                  ? `-${Math.round(
                      ((p.originalPrice - p.salePrice) / p.originalPrice) * 100
                    )}%`
                  : "");
              const liked = wishlistIds.includes(p.id);
              const mediaList = parseProductMediaList(p.imagePath);
              const hasMultipleMedia = mediaList.length > 1;
              const isHoveringThis =
                hoveredProductId === p.id && hasMultipleMedia;
              const activeIndex = isHoveringThis
                ? hoverSlideIdx % mediaList.length
                : 0;
              const mediaSrc = mediaList[activeIndex] || "";
              const headline = formatCardHeadline(p);

              return (
                <div
                  key={p.id}
                  onMouseEnter={() => setHoveredProductId(p.id)}
                  onMouseLeave={() => {
                    setHoveredProductId(null);
                    setHoverSlideIdx(0);
                    setIsFading(false);
                  }}
                  className="snap-start shrink-0 w-[82%] sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)] group bg-[#1C243B] rounded-2xl border border-slate-700/80 p-4 sm:p-5 flex flex-col justify-between hover:border-[#38BDF8] hover:shadow-[0_12px_32px_rgba(37,99,235,0.22)] transition-all duration-500"
                >
                  <div className="relative">
                    {topBadge && (
                      <span className="absolute top-3 left-3 bg-[#2563EB] text-white text-[11px] font-extrabold px-3 py-1 rounded-full z-10 shadow-xs pointer-events-none">
                        {topBadge}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleWishlist(p.id)}
                      aria-label="Save item"
                      className={`absolute top-3 right-3 w-10 h-10 rounded-full border text-base font-bold flex items-center justify-center shadow-md cursor-pointer z-10 transition-all duration-200 ${
                        liked
                          ? "bg-[#2563EB] border-[#38BDF8] text-white shadow-[0_0_14px_rgba(37,99,235,0.65)] scale-105"
                          : "bg-[#151B2E]/95 border-slate-600 text-slate-200 hover:border-[#38BDF8] hover:text-white"
                      }`}
                    >
                      {liked ? "♥" : "♡"}
                    </button>

                    <Link href={`/products/${p.id}`} className="block">
                      <div className="relative h-64 sm:h-72 rounded-xl bg-white flex items-center justify-center overflow-hidden mb-4 p-3">
                        {mediaSrc ? (
                          isVideoUrl(mediaSrc) ? (
                            <video
                              src={mediaSrc}
                              autoPlay
                              loop
                              muted
                              playsInline
                              style={{
                                transition:
                                  "opacity 750ms cubic-bezier(0.25, 0.8, 0.25, 1), transform 850ms cubic-bezier(0.25, 0.8, 0.25, 1)",
                              }}
                              className={`w-full h-full object-cover rounded-lg ${
                                isHoveringThis && isFading
                                  ? "opacity-25 scale-[0.985]"
                                  : "opacity-100 scale-100"
                              }`}
                            />
                          ) : (
                            <img
                              src={mediaSrc}
                              alt={p.name}
                              style={{
                                transition:
                                  "opacity 750ms cubic-bezier(0.25, 0.8, 0.25, 1), transform 900ms cubic-bezier(0.25, 0.8, 0.25, 1)",
                              }}
                              className={`w-full h-full object-contain group-hover:scale-105 ${
                                isHoveringThis && isFading
                                  ? "opacity-25 scale-[0.985]"
                                  : "opacity-100 scale-100"
                              }`}
                            />
                          )
                        ) : (
                          <span className="text-6xl">{p.emoji}</span>
                        )}

                        {isHoveringThis && (
                          <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 pointer-events-none">
                            {mediaList.map((_, dotIdx) => (
                              <span
                                key={dotIdx}
                                className={`h-1.5 rounded-full transition-all duration-500 ${
                                  dotIdx === activeIndex
                                    ? "w-4 bg-[#2563EB]"
                                    : "w-1.5 bg-slate-300"
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <h3 className="font-bold text-sm sm:text-[15px] text-white group-hover:text-[#38BDF8] transition line-clamp-2 leading-snug min-h-[2.65rem]">
                        {headline}
                      </h3>

                      <div className="border-t border-slate-700/80 mt-3 pt-2.5 flex items-center justify-between gap-2">
                        <span className="text-amber-400 text-xs tracking-tight">
                          ★★★★★
                        </span>
                        <span className="text-[11px] text-slate-300 font-medium">
                          4.8 ({p.reviews || 120})
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-baseline gap-2.5">
                        <span className="text-lg font-black text-white">
                          Rs. {p.salePrice.toLocaleString()}
                        </span>
                        {p.originalPrice > p.salePrice && (
                          <span className="text-xs text-slate-400 line-through">
                            Rs. {p.originalPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={() => onAddToCart(p)}
                    className="mt-4 w-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold py-3.5 rounded-full cursor-pointer transition flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(37,99,235,0.38)]"
                  >
                    <span>🛒</span>
                    <span>Add to Cart</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Introducing #GrowMoreFanZ Strip */}
      <div id="deals-section" className="max-w-6xl mx-auto pt-1 space-y-3.5">
        <h2 className="text-center text-lg sm:text-xl font-black text-white tracking-tight">
          Introducing <span className="text-[#38BDF8]">#GrowMoreFanZ</span>
        </h2>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {fanShowcaseItems.map((item, idx) => {
            const hasAdminVideo =
              Boolean(item.videoUrl) && !brokenVideoIndices[idx];

            return (
              <div
                key={`${item.id}-${item.caption}`}
                className="group bg-[#1C243B] rounded-xl border border-slate-700/80 hover:border-[#38BDF8] overflow-hidden flex flex-col transition-all duration-300 hover:shadow-[0_8px_20px_rgba(37,99,235,0.18)]"
              >
                <Link
                  href={`/products/${item.id}`}
                  style={{
                    background: hasAdminVideo ? "#090d16" : item.gradient,
                  }}
                  className="relative h-96 sm:h-[30rem] w-full flex items-center justify-center overflow-hidden"
                >
                  {hasAdminVideo ? (
                    <video
                      key={item.videoUrl}
                      src={item.videoUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      preload="auto"
                      onError={() =>
                        setBrokenVideoIndices((prev) => ({
                          ...prev,
                          [idx]: true,
                        }))
                      }
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : item.tallImage ? (
                    isVideoUrl(item.tallImage) ? (
                      <video
                        src={item.tallImage}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <img
                        src={item.tallImage}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    )
                  ) : (
                    <span className="text-6xl group-hover:scale-110 transition-transform duration-300">
                      {item.emoji}
                    </span>
                  )}

                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-2.5 py-2">
                    <p className="text-[11px] font-semibold text-white/95 line-clamp-1">
                      {item.caption}
                    </p>
                  </div>
                </Link>

                <Link
                  href={`/products/${item.id}`}
                  className="px-2.5 py-2 flex items-center gap-2 bg-[#171F33] hover:bg-[#1E2942] transition"
                >
                  <div className="w-8 h-8 rounded-full bg-white border border-slate-300 flex items-center justify-center overflow-hidden shrink-0 p-0.5">
                    {item.thumbImage && !isVideoUrl(item.thumbImage) ? (
                      <img
                        src={item.thumbImage}
                        alt={item.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-xs">{item.emoji}</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs font-bold text-white group-hover:text-[#38BDF8] transition truncate">
                      {item.name}
                    </h3>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[11px] font-black text-white">
                        Rs. {item.salePrice.toLocaleString()}
                      </span>
                      {item.originalPrice > item.salePrice && (
                        <span className="text-[10px] text-slate-400 line-through">
                          Rs. {item.originalPrice.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5 Trust Strip */}
      <div
        id="trust-section"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 bg-[#1C243B] rounded-2xl border border-slate-700/80 p-5 text-center"
      >
        <div className="space-y-1">
          <div className="text-lg text-[#38BDF8]">🛡️</div>
          <div className="text-xs font-bold text-white">Secure Payments</div>
          <div className="text-[11px] text-slate-300">
            100% Secure &amp; Encrypted
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-lg text-[#38BDF8]">🚚</div>
          <div className="text-xs font-bold text-white">Free Shipping</div>
          <div className="text-[11px] text-slate-300">
            On Orders Above Rs. 2,500
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-lg text-[#38BDF8]">🎧</div>
          <div className="text-xs font-bold text-white">24/7 Support</div>
          <div className="text-[11px] text-slate-300">
            We&apos;re Always Here
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-lg text-[#38BDF8]">🔄</div>
          <div className="text-xs font-bold text-white">Easy Returns</div>
          <div className="text-[11px] text-slate-300">Within 7 Days</div>
        </div>
        <div className="space-y-1 col-span-2 sm:col-span-1">
          <div className="text-lg text-[#38BDF8]">🎁</div>
          <div className="text-xs font-bold text-white">Gift Wrap</div>
          <div className="text-[11px] text-slate-300">Make It Special</div>
        </div>
      </div>
    </section>
  );
}