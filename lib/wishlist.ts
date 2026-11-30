import { supabase } from "@/lib/supabase";

const GUEST_KEY = "glowmore_wishlist_guest";

function getStorageKey(userId?: string | null): string {
  return userId ? `glowmore_wishlist_${userId}` : GUEST_KEY;
}

export function readLocalWishlistIds(userId?: string | null): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) =>
        typeof item === "object" && item !== null
          ? Number((item as { id?: number }).id)
          : Number(item)
      )
      .filter((id) => !Number.isNaN(id));
  } catch {
    return [];
  }
}

export function writeLocalWishlistIds(
  ids: number[],
  userId?: string | null
): void {
  if (typeof window === "undefined") return;
  const uniqueIds = Array.from(new Set(ids)).filter((id) => !Number.isNaN(id));
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(uniqueIds));
  } catch {
    // ignore storage quota/permission errors
  }
  window.dispatchEvent(new Event("glowmore-wishlist-updated"));
}

export async function fetchUserWishlistIds(): Promise<{
  userId: string | null;
  ids: number[];
}> {
  if (!supabase) {
    return { userId: null, ids: readLocalWishlistIds(null) };
  }

  const { data: authData } = await supabase.auth.getUser();
  const userId = authData.user?.id ?? null;

  // Agar logged out hai to sirf guest wishlist dikhayein
  if (!userId) {
    return { userId: null, ids: readLocalWishlistIds(null) };
  }

  const { data, error } = await supabase
    .from("wishlists")
    .select("product_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    return { userId, ids: readLocalWishlistIds(userId) };
  }

  const ids = (data ?? [])
    .map((row) => Number(row.product_id))
    .filter((id) => !Number.isNaN(id));
  writeLocalWishlistIds(ids, userId);
  return { userId, ids };
}

export async function toggleUserWishlist(productId: number): Promise<number[]> {
  if (!supabase) {
    const current = readLocalWishlistIds(null);
    const next = current.includes(productId)
      ? current.filter((id) => id !== productId)
      : [...current, productId];
    writeLocalWishlistIds(next, null);
    return next;
  }

  const { data: authData } = await supabase.auth.getUser();
  const userId = authData.user?.id ?? null;

  const current = readLocalWishlistIds(userId);
  const exists = current.includes(productId);
  const next = exists
    ? current.filter((id) => id !== productId)
    : [...current, productId];

  writeLocalWishlistIds(next, userId);

  if (userId) {
    if (exists) {
      await supabase
        .from("wishlists")
        .delete()
        .eq("user_id", userId)
        .eq("product_id", productId);
    } else {
      await supabase
        .from("wishlists")
        .upsert({ user_id: userId, product_id: productId });
    }
  }

  return next;
}