"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { CART_STORAGE_KEY, CartItem } from "@/components/CartAndCheckout";

const FIVE_PERCENT_THRESHOLD = 5000;
const INITIAL_COUNTDOWN_SECONDS = 2 * 60 + 9; // 2m : 09s

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractFirstMediaUrl(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const firstUrl = parsed.find(
          (u): u is string => typeof u === "string" && u.trim().length > 0
        );
        return firstUrl ? firstUrl.trim() : "";
      }
    } catch {
      return trimmed;
    }
  }
  return trimmed.split(",")[0]?.trim() || "";
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}m : ${String(secs).padStart(2, "0")}s`;
}

export default function FullCartPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(
    INITIAL_COUNTDOWN_SECONDS
  );

  const [collections, setCollections] = useState<CollectionItem[]>(COLLECTIONS);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [searchQuery, setSearchQuery] = useState("");

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [showOrderNote, setShowOrderNote] = useState(false);
  const [showEstimateShipping, setShowEstimateShipping] = useState(false);
  const [showCheckoutForm, setShowCheckoutForm] = useState(false);

  const [hasSavedAddress, setHasSavedAddress] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");
  const [orderError, setOrderError] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // ignore storage errors
    }
    setLoaded(true);

    const cached = getCachedStoreData();
    if (cached) {
      if (Array.isArray(cached.collections) && cached.collections.length > 0) {
        setCollections(cached.collections);
      }
      if (Array.isArray(cached.products) && cached.products.length > 0) {
        setProducts(cached.products);
      }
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
      } catch {
        // fallback to cached/default
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cart.length === 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) =>
        prev > 0 ? prev - 1 : INITIAL_COUNTDOWN_SECONDS
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [cart.length]);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const user = data.user;
        if (!active || !user) return;

        const { data: profile } = await supabase
          .from("customer_profiles")
          .select("full_name, phone, city, address")
          .eq("id", user.id)
          .maybeSingle();

        if (!active) return;

        const savedName =
          profile?.full_name?.trim() ||
          (user.user_metadata?.full_name as string | undefined)?.trim() ||
          "";
        const savedPhone =
          profile?.phone?.trim() ||
          (user.user_metadata?.phone as string | undefined)?.trim() ||
          "";
        const savedCity = profile?.city?.trim() || "";
        const savedAddress = profile?.address?.trim() || "";

        setCustomerName(savedName);
        setPhone(savedPhone);
        setCity(savedCity);
        setAddress(savedAddress);

        const addressComplete = Boolean(
          savedName && savedPhone && savedCity && savedAddress
        );
        setHasSavedAddress(addressComplete);
        setEditingAddress(!addressComplete);
      } catch {
        setHasSavedAddress(false);
        setEditingAddress(true);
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

  const handleAddToCart = (product: Product) => {
    const existing = cart.find((item) => item.product.id === product.id);
    const next = existing
      ? cart.map((item) =>
          item.product.id === product.id
            ? { ...item, qty: item.qty + 1 }
            : item
        )
      : [...cart, { product, qty: 1 }];
    persistCart(next);
  };

  const handleUpdateQty = (productId: number, delta: number) => {
    const next = cart
      .map((item) =>
        item.product.id === productId
          ? { ...item, qty: item.qty + delta }
          : item
      )
      .filter((item) => item.qty > 0);
    persistCart(next);
  };

  const handleRemove = (productId: number) => {
    persistCart(cart.filter((item) => item.product.id !== productId));
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const rawSubtotal = cart.reduce(
    (sum, item) => sum + item.product.salePrice * item.qty,
    0
  );
  const discountAmount =
    rawSubtotal >= FIVE_PERCENT_THRESHOLD ? Math.round(rawSubtotal * 0.05) : 0;
  const subtotal = Math.max(0, rawSubtotal - discountAmount);
  const showAddressInputs = !hasSavedAddress || editingAddress;

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    setOrderMessage("");
    setOrderError("");

    try {
      const firstItem = cart[0];
      const summaryNames = cart
        .map((i) => `${i.product.name} (${i.qty})`)
        .join(", ");
      const orderId = `GM-${Date.now().toString().slice(-6)}`;
      const firstProductImage = extractFirstMediaUrl(firstItem.product.imagePath);

      if (supabase) {
        const { data: authData } = await supabase.auth.getUser();
        const currentUserId = authData.user?.id ?? null;
        const currentUserEmail = authData.user?.email ?? "";

        const { error } = await supabase.from("orders").insert({
          id: orderId,
          user_id: currentUserId,
          customer_name: customerName.trim(),
          customer_email: currentUserEmail,
          phone: phone.trim(),
          city: city.trim(),
          address: address.trim(),
          product_name: summaryNames,
          product_image: firstProductImage || null,
          qty: totalItems,
          unit_price: firstItem.product.salePrice,
          status: "Processing",
        });

        if (error) throw error;
      }

      setOrderMessage(
        `Order #${orderId} has been confirmed. Thank you, ${customerName}!`
      );
      persistCart([]);
      setShowCheckoutForm(false);
    } catch (err: unknown) {
      setOrderError(
        err instanceof Error ? err.message : "Unable to place your order."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 pb-16">
      {/* Top Store Navbar */}
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetHome={() => router.push("/")}
        onOpenCart={() => {}}
        wishlistCount={0}
        totalItems={totalItems}
        selectedCollection="All"
        onSelectCollection={(col) => {
          if (!col || col === "All") {
            router.push("/collections/all");
          } else {
            router.push(`/collections/${slugify(col)}`);
          }
        }}
        collections={collections}
        products={products}
        onAddToCart={handleAddToCart}
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-5 space-y-8">
        {/* Top Rounded Dark Banner */}
        <section className="w-full rounded-[24px] bg-black text-white py-12 sm:py-16 px-6 text-center shadow-sm">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">
            Shopping Cart
          </h1>
          <nav
            aria-label="Breadcrumb"
            className="mt-3 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-300"
          >
            <Link href="/" className="hover:text-white transition">
              Home
            </Link>
            <span className="text-slate-500">&gt;</span>
            <span className="text-slate-200">Your Shopping Cart</span>
          </nav>
        </section>

        {orderMessage && (
          <div className="max-w-5xl mx-auto bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold p-4 rounded-xl">
            {orderMessage}
          </div>
        )}

        {orderError && (
          <div className="max-w-5xl mx-auto bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-semibold p-4 rounded-xl">
            {orderError}
          </div>
        )}

        {!loaded ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Loading your cart...
          </div>
        ) : cart.length === 0 ? (
          <div className="max-w-3xl mx-auto py-16 px-6 text-center space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70">
            <p className="text-base font-semibold text-slate-900">
              Your cart is currently empty
            </p>
            <p className="text-xs text-slate-500">
              Browse products and add items to your cart.
            </p>
            <Link
              href="/collections/all"
              className="inline-block mt-1 px-6 py-2.5 rounded-full bg-black hover:bg-slate-800 text-white text-xs font-semibold transition"
            >
              Explore Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start pt-2">
            {/* Left: Product | Price | Quantity | Total Table */}
            <div className="lg:col-span-8 space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-800">
                      <th className="py-3 pr-4">Product</th>
                      <th className="py-3 px-3 text-center">Price</th>
                      <th className="py-3 px-3 text-center">Quantity</th>
                      <th className="py-3 pl-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {cart.map((item) => {
                      const firstUrl = extractFirstMediaUrl(
                        item.product.imagePath
                      );
                      const imgSrc = firstUrl
                        ? resolveMediaUrl(firstUrl, "")
                        : "";
                      const unitSale = item.product.salePrice;
                      const unitOrig = item.product.originalPrice || 0;
                      const lineTotal = unitSale * item.qty;
                      const productHref = `/products/${item.product.id}`;

                      return (
                        <tr key={item.product.id} className="align-middle">
                          <td className="py-5 pr-4">
                            <div className="flex items-start gap-4">
                              <Link
                                href={productHref}
                                className="w-20 h-20 rounded-lg bg-white border border-slate-100 hover:border-slate-300 flex items-center justify-center overflow-hidden shrink-0 p-1.5 transition"
                              >
                                {imgSrc ? (
                                  <img
                                    src={imgSrc}
                                    alt={item.product.name}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <span className="text-2xl">
                                    {item.product.emoji || "🎧"}
                                  </span>
                                )}
                              </Link>
                              <div className="space-y-1 min-w-0">
                                <Link
                                  href={productHref}
                                  className="block text-sm font-medium text-slate-900 hover:underline leading-snug"
                                >
                                  {item.product.name}
                                </Link>
                                {item.product.subtitle && (
                                  <div className="text-xs text-slate-500">
                                    {item.product.subtitle}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemove(item.product.id)}
                                  className="text-xs text-slate-700 hover:text-black underline underline-offset-4 cursor-pointer pt-0.5"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          </td>

                          <td className="py-5 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex flex-col items-center leading-tight">
                              {unitOrig > unitSale && (
                                <span className="text-xs text-slate-400 line-through">
                                  Rs.{unitOrig.toLocaleString()}
                                </span>
                              )}
                              <span className="text-xs sm:text-sm font-semibold text-red-600">
                                Rs.{unitSale.toLocaleString()}
                              </span>
                            </div>
                          </td>

                          <td className="py-5 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center border border-slate-300 rounded-md h-8 px-2.5 gap-3.5 bg-white">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateQty(item.product.id, -1)
                                }
                                aria-label="Decrease quantity"
                                className="text-slate-700 hover:text-black text-sm font-medium cursor-pointer"
                              >
                                −
                              </button>
                              <span className="text-xs font-semibold text-slate-900 min-w-[14px] text-center">
                                {item.qty}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateQty(item.product.id, 1)
                                }
                                aria-label="Increase quantity"
                                className="text-slate-700 hover:text-black text-sm font-medium cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </td>

                          <td className="py-5 pl-3 text-right whitespace-nowrap text-xs sm:text-sm font-semibold text-slate-950">
                            Rs.{lineTotal.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Add Order Note */}
              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowOrderNote((prev) => !prev)}
                  className="text-xs font-semibold text-slate-900 hover:text-black cursor-pointer"
                >
                  Add Order Note
                </button>

                {showOrderNote && (
                  <input
                    type="text"
                    placeholder="Write any delivery note or instructions..."
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    className="w-full max-w-md bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                )}
              </div>
            </div>

            {/* Right: Order Summary Card with Refined Stock Reservation Notice */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-6 space-y-4">
              {/* Professional Stock Reservation Notice */}
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50/90 border border-amber-200/80 text-xs">
                <div className="flex items-center gap-2 text-slate-700 font-medium">
                  <svg
                    className="w-4 h-4 text-amber-600 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 7v5l3 2"
                    />
                  </svg>
                  <span>Cart items reserved for</span>
                </div>
                <span className="font-mono font-bold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-md tabular-nums">
                  {formatCountdown(secondsLeft)}
                </span>
              </div>

              {/* Estimate Shipping */}
              <div className="border-b border-slate-200 pb-3.5">
                <button
                  type="button"
                  onClick={() => setShowEstimateShipping((prev) => !prev)}
                  className="w-full flex items-center justify-between text-sm font-semibold text-slate-900 cursor-pointer"
                >
                  <span>Estimate Shipping</span>
                  <span className="text-base font-medium text-slate-700">
                    {showEstimateShipping ? "−" : "+"}
                  </span>
                </button>

                {showEstimateShipping && (
                  <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                    Free delivery across Pakistan on orders above Rs. 2,500.
                    Cash on Delivery available.
                  </p>
                )}
              </div>

              {discountAmount > 0 && (
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <svg
                    className="w-3.5 h-3.5 text-slate-800 shrink-0"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M17.707 9.293a1 1 0 0 1 0 1.414l-7 7a1 1 0 0 1-1.414 0l-7-7A.997.997 0 0 1 2 10V5a3 3 0 0 1 3-3h5c.256 0 .512.098.707.293l7 7ZM5 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>5% OFF (-Rs.{discountAmount.toLocaleString()})</span>
                </div>
              )}

              <div className="flex items-baseline justify-between pt-0.5">
                <span className="text-base font-medium text-slate-900">
                  Subtotal
                </span>
                <span className="text-lg font-bold text-slate-950">
                  Rs.{subtotal.toLocaleString()} PKR
                </span>
              </div>

              <p className="text-xs text-slate-600">
                Taxes and{" "}
                <button
                  type="button"
                  onClick={() => setShowEstimateShipping((prev) => !prev)}
                  className="underline underline-offset-2 text-slate-800 hover:text-black cursor-pointer"
                >
                  shipping
                </button>{" "}
                calculated at checkout
              </p>

              <button
                type="button"
                onClick={() => setShowCheckoutForm((prev) => !prev)}
                className="w-full py-3.5 px-5 rounded-full bg-black hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer transition"
              >
                Check out
              </button>

              {showCheckoutForm && (
                <form
                  onSubmit={handleConfirmOrder}
                  className="space-y-3 p-4 rounded-xl bg-white border border-slate-200"
                >
                  {showAddressInputs ? (
                    <>
                      <input
                        type="text"
                        required
                        placeholder="Full Name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3.5 py-2 text-xs focus:outline-none focus:border-slate-900"
                      />
                      <input
                        type="tel"
                        required
                        placeholder="Phone Number"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3.5 py-2 text-xs focus:outline-none focus:border-slate-900"
                      />
                      <input
                        type="text"
                        required
                        placeholder="City"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3.5 py-2 text-xs focus:outline-none focus:border-slate-900"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Delivery Address"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3.5 py-2 text-xs focus:outline-none focus:border-slate-900"
                      />
                    </>
                  ) : (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">
                          Saved Address
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingAddress(true)}
                          className="text-[11px] text-slate-600 hover:text-black underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      <div className="font-medium text-slate-900">
                        {customerName} • {phone}
                      </div>
                      <div className="text-slate-600">
                        {address}, {city}
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-slate-900 hover:bg-black text-white font-semibold py-2.5 rounded-full text-xs cursor-pointer transition"
                  >
                    {submitting ? "Confirming..." : "Confirm Order"}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}