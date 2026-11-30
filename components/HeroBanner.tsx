"use client";

import { useEffect, useMemo, useState } from "react";
import {
  extractMediaUrlsFromValue,
  resolveMediaUrl,
} from "@/data/storeConfig";

interface HeroBannerProps {
  bannerImage: string;
  bannerTitle: string;
  bannerSubtitle: string;
  isSupabaseConfigured?: boolean;
}

const SLIDES = [
  {
    tag: "UPGRADE YOUR TECH",
    title: "Premium Mobile Accessories",
    highlight: "Mobile",
    subtitle: "Stylish. Durable. Always with You.",
  },
  {
    tag: "FAST POWER & AUDIO",
    title: "Crystal Sound & Rapid Charge",
    highlight: "Rapid",
    subtitle: "Engineered for Everyday Performance.",
  },
  {
    tag: "EXCLUSIVE BUNDLES",
    title: "Smart Tech For Daily Life",
    highlight: "Smart",
    subtitle: "Official Warranty • Fast Delivery.",
  },
];

function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

export default function HeroBanner({
  bannerImage,
  bannerTitle,
  bannerSubtitle,
}: HeroBannerProps) {
  const [slideIdx, setSlideIdx] = useState(0);

  const customBannerList = useMemo(() => {
    const rawItems = extractMediaUrlsFromValue(bannerImage);
    const resolved = rawItems
      .map((item) => resolveMediaUrl(item, ""))
      .filter((u) => Boolean(u) && u !== "/banner.png");
    return Array.from(new Set(resolved));
  }, [bannerImage]);

  const hasCustomBanners = customBannerList.length > 0;
  const totalSlides = hasCustomBanners
    ? customBannerList.length
    : SLIDES.length;
  const canSlide = totalSlides > 1;

  useEffect(() => {
    setSlideIdx(0);
  }, [bannerImage]);

  useEffect(() => {
    if (!canSlide) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % totalSlides);
    }, 5000);
    return () => clearInterval(timer);
  }, [canSlide, totalSlides, slideIdx]);

  const safeIdx = totalSlides > 0 ? slideIdx % totalSlides : 0;

  const prevSlide = () => {
    if (!canSlide) return;
    setSlideIdx((prev) => (prev === 0 ? totalSlides - 1 : prev - 1));
  };
  const nextSlide = () => {
    if (!canSlide) return;
    setSlideIdx((prev) => (prev + 1) % totalSlides);
  };

  return (
    <section
      id="hero-section"
      style={{
        background:
          "linear-gradient(125deg, #050508 0%, #0A1633 48%, #1D4ED8 88%, #070C1A 100%)",
      }}
      className="relative w-full min-h-[380px] sm:min-h-[480px] lg:min-h-[560px] rounded-3xl overflow-hidden text-white flex items-center border border-[#38BDF8]/30 ring-1 ring-inset ring-white/10 shadow-[0_18px_45px_rgba(0,0,0,0.8),0_0_28px_rgba(37,99,235,0.2)]"
    >
      {/* Electric Blue Glow Accents */}
      <div
        style={{
          background:
            "radial-gradient(circle, rgba(37,99,235,0.42) 0%, rgba(37,99,235,0) 70%)",
        }}
        className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full"
      />

      {/* Custom R2 Images / Videos with Smooth Crossfade */}
      {hasCustomBanners &&
        customBannerList.map((url, idx) => {
          const isActive = safeIdx === idx;
          const mediaClass = `absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out ${
            isActive ? "opacity-100 z-[1]" : "opacity-0 z-0 pointer-events-none"
          }`;

          return isVideoUrl(url) ? (
            <video
              key={url}
              src={url}
              autoPlay
              loop
              muted
              playsInline
              className={mediaClass}
            />
          ) : (
            <img
              key={url}
              src={url}
              alt={bannerTitle || `GrowMore Banner ${idx + 1}`}
              className={mediaClass}
            />
          );
        })}

      {/* Default Slides when no custom banner is uploaded */}
      {!hasCustomBanners &&
        SLIDES.map((currentSlide, idx) => {
          const isActive = safeIdx === idx;
          const displayTitle =
            idx === 0 && bannerTitle ? bannerTitle : currentSlide.title;
          const displaySubtitle =
            idx === 0 && bannerSubtitle
              ? bannerSubtitle
              : currentSlide.subtitle;

          return (
            <div
              key={idx}
              className={`absolute inset-0 flex items-center transition-opacity duration-1000 ease-in-out ${
                isActive
                  ? "opacity-100 z-10"
                  : "opacity-0 z-0 pointer-events-none"
              }`}
            >
              <div className="w-full px-7 sm:px-16 py-12 flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="max-w-2xl space-y-4">
                  <span className="inline-block bg-[#2563EB] text-white text-[10px] sm:text-xs font-extrabold uppercase tracking-wider px-4 py-1.5 rounded-full border border-[#38BDF8]/40 shadow-[0_0_16px_rgba(37,99,235,0.45)]">
                    {currentSlide.tag}
                  </span>

                  <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black leading-[1.05] tracking-tight text-white">
                    {displayTitle}
                  </h1>

                  <p className="text-sm sm:text-base lg:text-xl text-sky-100/90 font-medium">
                    {displaySubtitle}
                  </p>

                  <div className="pt-2">
                    <a
                      href="#products-section"
                      className="inline-flex items-center gap-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold px-7 py-3.5 rounded-full shadow-[0_8px_24px_rgba(37,99,235,0.5)] border border-[#38BDF8]/30 transition"
                    >
                      <span>Shop Now</span>
                      <span>→</span>
                    </a>
                  </div>
                </div>

                {/* Right Tech Showcase Visual */}
                <div className="hidden md:flex items-center justify-center gap-4 select-none">
                  <div className="bg-[#090C15]/80 backdrop-blur-md border border-blue-400/20 rounded-2xl p-5 text-center w-32 shadow-lg">
                    <div className="text-4xl mb-1.5">🎧</div>
                    <div className="text-xs font-bold text-slate-100">
                      AirPods Pro
                    </div>
                  </div>
                  <div className="bg-[#090C15]/80 backdrop-blur-md border border-blue-400/20 rounded-2xl p-5 text-center w-32 shadow-lg">
                    <div className="text-4xl mb-1.5">📱</div>
                    <div className="text-xs font-bold text-slate-100">
                      MagSafe Cases
                    </div>
                  </div>
                  <div className="bg-[#090C15]/80 backdrop-blur-md border border-blue-400/20 rounded-2xl p-5 text-center w-32 shadow-lg">
                    <div className="text-4xl mb-1.5">⌚</div>
                    <div className="text-xs font-bold text-slate-100">
                      Smart Watch
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

      {/* Bottom Center Carousel Dots */}
      {canSlide && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          {Array.from({ length: totalSlides }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setSlideIdx(idx)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                safeIdx === idx
                  ? "w-6 bg-[#38BDF8]"
                  : "w-2 bg-white/35 hover:bg-white/65"
              }`}
            />
          ))}
        </div>
      )}

      {/* Bottom Right Prev / Next Arrows */}
      {canSlide && (
        <div className="absolute bottom-4 right-5 z-20 flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous Banner"
            onClick={prevSlide}
            className="w-9 h-9 rounded-full bg-[#090C15]/85 hover:bg-[#2563EB] border border-slate-700 text-white text-sm font-bold flex items-center justify-center cursor-pointer transition"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next Banner"
            onClick={nextSlide}
            className="w-9 h-9 rounded-full bg-[#090C15]/85 hover:bg-[#2563EB] border border-slate-700 text-white text-sm font-bold flex items-center justify-center cursor-pointer transition"
          >
            ›
          </button>
        </div>
      )}
    </section>
  );
}