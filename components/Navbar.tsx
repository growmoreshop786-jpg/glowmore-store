"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { Product, CollectionItem } from "@/data/storeData";
import { resolveMediaUrl } from "@/data/storeConfig";
import AccountModal, { CustomerProfileData } from "@/components/AccountModal";
import WishlistDrawer from "@/components/WishlistDrawer";

interface NavbarProps {
  searchQuery?: string;
  onSearchChange: (value: string) => void;
  onResetHome: () => void;
  onOpenCart: () => void;
  onOpenWishlist?: () => void;
  wishlistCount: number;
  totalItems: number;
  selectedCollection?: string;
  onSelectCollection?: (col: string) => void;
  collections?: CollectionItem[];
  products?: Product[];
  onAddToCart?: (product: Product) => void;
}

type NavTabKey = "home" | "products" | "collections" | "contact" | null;

const SALE_CAMPAIGN_STORAGE_KEY = "growmore_sale_campaign_v1";
const GUEST_WISHLIST_KEY = "glowmore_wishlist_guest";

const DEFAULT_PRODUCT_MENU: { label: string; filterValue: string }[] = [
  { label: "POWER BANKS", filterValue: "Power Banks" },
  { label: "EARBUDS", filterValue: "Earbuds & Headphones" },
  { label: "HEADPHONES", filterValue: "Earbuds & Headphones" },
  { label: "SMART WATCHES", filterValue: "Smart Watches" },
  { label: "WALL CHARGERS", filterValue: "Chargers & Cables" },
  { label: "DATA CABLES", filterValue: "Chargers & Cables" },
  { label: "PHONE CASES", filterValue: "Phone Cases" },
  { label: "SCREEN PROTECTORS", filterValue: "Screen Protectors" },
  { label: "PHONE HOLDERS", filterValue: "Phone Holders" },
  { label: "GAMING ACCESSORIES", filterValue: "Gaming Accessories" },
  { label: "ALL PRODUCTS", filterValue: "All" },
];

const INSPIRATION_TAGS = [
  "Earbuds",
  "Power Bank",
  "Fast Charger",
  "Smart Watch",
  "Phone Case",
  "Gaming",
];

function slugify(text: string): string {
  return (text ?? "")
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

function readSavedSaleButtonLabel(): string {
  if (typeof window === "undefined") return "11.11";
  try {
    const raw = localStorage.getItem(SALE_CAMPAIGN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { buttonLabel?: string };
      if (parsed?.buttonLabel && parsed.buttonLabel.trim()) {
        return parsed.buttonLabel.trim().toUpperCase();
      }
    }
  } catch {
    // ignore storage errors
  }
  return "11.11";
}

function getScopedWishlistKey(userId?: string | null): string {
  return userId ? `glowmore_wishlist_${userId}` : GUEST_WISHLIST_KEY;
}

function buildProductFromEntry(
  entry: unknown,
  idx: number,
  catalog: Product[]
): Product | null {
  const safeCatalog = Array.isArray(catalog) ? catalog : [];

  if (typeof entry === "number" || typeof entry === "string") {
    const numId = Number(entry);
    if (Number.isNaN(numId)) return null;
    const matched = safeCatalog.find((p) => Number(p.id) === numId);
    if (matched) return matched;
    return {
      id: numId,
      name: `Saved Item #${numId}`,
      subtitle: "",
      category: "Accessories",
      originalPrice: 0,
      salePrice: 0,
      reviews: 0,
      emoji: "🎧",
      imagePath: "",
      bgTone: "bg-[#F3F4F6]",
    } as Product;
  }

  if (entry && typeof entry === "object") {
    const obj = entry as Partial<Product> & {
      productId?: number;
      title?: string;
      price?: number;
      image?: string;
    };
    const id = Number(obj.id ?? obj.productId ?? idx + 1);
    const matched = safeCatalog.find((p) => Number(p.id) === id);
    return {
      id,
      name: String(obj.name ?? obj.title ?? matched?.name ?? "Saved Product"),
      subtitle: String(obj.subtitle ?? matched?.subtitle ?? ""),
      category: String(obj.category ?? matched?.category ?? "Accessories"),
      originalPrice: Number(
        obj.originalPrice ??
          obj.price ??
          obj.salePrice ??
          matched?.originalPrice ??
          0
      ),
      salePrice: Number(obj.salePrice ?? obj.price ?? matched?.salePrice ?? 0),
      reviews: Number(obj.reviews ?? matched?.reviews ?? 12),
      badge: obj.badge ?? matched?.badge,
      emoji: String(obj.emoji ?? matched?.emoji ?? "🎧"),
      imagePath: obj.imagePath ?? obj.image ?? matched?.imagePath ?? "",
      bgTone: String(obj.bgTone ?? matched?.bgTone ?? "bg-[#F3F4F6]"),
    } as Product;
  }

  return null;
}

function readScopedWishlistItems(
  userId: string | null,
  catalog: Product[]
): Product[] {
  if (typeof window === "undefined") return [];
  const key = getScopedWishlistKey(userId);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry, idx) => buildProductFromEntry(entry, idx, catalog))
      .filter((item): item is Product => item !== null);
  } catch {
    return [];
  }
}

function writeScopedWishlistItems(
  userId: string | null,
  items: Product[]
): void {
  if (typeof window === "undefined") return;
  const key = getScopedWishlistKey(userId);
  const serialized = JSON.stringify(items);
  try {
    localStorage.setItem(key, serialized);
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event("growmore-wishlist-updated"));
  window.dispatchEvent(new Event("glowmore-wishlist-updated"));
}

export default function Navbar({
  searchQuery = "",
  onSearchChange,
  onResetHome,
  onOpenCart,
  onOpenWishlist,
  wishlistCount,
  totalItems,
  selectedCollection = "All",
  collections = [],
  products = [],
  onAddToCart,
}: NavbarProps) {
  const router = useRouter();
  const safeSearchQuery = searchQuery ?? "";
  const [saleButtonLabel, setSaleButtonLabel] = useState<string>(() =>
    readSavedSaleButtonLabel()
  );
  const [productsMenuOpen, setProductsMenuOpen] = useState(false);
  const [searchDrawerOpen, setSearchDrawerOpen] = useState(false);
  const [wishlistDrawerOpen, setWishlistDrawerOpen] = useState(false);
  const [wishlistItems, setWishlistItems] = useState<Product[]>([]);
  const [wishlistNotice, setWishlistNotice] = useState<string | null>(null);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<"login" | "register">(
    "login"
  );
  const [loggedInUser, setLoggedInUser] = useState<User | null>(null);
  const [loggedInLabel, setLoggedInLabel] = useState<string | null>(null);

  const [hoveredNav, setHoveredNav] = useState<NavTabKey>(null);
  const [clickedNav, setClickedNav] = useState<NavTabKey>("home");
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
    opacity: number;
  }>({ left: 0, width: 0, opacity: 0 });

  const navContainerRef = useRef<HTMLElement | null>(null);
  const navItemRefs = useRef<
    Record<Exclude<NavTabKey, null>, HTMLElement | null>
  >({
    home: null,
    products: null,
    collections: null,
    contact: null,
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const productsDropdownRef = useRef<HTMLDivElement | null>(null);

  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;

  const activeUserId = loggedInUser?.id ?? null;
  const activeUserIdRef = useRef<string | null>(activeUserId);
  activeUserIdRef.current = activeUserId;

  const lastDbSyncedUserRef = useRef<string | null>(null);

  const showWishlistNotice = useCallback((message: string) => {
    setWishlistNotice(message);
  }, []);

  useEffect(() => {
    if (!wishlistNotice) return;
    const timer = setTimeout(() => {
      setWishlistNotice(null);
    }, 2500);
    return () => clearTimeout(timer);
  }, [wishlistNotice]);

  const syncWishlist = useCallback(
    async (overrideUserId?: string | null, fetchRemote = false) => {
      const targetUserId =
        overrideUserId !== undefined ? overrideUserId : activeUserIdRef.current;
      const localItems = readScopedWishlistItems(
        targetUserId,
        productsRef.current
      );
      setWishlistItems(localItems);

      if (!supabase || !targetUserId) {
        lastDbSyncedUserRef.current = null;
        return;
      }

      if (!fetchRemote && lastDbSyncedUserRef.current === targetUserId) {
        return;
      }

      lastDbSyncedUserRef.current = targetUserId;

      const { data, error } = await supabase
        .from("wishlists")
        .select("product_id")
        .eq("user_id", targetUserId)
        .order("created_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        const dbItems = data
          .map((row, idx) =>
            buildProductFromEntry(row.product_id, idx, productsRef.current)
          )
          .filter((item): item is Product => item !== null);
        setWishlistItems(dbItems);
        try {
          localStorage.setItem(
            getScopedWishlistKey(targetUserId),
            JSON.stringify(dbItems)
          );
        } catch {
          // ignore storage errors
        }
      }
    },
    []
  );

  useEffect(() => {
    const syncSaleLabel = () => {
      setSaleButtonLabel(readSavedSaleButtonLabel());
    };

    const handleWishlistEvent = () => {
      void syncWishlist(activeUserIdRef.current, false);
    };

    syncSaleLabel();
    void syncWishlist(activeUserIdRef.current, false);
    window.addEventListener("storage", syncSaleLabel);
    window.addEventListener("storage", handleWishlistEvent);
    window.addEventListener("growmore-campaign-updated", syncSaleLabel);
    window.addEventListener("growmore-wishlist-updated", handleWishlistEvent);
    window.addEventListener("glowmore-wishlist-updated", handleWishlistEvent);
    return () => {
      window.removeEventListener("storage", syncSaleLabel);
      window.removeEventListener("storage", handleWishlistEvent);
      window.removeEventListener("growmore-campaign-updated", syncSaleLabel);
      window.removeEventListener("growmore-wishlist-updated", handleWishlistEvent);
      window.removeEventListener("glowmore-wishlist-updated", handleWishlistEvent);
    };
  }, [syncWishlist]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    const applyUserState = (u: User | null, shouldFetchRemote: boolean) => {
      if (!active) return;
      setLoggedInUser((prev) => {
        if (prev?.id === u?.id && prev?.email === u?.email) {
          return prev;
        }
        return u;
      });
      if (u) {
        const metaName =
          (u.user_metadata?.full_name as string | undefined) ||
          u.email?.split("@")[0] ||
          "Account";
        setLoggedInLabel(metaName);
      } else {
        setLoggedInLabel(null);
      }
      void syncWishlist(u?.id ?? null, shouldFetchRemote);
    };

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        applyUserState(data.session?.user ?? null, true);
      })
      .catch(() => {
        // ignore auth session error
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        if (event === "TOKEN_REFRESHED") return;
        const u = session?.user ?? null;
        const shouldFetchRemote =
          event === "SIGNED_IN" ||
          event === "USER_UPDATED" ||
          lastDbSyncedUserRef.current !== (u?.id ?? null);
        applyUserState(u, shouldFetchRemote);
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [syncWishlist]);

  useEffect(() => {
    if (searchDrawerOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [searchDrawerOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        productsDropdownRef.current &&
        !productsDropdownRef.current.contains(e.target as Node)
      ) {
        setProductsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const targetUnderlineKey: NavTabKey = hoveredNav ?? clickedNav;

  useEffect(() => {
    const updateIndicator = () => {
      if (!targetUnderlineKey || !navContainerRef.current) {
        setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
        return;
      }
      const targetEl = navItemRefs.current[targetUnderlineKey];
      if (!targetEl) {
        setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
        return;
      }
      const containerRect = navContainerRef.current.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      setIndicatorStyle({
        left: targetRect.left - containerRect.left,
        width: targetRect.width,
        opacity: 1,
      });
    };

    updateIndicator();
    window.addEventListener("resize", updateIndicator);
    return () => window.removeEventListener("resize", updateIndicator);
  }, [targetUnderlineKey, productsMenuOpen]);

  const productMenuItems = useMemo(() => {
    if (collections && collections.length > 0) {
      const dynamicItems = collections.map((c) => ({
        label: (c.label ?? "").toUpperCase(),
        filterValue: c.filterValue ?? "All",
      }));
      return [...dynamicItems, { label: "ALL PRODUCTS", filterValue: "All" }];
    }
    return DEFAULT_PRODUCT_MENU;
  }, [collections]);

  const handleGoHome = () => {
    setClickedNav("home");
    onResetHome();
    setProductsMenuOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleAccountClick = () => {
    if (loggedInUser) {
      router.push("/account");
      return;
    }
    setAccountModalMode("login");
    setAccountModalOpen(true);
  };

  const handleAccountStateSync = (
    u: User | null,
    profile: CustomerProfileData | null
  ) => {
    setLoggedInUser(u);
    if (!u) {
      setLoggedInLabel(null);
      lastDbSyncedUserRef.current = null;
      void syncWishlist(null, false);
      return;
    }
    setLoggedInLabel(
      profile?.fullName ||
        (u.user_metadata?.full_name as string | undefined) ||
        u.email?.split("@")[0] ||
        "Account"
    );
    void syncWishlist(u.id, true);
  };

  const handleOpenWishlistDrawer = () => {
    void syncWishlist(activeUserIdRef.current, false);
    if (onOpenWishlist) {
      onOpenWishlist();
    }
    setWishlistDrawerOpen(true);
  };

  const handleRemoveFromWishlist = async (productId: number) => {
    const next = wishlistItems.filter((item) => item.id !== productId);
    setWishlistItems(next);
    writeScopedWishlistItems(activeUserId, next);
    showWishlistNotice("Removed from your wishlist");

    if (supabase && activeUserId) {
      await supabase
        .from("wishlists")
        .delete()
        .eq("user_id", activeUserId)
        .eq("product_id", productId);
    }
  };

  const displayedWishlistCount =
    wishlistItems.length > 0 || activeUserId !== null
      ? wishlistItems.length
      : wishlistCount;

  const searchResults = useMemo(() => {
    const q = safeSearchQuery.trim().toLowerCase();
    if (!q) return [];
    const safeProducts = Array.isArray(products) ? products : [];
    return safeProducts.filter(
      (p) =>
        (p.name ?? "").toLowerCase().includes(q) ||
        (p.subtitle ?? "").toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q)
    );
  }, [products, safeSearchQuery]);

  return (
    <>
      <style jsx global>{`
        @keyframes gmSingleSlowGlide {
          0% {
            transform: translateX(12%);
          }
          50% {
            transform: translateX(-12%);
          }
          100% {
            transform: translateX(12%);
          }
        }
        .gm-single-slow-glide {
          animation: gmSingleSlowGlide 24s ease-in-out infinite;
          will-change: transform;
        }
        .gm-single-slow-glide:hover {
          animation-play-state: paused;
        }
      `}</style>

      {/* 1. Single Slowly Gliding Top Announcement Bar */}
      <div
        style={{
          background:
            "linear-gradient(90deg, #0A0F1D 0%, #132654 50%, #0A0F1D 100%)",
        }}
        className="w-full text-slate-100 text-[11px] sm:text-xs py-2.5 px-4 border-b border-blue-400/30 overflow-hidden select-none"
      >
        <div className="gm-single-slow-glide max-w-[1440px] mx-auto flex items-center justify-center gap-8 whitespace-nowrap font-bold tracking-wide">
          <span>
            Free Delivery Across Pakistan on Orders Above{" "}
            <strong className="text-[#38BDF8]">Rs. 2,500!</strong>
          </span>
          <span className="text-blue-400/45 hidden sm:inline">•</span>
          <span className="hidden sm:inline">
            Cash on Delivery (COD) Available
          </span>
          <span className="text-blue-400/45 hidden lg:inline">•</span>
          <span className="hidden lg:inline text-[#38BDF8]">
            Up to 70% OFF on Selected Items
          </span>
        </div>
      </div>

      {/* 2. Lighter / Clearly Visible Rounded Pill Navigation Bar */}
      <div className="sticky top-2.5 z-40 max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3 pb-1">
        <header
          style={{
            background:
              "linear-gradient(180deg, rgba(30, 38, 56, 0.96) 0%, rgba(21, 27, 41, 0.97) 100%)",
          }}
          className="w-full backdrop-blur-md border border-slate-600/80 ring-1 ring-inset ring-white/10 rounded-full shadow-[0_12px_34px_rgba(0,0,0,0.65),0_0_24px_rgba(56,189,248,0.08)] px-4 sm:px-7 py-2.5 flex items-center justify-between gap-4"
        >
          {/* Left: GlowMore Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/"
              onClick={handleGoHome}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <img
                src="/website_logo.png"
                alt="GlowMore"
                className="h-14 sm:h-16 w-auto max-w-[260px] object-contain"
              />
            </Link>
          </div>

          {/* Center: Navigation Links + Sliding Underline */}
          <nav
            ref={navContainerRef}
            onMouseLeave={() => setHoveredNav(null)}
            aria-label="Primary Menu"
            className="relative hidden lg:flex items-center gap-8 xl:gap-11 text-[13px] font-bold tracking-wide text-slate-100"
          >
            <Link
              ref={(el) => {
                navItemRefs.current.home = el;
              }}
              href="/"
              onMouseEnter={() => setHoveredNav("home")}
              onClick={handleGoHome}
              className={`py-1.5 cursor-pointer transition-colors ${
                targetUnderlineKey === "home"
                  ? "text-[#38BDF8]"
                  : "text-slate-100 hover:text-[#38BDF8]"
              }`}
            >
              HOME
            </Link>

            <div
              ref={productsDropdownRef}
              onMouseEnter={() => setHoveredNav("products")}
              className="relative"
            >
              <button
                ref={(el) => {
                  navItemRefs.current.products = el;
                }}
                type="button"
                onClick={() => {
                  setClickedNav("products");
                  setProductsMenuOpen((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 py-1.5 px-1.5 rounded-lg cursor-pointer transition-colors ${
                  targetUnderlineKey === "products" || productsMenuOpen
                    ? "text-[#38BDF8]"
                    : "text-slate-100 hover:text-[#38BDF8]"
                }`}
              >
                <span>PRODUCTS</span>
                <span
                  className={`text-xs transition-transform duration-200 ${
                    productsMenuOpen
                      ? "rotate-180 text-[#38BDF8]"
                      : "text-slate-300"
                  }`}
                >
                  ⌄
                </span>
              </button>

              {productsMenuOpen && (
                <div className="absolute left-0 mt-3 w-64 bg-[#171D2B] border border-slate-600/80 rounded-2xl shadow-[0_16px_38px_rgba(0,0,0,0.8)] py-2.5 z-50 max-h-[75vh] overflow-y-auto">
                  {productMenuItems.map((item, index) => {
                    const isAll = item.filterValue === "All";
                    const href = isAll
                      ? "/collections/all"
                      : `/collections/${slugify(item.filterValue)}`;
                    const isSelected =
                      !isAll &&
                      (selectedCollection ?? "").toLowerCase() ===
                        item.filterValue.toLowerCase();

                    return (
                      <div key={`${item.label}-${index}`}>
                        {isAll && (
                          <div className="my-1.5 border-t border-slate-700" />
                        )}
                        <Link
                          href={href}
                          onClick={() => {
                            setClickedNav("products");
                            setProductsMenuOpen(false);
                          }}
                          className={`w-full text-left px-5 py-2.5 text-xs font-semibold tracking-wider uppercase flex items-center justify-between cursor-pointer transition ${
                            isSelected
                              ? "bg-blue-950/80 text-[#38BDF8] font-extrabold"
                              : "text-slate-200 hover:bg-[#222B3F] hover:text-[#38BDF8]"
                          }`}
                        >
                          <span>{item.label}</span>
                          <span className="text-slate-400 text-[11px]">→</span>
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              href="/sale"
              suppressHydrationWarning
              onMouseEnter={() => setHoveredNav(null)}
              onClick={() => setClickedNav(null)}
              className="mx-1 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-extrabold tracking-wider shadow-[0_0_18px_rgba(37,99,235,0.55)] border border-[#38BDF8]/40 transition"
            >
              <span suppressHydrationWarning>{saleButtonLabel}</span>
            </Link>

            <Link
              ref={(el) => {
                navItemRefs.current.collections = el;
              }}
              href="/collections/all"
              onMouseEnter={() => setHoveredNav("collections")}
              onClick={() => setClickedNav("collections")}
              className={`py-1.5 transition-colors ${
                targetUnderlineKey === "collections"
                  ? "text-[#38BDF8]"
                  : "text-slate-100 hover:text-[#38BDF8]"
              }`}
            >
              COLLECTIONS
            </Link>

            <Link
              ref={(el) => {
                navItemRefs.current.contact = el;
              }}
              href="/contact"
              onMouseEnter={() => setHoveredNav("contact")}
              onClick={() => setClickedNav("contact")}
              className={`py-1.5 transition-colors ${
                targetUnderlineKey === "contact"
                  ? "text-[#38BDF8]"
                  : "text-slate-100 hover:text-[#38BDF8]"
              }`}
            >
              CONTACT
            </Link>

            <span
              aria-hidden="true"
              style={{
                transform: `translateX(${indicatorStyle.left}px)`,
                width: `${indicatorStyle.width}px`,
                opacity: indicatorStyle.opacity,
              }}
              className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full bg-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.85)] transition-all duration-250 ease-out"
            />
          </nav>

          {/* Right: Search Icon + Account + Wishlist + Cart */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0 text-slate-100">
            <button
              type="button"
              onClick={() => setSearchDrawerOpen(true)}
              aria-label="Search our site"
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-slate-100 hover:text-[#38BDF8] cursor-pointer transition"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="m20 20-3.5-3.5" />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleAccountClick}
              aria-label="Customer Account"
              className="h-9 px-2 rounded-full hover:bg-white/10 inline-flex items-center gap-1.5 text-slate-100 hover:text-[#38BDF8] cursor-pointer transition"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="8" r="4" />
                <path
                  strokeLinecap="round"
                  d="M4 20c1.8-3.8 5-5.5 8-5.5s6.2 1.7 8 5.5"
                />
              </svg>
              {loggedInUser && loggedInLabel && (
                <span className="hidden md:inline text-xs font-bold max-w-[95px] truncate text-[#38BDF8]">
                  {loggedInLabel}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenWishlistDrawer}
              aria-label="Wishlist"
              className="relative w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-slate-100 hover:text-[#38BDF8] cursor-pointer transition"
            >
              <svg
                className="w-5 h-5"
                fill={displayedWishlistCount > 0 ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 20.5s-7.5-4.7-7.5-10.2A4.3 4.3 0 0 1 8.8 6c1.5 0 2.6.8 3.2 1.8C12.6 6.8 13.7 6 15.2 6a4.3 4.3 0 0 1 4.3 4.3c0 5.5-7.5 10.2-7.5 10.2Z"
                />
              </svg>
              <span className="absolute -top-0.5 -right-0.5 bg-[#2563EB] text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                {displayedWishlistCount}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label="Open Cart"
              className="relative w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-slate-100 hover:text-[#38BDF8] cursor-pointer transition"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 8h12l1 12H5L6 8Z"
                />
                <path strokeLinecap="round" d="M9 8V6a3 3 0 0 1 6 0v2" />
              </svg>
              <span className="absolute -top-0.5 -right-0.5 bg-[#2563EB] text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                {totalItems}
              </span>
            </button>
          </div>
        </header>
      </div>

      {/* 2B. Separated Wishlist Drawer Component */}
      <WishlistDrawer
        open={wishlistDrawerOpen}
        onClose={() => setWishlistDrawerOpen(false)}
        items={wishlistItems}
        onRemove={(productId) => void handleRemoveFromWishlist(productId)}
        onAddToCart={
          onAddToCart
            ? (item) => {
                onAddToCart(item);
                showWishlistNotice("Added to your cart");
              }
            : undefined
        }
        onOpenCart={onOpenCart}
        totalCartItems={totalItems}
        notice={wishlistNotice}
        onDismissNotice={() => setWishlistNotice(null)}
      />

      {/* 3. Smooth Right-Sliding Search Drawer */}
      <div
        aria-hidden={!searchDrawerOpen}
        className={`fixed inset-0 z-50 transition-visibility duration-300 ${
          searchDrawerOpen
            ? "pointer-events-auto visible"
            : "pointer-events-none invisible"
        }`}
      >
        <div
          onClick={() => setSearchDrawerOpen(false)}
          className={`fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity duration-300 ease-out ${
            searchDrawerOpen ? "opacity-100" : "opacity-0"
          }`}
        />

        <aside
          className={`fixed top-0 right-0 h-full w-full max-w-md bg-[#121622] text-slate-100 shadow-2xl border-l border-slate-700 flex flex-col justify-between overflow-hidden transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            searchDrawerOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">Search our site</h2>
              <button
                type="button"
                onClick={() => setSearchDrawerOpen(false)}
                aria-label="Close Search"
                className="w-9 h-9 rounded-full hover:bg-[#1B2234] flex items-center justify-center text-slate-300 cursor-pointer transition"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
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

            <div className="flex items-center border border-slate-600 focus-within:border-[#38BDF8] rounded-xl px-3.5 py-2.5 bg-[#192030] transition">
              <svg
                className="w-4 h-4 text-slate-400 mr-2.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
              >
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search all products..."
                value={safeSearchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              {safeSearchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="text-xs font-semibold text-slate-300 hover:text-[#38BDF8] ml-2 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {!safeSearchQuery.trim() ? (
              <div className="space-y-4 pt-1">
                <h3 className="text-sm font-bold text-slate-200">
                  Need some inspiration?
                </h3>

                <div className="flex flex-wrap gap-2">
                  {INSPIRATION_TAGS.map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => onSearchChange(tag)}
                      className="px-3.5 py-1.5 rounded-full bg-[#192030] hover:bg-[#2563EB] border border-slate-600 text-slate-200 hover:text-white text-xs font-semibold cursor-pointer transition"
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                {products.length > 0 && (
                  <div className="pt-2 space-y-2.5">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Popular Products
                    </div>
                    <div className="space-y-2.5">
                      {products.slice(0, 6).map((p) => {
                        const imgSrc = p.imagePath
                          ? resolveMediaUrl(p.imagePath, "")
                          : "";
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-700 hover:border-[#38BDF8] bg-[#192030]/80 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-12 h-12 rounded-lg bg-white flex items-center justify-center overflow-hidden shrink-0">
                                {imgSrc ? (
                                  isVideoUrl(imgSrc) ? (
                                    <video
                                      src={imgSrc}
                                      muted
                                      loop
                                      autoPlay
                                      playsInline
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <img
                                      src={imgSrc}
                                      alt={p.name}
                                      className="w-full h-full object-contain p-1"
                                    />
                                  )
                                ) : (
                                  <span className="text-xl">{p.emoji}</span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">
                                  {p.name}
                                </div>
                                <div className="text-xs font-extrabold text-[#38BDF8] mt-0.5">
                                  Rs. {(p.salePrice ?? 0).toLocaleString()}
                                </div>
                              </div>
                            </div>

                            {onAddToCart && (
                              <button
                                type="button"
                                onClick={() => {
                                  onAddToCart(p);
                                  setSearchDrawerOpen(false);
                                }}
                                className="px-3 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                              >
                                + Add
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Matching products for{" "}
                    <strong className="text-white">
                      &ldquo;{safeSearchQuery}&rdquo;
                    </strong>
                  </span>
                  <span className="font-bold text-[#38BDF8]">
                    {searchResults.length} found
                  </span>
                </div>

                {searchResults.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border border-dashed border-slate-700 rounded-2xl">
                    <p className="text-sm font-semibold text-slate-300">
                      No matching products found
                    </p>
                    <p className="text-xs text-slate-400">
                      Try searching with a different product name or category.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {searchResults.map((p) => {
                      const imgSrc = p.imagePath
                        ? resolveMediaUrl(p.imagePath, "")
                        : "";
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-700 hover:border-[#38BDF8] bg-[#192030] transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-14 h-14 rounded-xl bg-white flex items-center justify-center overflow-hidden shrink-0 p-1">
                              {imgSrc ? (
                                isVideoUrl(imgSrc) ? (
                                  <video
                                    src={imgSrc}
                                    muted
                                    loop
                                    autoPlay
                                    playsInline
                                    className="w-full h-full object-cover rounded-lg"
                                  />
                                ) : (
                                  <img
                                    src={imgSrc}
                                    alt={p.name}
                                    className="w-full h-full object-contain"
                                  />
                                )
                              ) : (
                                <span className="text-2xl">{p.emoji}</span>
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-bold text-white truncate">
                                {p.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {p.category}
                              </div>
                              <div className="flex items-baseline gap-2 mt-0.5">
                                <span className="text-xs sm:text-sm font-black text-[#38BDF8]">
                                  Rs. {(p.salePrice ?? 0).toLocaleString()}
                                </span>
                                {(p.originalPrice ?? 0) > (p.salePrice ?? 0) && (
                                  <span className="text-[11px] text-slate-400 line-through">
                                    Rs. {(p.originalPrice ?? 0).toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {onAddToCart && (
                            <button
                              type="button"
                              onClick={() => {
                                onAddToCart(p);
                                setSearchDrawerOpen(false);
                              }}
                              className="px-3.5 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shrink-0 cursor-pointer"
                            >
                              Add
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-700 bg-[#0D1019] flex items-center justify-between gap-3">
            <Link
              href="/collections/all"
              onClick={() => setSearchDrawerOpen(false)}
              className="w-full text-center bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold py-3 rounded-full transition"
            >
              View All Products ({products.length}) →
            </Link>
          </div>
        </aside>
      </div>

      {/* Customer Account / Log In / Sign Up Modal */}
      <AccountModal
        open={accountModalOpen}
        initialMode={accountModalMode}
        onClose={() => setAccountModalOpen(false)}
        onAuthChange={handleAccountStateSync}
        onOpenCart={onOpenCart}
      />
    </>
  );
}