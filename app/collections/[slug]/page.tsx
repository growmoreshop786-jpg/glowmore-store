"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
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

const COLLECTION_BANNERS_STORAGE_KEY = "growmore_collection_banners_v1";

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

export default function CollectionProductsPage() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params?.slug || "all").toLowerCase();

  const [collections, setCollections] = useState<CollectionItem[]>(COLLECTIONS);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [heroBannerFallback, setHeroBannerFallback] = useState<string>("");
  const [remoteBannerMap, setRemoteBannerMap] = useState<Record<string, string>>(
    {}
  );
  const [localBannerMap, setLocalBannerMap] = useState<Record<string, string>>(
    {}
  );
  const [bannerReady, setBannerReady] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<
    "featured" | "price-asc" | "price-desc" | "discount"
  >("featured");
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState<boolean>(false);
  const [bannerLoadFailed, setBannerLoadFailed] = useState<boolean>(false);

  const [hoveredProductId, setHoveredProductId] = useState<number | null>(null);
  const [hoverSlideIdx, setHoverSlideIdx] = useState<number>(0);
  const [isFading, setIsFading] = useState<boolean>(false);

  useEffect(() => {
    const cached = getCachedStoreData();
    if (cached) {
      if (cached.banner?.bannerImage) {
        setHeroBannerFallback(cached.banner.bannerImage);
      }
      if (Array.isArray(cached.collections) && cached.collections.length > 0) {
        setCollections(cached.collections);
      }
      if (Array.isArray(cached.products) && cached.products.length > 0) {
        setProducts(cached.products);
      }
    }

    try {
      const raw = localStorage.getItem(COLLECTION_BANNERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === "object") {
          setLocalBannerMap(parsed);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setBannerReady(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const remote = await fetchStoreDataFromSupabase();
        if (!active || !remote) return;
        if (remote.banner?.bannerImage) {
          setHeroBannerFallback(remote.banner.bannerImage);
        }
        if (Array.isArray(remote.collections) && remote.collections.length > 0) {
          setCollections(remote.collections);
        }
        if (Array.isArray(remote.products) && remote.products.length > 0) {
          setProducts(remote.products);
        }

        if (supabase) {
          const { data: colRows } = await supabase
            .from("collections")
            .select("filter_value, banner_image");
          if (active && Array.isArray(colRows)) {
            const map: Record<string, string> = {};
            for (const row of colRows) {
              if (row?.filter_value && row?.banner_image) {
                map[slugify(row.filter_value)] = row.banner_image;
              }
            }
            setRemoteBannerMap(map);
          }
        }
      } catch (err) {
        console.warn("Supabase collection sync fallback:", err);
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

  const activeCollection = useMemo(() => {
    if (slug === "all" || slug === "all-products") return null;
    return (
      collections.find(
        (c) =>
          slugify(c.filterValue) === slug ||
          slugify(c.label) === slug
      ) || null
    );
  }, [collections, slug]);

  const pageTitle = useMemo(() => {
    if (slug === "all" || slug === "all-products") return "All Products";
    if (activeCollection) return activeCollection.label;
    return slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }, [slug, activeCollection]);

  const collectionProducts = useMemo(() => {
    const isAll = slug === "all" || slug === "all-products";
    const targetCategory = activeCollection
      ? activeCollection.filterValue.toLowerCase()
      : slug.replace(/-/g, " ");

    const list = products.filter((p) => {
      const matchesCollection =
        isAll ||
        p.category.toLowerCase() === targetCategory ||
        slugify(p.category) === slug;

      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);

      return matchesCollection && matchesQuery;
    });

    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => a.salePrice - b.salePrice);
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => b.salePrice - a.salePrice);
    }
    if (sortBy === "discount") {
      return [...list].sort(
        (a, b) => getDiscountPercent(b) - getDiscountPercent(a)
      );
    }
    return list;
  }, [products, slug, activeCollection, searchQuery, sortBy]);

  const fallbackMediaUrl = useMemo(() => {
    const anyCol = activeCollection as
      | (CollectionItem & { imagePath?: string; image?: string })
      | null;
    const rawFallback =
      anyCol?.imagePath ||
      anyCol?.image ||
      (slug === "all" || slug === "all-products" ? heroBannerFallback : "") ||
      collectionProducts[0]?.imagePath ||
      "";
    return rawFallback ? resolveMediaUrl(rawFallback, "") : "";
  }, [activeCollection, slug, heroBannerFallback, collectionProducts]);

  const collectionMediaUrl = useMemo(() => {
    if (!bannerReady) return "";

    const anyCol = activeCollection as
      | (CollectionItem & {
          bannerImage?: string;
          banner_image?: string;
        })
      | null;

    const filterSlugKey = activeCollection
      ? slugify(activeCollection.filterValue)
      : slug;
    const labelSlugKey = activeCollection
      ? slugify(activeCollection.label)
      : slug;

    const savedLocalBanner =
      localBannerMap[slug] ||
      localBannerMap[filterSlugKey] ||
      localBannerMap[labelSlugKey] ||
      "";

    const customBanner =
      remoteBannerMap[slug] ||
      remoteBannerMap[filterSlugKey] ||
      remoteBannerMap[labelSlugKey] ||
      anyCol?.bannerImage ||
      anyCol?.banner_image ||
      savedLocalBanner;

    if (customBanner && !bannerLoadFailed) {
      return resolveMediaUrl(customBanner, fallbackMediaUrl);
    }

    return fallbackMediaUrl;
  }, [
    bannerReady,
    activeCollection,
    remoteBannerMap,
    localBannerMap,
    slug,
    bannerLoadFailed,
    fallbackMediaUrl,
  ]);

  useEffect(() => {
    setBannerLoadFailed(false);
  }, [slug, remoteBannerMap, localBannerMap]);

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

  return (
    <div className="min-h-screen bg-[#131A2C] text-slate-100 flex flex-col">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetHome={() => setSearchQuery("")}
        onOpenCart={() => setCartOpen(true)}
        wishlistCount={wishlistIds.length}
        totalItems={totalItems}
        selectedCollection={activeCollection?.filterValue || "All"}
        collections={collections}
        products={products}
        onAddToCart={addToCart}
      />

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-14 space-y-6 flex-1">
        <section
          style={{
            background:
              "linear-gradient(125deg, #131A2C 0%, #1E3A8A 55%, #2563EB 100%)",
          }}
          className="relative w-full h-56 sm:h-72 md:h-80 lg:h-[380px] rounded-2xl overflow-hidden border border-slate-700/80 shadow-lg"
        >
          {collectionMediaUrl &&
            (isVideoUrl(collectionMediaUrl) ? (
              <video
                src={collectionMediaUrl}
                muted
                loop
                autoPlay
                playsInline
                onError={() => setBannerLoadFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src={collectionMediaUrl}
                alt={pageTitle}
                onError={() => setBannerLoadFailed(true)}
                style={{ imageRendering: "auto" }}
                className="w-full h-full object-cover"
              />
            ))}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {pageTitle}
            </h1>
            <span className="text-xs font-bold text-slate-300">
              ({collectionProducts.length}{" "}
              {collectionProducts.length === 1 ? "item" : "items"})
            </span>
          </div>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(
                e.target.value as
                  | "featured"
                  | "price-asc"
                  | "price-desc"
                  | "discount"
              )
            }
            aria-label="Sort products"
            className="bg-[#1C243B] border border-slate-700/80 rounded-xl px-4 py-2 text-xs font-bold text-slate-100 shadow-2xs focus:outline-none focus:border-[#38BDF8] cursor-pointer"
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="discount">Biggest Discount</option>
          </select>
        </div>

        {collectionProducts.length === 0 ? (
          <div className="bg-[#1C243B] rounded-2xl border border-slate-700/80 p-12 text-center space-y-3">
            <div className="text-4xl">📦</div>
            <h2 className="text-lg font-black text-white">
              Is collection mein abhi koi product nahi mila
            </h2>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              Aap All Products check kar sakte hain ya Home page par wapas ja
              sakte hain.
            </p>
            <div className="pt-2">
              <Link
                href="/collections/all"
                className="inline-block px-6 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition"
              >
                View All Products
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {collectionProducts.map((product) => {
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
              const headline = formatCardHeadline(product);
              const hasWasPrice = product.originalPrice > product.salePrice;

              return (
                <div
                  key={product.id}
                  onMouseEnter={() => setHoveredProductId(product.id)}
                  onMouseLeave={() => {
                    setHoveredProductId(null);
                    setHoverSlideIdx(0);
                    setIsFading(false);
                  }}
                  className="group bg-[#1C243B] rounded-2xl border border-slate-700/80 hover:border-[#38BDF8] shadow-2xs hover:shadow-[0_12px_32px_rgba(37,99,235,0.22)] transition-all duration-500 overflow-hidden flex flex-col justify-between p-4 sm:p-5"
                >
                  <div className="relative">
                    {discount > 0 && (
                      <span className="absolute top-3 left-3 z-10 bg-[#2563EB] text-white text-[11px] font-extrabold px-2.5 py-1 rounded-full shadow-2xs pointer-events-none">
                        {discount}% OFF
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleWishlist(product.id)}
                      aria-label="Toggle Wishlist"
                      className={`absolute top-3 right-3 z-10 w-10 h-10 rounded-full border text-base font-bold flex items-center justify-center shadow-md cursor-pointer transition-all duration-200 ${
                        isWished
                          ? "bg-[#2563EB] border-[#38BDF8] text-white shadow-[0_0_14px_rgba(37,99,235,0.65)] scale-105"
                          : "bg-[#151B2E]/95 border-slate-600 text-slate-200 hover:border-[#38BDF8] hover:text-white"
                      }`}
                    >
                      {isWished ? "♥" : "♡"}
                    </button>

                    <Link href={`/products/${product.id}`} className="block">
                      <div className="relative h-64 sm:h-72 bg-white rounded-xl flex items-center justify-center p-3 overflow-hidden mb-4">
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
                              className={`w-full h-full object-cover rounded-lg ${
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

                      {/* 2-Line Headline + Divider Line + Yellow Stars */}
                      <h2 className="font-bold text-sm sm:text-[15px] text-white group-hover:text-[#38BDF8] transition line-clamp-2 leading-snug min-h-[2.65rem]">
                        {headline}
                      </h2>

                      <div className="border-t border-slate-700/80 mt-3 pt-2.5 flex items-center justify-between gap-2">
                        <span className="text-amber-400 text-xs tracking-tight">
                          ★★★★★
                        </span>
                        <span className="text-[11px] text-slate-300 font-medium">
                          4.8 ({product.reviews || 120})
                        </span>
                      </div>

                      {/* Balanced Now & Was Price in PKR */}
                      <div className="mt-2.5 space-y-0.5">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#38BDF8]">
                            Now
                          </span>
                          <span className="text-base sm:text-[17px] font-bold text-white">
                            Rs. {product.salePrice.toLocaleString()}
                          </span>
                        </div>
                        {hasWasPrice && (
                          <div className="flex items-baseline gap-1.5 text-xs text-slate-400">
                            <span className="text-[11px] font-medium">Was</span>
                            <span className="line-through">
                              Rs. {product.originalPrice.toLocaleString()}
                            </span>
                          </div>
                        )}
                      </div>
                    </Link>
                  </div>

                  {/* Add to Cart Pill Button */}
                  <button
                    type="button"
                    onClick={() => addToCart(product)}
                    className="mt-4 w-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold py-3.5 rounded-full cursor-pointer transition flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(37,99,235,0.38)]"
                  >
                    <span>🛒</span>
                    <span>Add to Cart</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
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