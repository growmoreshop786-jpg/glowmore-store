import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { Product, CollectionItem, COLLECTIONS, PRODUCTS } from "@/data/storeData";

export type { Product, CollectionItem };

export type StoreProduct = Product & {
  colors?: string[];
  colorImages?: Record<string, string>;
};

export const R2_PUBLIC_BASE_URL =
  "https://pub-d70940bb93eb4727953b2e2c02263b46.r2.dev";

export const STORE_CACHE_STORAGE_KEY = "growmore_store_cache_v1";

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
  collections: CollectionItem[];
  products: StoreProduct[];
  orders: OrderItem[];
}

export const DEFAULT_STORE_DATA: StoreData = {
  banner: {
    bannerImage: "/banner.png",
    bannerTitle: "GROW MORE AUDIO & ACCESSORIES",
    bannerSubtitle: "Crystal Clear Sound • Fast Charging • Official Warranty",
  },
  collections: COLLECTIONS,
  products: PRODUCTS,
  orders: [],
};

export function saveCachedStoreData(
  data: Pick<StoreData, "banner" | "collections" | "products">
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      STORE_CACHE_STORAGE_KEY,
      JSON.stringify({
        banner: data.banner,
        collections: data.collections,
        products: data.products,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedStoreData(): Pick<
  StoreData,
  "banner" | "collections" | "products"
> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORE_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = safeJsonParse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Partial<
      Pick<StoreData, "banner" | "collections" | "products">
    >;
    if (
      obj.banner &&
      Array.isArray(obj.collections) &&
      Array.isArray(obj.products)
    ) {
      return {
        banner: obj.banner,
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

  if (!isSupabaseConfigured || !supabase) {
    return {
      ...DEFAULT_STORE_DATA,
      banner: cached?.banner || DEFAULT_STORE_DATA.banner,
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

    const banner: StoreBannerConfig = settingsRes.data
      ? {
          bannerImage: serializeNormalizedMediaList(
            settingsRes.data.banner_image,
            cached?.banner?.bannerImage || DEFAULT_STORE_DATA.banner.bannerImage
          ),
          bannerTitle:
            settingsRes.data.banner_title ||
            cached?.banner?.bannerTitle ||
            DEFAULT_STORE_DATA.banner.bannerTitle,
          bannerSubtitle:
            settingsRes.data.banner_subtitle ||
            cached?.banner?.bannerSubtitle ||
            DEFAULT_STORE_DATA.banner.bannerSubtitle,
        }
      : cached?.banner || DEFAULT_STORE_DATA.banner;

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

    saveCachedStoreData({ banner, collections, products });

    return { banner, collections, products, orders };
  } catch (err) {
    console.warn("Supabase fetchStoreDataFromSupabase error:", err);
    return {
      ...DEFAULT_STORE_DATA,
      banner: cached?.banner || DEFAULT_STORE_DATA.banner,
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