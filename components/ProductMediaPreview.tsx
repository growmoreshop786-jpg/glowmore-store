"use client";

import { useEffect, useState } from "react";
import { resolveMediaUrl } from "@/data/storeConfig";

interface ProductMediaPreviewProps {
  imagePath?: string | null;
  alt: string;
  fallbackEmoji: string;
  isHovered: boolean;
  mediaClassName?: string;
}

function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

export function parseProductMediaUrls(raw?: string | null): string[] {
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

export default function ProductMediaPreview({
  imagePath,
  alt,
  fallbackEmoji,
  isHovered,
  mediaClassName = "w-full h-full object-contain group-hover:scale-105 transition-all duration-300",
}: ProductMediaPreviewProps) {
  const mediaList = parseProductMediaUrls(imagePath);
  const hasMultiple = mediaList.length > 1;
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    if (!isHovered || !hasMultiple) {
      setSlideIdx(0);
      return;
    }

    setSlideIdx(1);

    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % mediaList.length);
    }, 1100);

    return () => clearInterval(timer);
  }, [isHovered, hasMultiple, mediaList.length]);

  const activeIndex = isHovered && hasMultiple ? slideIdx % mediaList.length : 0;
  const activeSrc = mediaList[activeIndex] || "";

  if (!activeSrc) {
    return <span className="text-6xl">{fallbackEmoji}</span>;
  }

  return (
    <>
      {isVideoUrl(activeSrc) ? (
        <video
          key={activeSrc}
          src={activeSrc}
          autoPlay
          loop
          muted
          playsInline
          className={mediaClassName}
        />
      ) : (
        <img
          key={activeSrc}
          src={activeSrc}
          alt={alt}
          className={mediaClassName}
        />
      )}

      {isHovered && hasMultiple && (
        <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 pointer-events-none">
          {mediaList.map((_, dotIdx) => (
            <span
              key={dotIdx}
              style={
                dotIdx === activeIndex
                  ? { backgroundColor: "#2E1065" }
                  : undefined
              }
              className={`h-1.5 rounded-full transition-all duration-200 ${
                dotIdx === activeIndex ? "w-4" : "w-1.5 bg-gray-300"
              }`}
            />
          ))}
        </div>
      )}
    </>
  );
}