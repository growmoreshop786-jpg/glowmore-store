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

const MID_BANNER_STORAGE_KEY = "growmore_mid_banner_v1";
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

export default function GlowMoreHomePage() {
  const router = useRouter();

  const [bannerImage, setBannerImage] = useState("/banner.png");
  const [bannerTitle, setBannerTitle] = useState("Premium Mobile Accessories");
  const [bannerSubtitle, setBannerSubtitle] = useState(
    "Stylish. Durable. Always with You."
  );

  const [midBannerImage, setMidBannerImage] = useState<string>("/mid-banner.png");
  const [midBannerFailed, setMidBannerFailed] = useState<boolean>(false);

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

  useEffect(() => {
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
    }

    try {
      const savedMid = localStorage.getItem(MID_BANNER_STORAGE_KEY);
      if (savedMid && savedMid.trim()) {
        setMidBannerImage(resolveMediaUrl(savedMid.trim(), "/mid-banner.png"));
        setMidBannerFailed(false);
      }
    } catch {
      // ignore storage errors
    }

    let active = true;
    (async () => {
      try {
        const remote = await fetchStoreDataFromSupabase();
        if (!active || !remote) return;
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

        if (supabase) {
          const { data: settingsRow } = await supabase
            .from("store_settings")
            .select("*")
            .eq("id", "main")
            .maybeSingle();

          const remoteMid = (
            settingsRow as { mid_banner_image?: string | null } | null
          )?.mid_banner_image;

          if (active && remoteMid && remoteMid.trim()) {
            setMidBannerImage(
              resolveMediaUrl(remoteMid.trim(), "/mid-banner.png")
            );
            setMidBannerFailed(false);
          }
        }
      } catch (err) {
        console.warn("Supabase store data sync fallback:", err);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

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