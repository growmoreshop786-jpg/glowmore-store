"use client";

import { useEffect, useMemo, useState } from "react";
import { Product } from "@/data/storeData";
import {
  extractMediaUrlsFromValue,
  resolveMediaUrl,
} from "@/data/storeConfig";

interface ProductGalleryModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product) => void;
}

function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

export function extractProductMedia(product: Product | null): string[] {
  if (!product) return [];
  const rawList: string[] = [];

  const maybeGallery = (product as Product & { gallery?: string[] }).gallery;
  if (Array.isArray(maybeGallery)) {
    for (const item of maybeGallery) {
      if (typeof item === "string" && item.trim()) {
        rawList.push(item.trim());
      }
    }
  }

  if (product.imagePath) {
    rawList.push(...extractMediaUrlsFromValue(product.imagePath));
  }

  const resolvedList = rawList
    .map((item) => resolveMediaUrl(item, ""))
    .filter(Boolean);

  return Array.from(new Set(resolvedList));
}

export default function ProductGalleryModal({
  product,
  onClose,
  onAddToCart,
}: ProductGalleryModalProps) {
  const mediaItems = useMemo(() => extractProductMedia(product), [product]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [product?.id]);

  if (!product) return null;

  const activeMedia = mediaItems[activeIndex] || "";
  const activeIsVideo = isVideoUrl(activeMedia);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-2xs flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#0E1018] text-slate-100 rounded-3xl max-w-4xl w-full overflow-hidden border border-slate-800 shadow-2xl grid grid-cols-1 md:grid-cols-12 relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-[#141824] hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center justify-center cursor-pointer transition"
        >
          ✕
        </button>

        {/* Left Side: Thumbnails Strip + Main Photo/Video Viewer */}
        <div className="md:col-span-7 bg-[#090B12] p-4 sm:p-5 flex flex-col-reverse sm:flex-row gap-3 sm:gap-4 items-center border-b md:border-b-0 md:border-r border-slate-800">
          {mediaItems.length > 0 && (
            <div className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto max-h-[340px] sm:max-h-[400px] shrink-0 py-1">
              {mediaItems.map((url, idx) => {
                const vid = isVideoUrl(url);
                const selected = idx === activeIndex;
                return (
                  <button
                    type="button"
                    key={`${url}-${idx}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`relative w-16 h-16 sm:w-18 sm:h-18 rounded-xl overflow-hidden border-2 shrink-0 bg-white cursor-pointer transition ${
                      selected
                        ? "border-[#2563EB] ring-2 ring-[#38BDF8]/30"
                        : "border-slate-700 opacity-75 hover:opacity-100"
                    }`}
                  >
                    {vid ? (
                      <>
                        <video
                          src={url}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white text-xs font-black">
                          ▶
                        </span>
                      </>
                    ) : (
                      <img
                        src={url}
                        alt={`${product.name} view ${idx + 1}`}
                        className="w-full h-full object-contain p-1"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex-1 w-full h-72 sm:h-[380px] rounded-2xl bg-white border border-slate-800 flex items-center justify-center overflow-hidden p-2">
            {activeMedia ? (
              activeIsVideo ? (
                <video
                  key={activeMedia}
                  src={activeMedia}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-contain rounded-xl"
                />
              ) : (
                <img
                  src={activeMedia}
                  alt={product.name}
                  className="w-full h-full object-contain"
                />
              )
            ) : (
              <span className="text-6xl">{product.emoji}</span>
            )}
          </div>
        </div>

        {/* Right Side: Product Info & Add to Cart */}
        <div className="md:col-span-5 p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div className="space-y-2.5 pr-6">
            <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider text-[#38BDF8] bg-blue-950/70 border border-blue-500/30 px-2.5 py-1 rounded-full">
              {product.category}
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              {product.name}
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              {product.subtitle}
            </p>

            <div className="flex items-baseline gap-2.5 pt-2">
              <span className="text-2xl font-black text-white">
                Rs. {product.salePrice.toLocaleString()}
              </span>
              {product.originalPrice > product.salePrice && (
                <span className="text-sm text-slate-500 line-through">
                  Rs. {product.originalPrice.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={() => {
                onAddToCart(product);
                onClose();
              }}
              className="w-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold py-3.5 rounded-xl text-sm cursor-pointer transition shadow-[0_6px_20px_rgba(37,99,235,0.4)]"
            >
              Add to Cart — Rs. {product.salePrice.toLocaleString()}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}