"use client";

import Link from "next/link";
import { Product } from "@/data/storeData";
import { resolveMediaUrl } from "@/data/storeConfig";

interface WishlistDrawerProps {
  open: boolean;
  onClose: () => void;
  items: Product[];
  onRemove: (productId: number) => void;
  onAddToCart?: (product: Product) => void;
  onOpenCart: () => void;
  totalCartItems?: number;
  notice?: string | null;
  onDismissNotice?: () => void;
}

function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

function getFirstMedia(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const first = parsed.find(
          (u): u is string => typeof u === "string" && u.trim().length > 0
        );
        return first ? resolveMediaUrl(first.trim(), "") : "";
      }
    } catch {
      return resolveMediaUrl(trimmed, "");
    }
  }
  return resolveMediaUrl(trimmed.split(",")[0]?.trim() || "", "");
}

function getDiscountPercent(item: Product): number {
  const orig = item.originalPrice ?? 0;
  const sale = item.salePrice ?? 0;
  if (orig > sale && orig > 0) {
    return Math.round(((orig - sale) / orig) * 100);
  }
  return 0;
}

export default function WishlistDrawer({
  open,
  onClose,
  items,
  onRemove,
  onAddToCart,
  onOpenCart,
  totalCartItems = 0,
  notice = null,
  onDismissNotice,
}: WishlistDrawerProps) {
  const totalSavedValue = items.reduce(
    (sum, item) => sum + (item.salePrice ?? 0),
    0
  );

  const handleMoveAllToCart = () => {
    if (!onAddToCart || items.length === 0) return;
    items.forEach((item) => onAddToCart(item));
    onClose();
    onOpenCart();
  };

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 transition-visibility duration-300 ${
        open
          ? "pointer-events-auto visible"
          : "pointer-events-none invisible"
      }`}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-slate-950/75 backdrop-blur-xs transition-opacity duration-300 ease-out ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Right-Sliding Panel */}
      <aside
        className={`fixed top-0 right-0 h-full w-full max-w-md bg-gradient-to-b from-[#151D30] via-[#121829] to-[#0E1322] text-slate-100 border-l border-slate-700/80 shadow-[0_0_50px_rgba(0,0,0,0.85)] flex flex-col justify-between overflow-hidden transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Top Header */}
        <div className="px-6 py-5 border-b border-slate-800/90 bg-[#182238]/90 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#38BDF8] flex items-center justify-center text-white shadow-[0_6px_18px_rgba(37,99,235,0.45)] shrink-0">
              <svg
                className="w-5 h-5"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M12 20.5s-7.5-4.7-7.5-10.2A4.3 4.3 0 0 1 8.8 6c1.5 0 2.6.8 3.2 1.8C12.6 6.8 13.7 6 15.2 6a4.3 4.3 0 0 1 4.3 4.3c0 5.5-7.5 10.2-7.5 10.2Z" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                  My Wishlist
                </h2>
                <span className="px-2.5 py-0.5 text-[11px] font-extrabold rounded-full bg-[#2563EB]/25 text-[#38BDF8] border border-[#38BDF8]/30">
                  {items.length}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {items.length === 0
                  ? "Save your favorite accessories"
                  : `${items.length} ${
                      items.length === 1 ? "item" : "items"
                    } ready to order`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Wishlist"
            className="w-9 h-9 rounded-full bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 6l12 12M18 6 6 18"
              />
            </svg>
          </button>
        </div>

        {/* Scrollable Items Area */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {notice && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-xl bg-blue-950/85 border border-[#38BDF8]/40 text-xs font-semibold text-[#38BDF8] flex items-center justify-between shadow-sm"
            >
              <span>{notice}</span>
              {onDismissNotice && (
                <button
                  type="button"
                  onClick={onDismissNotice}
                  className="text-slate-400 hover:text-white ml-2 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  ×
                </button>
              )}
            </div>
          )}

          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 space-y-4">
              <div className="relative">
                <div className="w-20 h-20 rounded-3xl bg-[#1C253D] border border-slate-700/80 flex items-center justify-center shadow-inner">
                  <svg
                    className="w-9 h-9 text-[#38BDF8]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 20.5s-7.5-4.7-7.5-10.2A4.3 4.3 0 0 1 8.8 6c1.5 0 2.6.8 3.2 1.8C12.6 6.8 13.7 6 15.2 6a4.3 4.3 0 0 1 4.3 4.3c0 5.5-7.5 10.2-7.5 10.2Z"
                    />
                  </svg>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-base font-extrabold text-white">
                  Your wishlist is empty
                </p>
                <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                  Heart any earbuds, power bank, or charger while browsing to
                  keep it saved right here.
                </p>
              </div>
              <Link
                href="/collections/all"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold shadow-[0_8px_22px_rgba(37,99,235,0.4)] transition"
              >
                <span>Browse Accessories</span>
                <span>→</span>
              </Link>
            </div>
          ) : (
            items.map((item) => {
              const mediaSrc = getFirstMedia(item.imagePath);
              const discount = getDiscountPercent(item);

              return (
                <div
                  key={item.id}
                  className="group rounded-2xl bg-[#1A233A]/95 hover:bg-[#1E2842] border border-slate-700/80 hover:border-[#38BDF8]/60 p-3.5 space-y-3 shadow-[0_8px_24px_rgba(0,0,0,0.28)] transition-all duration-200"
                >
                  {/* Top Row: Pure White Product Image + Details */}
                  <div className="flex items-start gap-3.5">
                    <Link
                      href={`/products/${item.id}`}
                      onClick={onClose}
                      className="relative w-22 h-22 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-2 shrink-0 overflow-hidden shadow-xs"
                    >
                      {discount > 0 && (
                        <span className="absolute top-1 left-1 z-10 px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white text-[9px] font-extrabold leading-none">
                          -{discount}%
                        </span>
                      )}
                      {mediaSrc ? (
                        isVideoUrl(mediaSrc) ? (
                          <video
                            src={mediaSrc}
                            muted
                            loop
                            autoPlay
                            playsInline
                            className="w-full h-full object-cover rounded-lg"
                          />
                        ) : (
                          <img
                            src={mediaSrc}
                            alt={item.name}
                            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                          />
                        )
                      ) : (
                        <span className="text-3xl">{item.emoji || "🎧"}</span>
                      )}
                    </Link>

                    <div className="flex-1 min-w-0 space-y-1">
                      <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#2563EB]/20 text-[#38BDF8]">
                        {item.category}
                      </span>

                      <Link
                        href={`/products/${item.id}`}
                        onClick={onClose}
                        className="block text-sm font-bold text-white hover:text-[#38BDF8] line-clamp-2 leading-snug transition"
                      >
                        {item.name}
                      </Link>

                      <div className="flex items-baseline gap-2 pt-0.5">
                        <span className="text-base font-black text-white">
                          Rs. {(item.salePrice ?? 0).toLocaleString()}
                        </span>
                        {(item.originalPrice ?? 0) > (item.salePrice ?? 0) && (
                          <span className="text-xs text-slate-400 line-through">
                            Rs. {(item.originalPrice ?? 0).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row: Full-Width Move to Cart + Delete Button */}
                  <div className="flex items-center gap-2 pt-2.5 border-t border-slate-700/70">
                    {onAddToCart && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddToCart(item);
                          onClose();
                        }}
                        className="flex-1 py-2 px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold shadow-[0_4px_14px_rgba(37,99,235,0.35)] flex items-center justify-center gap-1.5 cursor-pointer transition"
                      >
                        <svg
                          className="w-3.5 h-3.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 5v14M5 12h14"
                          />
                        </svg>
                        <span>Move to Cart</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label={`Remove ${item.name} from wishlist`}
                      title="Remove from wishlist"
                      className="px-3 py-2 rounded-xl bg-slate-800/90 hover:bg-rose-950/80 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-800/80 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <svg
                        className="w-3.5 h-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
                        />
                      </svg>
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Sticky Footer */}
        <div className="p-5 border-t border-slate-800 bg-[#172036] space-y-3">
          {items.length > 0 && (
            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-slate-400 font-medium">
                Saved Items Value
              </span>
              <span className="text-sm font-black text-[#38BDF8]">
                Rs. {totalSavedValue.toLocaleString()}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {items.length > 1 && onAddToCart && (
              <button
                type="button"
                onClick={handleMoveAllToCart}
                className="flex-1 py-3 px-4 rounded-full bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs font-extrabold cursor-pointer transition"
              >
                Add All ({items.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCart();
              }}
              className="flex-1 py-3.5 px-5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-extrabold shadow-[0_8px_24px_rgba(37,99,235,0.45)] flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <span>Open Cart ({totalCartItems})</span>
              <span>→</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}