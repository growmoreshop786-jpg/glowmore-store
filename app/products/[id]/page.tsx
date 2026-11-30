"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  COLLECTIONS,
  PRODUCTS,
  Product,
  CollectionItem,
} from "@/data/storeData";
import {
  extractMediaUrlsFromValue,
  fetchStoreDataFromSupabase,
  getCachedStoreData,
  resolveMediaUrl,
} from "@/data/storeConfig";
import Navbar from "@/components/Navbar";
import StoreFooter from "@/components/StoreFooter";
import CartAndCheckout, {
  CART_STORAGE_KEY,
  CartItem,
} from "@/components/CartAndCheckout";

type VariantObj = {
  name?: string;
  label?: string;
  color?: string;
  image?: string;
  imagePath?: string;
};

type ExtendedProduct = Product & {
  colors?: string[];
  colorOptions?: string[];
  colorImages?: Record<string, string>;
  color_images?: Record<string, string>;
  variants?: Array<string | VariantObj>;
  gallery?: string[];
  images?: string[];
  highlights?: string[];
  reviewsCount?: number;
  discountPercent?: number;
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

function getDiscountPercent(product: Product): number {
  const anyProd = product as ExtendedProduct;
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

function getColorImageMap(prod: Product | null): Record<string, string> {
  if (!prod) return {};
  const anyProd = prod as ExtendedProduct;
  const map: Record<string, string> = {};

  const rawMap = anyProd.colorImages || anyProd.color_images;
  if (rawMap && typeof rawMap === "object" && !Array.isArray(rawMap)) {
    for (const [key, val] of Object.entries(rawMap)) {
      if (key.trim() && typeof val === "string" && val.trim()) {
        map[key.trim().toLowerCase()] = val.trim();
      }
    }
  }

  if (Array.isArray(anyProd.variants)) {
    for (const v of anyProd.variants) {
      if (v && typeof v === "object") {
        const label = (v.name || v.label || v.color || "").trim().toLowerCase();
        const img = (v.image || v.imagePath || "").trim();
        if (label && img && !map[label]) {
          map[label] = img;
        }
      }
    }
  }

  return map;
}

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const rawId = decodeURIComponent(params?.id || "");

  const [collections, setCollections] = useState<CollectionItem[]>(COLLECTIONS);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [mediaSynced, setMediaSynced] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [qty, setQty] = useState<number>(1);
  const [activeMediaIdx, setActiveMediaIdx] = useState<number>(0);
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      const rawCart = localStorage.getItem(CART_STORAGE_KEY);
      if (rawCart) {
        const parsed = JSON.parse(rawCart);
        if (Array.isArray(parsed)) {
          setCart(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }

    const cached = getCachedStoreData();
    if (cached) {
      if (Array.isArray(cached.collections) && cached.collections.length > 0) {
        setCollections(cached.collections);
      }
      if (Array.isArray(cached.products) && cached.products.length > 0) {
        setProducts(cached.products);
      }
      setMediaSynced(true);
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
        console.warn("Supabase product sync fallback:", err);
      } finally {
        if (active) setMediaSynced(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const persistCart = (next: CartItem[]) => {
    setCart(next);
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const product = useMemo(() => {
    return (
      products.find(
        (p) => String(p.id) === rawId || slugify(p.name) === rawId.toLowerCase()
      ) || null
    );
  }, [products, rawId]);

  // Sirf product ke apne saved colors show honge — koi default fallback nahi
  const colorOptions = useMemo(() => {
    if (!product) return [];
    const anyProd = product as ExtendedProduct;
    const rawColors =
      anyProd.colors || anyProd.colorOptions || anyProd.variants || [];
    if (!Array.isArray(rawColors) || rawColors.length === 0) return [];

    const seen = new Set<string>();
    const result: string[] = [];

    for (const c of rawColors) {
      const label =
        typeof c === "string"
          ? c.trim()
          : c && typeof c === "object"
          ? (c.name || c.label || c.color || "").trim()
          : "";
      if (!label) continue;
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(label);
      }
    }

    return result;
  }, [product]);

  const galleryItems = useMemo(() => {
    if (!product || !mediaSynced) return [];
    const anyProd = product as ExtendedProduct;
    const rawList: string[] = [];

    const colorMap = getColorImageMap(product);
    for (const val of Object.values(colorMap)) {
      if (val) {
        rawList.push(...extractMediaUrlsFromValue(val));
      }
    }

    if (product.imagePath) {
      rawList.push(...extractMediaUrlsFromValue(product.imagePath));
    }
    if (Array.isArray(anyProd.gallery)) {
      for (const item of anyProd.gallery) {
        if (typeof item === "string" && item.trim()) {
          rawList.push(...extractMediaUrlsFromValue(item.trim()));
        }
      }
    }
    if (Array.isArray(anyProd.images)) {
      for (const item of anyProd.images) {
        if (typeof item === "string" && item.trim()) {
          rawList.push(...extractMediaUrlsFromValue(item.trim()));
        }
      }
    }

    const resolvedList = rawList
      .map((u) => resolveMediaUrl(u, ""))
      .filter(Boolean);

    return Array.from(new Set(resolvedList));
  }, [product, mediaSynced]);

  const getMediaIndexForColor = (
    colorLabel: string,
    items: string[],
    prod: Product | null
  ): number => {
    if (!items.length || !colorLabel) return 0;
    const lowerColor = colorLabel.toLowerCase();
    const colorMap = getColorImageMap(prod);

    // Exact ya partial match in colorImages / variants
    for (const [key, val] of Object.entries(colorMap)) {
      if (
        key === lowerColor ||
        key.includes(lowerColor) ||
        lowerColor.includes(key)
      ) {
        const resolved = resolveMediaUrl(val, "");
        const foundIdx = items.findIndex((u) => u === resolved);
        if (foundIdx !== -1) return foundIdx;
      }
    }

    const optionIdx = colorOptions.findIndex(
      (c) => c.toLowerCase() === lowerColor
    );
    if (optionIdx !== -1 && optionIdx < items.length) {
      return optionIdx;
    }

    return 0;
  };

  useEffect(() => {
    setQty(1);
    const firstColor = colorOptions[0] || "";
    setSelectedColor(firstColor);
    const idx = firstColor
      ? getMediaIndexForColor(firstColor, galleryItems, product)
      : 0;
    setActiveMediaIdx(idx);
  }, [rawId, colorOptions, galleryItems, product]);

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    const targetIdx = getMediaIndexForColor(color, galleryItems, product);
    setActiveMediaIdx(targetIdx);
  };

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const sameCat = products.filter(
      (p) =>
        p.id !== product.id &&
        p.category.toLowerCase() === product.category.toLowerCase()
    );
    if (sameCat.length >= 4) return sameCat.slice(0, 4);
    const others = products.filter(
      (p) =>
        p.id !== product.id &&
        p.category.toLowerCase() !== product.category.toLowerCase()
    );
    return [...sameCat, ...others].slice(0, 4);
  }, [products, product]);

  const bulletPoints = useMemo(() => {
    if (!product) return [];
    const anyProd = product as ExtendedProduct;
    if (Array.isArray(anyProd.highlights) && anyProd.highlights.length > 0) {
      return anyProd.highlights.filter(Boolean).slice(0, 8);
    }
    const splitItems = product.subtitle
      .split(/\n|[•|]+/)
      .map((s) => s.trim())
      .filter(
        (s) => Boolean(s) && s.toLowerCase() !== "official grow more product"
      );
    return splitItems.slice(0, 8);
  }, [product]);

  const toggleWishlist = (id: number) => {
    setWishlistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addToCart = (
    itemProduct: Product,
    addQty = 1,
    chosenColor?: string
  ) => {
    const colorMap = getColorImageMap(itemProduct);
    const activeColorName =
      chosenColor ||
      (itemProduct.id === product?.id ? selectedColor : undefined) ||
      undefined;
    const mappedColorImg = activeColorName
      ? colorMap[activeColorName.toLowerCase()]
      : undefined;

    const productWithColor: Product =
      activeColorName && mappedColorImg
        ? {
            ...itemProduct,
            name: `${itemProduct.name} (${activeColorName})`,
            imagePath: resolveMediaUrl(mappedColorImg, itemProduct.imagePath || ""),
          }
        : activeColorName
        ? {
            ...itemProduct,
            name: `${itemProduct.name} (${activeColorName})`,
          }
        : itemProduct;

    const existing = cart.find(
      (item) => item.product.name === productWithColor.name
    );
    const next = existing
      ? cart.map((item) =>
          item.product.name === productWithColor.name
            ? { ...item, qty: item.qty + addQty }
            : item
        )
      : [...cart, { product: productWithColor, qty: addQty }];
    persistCart(next);
    setCartOpen(true);
  };

  const updateQty = (productId: number, delta: number) => {
    const next = cart
      .map((item) =>
        item.product.id === productId
          ? { ...item, qty: item.qty + delta }
          : item
      )
      .filter((item) => item.qty > 0);
    persistCart(next);
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);

  if (!product) {
    return (
      <div className="min-h-screen bg-[#131A2C] text-slate-100 flex flex-col">
        <Navbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onResetHome={() => router.push("/")}
          onOpenCart={() => setCartOpen(true)}
          wishlistCount={wishlistIds.length}
          totalItems={totalItems}
          selectedCollection="All"
          collections={collections}
          products={products}
          onAddToCart={(p) => addToCart(p, 1)}
        />
        <main className="max-w-[1440px] w-full mx-auto px-4 py-16 flex-1 flex items-center justify-center">
          <div className="bg-[#1C243B] rounded-3xl border border-slate-700/80 p-10 text-center space-y-3 max-w-md shadow-xl">
            <div className="text-4xl">🔍</div>
            <h1 className="text-xl font-black text-white">
              Product nahi mila
            </h1>
            <p className="text-xs text-slate-300">
              Yeh product abhi available nahi hai ya link tabdeel ho gaya hai.
            </p>
            <div className="pt-2">
              <Link
                href="/collections/all"
                className="inline-block px-6 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition shadow-[0_6px_20px_rgba(37,99,235,0.4)]"
              >
                Browse All Products
              </Link>
            </div>
          </div>
        </main>
        <StoreFooter />
      </div>
    );
  }

  const discount = getDiscountPercent(product);
  const isWished = wishlistIds.includes(product.id);
  const activeMediaUrl = galleryItems[activeMediaIdx] || galleryItems[0] || "";
  const categorySlug = slugify(product.category);
  const anyProd = product as ExtendedProduct;
  const reviewsValue =
    typeof anyProd.reviewsCount === "number"
      ? anyProd.reviewsCount
      : product.reviews || 4;

  return (
    <div className="min-h-screen bg-[#131A2C] text-slate-100 flex flex-col">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetHome={() => router.push("/")}
        onOpenCart={() => setCartOpen(true)}
        wishlistCount={wishlistIds.length}
        totalItems={totalItems}
        selectedCollection={product.category}
        collections={collections}
        products={products}
        onAddToCart={(p) => addToCart(p, 1)}
      />

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3.5 pb-14 space-y-10 flex-1">
        <nav className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-400">
          <Link href="/" className="hover:text-[#38BDF8] transition">
            Home
          </Link>
          <span className="text-slate-600">/</span>
          <Link
            href={`/collections/${categorySlug}`}
            className="hover:text-[#38BDF8] uppercase transition"
          >
            {product.category}
          </Link>
          <span className="text-slate-600">/</span>
          <span className="text-white line-clamp-1">{product.name}</span>
        </nav>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Side: Vertical Thumbnails Strip + Pure White Main Photo/Video Box */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-3 items-stretch">
            {galleryItems.length > 1 && (
              <div className="flex sm:flex-col gap-2 overflow-x-auto sm:overflow-y-auto max-h-[320px] sm:max-h-[455px] shrink-0 py-0.5 pr-0.5">
                {galleryItems.map((mediaUrl, idx) => {
                  const isVid = isVideoUrl(mediaUrl);
                  const selected = activeMediaIdx === idx;
                  return (
                    <button
                      key={`${mediaUrl}-${idx}`}
                      type="button"
                      onClick={() => setActiveMediaIdx(idx)}
                      className={`relative w-16 h-16 sm:w-18 sm:h-18 rounded-xl bg-white border-2 p-1 shrink-0 overflow-hidden cursor-pointer transition ${
                        selected
                          ? "border-[#2563EB] ring-2 ring-[#38BDF8]/35 shadow-xs"
                          : "border-slate-700 opacity-75 hover:opacity-100"
                      }`}
                    >
                      {isVid ? (
                        <>
                          <video
                            src={mediaUrl}
                            muted
                            playsInline
                            className="w-full h-full object-cover rounded-lg"
                          />
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white text-xs font-black">
                            ▶
                          </span>
                        </>
                      ) : (
                        <img
                          src={mediaUrl}
                          alt={`${product.name} view ${idx + 1}`}
                          className="w-full h-full object-contain bg-white"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative flex-1 bg-white rounded-3xl border border-slate-700/80 shadow-lg h-[320px] sm:h-[420px] lg:h-[455px] flex items-center justify-center p-3 sm:p-4 overflow-hidden">
              {discount > 0 && (
                <span className="absolute top-3.5 left-3.5 z-10 bg-[#2563EB] text-white text-[11px] font-extrabold px-3 py-1 rounded-full shadow-xs">
                  SAVE {discount}%
                </span>
              )}

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle Wishlist"
                className="absolute top-3.5 right-3.5 z-10 w-9 h-9 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 flex items-center justify-center text-sm shadow-xs cursor-pointer transition"
              >
                {isWished ? "❤️" : "🤍"}
              </button>

              {mediaSynced && activeMediaUrl ? (
                isVideoUrl(activeMediaUrl) ? (
                  <video
                    key={activeMediaUrl}
                    src={activeMediaUrl}
                    controls
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="w-full h-full object-contain rounded-2xl bg-white"
                  />
                ) : (
                  <img
                    src={activeMediaUrl}
                    alt={product.name}
                    className="w-full h-full object-contain bg-white transition-transform duration-300 hover:scale-105"
                  />
                )
              ) : (
                <div className="w-44 h-44 rounded-2xl bg-slate-100 animate-pulse" />
              )}
            </div>
          </div>

          {/* Right Side: Matching Slate-Navy Product Details Card */}
          <div className="lg:col-span-5 bg-[#1C243B] rounded-2xl border border-slate-700/80 p-4 sm:p-6 space-y-3.5 lg:sticky lg:top-20 shadow-xl">
            <h1 className="text-lg sm:text-[22px] font-extrabold text-white tracking-tight leading-snug">
              {product.name}
            </h1>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-amber-400 text-sm tracking-tight">
                ★★★★★
              </span>
              <span className="text-slate-300 font-medium">
                {reviewsValue} {reviewsValue === 1 ? "review" : "reviews"}
              </span>
            </div>

            <div className="flex items-baseline gap-2.5 pt-0.5">
              <span className="text-xl sm:text-2xl font-black text-white">
                Rs.{product.salePrice.toLocaleString()}
              </span>
              {product.originalPrice > product.salePrice && (
                <span className="text-sm sm:text-base text-slate-400 line-through font-normal">
                  Rs.{product.originalPrice.toLocaleString()}
                </span>
              )}
            </div>

            {bulletPoints.length > 0 && (
              <ul className="list-disc pl-4 space-y-1 text-xs sm:text-[13px] text-slate-300 leading-snug pt-0.5">
                {bulletPoints.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            )}

            {colorOptions.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs text-slate-300">
                  <span>Color: </span>
                  <span className="font-bold text-white">{selectedColor}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {colorOptions.map((color) => {
                    const active = selectedColor === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => handleColorSelect(color)}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                          active
                            ? "bg-[#2563EB] text-white border border-[#38BDF8] ring-1 ring-[#38BDF8]/40"
                            : "bg-[#171F33] text-slate-200 border border-slate-600/80 hover:border-[#38BDF8]"
                        }`}
                      >
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-2">
              <div className="inline-flex items-center border border-slate-600/80 rounded-lg bg-[#171F33] h-10">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-8 h-full font-bold text-slate-200 hover:bg-[#1E2942] hover:text-[#38BDF8] rounded-l-lg cursor-pointer transition"
                >
                  −
                </button>
                <span className="w-8 text-center text-xs font-bold text-white">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="w-8 h-full font-bold text-slate-200 hover:bg-[#1E2942] hover:text-[#38BDF8] rounded-r-lg cursor-pointer transition"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => addToCart(product, qty, selectedColor)}
                className="flex-1 h-10 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold border border-[#38BDF8]/30 shadow-[0_6px_20px_rgba(37,99,235,0.4)] cursor-pointer transition"
              >
                + Add to Cart (Rs. {(product.salePrice * qty).toLocaleString()})
              </button>
            </div>
          </div>
        </section>

        {relatedProducts.length > 0 && (
          <section className="space-y-5 pt-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-1.5 h-6 rounded-full bg-[#2563EB] shadow-[0_0_10px_rgba(37,99,235,0.85)]" />
                <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight">
                  You May Also Like
                </h2>
              </div>
              <Link
                href={`/collections/${categorySlug}`}
                className="text-xs font-extrabold text-[#38BDF8] hover:underline"
              >
                View All →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {relatedProducts.map((rel) => {
                const relImg = rel.imagePath
                  ? resolveMediaUrl(rel.imagePath, "")
                  : "";
                const relDiscount = getDiscountPercent(rel);
                return (
                  <div
                    key={rel.id}
                    className="group bg-[#1C243B] rounded-3xl border border-slate-700/80 hover:border-[#38BDF8] shadow-2xs hover:shadow-[0_10px_28px_rgba(37,99,235,0.18)] transition-all duration-300 overflow-hidden flex flex-col justify-between"
                  >
                    <Link href={`/products/${rel.id}`} className="block">
                      <div className="relative h-56 bg-white flex items-center justify-center p-4 overflow-hidden">
                        {relDiscount > 0 && (
                          <span className="absolute top-3 left-3 z-10 bg-[#2563EB] text-white text-[11px] font-extrabold px-2.5 py-1 rounded-full">
                            -{relDiscount}% OFF
                          </span>
                        )}
                        {mediaSynced && relImg ? (
                          <img
                            src={relImg}
                            alt={rel.name}
                            className="w-full h-full object-contain bg-white group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : mediaSynced ? (
                          <span className="text-5xl">{rel.emoji}</span>
                        ) : (
                          <div className="w-28 h-28 rounded-xl bg-slate-100 animate-pulse" />
                        )}
                      </div>
                      <div className="p-4 space-y-1">
                        <div className="text-[11px] font-bold text-[#38BDF8] uppercase">
                          {rel.category}
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-100 group-hover:text-[#38BDF8] transition line-clamp-2 leading-snug">
                          {rel.name}
                        </h3>
                        {rel.subtitle &&
                          rel.subtitle.trim().toLowerCase() !==
                            "official grow more product" && (
                            <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                              {rel.subtitle}
                            </p>
                          )}
                      </div>
                    </Link>

                    <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-2 border-t border-slate-700/80">
                      <div className="text-base font-black text-white">
                        Rs. {rel.salePrice.toLocaleString()}
                      </div>
                      <button
                        type="button"
                        onClick={() => addToCart(rel, 1)}
                        className="px-3.5 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer transition"
                      >
                        + Cart
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <StoreFooter />

      <CartAndCheckout
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={updateQty}
        onClearCart={() => persistCart([])}
        catalogProducts={products}
        onAddToCart={(p) => addToCart(p, 1)}
      />
    </div>
  );
}