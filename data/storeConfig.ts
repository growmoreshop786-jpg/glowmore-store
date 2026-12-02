import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { Product, CollectionItem, COLLECTIONS, PRODUCTS } from "@/data/storeData";

export type { Product, CollectionItem };

export type StoreProduct = Product & {
  colors?: string[];
  colorImages?: Record<string, string>;
};

export interface FanZScreenSlot {
  slotIndex: number;
  videoUrl: string;
  caption: string;
  productId: number | null;
}

export const R2_PUBLIC_BASE_URL =
  "https://pub-d70940bb93eb4727953b2e2c02263b46.r2.dev";

export const STORE_CACHE_STORAGE_KEY = "growmore_store_cache_v1";
export const MID_BANNER_STORAGE_KEY = "growmore_mid_banner_v1";
export const MID_BANNER_ENABLED_STORAGE_KEY = "growmore_mid_banner_enabled_v1";
export const FANZ_VIDEOS_STORAGE_KEY = "growmore_fanz_videos_v1";

export function isMidBannerEnabledLocal(defaultValue = true): boolean {
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = localStorage.getItem(MID_BANNER_ENABLED_STORAGE_KEY);
    if (raw === null) return defaultValue;
    return raw !== "false";
  } catch {
    return defaultValue;
  }
}

export function setMidBannerEnabledLocal(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      MID_BANNER_ENABLED_STORAGE_KEY,
      enabled ? "true" : "false"
    );
  } catch {
    // ignore storage quota errors
  }
}

function safeJsonParse(raw: string): unknown {
  try {
    const result: unknown = JSON.parse(raw);
    return result;
  } catch {
    return null;
  }
}

export function extractMediaUrlsFromValue(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith("[")) {
    const parsed = safeJsonParse(trimmed);
    if (Array.isArray(parsed)) {
      const items: unknown[] = parsed;
      return items
        .filter(
          (item): item is string =>
            typeof item === "string" && item.trim().length > 0
        )
        .map((item) => item.trim());
    }
    return [trimmed];
  }

  if (trimmed.includes(",")) {
    return trimmed
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
  }

  return [trimmed];
}

function normalizeSingleMediaUrl(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  return `${R2_PUBLIC_BASE_URL}/${trimmed.replace(/^\/+/, "")}`;
}

export function resolveMediaUrl(
  url?: string | null,
  fallback = "/banner.png"
): string {
  const list = extractMediaUrlsFromValue(url);
  const first = list[0] ? normalizeSingleMediaUrl(list[0]) : "";
  return first || fallback;
}

function serializeNormalizedMediaList(
  raw?: string | null,
  fallback = "/banner.png"
): string {
  const rawList = extractMediaUrlsFromValue(raw);
  const normalizedList = Array.from(
    new Set(rawList.map((u) => normalizeSingleMediaUrl(u)).filter(Boolean))
  );
  if (normalizedList.length > 1) {
    return JSON.stringify(normalizedList);
  }
  return normalizedList[0] || fallback;
}

export function normalizeFanZScreens(raw: unknown): FanZScreenSlot[] {
  let candidate: unknown = raw;
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!trimmed) return [];
    candidate = safeJsonParse(trimmed);
  }

  if (!Array.isArray(candidate)) return [];

  return candidate.slice(0, 4).map((item, idx) => {
    const obj =
      item && typeof item === "object"
        ? (item as Partial<FanZScreenSlot>)
        : {};
    const rawVideo =
      typeof obj.videoUrl === "string" ? obj.videoUrl.trim() : "";
    return {
      slotIndex: typeof obj.slotIndex === "number" ? obj.slotIndex : idx + 1,
      videoUrl: rawVideo ? normalizeSingleMediaUrl(rawVideo) : "",
      caption: typeof obj.caption === "string" ? obj.caption.trim() : "",
      productId:
        typeof obj.productId === "number" && !Number.isNaN(obj.productId)
          ? obj.productId
          : null,
    };
  });
}

function parseRowColors(rawColors: unknown): string[] {
  let candidate: unknown = rawColors;
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!trimmed) return [];
    const jsonVal = safeJsonParse(trimmed);
    candidate = Array.isArray(jsonVal) ? jsonVal : trimmed.split(",");
  }

  if (!Array.isArray(candidate)) return [];

  const list: unknown[] = candidate;
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of list) {
    let label = "";
    if (typeof item === "string") {
      label = item.trim();
    } else if (item && typeof item === "object") {
      const obj = item as { name?: unknown; label?: unknown; color?: unknown };
      const rawLabel = obj.name ?? obj.label ?? obj.color ?? "";
      label = typeof rawLabel === "string" ? rawLabel.trim() : "";
    }

    if (!label) continue;
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(label);
    }
  }

  return result;
}

function parseRowColorImages(rawColorImages: unknown): Record<string, string> {
  let candidate: unknown = rawColorImages;
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!trimmed) return {};
    candidate = safeJsonParse(trimmed);
  }

  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return {};
  }

  const recordObj = candidate as Record<string, unknown>;
  const normalizedMap: Record<string, string> = {};

  for (const [key, val] of Object.entries(recordObj)) {
    const cleanKey = key.trim();
    if (!cleanKey || typeof val !== "string" || !val.trim()) continue;
    const normUrl = normalizeSingleMediaUrl(val);
    if (normUrl) {
      normalizedMap[cleanKey] = normUrl;
    }
  }

  return normalizedMap;
}

export interface OrderItem {
  id: string;
  customerName: string;
  phone: string;
  city: string;
  productName: string;
  category: string;
  unitPrice: number;
  qty: number;
  status: "Delivered" | "Shipped" | "Processing" | "Cancelled";
  date: string;
}

export interface StoreBannerConfig {
  bannerImage: string;
  bannerTitle: string;
  bannerSubtitle: string;
}

export interface StoreData {
  banner: StoreBannerConfig;
  midBannerImage: string;
  midBannerEnabled?: boolean;
  fanzScreens: FanZScreenSlot[];
  collections: CollectionItem[];
  products: StoreProduct[];
  orders: OrderItem[];
}

export type CachedStoreSnapshot = Pick<
  StoreData,
  "banner" | "midBannerImage" | "fanzScreens" | "collections" | "products"
>;

export const DEFAULT_STORE_DATA: StoreData = {
  banner: {
    bannerImage: "/banner.png",
    bannerTitle: "GROW MORE AUDIO & ACCESSORIES",
    bannerSubtitle: "Crystal Clear Sound • Fast Charging • Official Warranty",
  },
  midBannerImage: "/mid-banner.png",
  midBannerEnabled: true,
  fanzScreens: [],
  collections: COLLECTIONS,
  products: PRODUCTS,
  orders: [],
};

export function saveCachedStoreData(data: CachedStoreSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    const enabled = isMidBannerEnabledLocal(true);
    const cleanMidBanner =
      enabled && data.midBannerImage ? data.midBannerImage.trim() : "";

    localStorage.setItem(
      STORE_CACHE_STORAGE_KEY,
      JSON.stringify({
        banner: data.banner,
        midBannerImage: cleanMidBanner,
        fanzScreens: data.fanzScreens,
        collections: data.collections,
        products: data.products,
      })
    );
    if (cleanMidBanner) {
      localStorage.setItem(MID_BANNER_STORAGE_KEY, cleanMidBanner);
    } else if (!enabled) {
      localStorage.removeItem(MID_BANNER_STORAGE_KEY);
    }
    if (Array.isArray(data.fanzScreens)) {
      localStorage.setItem(
        FANZ_VIDEOS_STORAGE_KEY,
        JSON.stringify(data.fanzScreens)
      );
    }
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedStoreData(): CachedStoreSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORE_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = safeJsonParse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Partial<CachedStoreSnapshot>;
    if (
      obj.banner &&
      Array.isArray(obj.collections) &&
      Array.isArray(obj.products)
    ) {
      const enabled = isMidBannerEnabledLocal(true);
      let cachedMid = "";
      if (enabled) {
        cachedMid =
          typeof obj.midBannerImage === "string" && obj.midBannerImage.trim()
            ? obj.midBannerImage.trim()
            : "";
        if (!cachedMid) {
          const legacyMid = localStorage.getItem(MID_BANNER_STORAGE_KEY);
          cachedMid = legacyMid?.trim() || DEFAULT_STORE_DATA.midBannerImage;
        }
      }

      let cachedFanZ = normalizeFanZScreens(obj.fanzScreens);
      if (cachedFanZ.length === 0) {
        const legacyFanZ = localStorage.getItem(FANZ_VIDEOS_STORAGE_KEY);
        cachedFanZ = normalizeFanZScreens(legacyFanZ);
      }

      return {
        banner: obj.banner,
        midBannerImage: cachedMid,
        fanzScreens: cachedFanZ,
        collections: obj.collections,
        products: obj.products,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchStoreDataFromSupabase(): Promise<StoreData> {
  const cached = getCachedStoreData();
  const localEnabled = isMidBannerEnabledLocal(true);

  if (!isSupabaseConfigured || !supabase) {
    return {
      ...DEFAULT_STORE_DATA,
      banner: cached?.banner || DEFAULT_STORE_DATA.banner,
      midBannerImage: localEnabled
        ? cached?.midBannerImage || DEFAULT_STORE_DATA.midBannerImage
        : "",
      midBannerEnabled: localEnabled,
      fanzScreens: cached?.fanzScreens || DEFAULT_STORE_DATA.fanzScreens,
      collections:
        cached?.collections && cached.collections.length > 0
          ? cached.collections
          : COLLECTIONS,
      products:
        cached?.products && cached.products.length > 0
          ? cached.products
          : PRODUCTS,
    };
  }

  try {
    const [settingsRes, collectionsRes, productsRes, ordersRes] =
      await Promise.all([
        supabase
          .from("store_settings")
          .select("*")
          .eq("id", "main")
          .maybeSingle(),
        supabase
          .from("collections")
          .select("*")
          .order("sort_order", { ascending: true }),
        supabase.from("products").select("*").order("id", { ascending: true }),
        supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

    const settingsRow = settingsRes.data as {
      banner_image?: string | null;
      banner_title?: string | null;
      banner_subtitle?: string | null;
      mid_banner_image?: string | null;
      mid_banner_enabled?: boolean | null;
      fanz_screens?: unknown;
    } | null;

    const banner: StoreBannerConfig = settingsRow
      ? {
          bannerImage: serializeNormalizedMediaList(
            settingsRow.banner_image,
            cached?.banner?.bannerImage || DEFAULT_STORE_DATA.banner.bannerImage
          ),
          bannerTitle:
            settingsRow.banner_title ||
            cached?.banner?.bannerTitle ||
            DEFAULT_STORE_DATA.banner.bannerTitle,
          bannerSubtitle:
            settingsRow.banner_subtitle ||
            cached?.banner?.bannerSubtitle ||
            DEFAULT_STORE_DATA.banner.bannerSubtitle,
        }
      : cached?.banner || DEFAULT_STORE_DATA.banner;

    const isMidBannerEnabled =
      typeof settingsRow?.mid_banner_enabled === "boolean"
        ? settingsRow.mid_banner_enabled
        : localEnabled;

    setMidBannerEnabledLocal(isMidBannerEnabled);

    const rawMidUrl =
      settingsRow?.mid_banner_image && settingsRow.mid_banner_image.trim()
        ? resolveMediaUrl(
            settingsRow.mid_banner_image.trim(),
            DEFAULT_STORE_DATA.midBannerImage
          )
        : cached?.midBannerImage || DEFAULT_STORE_DATA.midBannerImage;

    const midBannerImage: string = isMidBannerEnabled ? rawMidUrl : "";

    const remoteFanZ = normalizeFanZScreens(settingsRow?.fanz_screens);
    const fanzScreens: FanZScreenSlot[] =
      remoteFanZ.length > 0
        ? remoteFanZ
        : cached?.fanzScreens || DEFAULT_STORE_DATA.fanzScreens;

    const collections: CollectionItem[] =
      collectionsRes.data && collectionsRes.data.length > 0
        ? collectionsRes.data.map((row) => ({
            label: row.label,
            filterValue: row.filter_value,
            imagePath: resolveMediaUrl(
              row.image_path,
              "/collections/earbuds.jpg"
            ),
            fallbackIcon: row.fallback_icon || "🎧",
          }))
        : cached?.collections && cached.collections.length > 0
          ? cached.collections
          : COLLECTIONS;

    const cachedProductMap = new Map<number, StoreProduct>();
    if (Array.isArray(cached?.products)) {
      for (const cp of cached.products as StoreProduct[]) {
        cachedProductMap.set(Number(cp.id), cp);
      }
    }

    const products: StoreProduct[] =
      productsRes.data && productsRes.data.length > 0
        ? productsRes.data.map((row) => {
            const rawMediaList = extractMediaUrlsFromValue(row.image_path);
            const normalizedMediaList = rawMediaList
              .map((u) => normalizeSingleMediaUrl(u))
              .filter(Boolean);

            const rowColors = parseRowColors(row.colors);
            const rowColorImages = parseRowColorImages(row.color_images);
            const cachedProd = cachedProductMap.get(Number(row.id));

            const finalColors =
              rowColors.length > 0
                ? rowColors
                : Array.isArray(cachedProd?.colors)
                ? cachedProd.colors
                : [];

            const finalColorImages =
              Object.keys(rowColorImages).length > 0
                ? rowColorImages
                : cachedProd?.colorImages &&
                  typeof cachedProd.colorImages === "object"
                ? cachedProd.colorImages
                : {};

            return {
              id: Number(row.id),
              name: row.name,
              subtitle: row.subtitle || "Official Grow More Product",
              category: row.category,
              originalPrice: Number(row.original_price || 0),
              salePrice: Number(row.sale_price || 0),
              reviews: Number(row.reviews || 1),
              badge: row.badge || undefined,
              emoji: row.emoji || "🎧",
              imagePath:
                normalizedMediaList.length > 1
                  ? JSON.stringify(normalizedMediaList)
                  : normalizedMediaList[0] || undefined,
              bgTone: row.bg_tone || "bg-stone-100",
              colors: finalColors,
              colorImages: finalColorImages,
            };
          })
        : cached?.products && cached.products.length > 0
          ? cached.products
          : PRODUCTS;

    const orders: OrderItem[] =
      ordersRes.data && ordersRes.data.length > 0
        ? ordersRes.data.map((row) => ({
            id: String(row.id),
            customerName: row.customer_name,
            phone: row.phone || "",
            city: row.city || "",
            productName: row.product_name,
            category: row.category || "General",
            unitPrice: Number(row.unit_price || 0),
            qty: Number(row.qty || 1),
            status: (row.status as OrderItem["status"]) || "Processing",
            date: row.date_label || "Today",
          }))
        : [];

    saveCachedStoreData({
      banner,
      midBannerImage,
      fanzScreens,
      collections,
      products,
    });

    return {
      banner,
      midBannerImage,
      midBannerEnabled: isMidBannerEnabled,
      fanzScreens,
      collections,
      products,
      orders,
    };
  } catch (err) {
    console.warn("Supabase fetchStoreDataFromSupabase error:", err);
    return {
      ...DEFAULT_STORE_DATA,
      banner: cached?.banner || DEFAULT_STORE_DATA.banner,
      midBannerImage: localEnabled
        ? cached?.midBannerImage || DEFAULT_STORE_DATA.midBannerImage
        : "",
      midBannerEnabled: localEnabled,
      fanzScreens: cached?.fanzScreens || DEFAULT_STORE_DATA.fanzScreens,
      collections:
        cached?.collections && cached.collections.length > 0
          ? cached.collections
          : COLLECTIONS,
      products:
        cached?.products && cached.products.length > 0
          ? cached.products
          : PRODUCTS,
    };
  }
}

export async function uploadImageToR2(
  file: File,
  folder: string
): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("folder", folder);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || "R2 image upload fail ho gayi.");
  }
  return resolveMediaUrl(data.url, data.url);
}