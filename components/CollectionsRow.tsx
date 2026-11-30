"use client";

import { useEffect, useState } from "react";
import { CollectionItem } from "@/data/storeData";
import { resolveMediaUrl } from "@/data/storeConfig";

interface CollectionsRowProps {
  collections: CollectionItem[];
  selectedCollection: string;
  onSelectCollection: (col: string) => void;
}

const DEFAULT_8_CATEGORIES: {
  label: string;
  filterValue: string;
  icon: string;
}[] = [
  { label: "Phone Cases", filterValue: "Phone Cases", icon: "📱" },
  { label: "Earbuds", filterValue: "Earbuds & Headphones", icon: "🎧" },
  { label: "Chargers", filterValue: "Chargers & Cables", icon: "🔌" },
  { label: "Power Banks", filterValue: "Power Banks", icon: "🔋" },
  { label: "Screen Protectors", filterValue: "Screen Protectors", icon: "🛡️" },
  { label: "Holders", filterValue: "Phone Holders", icon: "🚗" },
  { label: "Smart Watches", filterValue: "Smart Watches", icon: "⌚" },
  { label: "Gaming", filterValue: "Gaming Accessories", icon: "🎮" },
];

const REPEAT_COUNT = 6;
const ITEM_STEP_PX = 184; // 164px item width + 20px (gap-5)

export default function CollectionsRow({
  collections,
  selectedCollection,
  onSelectCollection,
}: CollectionsRowProps) {
  const baseCards =
    collections && collections.length > 0
      ? collections.map((c, idx) => ({
          label: c.label,
          filterValue: c.filterValue,
          imagePath: c.imagePath,
          fallbackIcon:
            c.fallbackIcon ||
            DEFAULT_8_CATEGORIES[idx % DEFAULT_8_CATEGORIES.length].icon,
        }))
      : DEFAULT_8_CATEGORIES.map((c) => ({
          label: c.label,
          filterValue: c.filterValue,
          imagePath: "",
          fallbackIcon: c.icon,
        }));

  const count = baseCards.length;
  const centerStart = count * 2;

  const [slideIndex, setSlideIndex] = useState(centerStart);
  const [enableTransition, setEnableTransition] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  const isFiltered =
    selectedCollection !== "" && selectedCollection !== "All";

  const loopCards = Array.from({ length: REPEAT_COUNT }, () => baseCards).flat();

  useEffect(() => {
    setEnableTransition(false);
    setSlideIndex(count * 2);
  }, [count]);

  useEffect(() => {
    if (isPaused || isFiltered || count <= 1) return;

    const timer = setInterval(() => {
      setEnableTransition(true);
      setSlideIndex((prev) => prev + 1);
    }, 2500);

    return () => clearInterval(timer);
  }, [isPaused, isFiltered, count]);

  const recenterIfNeeded = (idx: number) => {
    if (count <= 1) return;
    if (idx <= count || idx >= count * (REPEAT_COUNT - 1)) {
      const normalized = ((idx % count) + count) % count;
      const recentered = count * 2 + normalized;
      requestAnimationFrame(() => {
        setEnableTransition(false);
        setSlideIndex(recentered);
      });
    }
  };

  const handleTransitionEnd = () => {
    recenterIfNeeded(slideIndex);
  };

  const handlePrev = () => {
    if (count <= 1) return;
    setEnableTransition(true);
    setSlideIndex((prev) => {
      const next = prev - 1;
      if (next <= 1) {
        const normalized = ((next % count) + count) % count;
        const safeBase = count * 2 + normalized;
        requestAnimationFrame(() => {
          setEnableTransition(false);
          setSlideIndex(safeBase - 1);
        });
      }
      return next;
    });
  };

  const handleNext = () => {
    if (count <= 1) return;
    setEnableTransition(true);
    setSlideIndex((prev) => {
      const next = prev + 1;
      if (next >= count * (REPEAT_COUNT - 1)) {
        const normalized = ((next % count) + count) % count;
        const safeBase = count * 2 + normalized;
        requestAnimationFrame(() => {
          setEnableTransition(false);
          setSlideIndex(safeBase + 1);
        });
      }
      return next;
    });
  };

  return (
    <section
      id="collections-section"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="space-y-5"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-1.5 h-9 rounded-full bg-gradient-to-b from-[#38BDF8] to-[#2563EB] shadow-[0_0_14px_rgba(56,189,248,0.75)]" />
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
              {isFiltered ? (
                selectedCollection
              ) : (
                <>
                  Shop By{" "}
                  <span className="text-[#38BDF8]">Categories</span>
                </>
              )}
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-300 mt-0.5">
              {isFiltered
                ? "Showing filtered collection items"
                : "Browse top-rated smart accessories & gadgets"}
            </p>
          </div>
        </div>
      </div>

      {/* Smooth Endless Sliding Circle Carousel with Side Middle < > Controls */}
      <div className="relative px-4 sm:px-6">
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous categories"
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

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next categories"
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
          </>
        )}

        <div className="overflow-hidden py-2">
          <div
            onTransitionEnd={handleTransitionEnd}
            style={{
              transform: `translateX(-${slideIndex * ITEM_STEP_PX}px)`,
              transition: enableTransition
                ? "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)"
                : "none",
            }}
            className="flex items-center gap-5 will-change-transform"
          >
            {loopCards.map((col, idx) => {
              const active =
                selectedCollection.toLowerCase() ===
                col.filterValue.toLowerCase();
              const imgSrc = col.imagePath
                ? resolveMediaUrl(col.imagePath, "")
                : "";

              return (
                <button
                  type="button"
                  key={`${col.label}-${idx}`}
                  onClick={() =>
                    onSelectCollection(active ? "All" : col.filterValue)
                  }
                  className="group shrink-0 w-[164px] flex flex-col items-center text-center cursor-pointer"
                >
                  <div
                    className={`w-36 h-36 rounded-full bg-white border-2 flex items-center justify-center overflow-hidden shadow-sm transition-all duration-300 group-hover:scale-105 group-hover:border-[#38BDF8] group-hover:shadow-[0_0_20px_rgba(56,189,248,0.4)] ${
                      active
                        ? "scale-105 border-[#38BDF8] shadow-[0_0_22px_rgba(56,189,248,0.45)]"
                        : "border-slate-600/80"
                    }`}
                  >
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={col.label}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-5xl">{col.fallbackIcon}</span>
                    )}
                  </div>

                  <span
                    className={`mt-3 text-xs sm:text-[13px] font-extrabold tracking-tight line-clamp-1 transition-colors ${
                      active
                        ? "text-[#38BDF8]"
                        : "text-slate-100 group-hover:text-[#38BDF8]"
                    }`}
                  >
                    {col.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}