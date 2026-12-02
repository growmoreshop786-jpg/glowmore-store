"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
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
  normalizeFanZScreens,
  FanZScreenSlot,
  MID_BANNER_STORAGE_KEY,
  MID_BANNER_ENABLED_STORAGE_KEY,
  FANZ_VIDEOS_STORAGE_KEY,
} from "@/data/storeConfig";
import Navbar from "@/components/Navbar";
import HeroBanner from "@/components/HeroBanner";
import CollectionsRow from "@/components/CollectionsRow";
import ProductGrid from "@/components/ProductGrid";
import LatestNewsSlider from "@/components/LatestNewsSlider";
import StoreFooter from "@/components/StoreFooter";
import CartAndCheckout, {
  CART_STORAGE_KEY,
  CartItem,
} from "@/components/CartAndCheckout";

const GUEST_WISHLIST_KEY = "glowmore_wishlist_guest";

function getScopedWishlistKey(userId?: string | null): string {
  return userId ? `glowmore_wishlist_${userId}` : GUEST_WISHLIST_KEY;
}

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

function readMidBannerEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(MID_BANNER_ENABLED_STORAGE_KEY);
    return raw !== "false";
  } catch {
    return true;
  }
}

export default function GlowMoreHomePage() {
  const router = useRouter();

  const [bannerImage, setBannerImage] = useState("/banner.png");
  const [bannerTitle, setBannerTitle] = useState("Premium Mobile Accessories");
  const [bannerSubtitle, setBannerSubtitle] = useState(
    "Stylish. Durable. Always with You."
  );

  const [midBannerEnabled, setMidBannerEnabled] = useState<boolean>(true);
  const [midBannerImage, setMidBannerImage] = useState<string>("/mid-banner.png");
  const [midBannerFailed, setMidBannerFailed] = useState<boolean>(false);
  const [fanzScreens, setFanzScreens] = useState<FanZScreenSlot[]>([]);

  const [collections, setCollections] = useState<CollectionItem[]>(COLLECTIONS);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [selectedCollection, setSelectedCollection] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [activeUserId, setActiveUserId] = useState<string | null>(null);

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
  }, []);

  const persistCart = (next: CartItem[]) => {
    setCart(next);
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const loadUserScopedWishlist = useCallback(
    async (userId: string | null) => {
      try {
        const raw = localStorage.getItem(getScopedWishlistKey(userId));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const ids = parsed
              .map((entry) =>
                typeof entry === "object" && entry !== null
                  ? Number((entry as { id?: number }).id)
                  : Number(entry)
              )
              .filter((id) => !Number.isNaN(id));
            setWishlistIds(ids);
          } else {
            setWishlistIds([]);
          }
        } else {
          setWishlistIds([]);
        }
      } catch {
        setWishlistIds([]);
      }

      if (supabase && userId) {
        const { data, error } = await supabase
          .from("wishlists")
          .select("product_id")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        if (!error && Array.isArray(data)) {
          const dbIds = data
            .map((row) => Number(row.product_id))
            .filter((id) => !Number.isNaN(id));
          setWishlistIds(dbIds);
        }
      }
    },
    []
  );

  const syncStorefrontFromSupabase = useCallback(async () => {
    try {
      const remote = await fetchStoreDataFromSupabase();
      if (!remote) return;

      if (remote.banner?.bannerImage) {
        setBannerImage(remote.banner.bannerImage);
      }
      if (remote.banner?.bannerTitle) {
        setBannerTitle(remote.banner.bannerTitle);
      }
      if (remote.banner?.bannerSubtitle) {
        setBannerSubtitle(remote.banner.bannerSubtitle);
      }
      if (Array.isArray(remote.collections) && remote.collections.length > 0) {
        setCollections(remote.collections);
      }
      if (Array.isArray(remote.products) && remote.products.length > 0) {
        setProducts(remote.products);
      }
      if (Array.isArray(remote.fanzScreens) && remote.fanzScreens.length > 0) {
        setFanzScreens(remote.fanzScreens);
      }

      const enabledNow =
        typeof remote.midBannerEnabled === "boolean"
          ? remote.midBannerEnabled
          : readMidBannerEnabled();
      setMidBannerEnabled(enabledNow);

      if (!enabledNow) {
        setMidBannerImage("");
        setMidBannerFailed(false);
        return;
      }

      if (remote.midBannerImage && remote.midBannerImage.trim()) {
        setMidBannerImage(
          resolveMediaUrl(remote.midBannerImage.trim(), "/mid-banner.png")
        );
        setMidBannerFailed(false);
      } else if (supabase) {
        const { data: settingsRow } = await supabase
          .from("store_settings")
          .select("mid_banner_image, fanz_screens")
          .eq("id", "main")
          .maybeSingle();

        const typedRow = settingsRow as {
          mid_banner_image?: string | null;
          fanz_screens?: unknown;
        } | null;

        if (typedRow?.mid_banner_image && typedRow.mid_banner_image.trim()) {
          const resolvedMid = resolveMediaUrl(
            typedRow.mid_banner_image.trim(),
            "/mid-banner.png"
          );
          setMidBannerImage(resolvedMid);
          setMidBannerFailed(false);
          try {
            localStorage.setItem(
              MID_BANNER_STORAGE_KEY,
              typedRow.mid_banner_image.trim()
            );
          } catch {
            // ignore storage errors
          }
        }

        if (typedRow?.fanz_screens) {
          const normalizedFanZ = normalizeFanZScreens(typedRow.fanz_screens);
          if (normalizedFanZ.length > 0) {
            setFanzScreens(normalizedFanZ);
            try {
              localStorage.setItem(
                FANZ_VIDEOS_STORAGE_KEY,
                JSON.stringify(normalizedFanZ)
              );
            } catch {
              // ignore storage errors
            }
          }
        }
      }
    } catch (err) {
      console.warn("Supabase store data sync fallback:", err);
    }
  }, []);

  useEffect(() => {
    const enabledInitial = readMidBannerEnabled();
    setMidBannerEnabled(enabledInitial);

    // 1. Fast paint from localStorage cache if available
    const cached = getCachedStoreData();
    if (cached) {
      if (cached.banner?.bannerImage) setBannerImage(cached.banner.bannerImage);
      if (cached.banner?.bannerTitle) setBannerTitle(cached.banner.bannerTitle);
      if (cached.banner?.bannerSubtitle) {
        setBannerSubtitle(cached.banner.bannerSubtitle);
      }
      if (Array.isArray(cached.collections) && cached.collections.length > 0) {
        setCollections(cached.collections);
      }
      if (Array.isArray(cached.products) && cached.products.length > 0) {
        setProducts(cached.products);
      }
      if (
        enabledInitial &&
        cached.midBannerImage &&
        cached.midBannerImage.trim()
      ) {
        setMidBannerImage(
          resolveMediaUrl(cached.midBannerImage.trim(), "/mid-banner.png")
        );
      } else if (!enabledInitial) {
        setMidBannerImage("");
      }
      if (Array.isArray(cached.fanzScreens) && cached.fanzScreens.length > 0) {
        setFanzScreens(cached.fanzScreens);
      }
    }

    try {
      const savedMid = localStorage.getItem(MID_BANNER_STORAGE_KEY);
      if (enabledInitial && savedMid && savedMid.trim()) {
        setMidBannerImage(resolveMediaUrl(savedMid.trim(), "/mid-banner.png"));
        setMidBannerFailed(false);
      }
      const savedFanZ = localStorage.getItem(FANZ_VIDEOS_STORAGE_KEY);
      if (savedFanZ) {
        const parsedFanZ = normalizeFanZScreens(savedFanZ);
        if (parsedFanZ.length > 0) {
          setFanzScreens(parsedFanZ);
        }
      }
    } catch {
      // ignore storage errors
    }

    // 2. Always fetch authoritative data from Supabase & update localStorage
    void syncStorefrontFromSupabase();

    // 3. Listen for same-tab & cross-tab updates
    const handleMidBannerLocalUpdate = () => {
      const enabled = readMidBannerEnabled();
      setMidBannerEnabled(enabled);
      if (!enabled) {
        setMidBannerImage("");
        setMidBannerFailed(false);
        return;
      }
      try {
        const latestMid = localStorage.getItem(MID_BANNER_STORAGE_KEY);
        if (latestMid && latestMid.trim()) {
          setMidBannerImage(
            resolveMediaUrl(latestMid.trim(), "/mid-banner.png")
          );
          setMidBannerFailed(false);
        } else {
          setMidBannerImage("/mid-banner.png");
        }
      } catch {
        // ignore
      }
    };

    const handleFanZLocalUpdate = () => {
      try {
        const latestFanZ = localStorage.getItem(FANZ_VIDEOS_STORAGE_KEY);
        if (latestFanZ) {
          setFanzScreens(normalizeFanZScreens(latestFanZ));
        }
      } catch {
        // ignore
      }
    };

    const handleStorageEvent = () => {
      handleMidBannerLocalUpdate();
      handleFanZLocalUpdate();
    };

    window.addEventListener(
      "growmore-mid-banner-updated",
      handleMidBannerLocalUpdate
    );
    window.addEventListener("growmore-fanz-updated", handleFanZLocalUpdate);
    window.addEventListener("storage", handleStorageEvent);

    if (!supabase) {
      return () => {
        window.removeEventListener(
          "growmore-mid-banner-updated",
          handleMidBannerLocalUpdate
        );
        window.removeEventListener(
          "growmore-fanz-updated",
          handleFanZLocalUpdate
        );
        window.removeEventListener("storage", handleStorageEvent);
      };
    }

    const client = supabase;
    const channel = client
      .channel("glowmore-home-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "store_settings" },
        () => {
          void syncStorefrontFromSupabase();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => {
          void syncStorefrontFromSupabase();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "collections" },
        () => {
          void syncStorefrontFromSupabase();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener(
        "growmore-mid-banner-updated",
        handleMidBannerLocalUpdate
      );
      window.removeEventListener(
        "growmore-fanz-updated",
        handleFanZLocalUpdate
      );
      window.removeEventListener("storage", handleStorageEvent);
      client.removeChannel(channel);
    };
  }, [syncStorefrontFromSupabase]);

  useEffect(() => {
    if (!supabase) {
      void loadUserScopedWishlist(null);
      return;
    }

    supabase.auth.getUser().then(({ data }) => {
      const uid = data.user?.id ?? null;
      setActiveUserId(uid);
      void loadUserScopedWishlist(uid);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const uid = session?.user?.id ?? null;
        setActiveUserId(uid);
        void loadUserScopedWishlist(uid);
      }
    );

    const handleExternalWishlistUpdate = () => {
      void loadUserScopedWishlist(activeUserId);
    };

    window.addEventListener(
      "glowmore-wishlist-updated",
      handleExternalWishlistUpdate
    );

    return () => {
      listener.subscription.unsubscribe();
      window.removeEventListener(
        "glowmore-wishlist-updated",
        handleExternalWishlistUpdate
      );
    };
  }, [activeUserId, loadUserScopedWishlist]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCategory =
        selectedCollection === "All" ||
        selectedCollection === "" ||
        p.category.toLowerCase() === selectedCollection.toLowerCase();
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [products, selectedCollection, searchQuery]);

  const handleSelectCollection = (category: string) => {
    setSelectedCollection(category);
    if (!category || category === "All") {
      router.push("/collections/all");
    } else {
      router.push(`/collections/${slugify(category)}`);
    }
  };

  const toggleWishlist = async (id: number) => {
    const exists = wishlistIds.includes(id);
    const nextIds = exists
      ? wishlistIds.filter((x) => x !== id)
      : [...wishlistIds, id];

    setWishlistIds(nextIds);

    const savedProducts = nextIds
      .map((pid) => products.find((p) => Number(p.id) === Number(pid)))
      .filter((p): p is Product => Boolean(p));

    try {
      localStorage.setItem(
        getScopedWishlistKey(activeUserId),
        JSON.stringify(savedProducts)
      );
    } catch {
      // ignore storage errors
    }

    window.dispatchEvent(new Event("glowmore-wishlist-updated"));

    if (supabase && activeUserId) {
      if (exists) {
        await supabase
          .from("wishlists")
          .delete()
          .eq("user_id", activeUserId)
          .eq("product_id", id);
      } else {
        await supabase
          .from("wishlists")
          .upsert({ user_id: activeUserId, product_id: id });
      }
    }
  };

  const addToCart = (product: Product) => {
    const existing = cart.find((item) => item.product.id === product.id);
    const next = existing
      ? cart.map((item) =>
          item.product.id === product.id
            ? { ...item, qty: item.qty + 1 }
            : item
        )
      : [...cart, { product, qty: 1 }];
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

  return (
    <div
      style={{
        background:
          "radial-gradient(circle at 50% 0%, #222d47 0%, #151b2b 55%, #111624 100%)",
      }}
      className="min-h-screen text-slate-100 flex flex-col"
    >
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetHome={() => {
          setSelectedCollection("All");
          setSearchQuery("");
        }}
        onOpenCart={() => setCartOpen(true)}
        wishlistCount={wishlistIds.length}
        totalItems={totalItems}
        selectedCollection={selectedCollection}
        onSelectCollection={handleSelectCollection}
        collections={collections}
        products={products}
        onAddToCart={addToCart}
      />

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 space-y-10 flex-1">
        <HeroBanner
          bannerImage={bannerImage}
          bannerTitle={bannerTitle}
          bannerSubtitle={bannerSubtitle}
          isSupabaseConfigured={isSupabaseConfigured}
        />

        <CollectionsRow
          collections={collections}
          selectedCollection={selectedCollection}
          onSelectCollection={handleSelectCollection}
        />

        {midBannerEnabled && (
          <section aria-label="Featured Store Banner" className="w-full">
            <Link
              href="/collections/all"
              style={{
                background:
                  "linear-gradient(125deg, #090D16 0%, #111827 50%, #090D16 100%)",
              }}
              className="group relative flex items-center justify-center w-full rounded-2xl overflow-hidden border border-slate-700/80 hover:border-[#38BDF8] shadow-[0_14px_36px_rgba(0,0,0,0.5)] transition-all duration-300"
            >
              {midBannerImage && !midBannerFailed ? (
                isVideoUrl(midBannerImage) ? (
                  <video
                    src={midBannerImage}
                    muted
                    loop
                    autoPlay
                    playsInline
                    onError={() => setMidBannerFailed(true)}
                    className="w-full max-h-[200px] sm:max-h-[280px] lg:max-h-[340px] object-contain block group-hover:scale-[1.01] transition-transform duration-500"
                  />
                ) : (
                  <img
                    src={midBannerImage}
                    alt="GlowMore Audio & Accessories Special Offers"
                    onError={() => setMidBannerFailed(true)}
                    className="w-full max-h-[200px] sm:max-h-[280px] lg:max-h-[340px] object-contain block group-hover:scale-[1.01] transition-transform duration-500"
                  />
                )
              ) : (
                <div className="w-full min-h-[220px] sm:min-h-[280px] lg:min-h-[320px] px-6 sm:px-14 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <span className="inline-block text-xs font-extrabold uppercase tracking-wider px-3.5 py-1.5 rounded-full bg-white/10 text-[#38BDF8] border border-[#38BDF8]/30">
                      GLOWMORE AUDIO &amp; ACCESSORIES
                    </span>
                    <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                      Next-Gen Wireless Sound &amp; Fast Charging Gear
                    </h2>
                    <p className="text-xs sm:text-base text-slate-200/90">
                      Free Delivery Across Pakistan on Orders Above Rs. 2,500 •
                      Cash on Delivery Available
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-white text-[#131A2C] group-hover:bg-[#38BDF8] group-hover:text-slate-950 text-xs sm:text-base font-extrabold shadow-xl transition shrink-0">
                    <span>Shop Now</span>
                    <span>→</span>
                  </span>
                </div>
              )}
            </Link>
          </section>
        )}

        <ProductGrid
          products={filteredProducts}
          selectedCollection={selectedCollection}
          onSelectCollection={handleSelectCollection}
          onResetFilters={() => {
            setSelectedCollection("All");
            setSearchQuery("");
          }}
          wishlistIds={wishlistIds}
          onToggleWishlist={toggleWishlist}
          onAddToCart={addToCart}
          fanzScreens={fanzScreens}
        />

        <LatestNewsSlider products={products} />
      </main>

      <StoreFooter />

      <CartAndCheckout
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={updateQty}
        onClearCart={() => persistCart([])}
        catalogProducts={products}
        onAddToCart={addToCart}
      />
    </div>
  );
}