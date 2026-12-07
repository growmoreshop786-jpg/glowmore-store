"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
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
  saveCachedStoreData,
  uploadImageToR2,
  resolveMediaUrl,
  normalizeFanZScreens,
  FanZScreenSlot,
  OrderItem,
  MID_BANNER_STORAGE_KEY,
  FANZ_VIDEOS_STORAGE_KEY,
} from "@/data/storeConfig";

export type { FanZScreenSlot };

const ADMIN_PASSCODE = "basir369";
const COLLECTION_BANNERS_STORAGE_KEY = "growmore_collection_banners_v1";
const SALE_CAMPAIGN_STORAGE_KEY = "growmore_sale_campaign_v1";
const LATEST_NEWS_STORAGE_KEY = "growmore_latest_news_v1";
const NEWSLETTER_STORAGE_KEY = "growmore_newsletter_subscribers_v1";
export const APP_CONFIG_STORAGE_KEY = "growmore_app_download_config_v1";
export const MID_BANNER_ENABLED_STORAGE_KEY = "growmore_mid_banner_enabled_v1";

export interface GrowMoreAppConfig {
  downloadUrl: string;
  version: string;
  installNote: string;
}

const DEFAULT_APP_CONFIG: GrowMoreAppConfig = {
  downloadUrl: "",
  version: "v1.0.0",
  installNote:
    "Android phone ke camera se QR scan karein. Install karte waqt browser ko 'Allow from this source' permission dein.",
};

type AdminTab =
  | "products"
  | "collections"
  | "midbanner"
  | "news"
  | "fanz"
  | "sale"
  | "banner"
  | "app"
  | "orders"
  | "subscribers"
  | "messages";

type CollectionWithBanner = CollectionItem & {
  bannerImage?: string;
};

type ProductWithColors = Product & {
  colors?: string[];
  colorImages?: Record<string, string>;
};

interface AdminOrderRecord extends OrderItem {
  userId?: string | null;
  customerEmail?: string;
  address?: string;
  productImage?: string;
  selectedColor?: string;
  paymentMethod?: string;
  notes?: string;
  createdAt?: string;
}

interface SubscriberRecord {
  id: string;
  email: string;
  source: string;
  createdAt: string;
}

interface ContactMessageRecord {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  topic: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

interface SaleCampaignConfig {
  buttonLabel: string;
  pageTitle: string;
  subtitle: string;
  bannerImage: string;
  selectedProductIds: number[];
  selectedCollectionSlugs: string[];
}

export interface AdminNewsArticle {
  id: string;
  title: string;
  tag: string;
  readTime: string;
  image: string;
  summary: string;
  points: string[];
  ctaHref: string;
  ctaLabel: string;
}

const DEFAULT_SALE_CAMPAIGN: SaleCampaignConfig = {
  buttonLabel: "SUPER SALE",
  pageTitle: "Super Sale & Special Campaigns",
  subtitle: "Limited-time deals, discounted gadgets & featured collections.",
  bannerImage: "",
  selectedProductIds: [],
  selectedCollectionSlugs: [],
};

const DEFAULT_FANZ_SCREENS: FanZScreenSlot[] = [
  {
    slotIndex: 1,
    videoUrl: "",
    caption: "Everyday Gym & Power Backup",
    productId: null,
  },
  {
    slotIndex: 2,
    videoUrl: "",
    caption: "Crisp Sound on the Move",
    productId: null,
  },
  {
    slotIndex: 3,
    videoUrl: "",
    caption: "Fast Charge Anywhere You Go",
    productId: null,
  },
  {
    slotIndex: 4,
    videoUrl: "",
    caption: "Smart Style for Every Day",
    productId: null,
  },
];

const DEFAULT_NEWS_ARTICLES: AdminNewsArticle[] = [
  {
    id: "powerbank-comparison",
    title: "50,000mAh vs 20,000mAh Power Bank: Which One Should You Buy?",
    tag: "Buying Guide",
    readTime: "3 min read",
    image: "/news/powerbank-compare.jpg",
    summary:
      "Rozana safar, office ya load-shedding ke liye kaunsa power bank behtar rehta hai? Capacity, weight aur charging cycles ka asaan mawazna.",
    points: [
      "20,000mAh: Lightweight aur pocket-friendly, aik smartphone ko 3 se 4 martaba full charge karta hai.",
      "50,000mAh: Heavy users aur multi-device charging ke liye ideal — phones, earbuds aur tablets ko bar-bar charge karein.",
      "Hamesha 22.5W ya PD Fast Charging support aur built-in overcharge protection wala model chunein.",
    ],
    ctaHref: "/collections/power-banks",
    ctaLabel: "Explore Power Banks",
  },
  {
    id: "wireless-earbuds-guide",
    title: "Wireless Earbuds & Neckband User Guide: Pairing, Controls & Tips",
    tag: "Audio Care",
    readTime: "3 min read",
    image: "/news/earbuds-guide.jpg",
    summary:
      "Apne wireless earbuds aur neckbands se crystal-clear bass, behtar call mic aur lambi battery timing hasil karne ke aasan tareeqe.",
    points: [
      "Pehli martaba istemal se pehle charging case ko 100% full charge karein taake battery calibrate ho jaye.",
      "Sahi size ke ear-tips lagane se passive noise isolation aur deep bass dono behtar ho jate hain.",
      "Charging pins ko haftay mein aik baar dry soft cloth se saaf karein taake charging disconnect na ho.",
    ],
    ctaHref: "/collections/earbuds-and-headphones",
    ctaLabel: "Browse Earbuds & Audio",
  },
  {
    id: "fast-charger-safety",
    title: "Fast Chargers vs Standard Chargers: Phone Battery Safe Kaise Rakhein?",
    tag: "Charging Guide",
    readTime: "3 min read",
    image: "/news/charger-guide.jpg",
    summary:
      "Original certified wall chargers aur braided cables aapke smartphone ki battery health ko overheating se bachate hain.",
    points: [
      "Smart IC chip wale chargers phone full hone par current khud-ba-khud regulate kar dete hain.",
      "High-wattage charging ke liye hamesha 3A ya 5A rated Type-C data cable ka istemal karein.",
      "Charging ke dauran heavy gaming se guraiz karein taake device cool aur safe rahe.",
    ],
    ctaHref: "/collections/chargers-and-cables",
    ctaLabel: "View Chargers & Cables",
  },
];

const DEFAULT_STORE_CATEGORIES = [
  "Phone Cases",
  "Earbuds & Headphones",
  "Chargers & Cables",
  "Power Banks",
  "Screen Protectors",
  "Phone Holders",
  "Smart Watches",
  "Gaming Accessories",
  "Others Accessories",
];

const QUICK_COLOR_PRESETS = [
  "Cosmic Orange",
  "Black",
  "Midnight Blue",
  "Silver",
  "White",
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function alignCollectionsWithWebsite(
  rawCollections?: CollectionItem[] | null
): CollectionWithBanner[] {
  const source =
    Array.isArray(rawCollections) && rawCollections.length > 0
      ? rawCollections
      : COLLECTIONS;

  const bySlug = new Map<string, CollectionWithBanner>();
  for (const item of source) {
    const key = slugify(item.filterValue || item.label);
    if (key && !bySlug.has(key)) {
      bySlug.set(key, { ...(item as CollectionWithBanner) });
    }
  }

  const ordered: CollectionWithBanner[] = [];
  for (const baseCol of COLLECTIONS) {
    const key = slugify(baseCol.filterValue || baseCol.label);
    const matched = bySlug.get(key);
    if (matched) {
      ordered.push({
        ...baseCol,
        ...matched,
        label: matched.label || baseCol.label,
        filterValue: matched.filterValue || baseCol.filterValue,
        imagePath: matched.imagePath || baseCol.imagePath,
        fallbackIcon: matched.fallbackIcon || baseCol.fallbackIcon,
      });
      bySlug.delete(key);
    } else {
      ordered.push({ ...(baseCol as CollectionWithBanner) });
    }
  }

  for (const extraCol of bySlug.values()) {
    ordered.push(extraCol);
  }

  return ordered;
}

function buildFourFanZSlots(
  rawSlots?: FanZScreenSlot[] | null
): FanZScreenSlot[] {
  const list = Array.isArray(rawSlots) ? rawSlots : [];
  return DEFAULT_FANZ_SCREENS.map((def, idx) => {
    const found =
      list.find((item) => item && item.slotIndex === def.slotIndex) ||
      list[idx];
    return {
      slotIndex: def.slotIndex,
      videoUrl: typeof found?.videoUrl === "string" ? found.videoUrl : "",
      caption:
        typeof found?.caption === "string" && found.caption.trim()
          ? found.caption
          : def.caption,
      productId: typeof found?.productId === "number" ? found.productId : null,
    };
  });
}

function isVideoUrl(url?: string | null): boolean {
  if (!url) return false;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url);
}

function isBestSellerBadgeValue(badge?: string | null): boolean {
  const b = (badge ?? "").trim().toLowerCase();
  if (!b) return false;
  return (
    b.includes("best seller") ||
    b.includes("bestseller") ||
    b.includes("best-seller")
  );
}

function parseStoredMediaUrls(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((u): u is string => typeof u === "string" && !!u.trim())
          .map((u) => u.trim());
      }
    } catch {
      return [trimmed];
    }
  }
  if (trimmed.includes(",")) {
    return trimmed
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
  }
  return [trimmed];
}

function parseSpecSteps(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(/\n|[•|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractProductColors(p: Product): string[] {
  const anyP = p as ProductWithColors & {
    colorOptions?: string[];
    variants?: Array<string | { name?: string; label?: string; color?: string }>;
  };
  const raw = anyP.colors || anyP.colorOptions || anyP.variants || [];
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const label =
      typeof item === "string"
        ? item.trim()
        : item && typeof item === "object"
        ? (item.name || item.label || item.color || "").trim()
        : "";
    if (!label) continue;
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(label);
    }
  }
  return result;
}

function extractProductColorImages(p: Product): Record<string, string> {
  const anyP = p as ProductWithColors & {
    color_images?: Record<string, string>;
    variants?: Array<
      | string
      | {
          name?: string;
          label?: string;
          color?: string;
          image?: string;
          imagePath?: string;
        }
    >;
  };
  const map: Record<string, string> = {};
  const source = anyP.colorImages || anyP.color_images;
  if (source && typeof source === "object") {
    for (const [k, v] of Object.entries(source)) {
      if (k.trim() && typeof v === "string" && v.trim()) {
        map[k.trim()] = v.trim();
      }
    }
  }
  if (Array.isArray(anyP.variants)) {
    for (const v of anyP.variants) {
      if (v && typeof v === "object") {
        const label = (v.name || v.label || v.color || "").trim();
        const img = (v.image || v.imagePath || "").trim();
        if (label && img && !map[label]) {
          map[label] = img;
        }
      }
    }
  }
  return map;
}

function getOrderStatusBadgeStyle(status: OrderItem["status"]): string {
  switch (status) {
    case "Delivered":
      return "border-emerald-300 bg-emerald-50 text-emerald-800";
    case "Shipped":
      return "border-sky-300 bg-sky-50 text-sky-800";
    case "Cancelled":
      return "border-rose-300 bg-rose-50 text-rose-800";
    default:
      return "border-amber-300 bg-amber-50 text-amber-800";
  }
}

function formatOrderDate(raw?: string): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function mapRawOrderRow(r: Record<string, unknown>): AdminOrderRecord {
  const rawAddress =
    typeof r.address === "string" && r.address.trim()
      ? r.address.trim()
      : typeof r.shipping_address === "string" && r.shipping_address.trim()
      ? r.shipping_address.trim()
      : typeof r.street_address === "string" && r.street_address.trim()
      ? r.street_address.trim()
      : typeof r.delivery_address === "string" && r.delivery_address.trim()
      ? r.delivery_address.trim()
      : typeof r.full_address === "string"
      ? r.full_address.trim()
      : "";

  const rawColor =
    typeof r.color === "string" && r.color.trim()
      ? r.color.trim()
      : typeof r.selected_color === "string" && r.selected_color.trim()
      ? r.selected_color.trim()
      : typeof r.variant === "string"
      ? r.variant.trim()
      : "";

  const rawPayment =
    typeof r.payment_method === "string" && r.payment_method.trim()
      ? r.payment_method.trim()
      : typeof r.paymentMethod === "string" && r.paymentMethod.trim()
      ? r.paymentMethod.trim()
      : "Cash on Delivery (COD)";

  const rawNotes =
    typeof r.notes === "string" && r.notes.trim()
      ? r.notes.trim()
      : typeof r.order_notes === "string"
      ? r.order_notes.trim()
      : "";

  const rawCreatedAt = typeof r.created_at === "string" ? r.created_at : "";

  return {
    id: String(r.id ?? ""),
    customerName:
      typeof r.customer_name === "string" && r.customer_name.trim()
        ? r.customer_name
        : "Customer",
    phone: typeof r.phone === "string" ? r.phone : "",
    city: typeof r.city === "string" ? r.city : "",
    productName:
      typeof r.product_name === "string" && r.product_name.trim()
        ? r.product_name
        : "Order Item",
    category:
      typeof r.category === "string" && r.category.trim()
        ? r.category.trim()
        : "Accessories",
    date:
      typeof r.date === "string" && r.date.trim()
        ? r.date.trim()
        : rawCreatedAt || new Date().toLocaleDateString(),
    qty: typeof r.qty === "number" ? r.qty : Number(r.qty || 1),
    unitPrice:
      typeof r.unit_price === "number"
        ? r.unit_price
        : Number(r.unit_price || 0),
    status: (typeof r.status === "string"
      ? r.status
      : "Processing") as OrderItem["status"],
    userId: typeof r.user_id === "string" ? r.user_id : null,
    customerEmail:
      typeof r.customer_email === "string" ? r.customer_email : "",
    address: rawAddress,
    productImage:
      typeof r.product_image === "string" ? r.product_image : "",
    selectedColor: rawColor,
    paymentMethod: rawPayment,
    notes: rawNotes,
    createdAt: rawCreatedAt,
  };
}

function extractProfileAddress(prof: Record<string, unknown>): string {
  const candidates = [
    prof.address,
    prof.shipping_address,
    prof.street_address,
    prof.delivery_address,
    prof.full_address,
  ];
  for (const val of candidates) {
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return "";
}

async function enrichOrdersWithProfiles(
  ordersList: AdminOrderRecord[]
): Promise<AdminOrderRecord[]> {
  if (!supabase || ordersList.length === 0) return ordersList;

  try {
    const { data: profileRows, error } = await supabase
      .from("customer_profiles")
      .select("*");

    if (error || !Array.isArray(profileRows) || profileRows.length === 0) {
      return ordersList;
    }

    const byUserId = new Map<string, Record<string, unknown>>();
    const byEmail = new Map<string, Record<string, unknown>>();

    for (const rawProf of profileRows as Array<Record<string, unknown>>) {
      const uid = String(rawProf.user_id ?? rawProf.id ?? "").trim();
      if (uid) byUserId.set(uid, rawProf);

      const email =
        typeof rawProf.email === "string" && rawProf.email.trim()
          ? rawProf.email.trim().toLowerCase()
          : "";
      if (email) byEmail.set(email, rawProf);
    }

    return ordersList.map((ord) => {
      const prof =
        (ord.userId ? byUserId.get(ord.userId) : undefined) ||
        (ord.customerEmail
          ? byEmail.get(ord.customerEmail.trim().toLowerCase())
          : undefined);

      if (!prof) return ord;

      const profAddress = extractProfileAddress(prof);
      const profCity =
        typeof prof.city === "string" && prof.city.trim()
          ? prof.city.trim()
          : "";
      const profEmail =
        typeof prof.email === "string" && prof.email.trim()
          ? prof.email.trim()
          : "";
      const profPhone =
        typeof prof.phone === "string" && prof.phone.trim()
          ? prof.phone.trim()
          : "";
      const profName =
        typeof prof.full_name === "string" && prof.full_name.trim()
          ? prof.full_name.trim()
          : typeof prof.name === "string" && prof.name.trim()
          ? prof.name.trim()
          : "";

      return {
        ...ord,
        customerName:
          ord.customerName && ord.customerName !== "Customer"
            ? ord.customerName
            : profName || ord.customerName,
        phone: ord.phone?.trim() ? ord.phone : profPhone,
        address: ord.address?.trim() ? ord.address : profAddress,
        city: ord.city?.trim() ? ord.city : profCity,
        customerEmail: ord.customerEmail?.trim() ? ord.customerEmail : profEmail,
      };
    });
  } catch {
    return ordersList;
  }
}

function playNewOrderChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore autoplay restriction
  }
}

export default function GrowMoreAdminPage() {
  const [unlocked, setUnlocked] = useState(false);
  const [passInput, setPassInput] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<AdminTab>("products");
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // Realtime status indicator
  const [realtimeStatus, setRealtimeStatus] = useState<
    "connecting" | "connected" | "polling"
  >("connecting");
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const [unreadOrdersCount, setUnreadOrdersCount] = useState<number>(0);

  // Selected order for Full Details Modal / Drawer
  const [selectedOrderModal, setSelectedOrderModal] =
    useState<AdminOrderRecord | null>(null);
  const [orderFilterStatus, setOrderFilterStatus] = useState<
    "ALL" | OrderItem["status"]
  >("ALL");

  // App Download & QR Code Config State
  const [appConfig, setAppConfig] =
    useState<GrowMoreAppConfig>(DEFAULT_APP_CONFIG);

  // Store state (supports single or multiple hero banners)
  const [bannerImage, setBannerImage] = useState("/banner.png");
  const [bannerImages, setBannerImages] = useState<string[]>(["/banner.png"]);
  const [bannerUrlInput, setBannerUrlInput] = useState("");
  const [bannerTitle, setBannerTitle] = useState("Premium Mobile Accessories");
  const [bannerSubtitle, setBannerSubtitle] = useState(
    "Stylish. Durable. Always with You."
  );

  // Mid Banner (Shown between Shop by Collection & Best Sellers) + ON/OFF Toggle
  const [midBannerImage, setMidBannerImage] = useState("/mid-banner.png");
  const [midBannerEnabled, setMidBannerEnabled] = useState(true);

  // Latest News Slider items
  const [newsList, setNewsList] = useState<AdminNewsArticle[]>(
    DEFAULT_NEWS_ARTICLES
  );
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsTitle, setNewsTitle] = useState("");
  const [newsTag, setNewsTag] = useState("Buying Guide");
  const [newsReadTime, setNewsReadTime] = useState("3 min read");
  const [newsImage, setNewsImage] = useState("");
  const [newsSummary, setNewsSummary] = useState("");
  const [newsPointsText, setNewsPointsText] = useState("");
  const [newsCtaHref, setNewsCtaHref] = useState("/collections/all");
  const [newsCtaLabel, setNewsCtaLabel] = useState("Explore Store");

  const [collections, setCollections] = useState<CollectionWithBanner[]>(() =>
    alignCollectionsWithWebsite(COLLECTIONS)
  );
  const [products, setProducts] = useState<ProductWithColors[]>(PRODUCTS);
  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRecord[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessageRecord[]>(
    []
  );
  const [loadingMessages, setLoadingMessages] = useState(false);

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const initialOrdersLoadedRef = useRef<boolean>(false);
  const activeTabRef = useRef<AdminTab>(tab);

  useEffect(() => {
    activeTabRef.current = tab;
    if (tab === "orders") {
      setUnreadOrdersCount(0);
    }
  }, [tab]);

  // Customizable Sale / Campaign state
  const [saleCampaign, setSaleCampaign] =
    useState<SaleCampaignConfig>(DEFAULT_SALE_CAMPAIGN);

  // 4 #GrowMoreFanZ Screen Slots
  const [fanzScreens, setFanzScreens] =
    useState<FanZScreenSlot[]>(DEFAULT_FANZ_SCREENS);

  // Add New Collection Form State
  const [newColLabel, setNewColLabel] = useState("");
  const [newColFilterValue, setNewColFilterValue] = useState("");
  const [newColImagePath, setNewColImagePath] = useState(
    "/collections/earbuds.jpg"
  );
  const [newColBannerImage, setNewColBannerImage] = useState("");
  const [newColIcon, setNewColIcon] = useState("🎧");

  // Edit Existing Collection State
  const [editingColIdx, setEditingColIdx] = useState<number | null>(null);
  const [editColOriginalFilter, setEditColOriginalFilter] = useState("");
  const [editColLabel, setEditColLabel] = useState("");
  const [editColFilterValue, setEditColFilterValue] = useState("");
  const [editColImagePath, setEditColImagePath] = useState("");
  const [editColBannerImage, setEditColBannerImage] = useState("");
  const [editColIcon, setEditColIcon] = useState("🎧");

  // New/Edit Product Form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pName, setPName] = useState("");
  const [pSubtitle, setPSubtitle] = useState("");
  const [newSpecStepInput, setNewSpecStepInput] = useState("");
  const [pCategory, setPCategory] = useState("Earbuds & Headphones");
  const [pOriginalPrice, setPOriginalPrice] = useState("");
  const [pSalePrice, setPSalePrice] = useState("");
  const [pBadge, setPBadge] = useState("");
  const [pIsBestSeller, setPIsBestSeller] = useState(false);
  const [pEmoji, setPEmoji] = useState("🎧");
  const [pImagePath, setPImagePath] = useState("");
  const [pMediaList, setPMediaList] = useState<string[]>([]);
  const [pMediaUrlInput, setPMediaUrlInput] = useState("");

  // Custom Product Colors & Per-Color Photo Mapping
  const [pColors, setPColors] = useState<string[]>([]);
  const [pColorImages, setPColorImages] = useState<Record<string, string>>({});
  const [newColorInput, setNewColorInput] = useState("");

  const specSteps = useMemo(() => parseSpecSteps(pSubtitle), [pSubtitle]);

  const bestSellerFallbackProducts = useMemo(() => {
    const safe = Array.isArray(products) ? products : [];
    const bests = safe.filter((p) => isBestSellerBadgeValue(p.badge));
    return bests.length > 0 ? bests : safe;
  }, [products]);

  const notify = useCallback((msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 4500);
  }, []);

  // App Download & QR Code Handlers
  const loadAppConfig = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(APP_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GrowMoreAppConfig>;
        setAppConfig({
          downloadUrl:
            typeof parsed.downloadUrl === "string" ? parsed.downloadUrl : "",
          version:
            typeof parsed.version === "string" && parsed.version.trim()
              ? parsed.version
              : DEFAULT_APP_CONFIG.version,
          installNote:
            typeof parsed.installNote === "string" && parsed.installNote.trim()
              ? parsed.installNote
              : DEFAULT_APP_CONFIG.installNote,
        });
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleApkFileUpload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "app-releases");
      setAppConfig((prev) => ({ ...prev, downloadUrl: url }));
      notify(
        "APK file Cloudflare R2 par upload ho gayi! Link ban gaya hai — ab Save App Config dabayein."
      );
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "APK upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAppConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: GrowMoreAppConfig = {
      downloadUrl: appConfig.downloadUrl.trim(),
      version: appConfig.version.trim() || "v1.0.0",
      installNote:
        appConfig.installNote.trim() || DEFAULT_APP_CONFIG.installNote,
    };

    if (!cleaned.downloadUrl) {
      return notify("Pehle APK file upload karein ya download link dalein.");
    }

    setAppConfig(cleaned);

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(APP_CONFIG_STORAGE_KEY, JSON.stringify(cleaned));
        window.dispatchEvent(new Event("growmore-app-config-updated"));
      } catch {
        // ignore storage errors
      }
    }

    if (supabase) {
      setBusy(true);

      const { error: storeErr } = await supabase.from("store_settings").upsert({
        id: "main",
        app_download_url: cleaned.downloadUrl,
        app_version: cleaned.version,
      });

      const { error: siteErr } = await supabase.from("site_settings").upsert(
        {
          key: "app_download_url",
          value: cleaned.downloadUrl,
        },
        { onConflict: "key" }
      );

      setBusy(false);
      if (storeErr || siteErr) {
        return notify(
          `Local save ho gaya, lekin Supabase check karein: ${
            (storeErr || siteErr)?.message
          }`
        );
      }
    }

    notify(
      `App download link (${cleaned.version}) aur QR code save ho gaye — ab website par live hain!`
    );
  };

  const announceIncomingOrder = useCallback(
    (incoming: AdminOrderRecord) => {
      playNewOrderChime();
      notify(
        `🔔 Naya Order Aaya Hai! #${incoming.id} — ${incoming.customerName} (${incoming.productName} × ${incoming.qty})`
      );
      if (activeTabRef.current !== "orders") {
        setUnreadOrdersCount((prev) => prev + 1);
      }
    },
    [notify]
  );

  // Sync Contact Messages from Supabase
  const syncContactMessagesLive = useCallback(async () => {
    if (!supabase) return;
    setLoadingMessages(true);
    try {
      const { data, error } = await supabase
        .from("contact_messages")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        const mapped: ContactMessageRecord[] = (
          data as Array<Record<string, unknown>>
        ).map((row, idx) => ({
          id: Number(row.id ?? idx + 1),
          name:
            typeof row.name === "string" && row.name.trim()
              ? row.name.trim()
              : "Visitor",
          email: typeof row.email === "string" ? row.email.trim() : "",
          phone:
            typeof row.phone === "string" && row.phone.trim()
              ? row.phone.trim()
              : null,
          topic:
            typeof row.topic === "string" && row.topic.trim()
              ? row.topic.trim()
              : "General Inquiry",
          message: typeof row.message === "string" ? row.message : "",
          is_read: Boolean(row.is_read),
          created_at:
            typeof row.created_at === "string" ? row.created_at : "",
        }));
        setContactMessages(mapped);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const handleToggleMessageRead = async (msg: ContactMessageRecord) => {
    if (!supabase) return;
    const nextRead = !msg.is_read;
    setContactMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_read: nextRead } : m))
    );
    const { error } = await supabase
      .from("contact_messages")
      .update({ is_read: nextRead })
      .eq("id", msg.id);
    if (error) {
      notify(`Update error: ${error.message}`);
      void syncContactMessagesLive();
    } else {
      notify(nextRead ? "Message marked as Read." : "Message marked as Unread.");
    }
  };

  const handleDeleteContactMessage = async (msg: ContactMessageRecord) => {
    if (!supabase) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Kya aap ${msg.name} ka message delete karna chahte hain?`)
    ) {
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("contact_messages")
      .delete()
      .eq("id", msg.id);
    setBusy(false);
    if (error) {
      return notify(`Delete error: ${error.message}`);
    }
    setContactMessages((prev) => prev.filter((m) => m.id !== msg.id));
    notify("Message delete ho gaya.");
  };

  // Sync Newsletter Subscribers from Supabase + localStorage fallback
  const syncSubscribersLive = useCallback(async () => {
    let localEmails: string[] = [];
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(NEWSLETTER_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          localEmails = parsed
            .filter((e): e is string => typeof e === "string" && !!e.trim())
            .map((e) => e.trim().toLowerCase());
        }
      } catch {
        // ignore storage errors
      }
    }

    if (supabase) {
      try {
        const { data, error } = await supabase
          .from("newsletter_subscribers")
          .select("*")
          .order("created_at", { ascending: false });

        if (!error && Array.isArray(data)) {
          const mapped: SubscriberRecord[] = (
            data as Array<Record<string, unknown>>
          )
            .map((row) => ({
              id: String(row.id ?? row.email ?? ""),
              email:
                typeof row.email === "string"
                  ? row.email.trim().toLowerCase()
                  : "",
              source:
                typeof row.source === "string" && row.source.trim()
                  ? row.source.trim()
                  : "footer_newsletter",
              createdAt:
                typeof row.created_at === "string" ? row.created_at : "",
            }))
            .filter((s) => Boolean(s.email));

          const dbEmailSet = new Set(mapped.map((m) => m.email));
          const merged: SubscriberRecord[] = [...mapped];
          for (const le of localEmails) {
            if (!dbEmailSet.has(le)) {
              merged.push({
                id: `local-${le}`,
                email: le,
                source: "local_browser",
                createdAt: "",
              });
            }
          }

          setSubscribers(merged);
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem(
                NEWSLETTER_STORAGE_KEY,
                JSON.stringify(merged.map((m) => m.email))
              );
            } catch {
              // ignore storage errors
            }
          }
          return;
        }
      } catch {
        // fallback to localEmails
      }
    }

    setSubscribers(
      localEmails.map((email) => ({
        id: `local-${email}`,
        email,
        source: "footer_newsletter",
        createdAt: "",
      }))
    );
  }, []);

  const handleDeleteSubscriber = async (sub: SubscriberRecord) => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Kya aap "${sub.email}" ko subscribers list se remove karna chahte hain?`
      )
    ) {
      return;
    }

    setBusy(true);
    if (supabase) {
      await supabase
        .from("newsletter_subscribers")
        .delete()
        .eq("email", sub.email);
    }

    const next = subscribers.filter((item) => item.email !== sub.email);
    setSubscribers(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          NEWSLETTER_STORAGE_KEY,
          JSON.stringify(next.map((item) => item.email))
        );
      } catch {
        // ignore storage errors
      }
    }
    setBusy(false);
    notify(`"${sub.email}" subscribers list se remove ho gaya!`);
  };

  const handleCopyAllSubscribers = () => {
    if (subscribers.length === 0) {
      return notify("Abhi koi subscriber email maujood nahi hai.");
    }
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    const allEmails = subscribers.map((s) => s.email).join(", ");
    navigator.clipboard.writeText(allEmails).then(() => {
      notify(`${subscribers.length} subscriber email(s) copy ho gaye!`);
    });
  };

  // Lightweight live orders-only sync (used by realtime & background polling)
  const syncOrdersLive = useCallback(
    async (detectNewOrders = true) => {
      if (!supabase) return;
      try {
        const { data: rawOrderRows, error } = await supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false });

        if (error || !Array.isArray(rawOrderRows)) return;

        const baseMapped = (rawOrderRows as Array<Record<string, unknown>>)
          .map(mapRawOrderRow)
          .filter((o) => Boolean(o.id));

        const mapped = await enrichOrdersWithProfiles(baseMapped);

        if (detectNewOrders && initialOrdersLoadedRef.current) {
          const freshOnes = mapped.filter(
            (o) => !knownOrderIdsRef.current.has(o.id)
          );
          if (freshOnes.length > 0) {
            announceIncomingOrder(freshOnes[0]);
          }
        }

        knownOrderIdsRef.current = new Set(mapped.map((o) => o.id));
        initialOrdersLoadedRef.current = true;
        setOrders(mapped);
        setSelectedOrderModal((prev) =>
          prev ? mapped.find((item) => item.id === prev.id) || prev : null
        );
        setLastSyncedAt(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      } catch {
        // ignore transient network errors
      }
    },
    [announceIncomingOrder]
  );

  const getSerializedBannerValue = (
    list: string[],
    fallbackSingle: string
  ): string => {
    const cleaned = Array.from(
      new Set(list.map((u) => u.trim()).filter(Boolean))
    );
    if (cleaned.length > 1) return JSON.stringify(cleaned);
    return cleaned[0] || fallbackSingle.trim() || "/banner.png";
  };

  const syncStoreCache = (
    nextCols: CollectionWithBanner[],
    nextProds: ProductWithColors[],
    nextBanner = {
      bannerImage: getSerializedBannerValue(bannerImages, bannerImage),
      bannerTitle,
      bannerSubtitle,
    },
    nextMidBanner = midBannerImage,
    nextFanZ = fanzScreens,
    nextMidBannerEnabled = midBannerEnabled
  ) => {
    const existingCache = getCachedStoreData();
    const alignedCols = alignCollectionsWithWebsite(nextCols);
    saveCachedStoreData({
      banner: nextBanner,
      midBannerImage: nextMidBannerEnabled
        ? nextMidBanner.trim() ||
          existingCache?.midBannerImage ||
          "/mid-banner.png"
        : "",
      fanzScreens:
        Array.isArray(nextFanZ) && nextFanZ.length > 0
          ? nextFanZ
          : existingCache?.fanzScreens || [],
      collections: alignedCols,
      products:
        nextProds.length > 0 ? nextProds : existingCache?.products || PRODUCTS,
    });
  };

  const persistMidBannerVisibility = async (
    enabled: boolean,
    bannerUrl = midBannerImage,
    silent = false
  ) => {
    setMidBannerEnabled(enabled);

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          MID_BANNER_ENABLED_STORAGE_KEY,
          enabled ? "true" : "false"
        );
        if (enabled && bannerUrl.trim()) {
          localStorage.setItem(MID_BANNER_STORAGE_KEY, bannerUrl.trim());
        }
        window.dispatchEvent(new Event("growmore-mid-banner-updated"));
      } catch {
        // ignore storage errors
      }
    }

    syncStoreCache(
      collections,
      products,
      undefined,
      bannerUrl,
      fanzScreens,
      enabled
    );

    if (supabase) {
      const { error } = await supabase.from("store_settings").upsert({
        id: "main",
        mid_banner_enabled: enabled,
      });
      if (error && !silent) {
        notify(
          `Toggle local/cache mein save ho gaya (${
            enabled ? "ON" : "OFF"
          }). Supabase column 'mid_banner_enabled' optional hai.`
        );
        return;
      }
    }

    if (!silent) {
      notify(
        enabled
          ? "Mid Banner ON kar diya gaya hai — ab website par dikhega!"
          : "Mid Banner OFF kar diya gaya hai — ab website par chhupa hua hai!"
      );
    }
  };

  // Mid Banner Handlers
  const loadMidBannerConfig = () => {
    if (typeof window === "undefined") return;
    try {
      const savedEnabled = localStorage.getItem(MID_BANNER_ENABLED_STORAGE_KEY);
      if (savedEnabled !== null) {
        setMidBannerEnabled(savedEnabled !== "false");
      }
      const saved = localStorage.getItem(MID_BANNER_STORAGE_KEY);
      if (saved && saved.trim()) {
        setMidBannerImage(saved.trim());
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleMidBannerUpload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "mid-banners");
      setMidBannerImage(url);
      notify(
        "Best Sellers se upar wale banner ki media R2 par upload ho gayi! Save Mid Banner dabayein."
      );
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMidBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = midBannerImage.trim() || "/mid-banner.png";
    setMidBannerImage(cleanUrl);

    if (supabase) {
      setBusy(true);
      const { error } = await supabase.from("store_settings").upsert({
        id: "main",
        mid_banner_image: cleanUrl,
      });
      setBusy(false);
      if (error) {
        notify(`Supabase save error: ${error.message}`);
        return;
      }
    }

    syncStoreCache(
      collections,
      products,
      undefined,
      cleanUrl,
      fanzScreens,
      midBannerEnabled
    );
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(MID_BANNER_STORAGE_KEY, cleanUrl);
        localStorage.setItem(
          MID_BANNER_ENABLED_STORAGE_KEY,
          midBannerEnabled ? "true" : "false"
        );
        window.dispatchEvent(new Event("growmore-mid-banner-updated"));
      } catch {
        // ignore storage errors
      }
    }

    notify(
      midBannerEnabled
        ? "Mid Banner save ho gaya — ab Best Sellers ke upar live dikhega!"
        : "Mid Banner save ho gaya (abhi OFF hai — ON karne par website par dikhega)."
    );
  };

  // Latest News Handlers
  const persistNewsList = (nextList: AdminNewsArticle[]) => {
    setNewsList(nextList);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LATEST_NEWS_STORAGE_KEY, JSON.stringify(nextList));
        window.dispatchEvent(new Event("growmore-news-updated"));
      } catch {
        // ignore storage errors
      }
    }
  };

  const loadNewsConfig = () => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(LATEST_NEWS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setNewsList(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  };

  const resetNewsForm = () => {
    setEditingNewsId(null);
    setNewsTitle("");
    setNewsTag("Buying Guide");
    setNewsReadTime("3 min read");
    setNewsImage("");
    setNewsSummary("");
    setNewsPointsText("");
    setNewsCtaHref("/collections/all");
    setNewsCtaLabel("Explore Store");
  };

  const handleNewsImageUpload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "latest-news");
      setNewsImage(url);
      notify("News image R2 par upload ho gayi!");
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewsArticle = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newsTitle.trim();
    if (!cleanTitle) {
      return notify("News ka title likhein.");
    }

    const parsedPoints = newsPointsText
      .split(/\n|[•|]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const articleData: AdminNewsArticle = {
      id: editingNewsId || `news-${Date.now()}`,
      title: cleanTitle,
      tag: newsTag.trim() || "Store Update",
      readTime: newsReadTime.trim() || "3 min read",
      image: newsImage.trim(),
      summary:
        newsSummary.trim() ||
        "GrowMore Audio & Accessories ki taraf se latest guide aur update.",
      points:
        parsedPoints.length > 0
          ? parsedPoints
          : [
              "100% quality-checked audio & mobile accessories across Pakistan.",
              "Fast nationwide delivery aur Cash on Delivery available.",
            ],
      ctaHref: newsCtaHref.trim() || "/collections/all",
      ctaLabel: newsCtaLabel.trim() || "Explore Store",
    };

    const nextList = editingNewsId
      ? newsList.map((item) => (item.id === editingNewsId ? articleData : item))
      : [articleData, ...newsList];

    persistNewsList(nextList);
    notify(
      editingNewsId
        ? "Latest News card update ho gaya!"
        : "Naya Latest News card slider mein add ho gaya!"
    );
    resetNewsForm();
  };

  const handleEditNewsArticle = (article: AdminNewsArticle) => {
    setEditingNewsId(article.id);
    setNewsTitle(article.title);
    setNewsTag(article.tag);
    setNewsReadTime(article.readTime);
    setNewsImage(article.image);
    setNewsSummary(article.summary);
    setNewsPointsText((article.points || []).join("\n"));
    setNewsCtaHref(article.ctaHref || "/collections/all");
    setNewsCtaLabel(article.ctaLabel || "Explore Store");
  };

  const handleDeleteNewsArticle = (id: string) => {
    const nextList = newsList.filter((item) => item.id !== id);
    persistNewsList(nextList);
    if (editingNewsId === id) {
      resetNewsForm();
    }
    notify("News card remove ho gaya.");
  };

  const syncSpecStepsToSubtitle = (steps: string[]) => {
    setPSubtitle(steps.join("\n"));
  };

  const handleAddSpecStep = () => {
    const clean = newSpecStepInput.trim();
    if (!clean) return;
    const nextSteps = [...specSteps, clean];
    syncSpecStepsToSubtitle(nextSteps);
    setNewSpecStepInput("");
  };

  const handleUpdateSpecStep = (index: number, value: string) => {
    const nextSteps = specSteps.map((step, i) => (i === index ? value : step));
    setPSubtitle(nextSteps.join("\n"));
  };

  const handleMoveSpecStep = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= specSteps.length) return;
    const copy = [...specSteps];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    syncSpecStepsToSubtitle(copy);
  };

  const handleRemoveSpecStep = (index: number) => {
    const nextSteps = specSteps.filter((_, i) => i !== index);
    syncSpecStepsToSubtitle(nextSteps);
  };

  const handleAddProductColor = (rawColor?: string) => {
    const clean = (rawColor ?? newColorInput).trim();
    if (!clean) return;
    const exists = pColors.some(
      (c) => c.toLowerCase() === clean.toLowerCase()
    );
    if (exists) {
      if (!rawColor) setNewColorInput("");
      return;
    }

    const defaultImgForColor =
      pMediaList[pColors.length] || pMediaList[0] || pImagePath.trim() || "";

    setPColors((prev) => [...prev, clean]);
    if (defaultImgForColor) {
      setPColorImages((prev) => ({
        ...prev,
        [clean]: prev[clean] || defaultImgForColor,
      }));
    }
    if (!rawColor) setNewColorInput("");
  };

  const handleRemoveProductColor = (colorToRemove: string) => {
    setPColors((prev) => prev.filter((c) => c !== colorToRemove));
    setPColorImages((prev) => {
      const next = { ...prev };
      delete next[colorToRemove];
      return next;
    });
  };

  const handleSetColorImage = (color: string, url: string) => {
    setPColorImages((prev) => ({
      ...prev,
      [color]: url,
    }));
  };

  const handleUploadColorPhoto = async (color: string, file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "products");
      setPMediaList((prev) => {
        const next = Array.from(new Set([...prev, url]));
        if (!pImagePath.trim()) setPImagePath(next[0] || "");
        return next;
      });
      setPColorImages((prev) => ({
        ...prev,
        [color]: url,
      }));
      notify(`"${color}" ki photo R2 par upload aur assign ho gayi!`);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const categoryOptions = useMemo(() => {
    const combined = [
      ...collections.flatMap((c) => [c.filterValue, c.label]),
      ...DEFAULT_STORE_CATEGORIES,
    ]
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(combined));
  }, [collections]);

  const readSavedCollectionBanners = (): Record<string, string> => {
    if (typeof window === "undefined") return {};
    try {
      const raw = localStorage.getItem(COLLECTION_BANNERS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };

  const saveCollectionBannerLocal = (filterValue: string, url: string) => {
    if (typeof window === "undefined") return;
    try {
      const current = readSavedCollectionBanners();
      const key = slugify(filterValue);
      if (url) {
        current[key] = url;
      } else {
        delete current[key];
      }
      localStorage.setItem(
        COLLECTION_BANNERS_STORAGE_KEY,
        JSON.stringify(current)
      );
    } catch {
      // ignore storage errors
    }
  };

  const loadSaleCampaignConfig = () => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(SALE_CAMPAIGN_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaleCampaignConfig>;
        if (parsed && typeof parsed === "object") {
          setSaleCampaign({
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
  };

  const loadFanZScreensConfig = () => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(FANZ_VIDEOS_STORAGE_KEY);
      if (raw) {
        const normalized = normalizeFanZScreens(raw);
        if (normalized.length > 0) {
          setFanzScreens(buildFourFanZSlots(normalized));
        }
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleFanZVideoUpload = async (slotIdx: number, file?: File) => {
    if (!file) return;
    if (file.size > 4.2 * 1024 * 1024) {
      notify(
        "Warning: Video size 4 MB se zyada hai — Vercel par smooth upload ke liye 1080×1920 MP4 (< 4 MB) use karein."
      );
    }
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "fanz-videos");
      setFanzScreens((prev) =>
        prev.map((slot, i) => (i === slotIdx ? { ...slot, videoUrl: url } : slot))
      );
      notify(
        `Screen #${slotIdx + 1} ki video R2 par upload ho gayi! Ab "Save FanZ Screens" dabayein.`
      );
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Video upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFanZScreens = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = fanzScreens.map((slot, idx) => ({
      slotIndex: idx + 1,
      videoUrl: slot.videoUrl.trim(),
      caption:
        slot.caption.trim() ||
        DEFAULT_FANZ_SCREENS[idx]?.caption ||
        "GrowMore FanZ",
      productId: slot.productId ?? null,
    }));

    setFanzScreens(cleaned);

    if (supabase) {
      setBusy(true);
      const { error } = await supabase.from("store_settings").upsert({
        id: "main",
        fanz_screens: cleaned,
      });
      setBusy(false);
      if (error) {
        notify(`Supabase save error: ${error.message}`);
        return;
      }
    }

    syncStoreCache(
      collections,
      products,
      undefined,
      midBannerImage,
      cleaned,
      midBannerEnabled
    );
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(FANZ_VIDEOS_STORAGE_KEY, JSON.stringify(cleaned));
        window.dispatchEvent(new Event("growmore-fanz-updated"));
      } catch {
        // ignore storage errors
      }
    }

    const activeVideoCount = cleaned.filter((s) => Boolean(s.videoUrl)).length;
    notify(
      `#GrowMoreFanZ 4 screens Supabase + Mobile/Laptop cache mein save ho gayin (${activeVideoCount}/4 videos active)!`
    );
  };

  const handleSaleBannerFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "sale-campaigns");
      setSaleCampaign((prev) => ({ ...prev, bannerImage: url }));
      notify("Campaign banner R2 par upload ho gaya! Save Campaign dabayein.");
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const toggleSaleProductSelection = (productId: number) => {
    setSaleCampaign((prev) => {
      const exists = prev.selectedProductIds.includes(productId);
      return {
        ...prev,
        selectedProductIds: exists
          ? prev.selectedProductIds.filter((id) => id !== productId)
          : [...prev.selectedProductIds, productId],
      };
    });
  };

  const toggleSaleCollectionSelection = (colSlug: string) => {
    setSaleCampaign((prev) => {
      const exists = prev.selectedCollectionSlugs.includes(colSlug);
      return {
        ...prev,
        selectedCollectionSlugs: exists
          ? prev.selectedCollectionSlugs.filter((s) => s !== colSlug)
          : [...prev.selectedCollectionSlugs, colSlug],
      };
    });
  };

  const handleSaveSaleCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: SaleCampaignConfig = {
      buttonLabel: (saleCampaign.buttonLabel.trim() || "SUPER SALE").toUpperCase(),
      pageTitle:
        saleCampaign.pageTitle.trim() || "Super Sale & Special Campaigns",
      subtitle:
        saleCampaign.subtitle.trim() ||
        "Limited-time deals, discounted gadgets & featured collections.",
      bannerImage: saleCampaign.bannerImage.trim(),
      selectedProductIds: saleCampaign.selectedProductIds,
      selectedCollectionSlugs: saleCampaign.selectedCollectionSlugs,
    };

    setSaleCampaign(cleaned);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          SALE_CAMPAIGN_STORAGE_KEY,
          JSON.stringify(cleaned)
        );
        window.dispatchEvent(new Event("growmore-campaign-updated"));
      } catch {
        // ignore storage errors
      }
    }
    notify(
      `"${cleaned.buttonLabel}" campaign aur selected items save ho gaye!`
    );
  };

  const loadAll = useCallback(async () => {
    loadAppConfig();
    loadSaleCampaignConfig();
    loadFanZScreensConfig();
    loadMidBannerConfig();
    loadNewsConfig();
    void syncSubscribersLive();
    void syncContactMessagesLive();

    const data = await fetchStoreDataFromSupabase();
    const parsedBanners = parseStoredMediaUrls(data.banner.bannerImage);
    const activeList = parsedBanners.length > 0 ? parsedBanners : ["/banner.png"];
    setBannerImages(activeList);
    setBannerImage(activeList[0] || "/banner.png");
    setBannerTitle(data.banner.bannerTitle);
    setBannerSubtitle(data.banner.bannerSubtitle);

    let effectiveMidBannerEnabled = true;
    if (typeof window !== "undefined") {
      try {
        const localToggle = localStorage.getItem(MID_BANNER_ENABLED_STORAGE_KEY);
        if (localToggle !== null) {
          effectiveMidBannerEnabled = localToggle !== "false";
        }
      } catch {
        // ignore
      }
    }

    if (data.midBannerImage && data.midBannerImage.trim()) {
      setMidBannerImage(data.midBannerImage.trim());
    }

    const hydratedFanZ = buildFourFanZSlots(data.fanzScreens);
    if (data.fanzScreens && data.fanzScreens.length > 0) {
      setFanzScreens(hydratedFanZ);
    }

    const localBanners = readSavedCollectionBanners();
    const alignedCols = alignCollectionsWithWebsite(data.collections);
    const mergedCollections: CollectionWithBanner[] = alignedCols.map((col) => {
      const remoteCol = col as CollectionItem & {
        banner_image?: string;
        bannerImage?: string;
      };
      const key = slugify(col.filterValue);
      return {
        ...col,
        bannerImage:
          remoteCol.bannerImage ||
          remoteCol.banner_image ||
          localBanners[key] ||
          "",
      };
    });

    const cached = getCachedStoreData();
    const cachedProdMap = new Map<number, ProductWithColors>();
    if (Array.isArray(cached?.products)) {
      for (const cp of cached.products as ProductWithColors[]) {
        cachedProdMap.set(cp.id, cp);
      }
    }

    const mergedProducts: ProductWithColors[] = (data.products || PRODUCTS).map(
      (prod) => {
        const remoteProd = prod as ProductWithColors & {
          color_images?: Record<string, string>;
        };
        const fallbackCached = cachedProdMap.get(prod.id);
        const parsedColors = extractProductColors(remoteProd);
        const parsedColorImgs = extractProductColorImages(remoteProd);

        const finalColors =
          parsedColors.length > 0
            ? parsedColors
            : fallbackCached?.colors || [];
        const finalColorImages =
          Object.keys(parsedColorImgs).length > 0
            ? parsedColorImgs
            : fallbackCached?.colorImages || {};

        return {
          ...prod,
          colors: finalColors,
          colorImages: finalColorImages,
        };
      }
    );

    const baseOrders: AdminOrderRecord[] = (data.orders || []).map((ord) => {
      const rawOrd = ord as OrderItem & {
        user_id?: string | null;
        customer_email?: string | null;
        customerEmail?: string | null;
        address?: string | null;
        product_image?: string | null;
        productImage?: string | null;
      };
      return {
        ...ord,
        userId: rawOrd.user_id ?? null,
        customerEmail: rawOrd.customer_email || rawOrd.customerEmail || "",
        address: rawOrd.address || "",
        productImage: rawOrd.product_image || rawOrd.productImage || "",
      };
    });

    if (supabase) {
      try {
        const { data: settingsRow } = await supabase
          .from("store_settings")
          .select("*")
          .eq("id", "main")
          .maybeSingle();

        let remoteUrl = "";
        let remoteVer = "";

        if (settingsRow) {
          const sRow = settingsRow as Record<string, unknown>;
          remoteUrl =
            typeof sRow.app_download_url === "string"
              ? sRow.app_download_url.trim()
              : "";
          remoteVer =
            typeof sRow.app_version === "string" && sRow.app_version.trim()
              ? sRow.app_version.trim()
              : "";
          if (typeof sRow.mid_banner_enabled === "boolean") {
            effectiveMidBannerEnabled = sRow.mid_banner_enabled;
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem(
                  MID_BANNER_ENABLED_STORAGE_KEY,
                  sRow.mid_banner_enabled ? "true" : "false"
                );
              } catch {
                // ignore
              }
            }
          }
        }

        setMidBannerEnabled(effectiveMidBannerEnabled);

        if (!remoteUrl) {
          const { data: siteSettingRow } = await supabase
            .from("site_settings")
            .select("value")
            .eq("key", "app_download_url")
            .maybeSingle();
          if (siteSettingRow && typeof siteSettingRow.value === "string") {
            remoteUrl = siteSettingRow.value.trim();
          }
        }

        if (remoteUrl || remoteVer) {
          setAppConfig((prev) => {
            const mergedApp = {
              ...prev,
              downloadUrl: remoteUrl || prev.downloadUrl,
              version: remoteVer || prev.version,
            };
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem(
                  APP_CONFIG_STORAGE_KEY,
                  JSON.stringify(mergedApp)
                );
              } catch {
                // ignore storage errors
              }
            }
            return mergedApp;
          });
        }

        const { data: rawOrderRows } = await supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false });

        if (Array.isArray(rawOrderRows)) {
          const mappedOrders = (rawOrderRows as Array<Record<string, unknown>>)
            .map(mapRawOrderRow)
            .filter((o) => Boolean(o.id));

          const enrichedOrders = await enrichOrdersWithProfiles(mappedOrders);

          knownOrderIdsRef.current = new Set(enrichedOrders.map((o) => o.id));
          initialOrdersLoadedRef.current = true;
          setCollections(mergedCollections);
          setProducts(mergedProducts);
          setOrders(enrichedOrders);
          setLastSyncedAt(
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })
          );
          syncStoreCache(
            mergedCollections,
            mergedProducts,
            data.banner,
            data.midBannerImage,
            hydratedFanZ,
            effectiveMidBannerEnabled
          );
          return;
        }
      } catch {
        // fallback to enriched baseOrders
      }
    }

    setMidBannerEnabled(effectiveMidBannerEnabled);
    const enrichedFallbackOrders = await enrichOrdersWithProfiles(baseOrders);
    knownOrderIdsRef.current = new Set(enrichedFallbackOrders.map((o) => o.id));
    initialOrdersLoadedRef.current = true;
    setCollections(mergedCollections);
    setProducts(mergedProducts);
    setOrders(enrichedFallbackOrders);
    setLastSyncedAt(
      new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    );
    syncStoreCache(
      mergedCollections,
      mergedProducts,
      data.banner,
      data.midBannerImage,
      hydratedFanZ,
      effectiveMidBannerEnabled
    );
  }, [loadAppConfig, syncSubscribersLive, syncContactMessagesLive]);

  // Initial load + Supabase Realtime Subscription + Auto-Polling Fallback
  useEffect(() => {
    if (!unlocked) return;

    loadAll();

    if (!supabase) {
      setRealtimeStatus("polling");
      return;
    }

    setRealtimeStatus("connecting");
    const client = supabase;

    const channel = client
      .channel("growmore-admin-realtime-feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        async (payload) => {
          setLastSyncedAt(
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })
          );

          if (payload.eventType === "INSERT" && payload.new) {
            const rawNew = mapRawOrderRow(
              payload.new as Record<string, unknown>
            );
            const [newOrder] = await enrichOrdersWithProfiles([rawNew]);
            if (newOrder?.id) {
              const isAlreadyKnown = knownOrderIdsRef.current.has(newOrder.id);
              knownOrderIdsRef.current.add(newOrder.id);
              setOrders((prev) => [
                newOrder,
                ...prev.filter((item) => item.id !== newOrder.id),
              ]);
              if (!isAlreadyKnown) {
                announceIncomingOrder(newOrder);
              }
            }
            return;
          }

          if (payload.eventType === "UPDATE" && payload.new) {
            const rawUpdated = mapRawOrderRow(
              payload.new as Record<string, unknown>
            );
            const [updatedOrder] = await enrichOrdersWithProfiles([rawUpdated]);
            if (updatedOrder?.id) {
              setOrders((prev) =>
                prev.map((item) =>
                  item.id === updatedOrder.id ? updatedOrder : item
                )
              );
              setSelectedOrderModal((prev) =>
                prev && prev.id === updatedOrder.id ? updatedOrder : prev
              );
            }
            return;
          }

          if (payload.eventType === "DELETE" && payload.old) {
            const oldId = String(
              (payload.old as Record<string, unknown>).id ?? ""
            );
            if (oldId) {
              knownOrderIdsRef.current.delete(oldId);
              setOrders((prev) => prev.filter((item) => item.id !== oldId));
              setSelectedOrderModal((prev) =>
                prev && prev.id === oldId ? null : prev
              );
            }
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "contact_messages" },
        () => {
          void syncContactMessagesLive();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "newsletter_subscribers" },
        () => {
          void syncSubscribersLive();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "customer_profiles" },
        () => {
          syncOrdersLive(false);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => {
          loadAll();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "collections" },
        () => {
          loadAll();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "store_settings" },
        () => {
          loadAll();
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("connected");
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          setRealtimeStatus("polling");
        }
      });

    const intervalId = setInterval(() => {
      syncOrdersLive(true);
    }, 5000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        syncOrdersLive(true);
        void syncSubscribersLive();
        void syncContactMessagesLive();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      client.removeChannel(channel);
    };
  }, [
    unlocked,
    loadAll,
    syncOrdersLive,
    syncSubscribersLive,
    syncContactMessagesLive,
    announceIncomingOrder,
  ]);

  const handleSyncDefaultsToSupabase = async () => {
    const syncedCollections = alignCollectionsWithWebsite(collections);
    setCollections(syncedCollections);

    if (!supabase) {
      syncStoreCache(
        syncedCollections,
        products,
        undefined,
        midBannerImage,
        fanzScreens,
        midBannerEnabled
      );
      return notify("Collections aur store cache website ke mutabik sync ho gaye!");
    }

    setBusy(true);
    try {
      const serializedBanner = getSerializedBannerValue(
        bannerImages,
        bannerImage
      );
      await supabase.from("store_settings").upsert({
        id: "main",
        banner_image: serializedBanner,
        banner_title: bannerTitle,
        banner_subtitle: bannerSubtitle,
        mid_banner_image: midBannerImage,
        fanz_screens: fanzScreens,
      });

      const colRows = syncedCollections.map((c, idx) => ({
        id: slugify(c.filterValue),
        label: c.label,
        filter_value: c.filterValue,
        image_path: c.imagePath,
        banner_image: c.bannerImage || null,
        fallback_icon: c.fallbackIcon,
        sort_order: idx + 1,
      }));
      await supabase.from("collections").upsert(colRows);

      const prodRows = products.map((p) => ({
        id: p.id,
        name: p.name,
        subtitle: p.subtitle,
        category: p.category,
        original_price: p.originalPrice,
        sale_price: p.salePrice,
        reviews: p.reviews,
        badge: p.badge || null,
        emoji: p.emoji,
        image_path: p.imagePath || null,
        bg_tone: p.bgTone,
      }));
      await supabase.from("products").upsert(prodRows);

      syncStoreCache(
        syncedCollections,
        products,
        {
          bannerImage: serializedBanner,
          bannerTitle,
          bannerSubtitle,
        },
        midBannerImage,
        fanzScreens,
        midBannerEnabled
      );
      notify("Website collections & store data Supabase mein sync ho gaye!");
      await loadAll();
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Sync error");
    } finally {
      setBusy(false);
    }
  };

  const handleBannerFiles = async (files?: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadImageToR2(file, "banners");
        uploadedUrls.push(url);
      }
      setBannerImages((prev) => {
        const next = Array.from(new Set([...prev, ...uploadedUrls]));
        setBannerImage(next[0] || "/banner.png");
        return next;
      });
      notify(
        `${uploadedUrls.length} banner R2 par upload ho gaye! Ab Save Banner dabayein.`
      );
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleAddBannerUrl = () => {
    const clean = bannerUrlInput.trim();
    if (!clean) return;
    setBannerImages((prev) => {
      const next = Array.from(new Set([...prev, clean]));
      setBannerImage(next[0] || "/banner.png");
      return next;
    });
    setBannerUrlInput("");
  };

  const handleSetCoverBanner = (index: number) => {
    setBannerImages((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const copy = [...prev];
      const [picked] = copy.splice(index, 1);
      const next = [picked, ...copy];
      setBannerImage(next[0] || "/banner.png");
      return next;
    });
  };

  const handleRemoveBannerItem = (index: number) => {
    setBannerImages((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setBannerImage(next[0] || "/banner.png");
      return next;
    });
  };

  const handleSaveBanner = async () => {
    if (!supabase) return notify("Supabase missing");
    setBusy(true);
    const serializedBanner = getSerializedBannerValue(
      bannerImages,
      bannerImage
    );
    const { error } = await supabase.from("store_settings").upsert({
      id: "main",
      banner_image: serializedBanner,
      banner_title: bannerTitle,
      banner_subtitle: bannerSubtitle,
    });
    setBusy(false);
    if (error) return notify(error.message);
    setBannerImage(bannerImages[0] || serializedBanner);
    syncStoreCache(
      collections,
      products,
      {
        bannerImage: serializedBanner,
        bannerTitle,
        bannerSubtitle,
      },
      midBannerImage,
      fanzScreens,
      midBannerEnabled
    );
    notify("Hero Banner(s) Supabase mein save ho gaye!");
  };

  const handleNewCollectionCircleFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "collections");
      setNewColImagePath(url);
      notify("Collection circle photo R2 par upload ho gayi!");
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleNewCollectionBannerFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "collection-banners");
      setNewColBannerImage(url);
      notify("Collection page banner R2 par upload ho gaya!");
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleAddCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newColLabel.trim();
    const filterValue = (newColFilterValue.trim() || label).trim();
    if (!label || !filterValue) {
      return notify("Collection ka naam likhein.");
    }

    const colSlug = slugify(filterValue);
    if (collections.some((c) => slugify(c.filterValue) === colSlug)) {
      return notify("Is naam ya slug ki collection pehle se maujood hai.");
    }

    setBusy(true);
    const created: CollectionWithBanner = {
      label,
      filterValue,
      imagePath: newColImagePath.trim() || "/collections/earbuds.jpg",
      bannerImage: newColBannerImage.trim() || "",
      fallbackIcon: newColIcon.trim() || "🎧",
    };

    const updated = alignCollectionsWithWebsite([...collections, created]);
    setCollections(updated);
    if (created.bannerImage) {
      saveCollectionBannerLocal(created.filterValue, created.bannerImage);
    }
    syncStoreCache(updated, products);

    if (supabase) {
      const { error } = await supabase.from("collections").upsert({
        id: colSlug,
        label: created.label,
        filter_value: created.filterValue,
        image_path: created.imagePath,
        banner_image: created.bannerImage || null,
        fallback_icon: created.fallbackIcon,
        sort_order: updated.length,
      });
      if (error) {
        setBusy(false);
        return notify(error.message);
      }
    }

    setBusy(false);
    setNewColLabel("");
    setNewColFilterValue("");
    setNewColImagePath("/collections/earbuds.jpg");
    setNewColBannerImage("");
    setNewColIcon("🎧");
    notify(`"${created.label}" collection add ho gayi aur website par live hai!`);
  };

  const handleStartEditCollection = (idx: number) => {
    const target = collections[idx];
    if (!target) return;
    setEditingColIdx(idx);
    setEditColOriginalFilter(target.filterValue);
    setEditColLabel(target.label);
    setEditColFilterValue(target.filterValue);
    setEditColImagePath(target.imagePath || "/collections/earbuds.jpg");
    setEditColBannerImage(target.bannerImage || "");
    setEditColIcon(target.fallbackIcon || "🎧");
  };

  const handleCancelEditCollection = () => {
    setEditingColIdx(null);
    setEditColOriginalFilter("");
    setEditColLabel("");
    setEditColFilterValue("");
    setEditColImagePath("");
    setEditColBannerImage("");
    setEditColIcon("🎧");
  };

  const handleEditCollectionCircleFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "collections");
      setEditColImagePath(url);
      notify("Updated circle photo R2 par upload ho gayi!");
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleEditCollectionBannerFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "collection-banners");
      setEditColBannerImage(url);
      notify("Updated page banner R2 par upload ho gaya!");
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditedCollection = async (idx: number) => {
    const current = collections[idx];
    if (!current) return;

    const nextLabel = editColLabel.trim() || current.label;
    const nextFilter = (editColFilterValue.trim() || nextLabel).trim();
    const nextImagePath =
      editColImagePath.trim() || current.imagePath || "/collections/earbuds.jpg";
    const nextBannerImage = editColBannerImage.trim();
    const nextIcon = editColIcon.trim() || current.fallbackIcon || "🎧";

    setBusy(true);

    const updatedItem: CollectionWithBanner = {
      ...current,
      label: nextLabel,
      filterValue: nextFilter,
      imagePath: nextImagePath,
      bannerImage: nextBannerImage,
      fallbackIcon: nextIcon,
    };

    const nextCollections = alignCollectionsWithWebsite(
      collections.map((item, i) => (i === idx ? updatedItem : item))
    );

    const oldFilterLower = editColOriginalFilter.trim().toLowerCase();
    const shouldMigrateProductCategory =
      oldFilterLower && oldFilterLower !== nextFilter.toLowerCase();

    const nextProducts = shouldMigrateProductCategory
      ? products.map((prod) =>
          prod.category.trim().toLowerCase() === oldFilterLower
            ? { ...prod, category: nextFilter }
            : prod
        )
      : products;

    setCollections(nextCollections);
    if (shouldMigrateProductCategory) {
      setProducts(nextProducts);
    }

    if (editColOriginalFilter && editColOriginalFilter !== nextFilter) {
      saveCollectionBannerLocal(editColOriginalFilter, "");
    }
    saveCollectionBannerLocal(nextFilter, nextBannerImage);
    syncStoreCache(nextCollections, nextProducts);

    if (supabase) {
      const oldId = slugify(editColOriginalFilter || current.filterValue);
      const newId = slugify(nextFilter);

      if (oldId !== newId) {
        await supabase.from("collections").delete().eq("id", oldId);
      }

      const { error } = await supabase.from("collections").upsert({
        id: newId,
        label: nextLabel,
        filter_value: nextFilter,
        image_path: nextImagePath,
        banner_image: nextBannerImage || null,
        fallback_icon: nextIcon,
        sort_order: idx + 1,
      });

      if (error) {
        setBusy(false);
        return notify(error.message);
      }

      if (shouldMigrateProductCategory) {
        await supabase
          .from("products")
          .update({ category: nextFilter })
          .eq("category", editColOriginalFilter);
      }
    }

    setBusy(false);
    handleCancelEditCollection();
    notify(`"${nextLabel}" collection update ho gayi aur live hai!`);
  };

  const handleRemoveCollection = async (idx: number) => {
    const target = collections[idx];
    if (!target) return;

    setBusy(true);
    const updated = collections.filter((_, i) => i !== idx);
    setCollections(updated);
    saveCollectionBannerLocal(target.filterValue, "");
    syncStoreCache(updated, products);

    if (editingColIdx === idx) {
      handleCancelEditCollection();
    } else if (editingColIdx !== null && editingColIdx > idx) {
      setEditingColIdx(editingColIdx - 1);
    }

    if (supabase) {
      const colId = slugify(target.filterValue);
      const labelSlug = slugify(target.label);
      const idsToDelete = Array.from(
        new Set([colId, labelSlug].filter(Boolean))
      );

      const deleteAttempts = await Promise.all([
        idsToDelete.length > 0
          ? supabase.from("collections").delete().in("id", idsToDelete)
          : Promise.resolve({ error: null }),
        supabase
          .from("collections")
          .delete()
          .ilike("filter_value", target.filterValue.trim()),
        supabase
          .from("collections")
          .delete()
          .ilike("label", target.label.trim()),
        supabase
          .from("collections")
          .delete()
          .eq("sort_order", idx + 1),
      ]);

      const firstError = deleteAttempts.find((res) => res.error)?.error;
      if (firstError) {
        setBusy(false);
        await loadAll();
        return notify(`Delete error: ${firstError.message}`);
      }

      await loadAll();
    }

    setBusy(false);
    notify(`"${target.label}" collection remove ho gayi!`);
  };

  const handleCollectionUpload = async (idx: number, file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "collections");
      const updated = collections.map((item, i) =>
        i === idx ? { ...item, imagePath: url } : item
      );
      setCollections(updated);
      syncStoreCache(updated, products);

      const target = updated[idx];
      if (supabase) {
        await supabase.from("collections").upsert({
          id: slugify(target.filterValue),
          label: target.label,
          filter_value: target.filterValue,
          image_path: url,
          banner_image: target.bannerImage || null,
          fallback_icon: target.fallbackIcon,
          sort_order: idx + 1,
        });
      }
      notify(`${target.label} ki category image update ho gayi!`);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleCollectionBannerUpload = async (idx: number, file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadImageToR2(file, "collection-banners");
      const updated = collections.map((item, i) =>
        i === idx ? { ...item, bannerImage: url } : item
      );
      setCollections(updated);

      const target = updated[idx];
      saveCollectionBannerLocal(target.filterValue, url);
      syncStoreCache(updated, products);

      if (supabase) {
        await supabase
          .from("collections")
          .update({ banner_image: url })
          .eq("filter_value", target.filterValue);
      }

      notify(`${target.label} ka page banner upload aur save ho gaya!`);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Banner upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCollectionBannerUrl = async (idx: number) => {
    const target = collections[idx];
    if (!target) return;
    const url = (target.bannerImage || "").trim();
    saveCollectionBannerLocal(target.filterValue, url);
    syncStoreCache(collections, products);

    if (supabase) {
      setBusy(true);
      await supabase
        .from("collections")
        .update({ banner_image: url || null })
        .eq("filter_value", target.filterValue);
      setBusy(false);
    }

    notify(`${target.label} ka banner save ho gaya!`);
  };

  const handleMultipleProductFiles = async (files?: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    try {
      const uploadedUrls: string[] = [];
      for (const rawFile of Array.from(files)) {
        const url = await uploadImageToR2(rawFile, "products");
        uploadedUrls.push(url);
      }
      setPMediaList((prev) => {
        const next = Array.from(new Set([...prev, ...uploadedUrls]));
        setPImagePath(next[0] || "");
        return next;
      });
      notify(`${uploadedUrls.length} photo/video R2 par upload ho gayin!`);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleAddMediaUrl = () => {
    const clean = pMediaUrlInput.trim();
    if (!clean) return;
    setPMediaList((prev) => {
      const next = Array.from(new Set([...prev, clean]));
      setPImagePath(next[0] || "");
      return next;
    });
    setPMediaUrlInput("");
  };

  const handleSetCoverMedia = (index: number) => {
    setPMediaList((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const copy = [...prev];
      const [picked] = copy.splice(index, 1);
      const next = [picked, ...copy];
      setPImagePath(next[0] || "");
      return next;
    });
  };

  const handleRemoveMediaItem = (index: number) => {
    setPMediaList((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setPImagePath(next[0] || "");
      return next;
    });
  };

  const handleToggleBestSellerCheckbox = (checked: boolean) => {
    setPIsBestSeller(checked);
    setPBadge((prev) => {
      const trimmed = prev.trim();
      if (checked) {
        return isBestSellerBadgeValue(trimmed)
          ? trimmed
          : trimmed || "Best Seller";
      }
      return isBestSellerBadgeValue(trimmed) ? "" : prev;
    });
  };

  const handleToggleProductBestSellerQuick = async (prod: ProductWithColors) => {
    const currentlyMarked = isBestSellerBadgeValue(prod.badge);
    const nextChecked = !currentlyMarked;
    const nextBadge = nextChecked
      ? prod.badge && prod.badge.trim()
        ? prod.badge.trim()
        : "Best Seller"
      : "";

    const updatedProducts = products.map((item) =>
      item.id === prod.id ? { ...item, badge: nextBadge } : item
    );
    setProducts(updatedProducts);
    syncStoreCache(collections, updatedProducts);

    if (editingId === prod.id) {
      setPIsBestSeller(nextChecked);
      setPBadge(nextBadge);
    }

    if (supabase) {
      setBusy(true);
      const { error } = await supabase
        .from("products")
        .update({ badge: nextBadge || null })
        .eq("id", prod.id);
      setBusy(false);
      if (error) {
        notify(error.message);
        await loadAll();
        return;
      }
    }

    notify(
      nextChecked
        ? `"${prod.name}" Best Sellers mein show hoga!`
        : `"${prod.name}" Best Sellers se remove ho gaya!`
    );
  };

  const resetProductForm = () => {
    setEditingId(null);
    setPName("");
    setPSubtitle("");
    setNewSpecStepInput("");
    setPCategory(categoryOptions[0] || "Earbuds & Headphones");
    setPOriginalPrice("");
    setPSalePrice("");
    setPBadge("");
    setPIsBestSeller(false);
    setPEmoji("🎧");
    setPImagePath("");
    setPMediaList([]);
    setPMediaUrlInput("");
    setPColors([]);
    setPColorImages({});
    setNewColorInput("");
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return notify("Supabase missing");
    setBusy(true);

    const cleanedColors = Array.from(
      new Set(pColors.map((c) => c.trim()).filter(Boolean))
    );

    const cleanedColorImages: Record<string, string> = {};
    for (const col of cleanedColors) {
      const assigned = (pColorImages[col] || "").trim();
      if (assigned) {
        cleanedColorImages[col] = assigned;
      }
    }

    const baseMedia =
      pMediaList.length > 0
        ? pMediaList
        : pImagePath.trim()
        ? parseStoredMediaUrls(pImagePath)
        : [];

    const colorPhotoUrls = Object.values(cleanedColorImages).filter(Boolean);
    const normalizedMedia = Array.from(
      new Set([...baseMedia, ...colorPhotoUrls])
    );

    const storedImagePath =
      normalizedMedia.length > 1
        ? JSON.stringify(normalizedMedia)
        : normalizedMedia[0] || null;

    const formattedSubtitle =
      specSteps.length > 0
        ? specSteps.join("\n")
        : pSubtitle.trim() || "Official GrowMore Product";

    const rawBadge = pBadge.trim();
    const finalBadge = pIsBestSeller
      ? isBestSellerBadgeValue(rawBadge)
        ? rawBadge
        : rawBadge || "Best Seller"
      : isBestSellerBadgeValue(rawBadge)
      ? ""
      : rawBadge;

    const newId = editingId ?? Date.now();
    const baseRow = {
      id: newId,
      name: pName,
      subtitle: formattedSubtitle,
      category: pCategory,
      original_price: Number(pOriginalPrice || pSalePrice || 0),
      sale_price: Number(pSalePrice || 0),
      reviews: 12,
      badge: finalBadge || null,
      emoji: pEmoji || "🎧",
      image_path: storedImagePath,
      bg_tone: "bg-[#F3F4F6]",
    };

    const rowWithColors = {
      ...baseRow,
      colors: cleanedColors,
      color_images: cleanedColorImages,
    };

    let { error } = await supabase.from("products").upsert(rowWithColors);
    if (error) {
      const fallbackRes = await supabase.from("products").upsert(baseRow);
      error = fallbackRes.error;
    }

    setBusy(false);
    if (error) return notify(error.message);

    const savedProd: ProductWithColors = {
      id: newId,
      name: pName,
      subtitle: formattedSubtitle,
      category: pCategory,
      originalPrice: Number(pOriginalPrice || pSalePrice || 0),
      salePrice: Number(pSalePrice || 0),
      reviews: 12,
      badge: finalBadge || undefined,
      emoji: pEmoji || "🎧",
      imagePath: storedImagePath || undefined,
      bgTone: "bg-[#F3F4F6]",
      colors: cleanedColors,
      colorImages: cleanedColorImages,
    };

    const nextProds = editingId
      ? products.map((item) => (item.id === newId ? savedProd : item))
      : [savedProd, ...products];
    setProducts(nextProds);
    syncStoreCache(collections, nextProds);

    notify(editingId ? "Product update ho gaya!" : "Naya product add ho gaya!");
    resetProductForm();
    await loadAll();
  };

  const handleEditProduct = (p: ProductWithColors) => {
    const parsedList = parseStoredMediaUrls(p.imagePath);
    const hasBest = isBestSellerBadgeValue(p.badge);
    const existingColors = extractProductColors(p);
    const existingColorImgs = extractProductColorImages(p);

    setEditingId(p.id);
    setPName(p.name);
    setPSubtitle(p.subtitle);
    setNewSpecStepInput("");
    setPCategory(p.category);
    setPOriginalPrice(String(p.originalPrice));
    setPSalePrice(String(p.salePrice));
    setPBadge(p.badge || (hasBest ? "Best Seller" : ""));
    setPIsBestSeller(hasBest);
    setPEmoji(p.emoji);
    setPMediaList(parsedList);
    setPImagePath(parsedList[0] || "");
    setPMediaUrlInput("");
    setPColors(existingColors);
    setPColorImages(existingColorImgs);
    setNewColorInput("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteProduct = async (target: ProductWithColors) => {
    if (!supabase) return notify("Supabase configured nahi hai.");
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Kya aap sirf "${target.name}" ko delete karna chahte hain?`
      )
    ) {
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", target.id);

      if (error) {
        return notify(`Delete error: ${error.message}`);
      }

      const filtered = products.filter((item) => item.id !== target.id);
      setProducts(filtered);
      syncStoreCache(collections, filtered);

      if (editingId === target.id) {
        resetProductForm();
      }

      notify(`Sirf "${target.name}" delete ho gaya!`);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const handleOrderStatus = async (
    orderId: string,
    status: OrderItem["status"]
  ) => {
    if (!supabase) return;
    setOrders((prev) =>
      prev.map((item) => (item.id === orderId ? { ...item, status } : item))
    );
    setSelectedOrderModal((prev) =>
      prev && prev.id === orderId ? { ...prev, status } : prev
    );
    await supabase.from("orders").update({ status }).eq("id", orderId);
    notify(`Order #${orderId} → ${status}`);
  };

  const handleDeleteDeliveredOrder = async (order: AdminOrderRecord) => {
    if (!supabase) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Sirf Order #${order.id} (${order.customerName}) remove karein?`
      )
    ) {
      return;
    }

    setBusy(true);
    const { error } = await supabase.from("orders").delete().eq("id", order.id);
    setBusy(false);

    if (error) {
      return notify(`Order remove error: ${error.message}`);
    }

    knownOrderIdsRef.current.delete(order.id);
    setOrders((prev) => prev.filter((item) => item.id !== order.id));
    setSelectedOrderModal((prev) =>
      prev && prev.id === order.id ? null : prev
    );
    notify(
      `Sirf Order #${order.id} (${order.customerName}) list se remove ho gaya!`
    );
  };

  const handleCopyCustomerSummary = (order: AdminOrderRecord) => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    const fullAddress = [order.address, order.city].filter(Boolean).join(", ");
    const text = [
      `Order #${order.id}`,
      `Customer: ${order.customerName}`,
      `Phone: ${order.phone || "N/A"}`,
      order.customerEmail ? `Email: ${order.customerEmail}` : "",
      `Address: ${fullAddress || "N/A"}`,
      `Product: ${order.productName}${
        order.selectedColor ? ` (${order.selectedColor})` : ""
      } x ${order.qty}`,
      `Total: Rs. ${(order.unitPrice * order.qty).toLocaleString()} (${
        order.paymentMethod || "COD"
      })`,
    ]
      .filter(Boolean)
      .join("\n");

    navigator.clipboard.writeText(text).then(() => {
      notify(`Order #${order.id} ki poori detail copy ho gayi!`);
    });
  };

  // PROFESSIONAL LOGIN UI (NO PASSWORD HINT SHOWN)
  if (!unlocked) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1B0633] via-[#3B0764] to-[#111827] text-white flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white text-neutral-900 rounded-3xl overflow-hidden shadow-2xl border border-white/15">
          {/* Left Brand Panel */}
          <div className="lg:col-span-5 bg-gradient-to-b from-[#2A0548] via-[#3B0764] to-[#1F1135] text-white p-7 sm:p-8 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-extrabold uppercase tracking-wider text-[#FCD34D]">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                GrowMore Studio
              </div>

              <div>
                <h1 className="text-3xl font-black tracking-tight">
                  Grow<span className="text-[#FCD34D]">More</span>
                </h1>
                <p className="text-xs text-purple-100/85 mt-2 leading-relaxed">
                  Manage products, collections, banners, live customer orders,
                  messages, and app QR releases from one central workspace.
                </p>
              </div>
            </div>

            <div className="space-y-3 border-t border-white/10 pt-5 text-xs text-purple-100/80">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                  ⚡
                </span>
                <span>Real-Time Order &amp; Store Sync</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                  🎛️
                </span>
                <span>Instant Banner &amp; Section Controls</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-lg bg-white/10 flex items-center justify-center">
                  🔒
                </span>
                <span>Protected Admin Workspace</span>
              </div>
            </div>
          </div>

          {/* Right Login Form */}
          <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (passInput === ADMIN_PASSCODE) {
                  setLoginError("");
                  setUnlocked(true);
                } else {
                  setLoginError("Invalid admin passcode. Please try again.");
                }
              }}
              className="space-y-5 max-w-md w-full mx-auto"
            >
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D97706]">
                  Restricted Access
                </span>
                <h2 className="text-2xl font-black text-[#3B0764] mt-1">
                  Admin Sign In
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Enter your administrator passcode to access the store dashboard.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-passcode"
                  className="block text-xs font-extrabold uppercase tracking-wide text-gray-700"
                >
                  Admin Passcode
                </label>
                <div className="relative">
                  <input
                    id="admin-passcode"
                    type={showPasscode ? "text" : "password"}
                    autoFocus
                    placeholder="••••••••••••"
                    value={passInput}
                    onChange={(e) => {
                      setPassInput(e.target.value);
                      if (loginError) setLoginError("");
                    }}
                    className="w-full bg-[#F9FAFB] border border-gray-300 rounded-2xl pl-4 pr-16 py-3.5 text-sm font-medium focus:bg-white focus:outline-none focus:border-[#3B0764] focus:ring-2 focus:ring-purple-100 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[#3B0764] hover:text-[#581C87] px-2 py-1 rounded-lg cursor-pointer"
                  >
                    {showPasscode ? "Hide" : "Show"}
                  </button>
                </div>
                {loginError && (
                  <p className="text-xs font-bold text-red-600 pt-1">
                    {loginError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full bg-[#3B0764] hover:bg-[#581C87] text-white font-extrabold py-3.5 rounded-2xl text-sm cursor-pointer transition shadow-md"
              >
                Continue to Dashboard →
              </button>

              <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                <span>GrowMore Storefront</span>
                <Link
                  href="/"
                  className="font-bold text-[#3B0764] hover:underline"
                >
                  ← Back to Website
                </Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const activePreviewBanner = bannerImages[0] || bannerImage || "/banner.png";
  const activeMidBannerPreview = resolveMediaUrl(
    midBannerImage,
    "/mid-banner.png"
  );
  const activeFanZVideoCount = fanzScreens.filter((s) =>
    Boolean(s.videoUrl.trim())
  ).length;
  const totalOrdersRevenue = orders.reduce(
    (sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 1),
    0
  );
  const deliveredOrdersCount = orders.filter(
    (o) => o.status === "Delivered"
  ).length;
  const unreadMessagesCount = contactMessages.filter((m) => !m.is_read).length;

  const filteredOrders =
    orderFilterStatus === "ALL"
      ? orders
      : orders.filter((o) => o.status === orderFilterStatus);

  const sidebarNavItems: Array<{
    key: AdminTab;
    label: string;
    subtitle: string;
    icon: string;
    badge?: string;
    hasAlert?: boolean;
  }> = [
    {
      key: "products",
      label: "Products",
      subtitle: "1000×1000 px pics, prices & colors",
      icon: "🎧",
      badge: String(products.length),
    },
    {
      key: "orders",
      label: "Orders",
      subtitle:
        unreadOrdersCount > 0
          ? `${unreadOrdersCount} new order(s)!`
          : "Live customer orders",
      icon: "📦",
      badge: String(orders.length),
      hasAlert: unreadOrdersCount > 0,
    },
    {
      key: "messages",
      label: "Messages",
      subtitle:
        unreadMessagesCount > 0
          ? `${unreadMessagesCount} unread inquiry`
          : "Contact page inquiries",
      icon: "💬",
      badge: String(contactMessages.length),
      hasAlert: unreadMessagesCount > 0,
    },
    {
      key: "subscribers",
      label: "Subscribers",
      subtitle: "Footer newsletter emails",
      icon: "✉️",
      badge: String(subscribers.length),
    },
    {
      key: "collections",
      label: "Collections",
      subtitle: "Synced with website collections",
      icon: "🗂️",
      badge: String(collections.length),
    },
    {
      key: "banner",
      label: "Hero Banner",
      subtitle: "1920 × 780 px top slider",
      icon: "🖼️",
      badge: String(bannerImages.length),
    },
    {
      key: "midbanner",
      label: "Mid Banner",
      subtitle: midBannerEnabled ? "Status: ON (Visible)" : "Status: OFF (Hidden)",
      icon: "🎯",
      badge: midBannerEnabled ? "ON" : "OFF",
    },
    {
      key: "sale",
      label: "Sale Campaign",
      subtitle: `${saleCampaign.buttonLabel || "SUPER SALE"} (1920×780 px)`,
      icon: "🔥",
    },
    {
      key: "fanz",
      label: "FanZ Videos",
      subtitle: "4 screens • 1080×1920 (< 4 MB)",
      icon: "🎬",
      badge: `${activeFanZVideoCount}/4`,
    },
    {
      key: "news",
      label: "Latest News",
      subtitle: "1200 × 675 px guides & blog",
      icon: "📰",
      badge: String(newsList.length),
    },
    {
      key: "app",
      label: "App & QR",
      subtitle: "APK link & QR code for mobile scan",
      icon: "📱",
      badge: appConfig.downloadUrl.trim() ? "LIVE" : "SETUP",
    },
  ];

  const activeNavMeta =
    sidebarNavItems.find((item) => item.key === tab) || sidebarNavItems[0];

  const resolveOrderProductMedia = (o: AdminOrderRecord) => {
    const matchedProduct = products.find((p) =>
      o.productName.toLowerCase().includes(p.name.trim().toLowerCase())
    );
    const colorImg =
      o.selectedColor && matchedProduct?.colorImages
        ? matchedProduct.colorImages[o.selectedColor]
        : "";
    const matchedMedia = parseStoredMediaUrls(
      o.productImage || colorImg || matchedProduct?.imagePath || ""
    );
    return {
      matchedProduct,
      thumbUrl: matchedMedia[0] || "",
    };
  };

  return (
    <div className="min-h-screen bg-[#F3F4F6] text-neutral-900 flex flex-col lg:flex-row">
      {/* LEFT SIDEBAR (DESKTOP) */}
      <aside className="hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col lg:justify-between bg-gradient-to-b from-[#2A0548] via-[#3B0764] to-[#231942] text-white sticky top-0 h-screen border-r border-white/10 shadow-xl z-40">
        <div className="p-5 space-y-6 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
            <div>
              <span className="font-black text-2xl tracking-tight block leading-none">
                Grow<span className="text-[#FCD34D]">More</span>
              </span>
              <span className="text-[11px] text-purple-200/80 font-semibold mt-1 block">
                Admin Control Panel
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[10px] bg-emerald-500/20 text-[#6EE7B7] border border-emerald-400/40 px-2.5 py-1 rounded-full font-extrabold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {realtimeStatus === "connected" ? "REALTIME" : "LIVE SYNC"}
            </span>
          </div>

          <nav className="space-y-1.5">
            <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-purple-200/60">
              Store Management
            </div>
            {sidebarNavItems.map((item) => {
              const isActive = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-2xl text-left cursor-pointer transition ${
                    isActive
                      ? "bg-white text-[#3B0764] shadow-md"
                      : item.hasAlert
                      ? "bg-emerald-500/20 text-white border border-emerald-400/40"
                      : "text-purple-100/90 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0 ${
                        isActive
                          ? "bg-purple-100 text-[#3B0764]"
                          : "bg-white/10 text-white"
                      }`}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-black uppercase tracking-wide truncate flex items-center gap-1.5">
                        <span>{item.label}</span>
                        {item.hasAlert && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        )}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          isActive
                            ? "text-gray-500"
                            : item.hasAlert
                            ? "text-emerald-300 font-bold"
                            : "text-purple-200/70"
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[11px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                        isActive
                          ? "bg-[#3B0764] text-white"
                          : item.hasAlert
                          ? "bg-emerald-500 text-white"
                          : "bg-white/15 text-[#FCD34D]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2 bg-black/15">
          {lastSyncedAt && (
            <div className="text-[10px] text-purple-200/70 text-center font-medium">
              Last synced: {lastSyncedAt}
            </div>
          )}
          <button
            type="button"
            onClick={handleSyncDefaultsToSupabase}
            disabled={busy}
            className="w-full bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold py-2.5 px-3.5 rounded-xl cursor-pointer transition"
          >
            {busy ? "Syncing..." : "Sync Store & Collections"}
          </button>
          <Link
            href="/"
            className="w-full block text-center bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-extrabold py-2.5 px-4 rounded-xl transition shadow-sm"
          >
            View Live Storefront →
          </Link>
        </div>
      </aside>

      {/* RIGHT CONTENT SHELL */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TOP HEADER */}
        <header className="bg-white border-b border-gray-200 px-4 sm:px-8 py-4 sticky top-0 z-30 shadow-2xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="lg:hidden flex items-center gap-2 bg-[#3B0764] text-white px-3 py-1.5 rounded-xl">
                <span className="font-black text-sm tracking-tight">
                  Grow<span className="text-[#FCD34D]">More</span>
                </span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg">{activeNavMeta.icon}</span>
                  <h1 className="text-base sm:text-xl font-black uppercase text-[#3B0764]">
                    {activeNavMeta.label}
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {realtimeStatus === "connected"
                      ? "Real-Time Connected"
                      : "Auto-Sync Active"}
                  </span>
                </div>
                <p className="text-xs text-gray-500 hidden sm:block">
                  {activeNavMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void loadAll();
                  syncOrdersLive(false);
                  void syncSubscribersLive();
                  void syncContactMessagesLive();
                }}
                className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold px-3 py-2 rounded-xl cursor-pointer transition"
              >
                ↻ Refresh
              </button>
              <button
                type="button"
                onClick={handleSyncDefaultsToSupabase}
                disabled={busy}
                className="lg:hidden bg-purple-50 hover:bg-purple-100 text-[#3B0764] border border-purple-200 text-xs font-bold px-3 py-2 rounded-xl cursor-pointer transition"
              >
                Sync Data
              </button>
              <Link
                href="/"
                className="bg-[#3B0764] hover:bg-[#581C87] text-white text-xs font-bold px-4 py-2 rounded-xl transition shadow-2xs"
              >
                View Storefront →
              </Link>
            </div>
          </div>

          {/* MOBILE / TABLET HORIZONTAL NAV FALLBACK */}
          <div className="lg:hidden flex gap-2 overflow-x-auto pt-3 mt-3 border-t border-gray-100 pb-1">
            {sidebarNavItems.map((item) => {
              const isActive = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase cursor-pointer transition ${
                    isActive
                      ? "bg-[#3B0764] text-white shadow-2xs"
                      : item.hasAlert
                      ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                      : "bg-[#F3F4F6] text-neutral-700 hover:bg-purple-50"
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-white text-[#3B0764]"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {statusMsg && (
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 mt-4">
            <div className="bg-[#059669] text-white text-xs sm:text-sm font-bold px-4 py-3 rounded-xl shadow-sm flex items-center justify-between gap-3">
              <span>{statusMsg}</span>
              {tab !== "orders" && unreadOrdersCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTab("orders")}
                  className="bg-white text-[#059669] text-xs font-black px-3 py-1 rounded-lg cursor-pointer shrink-0"
                >
                  View Orders →
                </button>
              )}
            </div>
          </div>
        )}

        <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 flex-1">
          {/* TAB: APP DOWNLOAD LINK & QR CODE */}
          {tab === "app" && (
            <form
              onSubmit={handleSaveAppConfig}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              <div className="lg:col-span-7 bg-white rounded-2xl border border-gray-200 p-6 space-y-5 shadow-2xs">
                <div>
                  <h2 className="text-lg font-black uppercase text-[#3B0764]">
                    Mobile App APK Link &amp; QR Code Setup
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Play Store ke bina bhi aap `.apk` file Cloudflare R2 par
                    upload kar ke link aur QR code bana sakte hain. Jo customer
                    laptop par website khol kar mobile se QR scan karega, uske
                    phone mein APK download shuru ho jayegi.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    1. Upload `.apk` File to Cloudflare R2 (Auto Link Banega)
                  </label>
                  <input
                    type="file"
                    accept=".apk,application/vnd.android.package-archive,*"
                    disabled={busy}
                    onChange={(e) => handleApkFileUpload(e.target.files?.[0])}
                    className="text-xs file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:bg-[#3B0764] file:text-white file:font-bold cursor-pointer"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Flutter mein{" "}
                    <code className="text-[#3B0764] font-bold">
                      flutter build apk --release
                    </code>{" "}
                    se banne wali APK yahan select karein.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold mb-1">
                      2. Direct APK Download URL
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="https://pub-xxxx.r2.dev/app-releases/growmore.apk"
                      value={appConfig.downloadUrl}
                      onChange={(e) =>
                        setAppConfig((prev) => ({
                          ...prev,
                          downloadUrl: e.target.value,
                        }))
                      }
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#3B0764]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">
                      App Version
                    </label>
                    <input
                      type="text"
                      placeholder="v1.0.0"
                      value={appConfig.version}
                      onChange={(e) =>
                        setAppConfig((prev) => ({
                          ...prev,
                          version: e.target.value,
                        }))
                      }
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#3B0764]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    3. Customer Install Instructions (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={appConfig.installNote}
                    onChange={(e) =>
                      setAppConfig((prev) => ({
                        ...prev,
                        installNote: e.target.value,
                      }))
                    }
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#3B0764]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="bg-[#3B0764] hover:bg-[#581C87] text-white font-bold px-6 py-3 rounded-xl text-sm cursor-pointer transition shadow-sm"
                >
                  {busy ? "Saving..." : "Save App Link & QR Code"}
                </button>
              </div>

              {/* LIVE QR CODE PREVIEW CARD */}
              <div className="lg:col-span-5 bg-gradient-to-br from-[#3B0764] via-[#581C87] to-[#231942] text-white rounded-2xl p-6 space-y-5 shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#FCD34D] text-[#3B0764]">
                    Live QR Preview ({appConfig.version || "v1.0.0"})
                  </span>
                  <span className="text-xs text-purple-200 font-semibold">
                    Scan with Phone
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-5 flex flex-col items-center justify-center gap-3 text-[#3B0764]">
                  {appConfig.downloadUrl.trim() ? (
                    <>
                      <QRCodeSVG
                        value={appConfig.downloadUrl.trim()}
                        size={176}
                        bgColor="#FFFFFF"
                        fgColor="#3B0764"
                        level="M"
                      />
                      <span className="text-[11px] font-bold text-gray-600 break-all text-center max-w-full">
                        {appConfig.downloadUrl.trim()}
                      </span>
                    </>
                  ) : (
                    <div className="py-10 text-center space-y-1">
                      <div className="text-3xl">📱</div>
                      <p className="text-xs font-bold text-gray-600">
                        APK link dalte hi yahan QR code ban jayega
                      </p>
                    </div>
                  )}
                </div>

                <div className="bg-white/10 border border-white/15 rounded-xl p-3.5 space-y-2 text-xs">
                  <div className="font-extrabold text-[#FCD34D]">
                    Kaise kaam karega?
                  </div>
                  <p className="text-purple-100/90 leading-relaxed">
                    {appConfig.installNote || DEFAULT_APP_CONFIG.installNote}
                  </p>
                  {appConfig.downloadUrl.trim() && (
                    <a
                      href={appConfig.downloadUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block mt-1 bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold px-4 py-2 rounded-xl text-xs transition"
                    >
                      ⬇ Test APK Download Link
                    </a>
                  )}
                </div>
              </div>
            </form>
          )}

          {/* TAB: CUSTOMER MESSAGES */}
          {tab === "messages" && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-black uppercase text-[#3B0764]">
                      Customer Messages ({contactMessages.length})
                    </h2>
                    {unreadMessagesCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#3B0764] text-white text-xs font-extrabold">
                        {unreadMessagesCount} Unread
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Contact page se bheje gaye tamam messages yahan save aur show
                    hote hain.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void syncContactMessagesLive()}
                  className="bg-purple-50 hover:bg-purple-100 text-[#3B0764] border border-purple-200 text-xs font-bold px-3.5 py-2.5 rounded-xl cursor-pointer transition"
                >
                  ↻ Refresh Messages
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-2xs space-y-3">
                {loadingMessages ? (
                  <p className="text-sm text-neutral-500 py-6 text-center">
                    Loading messages...
                  </p>
                ) : contactMessages.length === 0 ? (
                  <p className="text-sm text-neutral-500 py-6 text-center">
                    Abhi tak koi contact message nahi aaya.
                  </p>
                ) : (
                  contactMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-2xl border p-4 space-y-2.5 transition ${
                        msg.is_read
                          ? "bg-[#F9FAFB] border-gray-200"
                          : "bg-purple-50/40 border-[#3B0764]/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-sm text-[#3B0764]">
                            {msg.name}
                          </span>
                          <span className="text-xs text-gray-600 font-medium">
                            ({msg.email})
                          </span>
                          {msg.phone && (
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                              📞 {msg.phone}
                            </span>
                          )}
                          {!msg.is_read && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                              New
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg bg-purple-100 text-[#3B0764]">
                            {msg.topic}
                          </span>
                          {msg.created_at && (
                            <span className="text-[11px] text-gray-500 font-medium">
                              {formatOrderDate(msg.created_at)}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-neutral-800 whitespace-pre-line bg-white border border-gray-200/80 rounded-xl p-3">
                        {msg.message}
                      </p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleToggleMessageRead(msg)}
                          className="text-xs font-bold px-3 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-[#3B0764] cursor-pointer transition"
                        >
                          {msg.is_read ? "Mark Unread" : "Mark as Read"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteContactMessage(msg)}
                          className="text-xs font-bold px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer transition"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: NEWSLETTER SUBSCRIBERS */}
          {tab === "subscribers" && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div>
                  <h2 className="text-lg font-black uppercase text-[#3B0764]">
                    Newsletter Subscribers ({subscribers.length})
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Footer mein Subscribe karne wale tamam customer emails yahan
                    live save hote hain.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void syncSubscribersLive()}
                    className="bg-purple-50 hover:bg-purple-100 text-[#3B0764] border border-purple-200 text-xs font-bold px-3.5 py-2.5 rounded-xl cursor-pointer transition"
                  >
                    ↻ Sync List
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyAllSubscribers}
                    className="bg-[#3B0764] hover:bg-[#581C87] text-white text-xs font-extrabold px-4 py-2.5 rounded-xl cursor-pointer transition shadow-2xs"
                  >
                    📋 Copy All Emails
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
                {subscribers.length === 0 ? (
                  <p className="p-8 text-center text-sm text-neutral-500">
                    Abhi tak kisi ne footer newsletter subscribe nahi kiya.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-gradient-to-r from-[#F3F4F6] to-purple-50/70 text-[#3B0764] uppercase text-xs border-b border-gray-200">
                        <tr>
                          <th className="p-4">#</th>
                          <th className="p-4">Email Address</th>
                          <th className="p-4">Source</th>
                          <th className="p-4">Subscribed Date</th>
                          <th className="p-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {subscribers.map((sub, idx) => (
                          <tr
                            key={`${sub.email}-${idx}`}
                            className="hover:bg-purple-50/30 transition"
                          >
                            <td className="p-4 font-bold text-gray-500">
                              {idx + 1}
                            </td>
                            <td className="p-4 font-extrabold text-[#3B0764]">
                              ✉️ {sub.email}
                            </td>
                            <td className="p-4">
                              <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-purple-50 text-[#581C87] border border-purple-200">
                                {sub.source}
                              </span>
                            </td>
                            <td className="p-4 text-xs text-gray-600">
                              {sub.createdAt
                                ? formatOrderDate(sub.createdAt)
                                : "Saved"}
                            </td>
                            <td className="p-4 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    typeof navigator !== "undefined" &&
                                    navigator.clipboard
                                  ) {
                                    navigator.clipboard
                                      .writeText(sub.email)
                                      .then(() =>
                                        notify(`"${sub.email}" copy ho gaya!`)
                                      );
                                  }
                                }}
                                className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-gray-200 text-[#3B0764] cursor-pointer"
                              >
                                Copy
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteSubscriber(sub)}
                                className="text-xs font-bold px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 1: HERO BANNER */}
          {tab === "banner" && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5 max-w-3xl shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-black uppercase text-[#3B0764]">
                  Update Hero Banner(s)
                </h2>
                <span className="text-xs font-bold text-gray-500">
                  {bannerImages.length} banner(s) added
                </span>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 text-xs text-[#3B0764] space-y-1">
                <div className="font-extrabold">
                  📐 Required Hero Banner Size: 1920 × 780 px (ya 1600 × 650 px)
                </div>
                <p className="text-[11px] text-gray-700">
                  Aspect Ratio <strong>2.45 : 1</strong> wide landscape rakhein,
                  text/product center ke <strong>1200 × 450 px</strong> safe
                  zone mein rakhein taake mobile par side se text cut na ho.
                  Image <strong>.jpg / .webp</strong> (&lt; 500 KB) ya Video{" "}
                  <strong>.mp4</strong> (&lt; 4 MB) upload karein.
                </p>
              </div>

              <div className="rounded-xl overflow-hidden border border-gray-200 bg-gradient-to-r from-[#5B21B6] to-[#312E81]">
                {isVideoUrl(activePreviewBanner) ? (
                  <video
                    src={activePreviewBanner}
                    muted
                    loop
                    autoPlay
                    playsInline
                    className="w-full max-h-64 object-cover opacity-85"
                  />
                ) : (
                  <img
                    src={activePreviewBanner}
                    alt="Banner preview"
                    className="w-full max-h-64 object-cover opacity-85"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Banner Title
                </label>
                <input
                  type="text"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Banner Subtitle
                </label>
                <input
                  type="text"
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Upload Hero Banner Media — Size: 1920 × 780 px (Cloudflare R2)
                </label>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  disabled={busy}
                  onChange={(e) => handleBannerFiles(e.target.files)}
                  className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-[#3B0764] file:text-white file:font-bold cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Ya Banner Media URL Add Karein (Size: 1920 × 780 px / 1600 ×
                  650 px)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="https://...r2.dev/banners/..."
                    value={bannerUrlInput}
                    onChange={(e) => setBannerUrlInput(e.target.value)}
                    className="flex-1 border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddBannerUrl}
                    className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#3B0764] text-xs font-bold cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {bannerImages.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-gray-700">
                    Added Hero Banners (Pehla item main/cover banner hai)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {bannerImages.map((bUrl, idx) => (
                      <div
                        key={`${bUrl}-${idx}`}
                        className="relative rounded-xl border border-gray-200 bg-gray-50 overflow-hidden h-28 flex items-center justify-center"
                      >
                        {isVideoUrl(bUrl) ? (
                          <video
                            src={bUrl}
                            muted
                            loop
                            autoPlay
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={bUrl}
                            alt={`Banner ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        )}

                        {idx === 0 && (
                          <span className="absolute top-1.5 left-1.5 bg-[#3B0764] text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                            Cover
                          </span>
                        )}

                        <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleSetCoverBanner(idx)}
                              className="bg-white/95 text-[#3B0764] text-[10px] font-bold px-2 py-0.5 rounded cursor-pointer shadow-2xs"
                            >
                              Set Cover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveBannerItem(idx)}
                            className="ml-auto bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded cursor-pointer shadow-2xs"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleSaveBanner}
                disabled={busy}
                className="bg-[#581C87] hover:bg-[#3B0764] text-white font-bold px-6 py-3 rounded-xl text-sm cursor-pointer transition"
              >
                {busy ? "Saving..." : "Save Banner(s) to Live Website"}
              </button>
            </div>
          )}

          {/* TAB 2: MID BANNER WITH ON / OFF TOGGLE */}
          {tab === "midbanner" && (
            <form
              onSubmit={handleSaveMidBanner}
              className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5 max-w-3xl shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-100">
                <div>
                  <h2 className="text-lg font-black uppercase text-[#3B0764]">
                    Mid Banner (Above Best Sellers)
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Home page par Shop by Collection aur Best Sellers ke
                    darmiyan show hota hai.
                  </p>
                </div>

                {/* ON / OFF BUTTON */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={midBannerEnabled}
                  onClick={() =>
                    void persistMidBannerVisibility(!midBannerEnabled)
                  }
                  className={`inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl border text-xs font-black uppercase tracking-wide cursor-pointer transition shadow-2xs ${
                    midBannerEnabled
                      ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                      : "bg-gray-100 border-gray-300 text-gray-600"
                  }`}
                >
                  <span>Mid Banner: {midBannerEnabled ? "ON" : "OFF"}</span>
                  <span
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
                      midBannerEnabled ? "bg-emerald-600" : "bg-gray-400"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        midBannerEnabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </span>
                </button>
              </div>

              {!midBannerEnabled && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs font-bold text-amber-900">
                  ⚠️ Mid Banner abhi OFF hai — website par dikhai nahi dega.
                  Wapas dikhane ke liye upar ON/OFF button dabayein.
                </div>
              )}

              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 text-xs text-[#3B0764] space-y-1">
                <div className="font-extrabold">
                  📐 Required Mid Banner Size: 1440 × 360 px (Ratio 4 : 1)
                </div>
                <p className="text-[11px] text-gray-700">
                  Alternative size <strong>1440 × 480 px</strong> (3:1) bhi
                  chalega. Image <strong>.webp / .jpg</strong> (&lt; 300 KB) ya
                  Video <strong>.mp4</strong> (&lt; 4 MB) use karein taake logo
                  aur products crop na hon.
                </p>
              </div>

              <div
                className={`w-full h-56 rounded-2xl overflow-hidden bg-[#131A2C] border border-gray-200 flex items-center justify-center transition ${
                  midBannerEnabled ? "opacity-100" : "opacity-40 grayscale"
                }`}
              >
                {activeMidBannerPreview &&
                isVideoUrl(activeMidBannerPreview) ? (
                  <video
                    src={activeMidBannerPreview}
                    muted
                    loop
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain"
                  />
                ) : activeMidBannerPreview ? (
                  <img
                    src={activeMidBannerPreview}
                    alt="Mid banner preview"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-300">
                    No Mid Banner image set
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Upload Banner Photo / Video — Size: 1440 × 360 px (Cloudflare
                  R2)
                </label>
                <input
                  type="file"
                  accept="image/*,video/*"
                  disabled={busy}
                  onChange={(e) => handleMidBannerUpload(e.target.files?.[0])}
                  className="text-xs file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-[#3B0764] file:text-white file:font-bold cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Ya Banner Image / Video URL Paste Karein (Size: 1440 × 360
                  px)
                </label>
                <input
                  type="text"
                  placeholder="https://...r2.dev/mid-banners/..."
                  value={midBannerImage}
                  onChange={(e) => setMidBannerImage(e.target.value)}
                  className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="bg-[#3B0764] hover:bg-[#581C87] text-white font-bold px-6 py-3 rounded-xl text-sm cursor-pointer transition"
              >
                {busy ? "Saving..." : "Save Mid Banner"}
              </button>
            </form>
          )}

          {/* TAB 3: COLLECTIONS (SYNCED WITH WEBSITE COLLECTIONS) */}
          {tab === "collections" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleAddCollection}
                className="lg:col-span-4 bg-white rounded-2xl border border-gray-200 p-6 space-y-4 shadow-2xs lg:sticky lg:top-24"
              >
                <div className="space-y-1 border-b border-gray-100 pb-3">
                  <h2 className="text-lg font-black uppercase text-[#3B0764]">
                    Add New Collection
                  </h2>
                  <p className="text-[11px] text-gray-500">
                    Website aur admin panel ki collections synced rehti hain.
                  </p>
                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-2 text-[11px] font-bold text-[#3B0764] mt-1">
                    📐 Required Sizes:
                    <br />• Circle Photo: <strong>1000 × 1000 px</strong> (1:1
                    Square)
                    <br />• Page Banner: <strong>1600 × 550 px</strong> (Wide
                    Landscape)
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-gray-800 mb-1">
                      Collection Name (Label)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="MagSafe Gear"
                      value={newColLabel}
                      onChange={(e) => setNewColLabel(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#3B0764]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-800 mb-1">
                      Category Filter Value
                    </label>
                    <input
                      type="text"
                      placeholder="MagSafe Gear (default same)"
                      value={newColFilterValue}
                      onChange={(e) => setNewColFilterValue(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#3B0764]"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-gray-800 mb-1">
                        Circle Photo URL (1000 × 1000 px)
                      </label>
                      <input
                        type="text"
                        value={newColImagePath}
                        onChange={(e) => setNewColImagePath(e.target.value)}
                        className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus:border-[#3B0764]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-800 mb-1">
                        Emoji
                      </label>
                      <input
                        type="text"
                        value={newColIcon}
                        onChange={(e) => setNewColIcon(e.target.value)}
                        className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm text-center focus:outline-none focus:border-[#3B0764]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-800 mb-1">
                      Page Banner URL (1600 × 550 px)
                    </label>
                    <input
                      type="text"
                      placeholder="https://...r2.dev/collection-banners/..."
                      value={newColBannerImage}
                      onChange={(e) => setNewColBannerImage(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-[#3B0764]"
                    />
                  </div>

                  <div className="bg-[#F9FAFB] border border-gray-200 rounded-xl p-3 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full overflow-hidden bg-white border border-gray-200 shrink-0 flex items-center justify-center text-lg">
                      {newColImagePath ? (
                        <img
                          src={newColImagePath}
                          alt="New collection preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        newColIcon || "🎧"
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-[#3B0764] truncate">
                        {newColLabel.trim() || "New Collection Preview"}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate">
                        {newColBannerImage.trim()
                          ? "Custom page banner set (1600×550 px)"
                          : "Default collection banner"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <label className="w-full bg-gray-100 hover:bg-gray-200 text-[#3B0764] text-xs font-bold py-2.5 px-3 rounded-xl text-center cursor-pointer transition">
                      Upload Circle Photo (1000 × 1000 px)
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={busy}
                        onChange={(e) =>
                          handleNewCollectionCircleFile(e.target.files?.[0])
                        }
                      />
                    </label>

                    <label className="w-full bg-purple-50 hover:bg-purple-100 text-[#581C87] text-xs font-bold py-2.5 px-3 rounded-xl text-center cursor-pointer transition">
                      Upload Page Banner (1600 × 550 px)
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        disabled={busy}
                        onChange={(e) =>
                          handleNewCollectionBannerFile(e.target.files?.[0])
                        }
                      />
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-[#3B0764] hover:bg-[#581C87] text-white font-bold py-3 px-6 rounded-xl text-sm cursor-pointer transition"
                >
                  {busy ? "Saving..." : "+ Add Collection"}
                </button>
              </form>

              <div className="lg:col-span-8 space-y-4">
                <div className="bg-white rounded-2xl border border-gray-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                  <div className="text-xs font-bold text-[#3B0764]">
                    ✓ Showing {collections.length} collections matched with
                    website storefront
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSyncDefaultsToSupabase}
                    className="text-xs font-extrabold px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-[#3B0764] cursor-pointer transition"
                  >
                    ↻ Sync With Website
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {collections.map((col, idx) => {
                    const colSlug = slugify(col.filterValue);
                    const isEditingThis = editingColIdx === idx;

                    return (
                      <div
                        key={`${col.filterValue}-${col.label}-${idx}`}
                        className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col justify-between space-y-4 shadow-2xs"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-12 h-12 rounded-full overflow-hidden bg-[#F3F4F6] border border-gray-200 shrink-0 flex items-center justify-center text-lg">
                                {col.imagePath ? (
                                  <img
                                    src={col.imagePath}
                                    alt={col.label}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  col.fallbackIcon || "🎧"
                                )}
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-extrabold text-sm text-[#3B0764] truncate">
                                  {col.label}
                                </h3>
                                <p className="text-[11px] text-neutral-500 truncate">
                                  {col.filterValue}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <Link
                                href={`/collections/${colSlug}`}
                                className="text-[11px] font-bold text-[#581C87] hover:underline px-1"
                              >
                                Open →
                              </Link>
                              <button
                                type="button"
                                onClick={() =>
                                  isEditingThis
                                    ? handleCancelEditCollection()
                                    : handleStartEditCollection(idx)
                                }
                                disabled={busy}
                                className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-purple-50 text-[#3B0764] hover:bg-purple-100 cursor-pointer transition"
                              >
                                {isEditingThis ? "Close" : "Edit"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveCollection(idx)}
                                disabled={busy}
                                className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer transition"
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          {isEditingThis ? (
                            <div className="bg-[#F9FAFB] border border-purple-200 rounded-xl p-3.5 space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                    Collection Name
                                  </label>
                                  <input
                                    type="text"
                                    value={editColLabel}
                                    onChange={(e) =>
                                      setEditColLabel(e.target.value)
                                    }
                                    className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                    Filter Value
                                  </label>
                                  <input
                                    type="text"
                                    value={editColFilterValue}
                                    onChange={(e) =>
                                      setEditColFilterValue(e.target.value)
                                    }
                                    className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                    Circle Photo URL (1000 × 1000 px)
                                  </label>
                                  <input
                                    type="text"
                                    value={editColImagePath}
                                    onChange={(e) =>
                                      setEditColImagePath(e.target.value)
                                    }
                                    className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                    Emoji
                                  </label>
                                  <input
                                    type="text"
                                    value={editColIcon}
                                    onChange={(e) =>
                                      setEditColIcon(e.target.value)
                                    }
                                    className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                  Page Banner URL (1600 × 550 px)
                                </label>
                                <input
                                  type="text"
                                  value={editColBannerImage}
                                  onChange={(e) =>
                                    setEditColBannerImage(e.target.value)
                                  }
                                  className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs"
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <label className="bg-white hover:bg-gray-100 border border-gray-300 text-[#3B0764] text-[11px] font-bold py-1.5 px-2.5 rounded-lg cursor-pointer transition">
                                  Circle (1000×1000)
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={busy}
                                    onChange={(e) =>
                                      handleEditCollectionCircleFile(
                                        e.target.files?.[0]
                                      )
                                    }
                                  />
                                </label>

                                <label className="bg-white hover:bg-gray-100 border border-gray-300 text-[#581C87] text-[11px] font-bold py-1.5 px-2.5 rounded-lg cursor-pointer transition">
                                  Banner (1600×550)
                                  <input
                                    type="file"
                                    accept="image/*,video/*"
                                    className="hidden"
                                    disabled={busy}
                                    onChange={(e) =>
                                      handleEditCollectionBannerFile(
                                        e.target.files?.[0]
                                      )
                                    }
                                  />
                                </label>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveEditedCollection(idx)
                                  }
                                  disabled={busy}
                                  className="ml-auto bg-[#3B0764] hover:bg-[#581C87] text-white text-[11px] font-bold py-1.5 px-3.5 rounded-lg cursor-pointer transition"
                                >
                                  {busy ? "Saving..." : "Save Changes"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="w-full h-28 rounded-xl overflow-hidden bg-[#0D0620] border border-gray-200 flex items-center justify-center">
                                {col.bannerImage ? (
                                  isVideoUrl(col.bannerImage) ? (
                                    <video
                                      src={col.bannerImage}
                                      muted
                                      loop
                                      autoPlay
                                      playsInline
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <img
                                      src={col.bannerImage}
                                      alt={`${col.label} banner`}
                                      className="w-full h-full object-cover"
                                    />
                                  )
                                ) : (
                                  <span className="text-xs text-purple-200/80 font-medium">
                                    No custom banner set yet (1600 × 550 px)
                                  </span>
                                )}
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                  Collection Page Banner URL (Size: 1600 × 550
                                  px)
                                </label>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    placeholder="https://... or /banners/power-banks.jpg"
                                    value={col.bannerImage || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setCollections((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? { ...item, bannerImage: val }
                                            : item
                                        )
                                      );
                                    }}
                                    className="flex-1 border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#3B0764]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSaveCollectionBannerUrl(idx)
                                    }
                                    disabled={busy}
                                    className="px-3 py-2 rounded-xl bg-[#3B0764] hover:bg-[#581C87] text-white text-xs font-bold cursor-pointer shrink-0 transition"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <label className="bg-[#581C87] hover:bg-[#3B0764] text-white text-[11px] font-bold py-2.5 px-3 rounded-xl text-center cursor-pointer transition">
                            Banner (1600×550)
                            <input
                              type="file"
                              accept="image/*,video/*"
                              className="hidden"
                              disabled={busy}
                              onChange={(e) =>
                                handleCollectionBannerUpload(
                                  idx,
                                  e.target.files?.[0]
                                )
                              }
                            />
                          </label>

                          <label className="bg-gray-100 hover:bg-gray-200 text-[#3B0764] text-[11px] font-bold py-2.5 px-3 rounded-xl text-center cursor-pointer transition">
                            Circle (1000×1000)
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={busy}
                              onChange={(e) =>
                                handleCollectionUpload(idx, e.target.files?.[0])
                              }
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: LATEST NEWS SLIDER */}
          {tab === "news" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleSaveNewsArticle}
                className="lg:col-span-5 bg-white rounded-2xl border border-gray-200 p-6 space-y-4 shadow-2xs"
              >
                <h2 className="text-lg font-black uppercase text-[#3B0764]">
                  {editingNewsId ? "Edit Latest News" : "Add Latest News Card"}
                </h2>

                <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-[11px] text-[#3B0764]">
                  <span className="font-extrabold">
                    📐 Required News Card Image Size:
                  </span>{" "}
                  <strong>1200 × 675 px</strong> (16:9 Landscape,{" "}
                  <strong>.jpg / .webp</strong> &lt; 300 KB).
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    News / Guide Title
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ANC Earbuds vs Normal Earbuds: Kaunsa Lena Behtar Hai?"
                    value={newsTitle}
                    onChange={(e) => setNewsTitle(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">Tag</label>
                    <input
                      type="text"
                      placeholder="Buying Guide"
                      value={newsTag}
                      onChange={(e) => setNewsTag(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Read Time
                    </label>
                    <input
                      type="text"
                      placeholder="3 min read"
                      value={newsReadTime}
                      onChange={(e) => setNewsReadTime(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    News Photo URL — Size: 1200 × 675 px (ya R2 Upload)
                  </label>
                  <input
                    type="text"
                    placeholder="https://...r2.dev/latest-news/..."
                    value={newsImage}
                    onChange={(e) => setNewsImage(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-xs"
                  />
                  <label className="inline-block mt-2 bg-purple-50 hover:bg-purple-100 text-[#3B0764] text-xs font-bold py-2 px-3.5 rounded-xl cursor-pointer transition">
                    Upload News Photo (1200 × 675 px)
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) =>
                        handleNewsImageUpload(e.target.files?.[0])
                      }
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Short Summary
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Article ka mukhtasar taaruf..."
                    value={newsSummary}
                    onChange={(e) => setNewsSummary(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Key Points (Har line = 1 bullet)
                  </label>
                  <textarea
                    rows={4}
                    placeholder={"Point 1...\nPoint 2...\nPoint 3..."}
                    value={newsPointsText}
                    onChange={(e) => setNewsPointsText(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Button Label
                    </label>
                    <input
                      type="text"
                      value={newsCtaLabel}
                      onChange={(e) => setNewsCtaLabel(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Button Link
                    </label>
                    <input
                      type="text"
                      value={newsCtaHref}
                      onChange={(e) => setNewsCtaHref(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 bg-[#3B0764] hover:bg-[#581C87] text-white font-bold py-3 rounded-xl text-sm cursor-pointer transition"
                  >
                    {editingNewsId ? "Update News Card" : "+ Add News Card"}
                  </button>
                  {editingNewsId && (
                    <button
                      type="button"
                      onClick={resetNewsForm}
                      className="px-4 py-3 rounded-xl border border-gray-300 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {newsList.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col justify-between space-y-3 shadow-2xs"
                  >
                    <div className="space-y-2.5">
                      <div className="w-full h-36 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 flex items-center justify-center">
                        {item.image ? (
                          <img
                            src={resolveMediaUrl(item.image, "/banner.png")}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs text-gray-400 font-bold">
                            Product Fallback Image (1200 × 675 px)
                          </span>
                        )}
                      </div>
                      <span className="inline-block text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-purple-50 text-[#3B0764]">
                        {item.tag} • {item.readTime}
                      </span>
                      <h3 className="text-sm font-extrabold text-neutral-900 line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="text-xs text-gray-500 line-clamp-2">
                        {item.summary}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={() => handleEditNewsArticle(item)}
                        className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-gray-200 text-[#3B0764] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNewsArticle(item.id)}
                        className="text-xs font-bold px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: 4 #GrowMoreFanZ SCREENS */}
          {tab === "fanz" && (
            <form
              onSubmit={handleSaveFanZScreens}
              className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black uppercase text-[#3B0764]">
                    #GrowMoreFanZ — 4 Screens Video &amp; Best Seller Fallback
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    In 4 screens mein aap video set kar sakte hain (Supabase mein
                    save hokar mobile aur laptop dono par live show hogi). Agar
                    kisi screen ki video khali hogi, to wahan automatically Best
                    Seller products show honge.
                  </p>
                </div>
                <span className="text-xs font-extrabold px-3 py-1.5 rounded-xl bg-purple-50 text-[#3B0764] border border-purple-200">
                  {activeFanZVideoCount} / 4 Videos Set •{" "}
                  {bestSellerFallbackProducts.length} Best Sellers Ready
                </span>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 text-xs text-[#3B0764] space-y-1">
                <div className="font-extrabold">
                  🎬 Required FanZ Video Size: 1080 × 1920 px (9:16 Vertical
                  Reel) • Max File Size: 4 MB
                </div>
                <p className="text-[11px] text-gray-700">
                  Format <strong>.mp4 (H.264)</strong> rakhein, duration{" "}
                  <strong>6–12 seconds</strong>, aur file size{" "}
                  <strong>3.5 MB – 4 MB se kam</strong> rakhein taake Vercel par
                  upload fail na ho aur mobile/iPhone par bina rukay autoplay
                  chale.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {fanzScreens.map((slot, idx) => {
                  const fallbackProd =
                    bestSellerFallbackProducts[
                      idx % Math.max(bestSellerFallbackProducts.length, 1)
                    ];
                  const linkedProd =
                    slot.productId != null
                      ? products.find((p) => p.id === slot.productId) ||
                        fallbackProd
                      : fallbackProd;
                  const hasVideo = Boolean(slot.videoUrl.trim());

                  return (
                    <div
                      key={slot.slotIndex}
                      className="rounded-2xl border border-gray-200 bg-[#F9FAFB] p-4 flex flex-col justify-between space-y-3.5"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black uppercase text-[#3B0764]">
                            Screen #{slot.slotIndex}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                              hasVideo
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {hasVideo ? "Video Active" : "Best Seller Fallback"}
                          </span>
                        </div>

                        <div className="w-full h-56 rounded-xl overflow-hidden bg-[#111827] border border-gray-200 flex items-center justify-center">
                          {hasVideo ? (
                            <video
                              src={slot.videoUrl}
                              muted
                              loop
                              autoPlay
                              playsInline
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-center p-3 space-y-1">
                              <div className="text-3xl">
                                {linkedProd?.emoji || "🎧"}
                              </div>
                              <div className="text-xs font-bold text-white line-clamp-1">
                                {linkedProd?.name || "Best Seller Product"}
                              </div>
                              <div className="text-[11px] text-amber-300 font-semibold">
                                Rs.{" "}
                                {(
                                  linkedProd?.salePrice || 2000
                                ).toLocaleString()}
                              </div>
                              <div className="text-[10px] text-gray-300">
                                Video empty → Best Seller shows here
                              </div>
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">
                            Video URL (1080×1920 MP4, &lt; 4 MB)
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              placeholder="https://...r2.dev/fanz-videos/..."
                              value={slot.videoUrl}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFanzScreens((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, videoUrl: val } : s
                                  )
                                );
                              }}
                              className="flex-1 bg-white border border-gray-300 rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-[#3B0764]"
                            />
                            {hasVideo && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFanzScreens((prev) =>
                                    prev.map((s, i) =>
                                      i === idx ? { ...s, videoUrl: "" } : s
                                    )
                                  )
                                }
                                title="Clear video (use Best Seller)"
                                className="px-2.5 py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold cursor-pointer"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">
                            Screen Caption
                          </label>
                          <input
                            type="text"
                            value={slot.caption}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFanzScreens((prev) =>
                                prev.map((s, i) =>
                                  i === idx ? { ...s, caption: val } : s
                                )
                              );
                            }}
                            className="w-full bg-white border border-gray-300 rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-[#3B0764]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">
                            Product Link / Best Seller Slot
                          </label>
                          <select
                            value={slot.productId ?? ""}
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              const nextProdId = rawVal ? Number(rawVal) : null;
                              setFanzScreens((prev) =>
                                prev.map((s, i) =>
                                  i === idx
                                    ? { ...s, productId: nextProdId }
                                    : s
                                )
                              );
                            }}
                            className="w-full bg-white border border-gray-300 rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-[#3B0764]"
                          >
                            <option value="">
                              Auto Best Seller #{idx + 1} (
                              {fallbackProd?.name || "Default"})
                            </option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} — Rs. {p.salePrice.toLocaleString()}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <label className="w-full bg-[#3B0764] hover:bg-[#581C87] text-white text-xs font-bold py-2.5 px-3 rounded-xl text-center cursor-pointer transition">
                        {busy
                          ? "Uploading..."
                          : `Upload Video #${slot.slotIndex} (1080×1920, <4MB)`}
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          disabled={busy}
                          onChange={(e) =>
                            handleFanZVideoUpload(idx, e.target.files?.[0])
                          }
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="bg-[#3B0764] hover:bg-[#581C87] text-white font-bold px-6 py-3 rounded-xl text-sm cursor-pointer transition"
                >
                  {busy ? "Saving..." : "Save FanZ Screens"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 6: SALE / CAMPAIGN */}
          {tab === "sale" && (
            <form
              onSubmit={handleSaveSaleCampaign}
              className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black uppercase text-[#3B0764]">
                    Sale / Campaign Settings
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Navbar button ka naam badlein, campaign banner lagayein, aur
                    apni marzi ke collections ya products select karein.
                  </p>
                </div>
                <Link
                  href="/sale"
                  className="text-xs font-bold text-[#3B0764] hover:underline"
                >
                  Open Campaign Page (/sale) →
                </Link>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3.5 text-xs text-[#3B0764] space-y-1">
                <div className="font-extrabold">
                  📐 Required Campaign Banner Size: 1920 × 780 px (ya 1600 ×
                  650 px)
                </div>
                <p className="text-[11px] text-gray-700">
                  Wide landscape (<strong>2.45 : 1</strong>) image rakhein, main
                  heading/offers center ke <strong>1200 × 450 px</strong> safe
                  zone mein rakhein, aur <strong>.jpg / .webp</strong> (&lt; 500
                  KB) ya <strong>.mp4</strong> (&lt; 4 MB) use karein.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Navbar Button Name
                  </label>
                  <input
                    type="text"
                    placeholder="SUPER SALE"
                    value={saleCampaign.buttonLabel}
                    onChange={(e) =>
                      setSaleCampaign((prev) => ({
                        ...prev,
                        buttonLabel: e.target.value,
                      }))
                    }
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Campaign Page Title
                  </label>
                  <input
                    type="text"
                    placeholder="Super Sale & Special Campaigns"
                    value={saleCampaign.pageTitle}
                    onChange={(e) =>
                      setSaleCampaign((prev) => ({
                        ...prev,
                        pageTitle: e.target.value,
                      }))
                    }
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Campaign Subtitle
                  </label>
                  <input
                    type="text"
                    placeholder="Limited-time deals & featured collections"
                    value={saleCampaign.subtitle}
                    onChange={(e) =>
                      setSaleCampaign((prev) => ({
                        ...prev,
                        subtitle: e.target.value,
                      }))
                    }
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold mb-1">
                    Campaign Banner URL — Size: 1920 × 780 px / 1600 × 650 px
                  </label>
                  <input
                    type="text"
                    placeholder="https://...r2.dev/sale-campaigns/..."
                    value={saleCampaign.bannerImage}
                    onChange={(e) =>
                      setSaleCampaign((prev) => ({
                        ...prev,
                        bannerImage: e.target.value,
                      }))
                    }
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="inline-block bg-purple-50 hover:bg-purple-100 text-[#3B0764] text-xs font-bold py-2.5 px-4 rounded-xl cursor-pointer transition">
                    Upload Banner (1920 × 780 px)
                    <input
                      type="file"
                      accept="image/*,video/*"
                      className="hidden"
                      disabled={busy}
                      onChange={(e) =>
                        handleSaleBannerFile(e.target.files?.[0])
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase text-[#3B0764]">
                    Select Collections (
                    {saleCampaign.selectedCollectionSlugs.length} selected)
                  </label>
                  {saleCampaign.selectedCollectionSlugs.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSaleCampaign((prev) => ({
                          ...prev,
                          selectedCollectionSlugs: [],
                        }))
                      }
                      className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                    >
                      Clear Collections
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {collections.map((col, idx) => {
                    const s = slugify(col.filterValue);
                    const checked =
                      saleCampaign.selectedCollectionSlugs.includes(s);
                    return (
                      <button
                        type="button"
                        key={`${s}-${idx}`}
                        onClick={() => toggleSaleCollectionSelection(s)}
                        style={
                          checked ? { backgroundColor: "#3B0764" } : undefined
                        }
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition border ${
                          checked
                            ? "text-white border-[#3B0764]"
                            : "bg-gray-50 text-gray-700 border-gray-200 hover:border-[#3B0764]"
                        }`}
                      >
                        {checked ? "✓ " : ""}
                        {col.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold uppercase text-[#3B0764]">
                    Select Specific Products (
                    {saleCampaign.selectedProductIds.length} selected)
                  </label>
                  {saleCampaign.selectedProductIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSaleCampaign((prev) => ({
                          ...prev,
                          selectedProductIds: [],
                        }))
                      }
                      className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                    >
                      Clear Products
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {products.map((p) => {
                    const checked = saleCampaign.selectedProductIds.includes(
                      p.id
                    );
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                          checked
                            ? "bg-purple-50 border-[#3B0764] font-bold text-[#3B0764]"
                            : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSaleProductSelection(p.id)}
                            className="accent-[#3B0764] cursor-pointer"
                          />
                          <span className="truncate">{p.name}</span>
                        </div>
                        <span className="text-[11px] font-extrabold shrink-0">
                          Rs. {p.salePrice.toLocaleString()}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="bg-[#3B0764] hover:bg-[#581C87] text-white font-bold px-6 py-3 rounded-xl text-sm cursor-pointer transition"
                >
                  {busy ? "Saving..." : "Save Campaign Settings"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 7: PRODUCTS */}
          {tab === "products" && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
              <form
                onSubmit={handleSaveProduct}
                className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4 h-fit shadow-2xs"
              >
                <h2 className="text-lg font-black uppercase text-[#3B0764]">
                  {editingId ? "Edit Product" : "Add New Product"}
                </h2>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Wireless Earbuds Pro"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                {/* Expanded Subtitle / Key Specs + Step-by-Step Builder */}
                <div className="space-y-2.5 bg-[#F9FAFB] border border-gray-200 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-extrabold text-[#3B0764]">
                      Subtitle / Key Specs (Step-by-Step)
                    </label>
                    <span className="text-[11px] font-bold text-gray-500">
                      {specSteps.length}{" "}
                      {specSteps.length === 1 ? "line" : "lines"}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Ek spec likhein (e.g. Quad Mic ENC Noise Cancellation)"
                      value={newSpecStepInput}
                      onChange={(e) => setNewSpecStepInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddSpecStep();
                        }
                      }}
                      className="flex-1 bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#3B0764]"
                    />
                    <button
                      type="button"
                      onClick={handleAddSpecStep}
                      className="px-3.5 py-2 rounded-xl bg-[#3B0764] hover:bg-[#581C87] text-white text-xs font-bold cursor-pointer shrink-0 transition"
                    >
                      + Add Step
                    </button>
                  </div>

                  {specSteps.length > 0 && (
                    <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                      {specSteps.map((step, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5"
                        >
                          <span className="text-[11px] font-black text-[#3B0764] w-5 shrink-0">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={step}
                            onChange={(e) =>
                              handleUpdateSpecStep(idx, e.target.value)
                            }
                            className="flex-1 text-xs text-gray-900 focus:outline-none bg-transparent"
                          />
                          <button
                            type="button"
                            onClick={() => handleMoveSpecStep(idx, -1)}
                            disabled={idx === 0}
                            title="Move up"
                            className="text-[11px] font-bold px-1.5 py-0.5 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSpecStep(idx, 1)}
                            disabled={idx === specSteps.length - 1}
                            title="Move down"
                            className="text-[11px] font-bold px-1.5 py-0.5 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSpecStep(idx)}
                            title="Remove spec"
                            className="text-[11px] font-bold px-1.5 py-0.5 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Ya Direct Multi-Line Mein Likhein (Har line = 1 bullet)
                    </label>
                    <textarea
                      rows={5}
                      placeholder={
                        "Quad Mic ENC Noise Cancellation\nLow Latency Gaming Mode\nPowerful Bass Stereo Sound\nBluetooth Stable Connectivity"
                      }
                      value={pSubtitle}
                      onChange={(e) => setPSubtitle(e.target.value)}
                      className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed focus:outline-none focus:border-[#3B0764]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Category
                  </label>
                  <select
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value)}
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm bg-white"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Original Price
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="2850"
                      value={pOriginalPrice}
                      onChange={(e) => setPOriginalPrice(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Sale Price
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="1990"
                      value={pSalePrice}
                      onChange={(e) => setPSalePrice(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {/* Custom Product Colors + Per-Color Image */}
                <div className="space-y-3 bg-[#F9FAFB] border border-gray-200 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-extrabold text-[#3B0764]">
                      Available Colors &amp; Color Photos (1000 × 1000 px)
                    </label>
                    <span className="text-[11px] font-bold text-gray-500">
                      {pColors.length}{" "}
                      {pColors.length === 1 ? "color" : "colors"}
                    </span>
                  </div>

                  <p className="text-[11px] text-gray-500 leading-snug">
                    Sirf wahi colors add karein jo is product mein available
                    hain. Har color ke liye <strong>1000 × 1000 px</strong>{" "}
                    (white bg) photo assign karein.
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_COLOR_PRESETS.map((preset) => {
                      const added = pColors.some(
                        (c) => c.toLowerCase() === preset.toLowerCase()
                      );
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleAddProductColor(preset)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition border ${
                            added
                              ? "bg-[#3B0764] text-white border-[#3B0764]"
                              : "bg-white text-gray-700 border-gray-300 hover:border-[#3B0764]"
                          }`}
                        >
                          {added ? "✓ " : "+ "}
                          {preset}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Apni marzi ka color likhein (e.g. Cosmic Orange, Black)"
                      value={newColorInput}
                      onChange={(e) => setNewColorInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddProductColor();
                        }
                      }}
                      className="flex-1 bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#3B0764]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddProductColor()}
                      className="px-3.5 py-2 rounded-xl bg-[#3B0764] hover:bg-[#581C87] text-white text-xs font-bold cursor-pointer shrink-0 transition"
                    >
                      + Add Color
                    </button>
                  </div>

                  {pColors.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {pColors.map((color) => {
                        const assignedUrl = pColorImages[color] || "";
                        return (
                          <div
                            key={color}
                            className="bg-white border border-gray-200 rounded-xl p-2.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-9 h-9 rounded-lg border border-gray-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                                  {assignedUrl ? (
                                    <img
                                      src={assignedUrl}
                                      alt={color}
                                      className="w-full h-full object-contain"
                                    />
                                  ) : (
                                    <span className="text-[10px] text-gray-400">
                                      No pic
                                    </span>
                                  )}
                                </div>
                                <span className="text-xs font-extrabold text-[#3B0764] truncate">
                                  {color}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveProductColor(color)}
                                className="text-[11px] font-bold px-2 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <select
                                value={assignedUrl}
                                onChange={(e) =>
                                  handleSetColorImage(color, e.target.value)
                                }
                                className="flex-1 bg-[#F9FAFB] border border-gray-300 rounded-lg px-2 py-1.5 text-[11px] focus:outline-none focus:border-[#3B0764]"
                              >
                                <option value="">
                                  -- Choose photo from product media --
                                </option>
                                {pMediaList.map((mUrl, mIdx) => (
                                  <option key={`${mUrl}-${mIdx}`} value={mUrl}>
                                    Photo #{mIdx + 1}:{" "}
                                    {mUrl.split("/").pop() || mUrl}
                                  </option>
                                ))}
                              </select>

                              <label className="bg-purple-50 hover:bg-purple-100 text-[#3B0764] text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer shrink-0 transition">
                                Upload
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  disabled={busy}
                                  onChange={(e) =>
                                    handleUploadColorPhoto(
                                      color,
                                      e.target.files?.[0]
                                    )
                                  }
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={pIsBestSeller}
                      onChange={(e) =>
                        handleToggleBestSellerCheckbox(e.target.checked)
                      }
                      className="w-4 h-4 accent-[#3B0764] rounded cursor-pointer"
                    />
                    <span className="text-xs font-extrabold text-[#3B0764]">
                      Best Seller (Show in Best Sellers)
                    </span>
                  </label>
                  <span className="text-[11px] font-bold text-[#581C87]">
                    {pIsBestSeller ? "✓ Active" : "Off"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Badge (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Best Seller"
                      value={pBadge}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPBadge(val);
                        if (isBestSellerBadgeValue(val)) {
                          setPIsBestSeller(true);
                        }
                      }}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Fallback Emoji
                    </label>
                    <input
                      type="text"
                      value={pEmoji}
                      onChange={(e) => setPEmoji(e.target.value)}
                      className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    📐 Product Media — Photo: 1000 × 1000 px (White Bg) • Video:
                    1000×1000 / 1080×1920 MP4 (&lt; 4 MB)
                  </label>
                  <input
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    disabled={busy}
                    onChange={(e) => handleMultipleProductFiles(e.target.files)}
                    className="text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-[#3B0764] file:text-white file:font-bold cursor-pointer"
                  />

                  <div className="flex gap-2 mt-2.5">
                    <input
                      type="text"
                      placeholder="Ya photo/video URL add karein (1000 × 1000 px)..."
                      value={pMediaUrlInput}
                      onChange={(e) => setPMediaUrlInput(e.target.value)}
                      className="flex-1 border border-gray-300 rounded-xl px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddMediaUrl}
                      className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#3B0764] text-xs font-bold cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>

                  {pMediaList.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-2.5">
                      {pMediaList.map((mediaUrl, idx) => (
                        <div
                          key={`${mediaUrl}-${idx}`}
                          className="relative rounded-xl border border-gray-200 bg-white overflow-hidden aspect-square flex items-center justify-center"
                        >
                          {isVideoUrl(mediaUrl) ? (
                            <video
                              src={mediaUrl}
                              muted
                              loop
                              autoPlay
                              playsInline
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img
                              src={mediaUrl}
                              alt={`Media ${idx + 1}`}
                              className="w-full h-full object-contain p-1"
                            />
                          )}

                          {idx === 0 && (
                            <span className="absolute top-1.5 left-1.5 bg-[#3B0764] text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                              Cover
                            </span>
                          )}

                          <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1">
                            {idx > 0 && (
                              <button
                                type="button"
                                onClick={() => handleSetCoverMedia(idx)}
                                className="bg-white/95 text-[#3B0764] text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer shadow-2xs"
                              >
                                Cover
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleRemoveMediaItem(idx)}
                              className="ml-auto bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded cursor-pointer shadow-2xs"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 bg-[#3B0764] hover:bg-[#581C87] text-white font-bold py-3 rounded-xl text-sm cursor-pointer transition"
                  >
                    {busy
                      ? "Please wait..."
                      : editingId
                      ? "Update Product"
                      : "Add Product"}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="px-4 py-3 rounded-xl border border-gray-300 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="xl:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
                {products.map((p) => {
                  const mediaItems = parseStoredMediaUrls(p.imagePath);
                  const coverUrl = mediaItems[0] || "";
                  const isBest = isBestSellerBadgeValue(p.badge);
                  const prodColors = extractProductColors(p);

                  return (
                    <div
                      key={p.id}
                      className="bg-white rounded-2xl border border-gray-200 p-4 flex gap-4 items-center justify-between shadow-2xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative w-16 h-16 rounded-xl bg-white border border-gray-100 shrink-0 overflow-hidden flex items-center justify-center text-2xl">
                          {coverUrl ? (
                            isVideoUrl(coverUrl) ? (
                              <video
                                src={coverUrl}
                                muted
                                loop
                                autoPlay
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <img
                                src={coverUrl}
                                alt={p.name}
                                className="w-full h-full object-contain p-1"
                              />
                            )
                          ) : (
                            p.emoji
                          )}
                          {mediaItems.length > 1 && (
                            <span className="absolute bottom-1 right-1 bg-[#3B0764]/90 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded">
                              +{mediaItems.length - 1}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-bold uppercase text-[#D97706]">
                              {p.category}
                            </span>
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#3B0764] bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-md cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isBest}
                                disabled={busy}
                                onChange={() =>
                                  handleToggleProductBestSellerQuick(p)
                                }
                                className="w-3.5 h-3.5 accent-[#3B0764] cursor-pointer"
                              />
                              <span>Best Seller</span>
                            </label>
                          </div>
                          <h4 className="font-bold text-sm truncate text-neutral-900 mt-0.5">
                            {p.name}
                          </h4>
                          <p className="text-xs font-black text-[#3B0764]">
                            Rs. {p.salePrice.toLocaleString()}{" "}
                            {p.originalPrice > p.salePrice && (
                              <span className="text-neutral-400 line-through font-normal">
                                Rs. {p.originalPrice.toLocaleString()}
                              </span>
                            )}
                          </p>
                          {prodColors.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {prodColors.map((c) => (
                                <span
                                  key={c}
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-700"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditProduct(p)}
                          className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-gray-200 text-[#3B0764] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p)}
                          className="text-xs font-bold px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 8: ORDERS */}
          {tab === "orders" && (
            <div className="space-y-4">
              {orders.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs">
                    <div className="text-[11px] font-extrabold uppercase text-gray-500">
                      Total Orders
                    </div>
                    <div className="text-2xl font-black text-[#3B0764] mt-1">
                      {orders.length}
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs">
                    <div className="text-[11px] font-extrabold uppercase text-gray-500">
                      Total Order Value
                    </div>
                    <div className="text-2xl font-black text-[#3B0764] mt-1">
                      Rs. {totalOrdersRevenue.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs">
                    <div className="text-[11px] font-extrabold uppercase text-gray-500">
                      Pending / Processing
                    </div>
                    <div className="text-2xl font-black text-[#D97706] mt-1">
                      {orders.filter((o) => o.status === "Processing").length}
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs flex flex-col justify-between">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase text-gray-500">
                        Delivered Orders
                      </div>
                      <div className="text-2xl font-black text-emerald-700 mt-1">
                        {deliveredOrdersCount}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {orders.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-gray-200 rounded-2xl px-4 py-3 shadow-2xs">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        "ALL",
                        "Processing",
                        "Shipped",
                        "Delivered",
                        "Cancelled",
                      ] as const
                    ).map((st) => {
                      const count =
                        st === "ALL"
                          ? orders.length
                          : orders.filter((o) => o.status === st).length;
                      const active = orderFilterStatus === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderFilterStatus(st)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                            active
                              ? "bg-[#3B0764] text-white"
                              : "bg-[#F3F4F6] text-gray-700 hover:bg-purple-50"
                          }`}
                        >
                          {st} ({count})
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] text-gray-500 font-semibold">
                    Tip: Status &ldquo;Delivered&rdquo; karne par single Remove
                    button aa jata hai.
                  </span>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-2xs">
                {filteredOrders.length === 0 ? (
                  <p className="p-8 text-center text-sm text-neutral-500">
                    {orders.length === 0
                      ? "Abhi tak koi order nahi aaya. Storefront se koi bhi order place karega to yahan foran live dikhe ga."
                      : `Is filter (${orderFilterStatus}) mein koi order nahi hai.`}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-gradient-to-r from-[#F3F4F6] to-purple-50/70 text-[#3B0764] uppercase text-xs border-b border-gray-200">
                        <tr>
                          <th className="p-4">Order &amp; Time</th>
                          <th className="p-4">Ordered Product</th>
                          <th className="p-4">Customer Complete Details</th>
                          <th className="p-4">Bill &amp; Payment</th>
                          <th className="p-4">Status &amp; Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {filteredOrders.map((o) => {
                          const hasAccount = Boolean(
                            o.userId || o.customerEmail
                          );
                          const { matchedProduct, thumbUrl } =
                            resolveOrderProductMedia(o);
                          const isDelivered = o.status === "Delivered";

                          return (
                            <tr
                              key={o.id}
                              className={`align-top transition ${
                                isDelivered
                                  ? "bg-emerald-50/20 hover:bg-emerald-50/40"
                                  : "hover:bg-purple-50/30"
                              }`}
                            >
                              <td className="p-4 whitespace-nowrap space-y-1.5">
                                <span className="inline-block px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 font-black text-[#3B0764]">
                                  #{o.id}
                                </span>
                                {o.createdAt && (
                                  <div className="text-[11px] text-gray-500 font-medium">
                                    {formatOrderDate(o.createdAt)}
                                  </div>
                                )}
                                <div>
                                  {hasAccount ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-purple-100 text-[#3B0764]">
                                      Account Order
                                    </span>
                                  ) : (
                                    <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                      Guest Checkout
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="p-4 text-xs sm:text-sm text-neutral-800">
                                <div className="flex items-start gap-3.5 min-w-[230px]">
                                  <div className="w-16 h-16 rounded-2xl bg-white border border-gray-200 shadow-2xs shrink-0 overflow-hidden flex items-center justify-center text-2xl">
                                    {thumbUrl ? (
                                      isVideoUrl(thumbUrl) ? (
                                        <video
                                          src={thumbUrl}
                                          muted
                                          loop
                                          autoPlay
                                          playsInline
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <img
                                          src={thumbUrl}
                                          alt={o.productName}
                                          className="w-full h-full object-contain p-1.5"
                                        />
                                      )
                                    ) : (
                                      matchedProduct?.emoji || "🎧"
                                    )}
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="font-extrabold text-neutral-900 leading-snug">
                                      {o.productName}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-[#3B0764]">
                                        Qty: {o.qty}
                                      </span>
                                      <span className="text-[11px] font-semibold text-gray-600">
                                        @ Rs. {o.unitPrice.toLocaleString()}
                                      </span>
                                      {o.selectedColor && (
                                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                          Color: {o.selectedColor}
                                        </span>
                                      )}
                                    </div>
                                    {(o.category || matchedProduct?.category) && (
                                      <div className="text-[11px] text-gray-400 font-semibold">
                                        {o.category || matchedProduct?.category}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="p-4 min-w-[260px]">
                                <div className="bg-[#F9FAFB] border border-gray-200 rounded-xl p-3 space-y-1.5 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-black text-sm text-neutral-900">
                                      👤 {o.customerName}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyCustomerSummary(o)
                                      }
                                      className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-white border border-gray-300 hover:border-[#3B0764] text-[#3B0764] cursor-pointer"
                                    >
                                      Copy
                                    </button>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-neutral-800 font-semibold">
                                    <span>📞 {o.phone || "No phone"}</span>
                                    {o.city && (
                                      <span className="text-[#3B0764] font-extrabold">
                                        🏙️ {o.city}
                                      </span>
                                    )}
                                  </div>

                                  {o.customerEmail && (
                                    <div className="text-[#581C87] font-medium break-all">
                                      ✉️ {o.customerEmail}
                                    </div>
                                  )}

                                  <div className="text-neutral-700 leading-snug pt-0.5 border-t border-gray-200/80">
                                    <span className="font-bold text-gray-900">
                                      📍 Address:{" "}
                                    </span>
                                    {o.address || "Street address not provided"}
                                    {o.city ? `, ${o.city}` : ""}
                                  </div>

                                  {o.notes && (
                                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                                      📝 Note: {o.notes}
                                    </div>
                                  )}
                                </div>
                              </td>

                              <td className="p-4 whitespace-nowrap space-y-1">
                                <div className="font-black text-[#3B0764] text-sm">
                                  Rs. {(o.unitPrice * o.qty).toLocaleString()}
                                </div>
                                <div className="text-[11px] font-bold text-gray-600">
                                  {o.paymentMethod || "COD"}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrderModal(o)}
                                  className="mt-1 inline-block text-[11px] font-extrabold text-[#581C87] hover:underline cursor-pointer"
                                >
                                  View Full Slip →
                                </button>
                              </td>

                              <td className="p-4 whitespace-nowrap">
                                <div className="flex flex-col gap-2">
                                  <select
                                    value={o.status}
                                    onChange={(e) =>
                                      handleOrderStatus(
                                        o.id,
                                        e.target.value as OrderItem["status"]
                                      )
                                    }
                                    className={`border rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer transition focus:outline-none ${getOrderStatusBadgeStyle(
                                      o.status
                                    )}`}
                                  >
                                    <option value="Processing">
                                      Processing
                                    </option>
                                    <option value="Shipped">Shipped</option>
                                    <option value="Delivered">Delivered</option>
                                    <option value="Cancelled">Cancelled</option>
                                  </select>

                                  {isDelivered && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        handleDeleteDeliveredOrder(o)
                                      }
                                      className="inline-flex items-center justify-center gap-1 bg-red-600 hover:bg-red-700 text-white text-[11px] font-extrabold px-3 py-1.5 rounded-xl cursor-pointer transition shadow-2xs"
                                    >
                                      🗑️ Remove Delivered
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* FULL CUSTOMER & ORDER SLIP MODAL */}
      {selectedOrderModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedOrderModal(null)}
        >
          <div
            className="bg-white rounded-3xl border border-gray-200 max-w-lg w-full p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const o = selectedOrderModal;
              const { matchedProduct, thumbUrl } = resolveOrderProductMedia(o);
              const isDelivered = o.status === "Delivered";
              return (
                <>
                  <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
                    <div>
                      <span className="text-[11px] font-extrabold uppercase text-[#D97706]">
                        Complete Order &amp; Customer Slip
                      </span>
                      <h3 className="text-xl font-black text-[#3B0764] mt-0.5">
                        Order #{o.id}
                      </h3>
                      {o.createdAt && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          Placed on: {formatOrderDate(o.createdAt)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderModal(null)}
                      className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="bg-[#F9FAFB] border border-gray-200 rounded-2xl p-4 flex items-center gap-4">
                    <div className="w-20 h-20 rounded-2xl bg-white border border-gray-200 shrink-0 overflow-hidden flex items-center justify-center text-3xl">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={o.productName}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        matchedProduct?.emoji || "🎧"
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-sm font-black text-neutral-900">
                        {o.productName}
                      </div>
                      {o.selectedColor && (
                        <div className="text-xs font-bold text-amber-800">
                          Color / Variant: {o.selectedColor}
                        </div>
                      )}
                      <div className="text-xs text-gray-600 font-semibold">
                        Rs. {o.unitPrice.toLocaleString()} × {o.qty} pcs ={" "}
                        <span className="text-[#3B0764] font-black">
                          Rs. {(o.unitPrice * o.qty).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-purple-50/60 border border-purple-100 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold uppercase text-gray-500">
                        Customer Name
                      </div>
                      <div className="font-black text-sm text-[#3B0764] mt-0.5">
                        {o.customerName}
                      </div>
                    </div>

                    <div className="bg-purple-50/60 border border-purple-100 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold uppercase text-gray-500">
                        Phone Number
                      </div>
                      <div className="font-black text-sm text-neutral-900 mt-0.5">
                        {o.phone || "—"}
                      </div>
                    </div>

                    <div className="bg-purple-50/60 border border-purple-100 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold uppercase text-gray-500">
                        Email Address
                      </div>
                      <div className="font-bold text-neutral-800 mt-0.5 break-all">
                        {o.customerEmail || "Guest Checkout (No Email)"}
                      </div>
                    </div>

                    <div className="bg-purple-50/60 border border-purple-100 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold uppercase text-gray-500">
                        City &amp; Payment
                      </div>
                      <div className="font-bold text-neutral-800 mt-0.5">
                        {o.city || "—"} • {o.paymentMethod || "COD"}
                      </div>
                    </div>

                    <div className="sm:col-span-2 bg-gray-50 border border-gray-200 rounded-xl p-3">
                      <div className="text-[10px] font-extrabold uppercase text-gray-500">
                        Complete Delivery Address
                      </div>
                      <div className="font-bold text-neutral-900 mt-0.5">
                        {o.address || "Street address not provided"}
                        {o.city ? `, ${o.city}` : ""}
                      </div>
                    </div>

                    {o.notes && (
                      <div className="sm:col-span-2 bg-amber-50 border border-amber-200 rounded-xl p-3">
                        <div className="text-[10px] font-extrabold uppercase text-amber-800">
                          Customer Note
                        </div>
                        <div className="font-semibold text-amber-950 mt-0.5">
                          {o.notes}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => handleCopyCustomerSummary(o)}
                      className="bg-gray-100 hover:bg-gray-200 text-[#3B0764] text-xs font-extrabold px-4 py-2.5 rounded-xl cursor-pointer"
                    >
                      📋 Copy Full Details
                    </button>

                    <div className="flex items-center gap-2 ml-auto">
                      <select
                        value={o.status}
                        onChange={(e) =>
                          handleOrderStatus(
                            o.id,
                            e.target.value as OrderItem["status"]
                          )
                        }
                        className={`border rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer ${getOrderStatusBadgeStyle(
                          o.status
                        )}`}
                      >
                        <option value="Processing">Processing</option>
                        <option value="Shipped">Shipped</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>

                      {isDelivered && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeleteDeliveredOrder(o)}
                          className="bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold px-4 py-2 rounded-xl cursor-pointer"
                        >
                          🗑️ Remove Delivered
                        </button>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}