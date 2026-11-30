"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  COLLECTIONS,
  PRODUCTS,
  Product,
  CollectionItem,
} from "@/data/storeData";
import {
  fetchStoreDataFromSupabase,
  getCachedStoreData,
  resolveMediaUrl,
} from "@/data/storeConfig";
import Navbar from "@/components/Navbar";
import StoreFooter from "@/components/StoreFooter";
import CartAndCheckout, { CartItem } from "@/components/CartAndCheckout";

const SALE_CAMPAIGN_STORAGE_KEY = "growmore_sale_campaign_v1";

export interface SaleCampaignConfig {
  buttonLabel: string;
  pageTitle: string;
  subtitle: string;
  bannerImage: string;
  selectedProductIds: number[];
  selectedCollectionSlugs: string[];
}

const DEFAULT_SALE_CAMPAIGN: SaleCampaignConfig = {
  buttonLabel: "SUPER SALE",
  pageTitle: "Super Sale & Special Campaigns",
  subtitle: "Limited-time deals, discounted gadgets & featured collections.",
  bannerImage: "",
  selectedProductIds: [],
  selectedCollectionSlugs: [],
};

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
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

function getDiscountPercent(product: Product): number {
  const anyProd = product as Product & { discountPercent?: number };
  if (
    typeof anyProd.discountPercent === "number" &&
    anyProd.discountPercent > 0
  ) {
    return Math.round(anyProd.discountPercent);
  }
  if (product.originalPrice > product.salePrice && product.originalPrice > 0) {
    return Math.round(
      ((product.originalPrice - product.salePrice) / product.originalPrice) * 100
    );
  }
  return 0;
}

export default function SaleCampaignPage() {
  const [collections, setCollections] = useState<CollectionItem[]>(COLLECTIONS);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [campaign, setCampaign] =
    useState<SaleCampaignConfig>(DEFAULT_SALE_CAMPAIGN);
  const [activeCollectionFilter, setActiveCollectionFilter] =
    useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<
    "featured" | "discount" | "price-asc" | "price-desc"
  >("discount");
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState<boolean>(false);

  // Slow & smooth hover multi-image cycling state
  const [hoveredProductId, setHoveredProductId] = useState<number | null>(null);
  const [hoverSlideIdx, setHoverSlideIdx] = useState<number>(0);
  const [isFading, setIsFading] = useState<boolean>(false);

  useEffect(() => {
    const cached = getCachedStoreData();
    if (cached) {
      if (Array.isArray(cached.collections) && cached.collections.length > 0) {
        setCollections(cached.collections);
      }
      if (Array.isArray(cached.products) && cached.products.length > 0) {
        setProducts(cached.products);
      }
    }

    try {
      const raw = localStorage.getItem(SALE_CAMPAIGN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaleCampaignConfig>;
        if (parsed && typeof parsed === "object") {
          setCampaign({
            ...DEFAULT_SALE_CAMPAIGN,
            ...parsed,
            selectedProductIds: Array.isArray(parsed.selectedProductIds)
              ? parsed.selectedProductIds
              : [],
            selectedCollectionSlugs: Array.isArray(parsed.selectedCollectionSlugs)
              ? parsed.selectedCollectionSlugs
              : [],
          });
        }
      }
    } catch {
      // ignore storage errors
    }

    let active = true;
    (async () => {
      try {
        const remote = await fetchStoreDataFromSupabase();
        if (!active || !remote) return;
        if (Array.isArray(remote.collections) && remote.collections.length > 0) {
          setCollections(remote.collections);
        }
        if (Array.isArray(remote.products) && remote.products.length > 0) {
          setProducts(remote.products);
        }
      } catch (err) {
        console.warn("Sale page sync fallback:", err);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (hoveredProductId === null) {
      setIsFading(false);
      setHoverSlideIdx(0);
      return;
    }

    const hoveredProduct = products.find((item) => item.id === hoveredProductId);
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
  }, [hoveredProductId, products]);

  const campaignCollections = useMemo(() => {
    if (campaign.selectedCollectionSlugs.length > 0) {
      return collections.filter((c) => {
        const s = slugify(c.filterValue);
        return (
          campaign.selectedCollectionSlugs.includes(s) ||
          campaign.selectedCollectionSlugs.includes(slugify(c.label))
        );
      });
    }
    return collections;
  }, [collections, campaign.selectedCollectionSlugs]);

  const saleProducts = useMemo(() => {
    const hasExplicitProducts = campaign.selectedProductIds.length > 0;
    const hasExplicitCollections = campaign.selectedCollectionSlugs.length > 0;

    const baseList = products.filter((p) => {
      if (hasExplicitProducts || hasExplicitCollections) {
        const matchesSelectedProduct =
          hasExplicitProducts && campaign.selectedProductIds.includes(p.id);
        const matchesSelectedCollection =
          hasExplicitCollections &&
          campaign.selectedCollectionSlugs.includes(slugify(p.category));
        return matchesSelectedProduct || matchesSelectedCollection;
      }
      return getDiscountPercent(p) > 0 || Boolean(p.badge);
    });

    const sourceList = baseList.length > 0 ? baseList : products;

    const filtered = sourceList.filter((p) => {
      const matchesCol =
        activeCollectionFilter === "All" ||
        p.category.toLowerCase() === activeCollectionFilter.toLowerCase();

      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);

      return matchesCol && matchesQuery;
    });

    if (sortBy === "discount") {
      return [...filtered].sort(
        (a, b) => getDiscountPercent(b) - getDiscountPercent(a)
      );
    }
    if (sortBy === "price-asc") {
      return [...filtered].sort((a, b) => a.salePrice - b.salePrice);
    }
    if (sortBy === "price-desc") {
      return [...filtered].sort((a, b) => b.salePrice - a.salePrice);
    }
    return filtered;
  }, [
    products,
    campaign.selectedProductIds,
    campaign.selectedCollectionSlugs,
    activeCollectionFilter,
    searchQuery,
    sortBy,
  ]);

  const toggleWishlist = (id: number) => {
    setWishlistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, qty: item.qty + 1 }
            : item
        );
      }
      return [...prev, { product, qty: 1 }];
    });
    setCartOpen(true);
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, qty: item.qty + delta }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const bannerUrl = campaign.bannerImage
    ? resolveMediaUrl(campaign.bannerImage, "")
    : "";

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-[#0F172A] flex flex-col">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetHome={() => {
          setActiveCollectionFilter("All");
          setSearchQuery("");
        }}
        onOpenCart={() => setCartOpen(true)}
        wishlistCount={wishlistIds.length}
        totalItems={totalItems}
        selectedCollection={activeCollectionFilter}
        collections={collections}
        products={products}
        onAddToCart={addToCart}
      />

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-16 space-y-8 flex-1">
        {/* Campaign Hero / Banner */}
        <section
          style={{
            background:
              "linear-gradient(120deg, #0D0620 0%, #2E1065 55%, #0D0620 100%)",
          }}
          className="relative w-full min-h-[220px] sm:min-h-[280px] lg:h-[340px] rounded-3xl overflow-hidden shadow-sm flex items-center"
        >
          {bannerUrl &&
            (isVideoUrl(bannerUrl) ? (
              <video
                src={bannerUrl}
                muted
                loop
                autoPlay
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-45"
              />
            ) : (
              <img
                src={bannerUrl}
                alt={campaign.pageTitle}
                className="absolute inset-0 w-full h-full object-cover opacity-45"
              />
            ))}

          <div className="relative z-10 p-6 sm:p-10 max-w-2xl text-white space-y-2.5">
            <span className="inline-block bg-amber-400 text-[#0D0620] text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-full">
              {campaign.buttonLabel || "SUPER SALE"}
            </span>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
              {campaign.pageTitle}
            </h1>
            <p className="text-xs sm:text-sm text-purple-100/90">
              {campaign.subtitle}
            </p>
          </div>
        </section>

        {/* Featured Campaign Collections Filter Pills */}
        {campaignCollections.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveCollectionFilter("All")}
              style={
                activeCollectionFilter === "All"
                  ? { backgroundColor: "#2E1065" }
                  : undefined
              }
              className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition ${
                activeCollectionFilter === "All"
                  ? "text-white shadow-xs"
                  : "bg-white border border-gray-200 text-gray-700 hover:border-[#2E1065]"
              }`}
            >
              All Campaign Items
            </button>

            {campaignCollections.map((col, i) => {
              const active =
                activeCollectionFilter.toLowerCase() ===
                col.filterValue.toLowerCase();
              return (
                <button
                  type="button"
                  key={`${col.filterValue}-${i}`}
                  onClick={() => setActiveCollectionFilter(col.filterValue)}
                  style={active ? { backgroundColor: "#2E1065" } : undefined}
                  className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition ${
                    active
                      ? "text-white shadow-xs"
                      : "bg-white border border-gray-200 text-gray-700 hover:border-[#2E1065]"
                  }`}
                >
                  {col.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg sm:text-2xl font-black text-[#0F172A]">
              {activeCollectionFilter === "All"
                ? campaign.pageTitle
                : activeCollectionFilter}
            </h2>
            <span className="text-xs font-bold text-gray-500">
              ({saleProducts.length}{" "}
              {saleProducts.length === 1 ? "item" : "items"})
            </span>
          </div>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as
                  | "featured"
                  | "discount"
                  | "price-asc"
                  | "price-desc"
              )
            }
            aria-label="Sort sale products"
            className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-xs font-bold text-gray-800 cursor-pointer"
          >
            <option value="discount">Biggest Discount</option>
            <option value="featured">Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>

        {/* Campaign Products Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {saleProducts.map((product) => {
            const mediaList = parseProductMediaList(product.imagePath);
            const hasMultipleMedia = mediaList.length > 1;
            const isHoveringThis =
              hoveredProductId === product.id && hasMultipleMedia;
            const activeIndex = isHoveringThis
              ? hoverSlideIdx % mediaList.length
              : 0;
            const imgSrc = mediaList[activeIndex] || "";

            const isWished = wishlistIds.includes(product.id);
            const discount = getDiscountPercent(product);

            return (
              <div
                key={product.id}
                onMouseEnter={() => setHoveredProductId(product.id)}
                onMouseLeave={() => {
                  setHoveredProductId(null);
                  setHoverSlideIdx(0);
                  setIsFading(false);
                }}
                className="group bg-white rounded-3xl border border-gray-200/80 hover:border-[#2E1065]/40 shadow-2xs hover:shadow-lg transition-all duration-500 overflow-hidden flex flex-col justify-between"
              >
                <div className="relative">
                  {discount > 0 && (
                    <span className="absolute top-3 left-3 z-10 bg-emerald-600 text-white text-[11px] font-extrabold px-2.5 py-1 rounded-full shadow-2xs pointer-events-none">
                      -{discount}% OFF
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleWishlist(product.id)}
                    aria-label="Toggle Wishlist"
                    className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white shadow-xs flex items-center justify-center text-sm cursor-pointer transition"
                  >
                    {isWished ? "❤️" : "🤍"}
                  </button>

                  <Link href={`/products/${product.id}`} className="block">
                    <div className="relative h-64 bg-white flex items-center justify-center p-4 overflow-hidden">
                      {imgSrc ? (
                        isVideoUrl(imgSrc) ? (
                          <video
                            src={imgSrc}
                            muted
                            loop
                            autoPlay
                            playsInline
                            style={{
                              transition:
                                "opacity 750ms cubic-bezier(0.25, 0.8, 0.25, 1), transform 850ms cubic-bezier(0.25, 0.8, 0.25, 1)",
                            }}
                            className={`w-full h-full object-cover rounded-2xl ${
                              isHoveringThis && isFading
                                ? "opacity-25 scale-[0.985]"
                                : "opacity-100 scale-100"
                            }`}
                          />
                        ) : (
                          <img
                            src={imgSrc}
                            alt={product.name}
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
                        <span className="text-6xl">{product.emoji}</span>
                      )}

                      {isHoveringThis && (
                        <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 pointer-events-none">
                          {mediaList.map((_, dotIdx) => (
                            <span
                              key={dotIdx}
                              style={
                                dotIdx === activeIndex
                                  ? { backgroundColor: "#2E1065" }
                                  : undefined
                              }
                              className={`h-1.5 rounded-full transition-all duration-500 ${
                                dotIdx === activeIndex
                                  ? "w-4"
                                  : "w-1.5 bg-gray-300"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-1">
                      <div className="text-[11px] font-bold text-[#2E1065] uppercase">
                        {product.category}
                      </div>
                      <h3 className="text-sm sm:text-base font-extrabold text-gray-900 group-hover:text-[#2E1065] transition line-clamp-2 leading-snug">
                        {product.name}
                      </h3>
                      {product.subtitle &&
                        product.subtitle.trim().toLowerCase() !==
                          "official grow more product" && (
                          <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
                            {product.subtitle}
                          </p>
                        )}
                    </div>
                  </Link>
                </div>

                <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-2 border-t border-gray-100">
                  <div>
                    <div className="text-base sm:text-lg font-black text-[#0F172A]">
                      Rs. {product.salePrice.toLocaleString()}
                    </div>
                    {product.originalPrice > product.salePrice && (
                      <div className="text-xs text-gray-400 line-through">
                        Rs. {product.originalPrice.toLocaleString()}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => addToCart(product)}
                    style={{ backgroundColor: "#2E1065" }}
                    className="px-4 py-2.5 rounded-full text-white text-xs font-bold hover:bg-[#1E0B4B] cursor-pointer transition shadow-xs"
                  >
                    + Add to Cart
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <StoreFooter />

      <CartAndCheckout
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={updateQty}
        onClearCart={() => setCart([])}
      />
    </div>
  );
}