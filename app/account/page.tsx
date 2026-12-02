"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import Navbar from "@/components/Navbar";
import StoreFooter from "@/components/StoreFooter";
import CartAndCheckout, { CartItem } from "@/components/CartAndCheckout";
import AccountModal, {
  CustomerOrderRow,
  CustomerProfileData,
} from "@/components/AccountModal";

type AccountTab = "dashboard" | "orders" | "track" | "addresses";

const CART_STORAGE_KEY = "growmore_cart_v1";
const WISHLIST_STORAGE_KEY = "growmore_wishlist_v1";

const TRACKING_STEPS = [
  {
    key: "placed",
    title: "Order Placed",
    desc: "Aapka order successfully receive ho gaya hai.",
  },
  {
    key: "processing",
    title: "Processing & Packing",
    desc: "Team aapka parcel check aur pack kar rahi hai.",
  },
  {
    key: "shipped",
    title: "Shipped / In Transit",
    desc: "Parcel courier rider ke hawale kar diya gaya hai.",
  },
  {
    key: "delivered",
    title: "Delivered",
    desc: "Parcel aapke address par deliver ho chuka hai.",
  },
];

function getStatusStepIndex(status?: string): number {
  const s = (status || "").toLowerCase().trim();
  if (s.includes("deliver")) return 3;
  if (s.includes("ship") || s.includes("dispatch") || s.includes("transit"))
    return 2;
  if (s.includes("process") || s.includes("confirm") || s.includes("pack"))
    return 1;
  return 0;
}

function extractSupabaseError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null) {
    const obj = err as { message?: unknown; details?: unknown; hint?: unknown };
    const parts = [obj.message, obj.details, obj.hint].filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0
    );
    if (parts.length > 0) return parts.join(" — ");
  }
  return fallback;
}

export default function CustomerAccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<AccountTab>("dashboard");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");

  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [trackOrderIdInput, setTrackOrderIdInput] = useState("");
  const [trackedOrder, setTrackedOrder] = useState<CustomerOrderRow | null>(
    null
  );
  const [trackError, setTrackError] = useState("");

  const [loadingData, setLoadingData] = useState(true);
  const [savingAddress, setSavingAddress] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Navbar / Cart sync states
  const [searchQuery, setSearchQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginModalMode, setLoginModalMode] = useState<"login" | "register">(
    "login"
  );

  const loadedUserIdRef = useRef<string | null>(null);
  const fetchingUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) setCart(parsed);
      }
      const savedWish = localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (savedWish) {
        const parsedWish = JSON.parse(savedWish);
        if (Array.isArray(parsedWish)) setWishlistCount(parsedWish.length);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleUpdateQty = useCallback((productId: number, delta: number) => {
    setCart((prev) => {
      const updated = prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, qty: item.qty + delta }
            : item
        )
        .filter((item) => item.qty > 0);
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const loadCustomerAccount = useCallback(
    async (currentUser: User, force = false) => {
      if (!supabase) {
        setLoadingData(false);
        return;
      }

      if (
        !force &&
        (loadedUserIdRef.current === currentUser.id ||
          fetchingUserIdRef.current === currentUser.id)
      ) {
        setLoadingData(false);
        return;
      }

      fetchingUserIdRef.current = currentUser.id;
      setLoadingData(true);

      const fallbackName =
        (currentUser.user_metadata?.full_name as string | undefined) ||
        currentUser.email?.split("@")[0] ||
        "Customer";
      const fallbackPhone =
        (currentUser.user_metadata?.phone as string | undefined) || "";

      try {
        const { data: profileRow, error: profileErr } = await supabase
          .from("customer_profiles")
          .select("*")
          .eq("id", currentUser.id)
          .maybeSingle();

        if (profileErr) {
          setErrorMessage(
            extractSupabaseError(
              profileErr,
              "Profile load karne mein masla aaya."
            )
          );
        }

        if (profileRow) {
          setFullName(profileRow.full_name || fallbackName);
          setEmail(profileRow.email || currentUser.email || "");
          setPhone(profileRow.phone || fallbackPhone);
          setCity(profileRow.city || "");
          setAddress(profileRow.address || "");
        } else {
          setFullName(fallbackName);
          setEmail(currentUser.email || "");
          setPhone(fallbackPhone);
          setCity("");
          setAddress("");
        }
      } catch (err: unknown) {
        setFullName(fallbackName);
        setEmail(currentUser.email || "");
        setPhone(fallbackPhone);
        setErrorMessage(
          extractSupabaseError(err, "Profile load karne mein masla aaya.")
        );
      }

      try {
        const { data: orderRows } = await supabase
          .from("orders")
          .select("id, product_name, qty, unit_price, status, created_at")
          .eq("user_id", currentUser.id)
          .order("created_at", { ascending: false });

        const list = Array.isArray(orderRows)
          ? (orderRows as CustomerOrderRow[])
          : [];
        setOrders(list);
        if (list.length > 0) {
          setTrackedOrder((prev) => prev ?? list[0]);
          setTrackOrderIdInput((prev) => prev || list[0].id);
        }
        loadedUserIdRef.current = currentUser.id;
      } catch {
        setOrders([]);
      } finally {
        if (fetchingUserIdRef.current === currentUser.id) {
          fetchingUserIdRef.current = null;
        }
        setLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;

    if (!supabase) {
      setAuthChecked(true);
      setLoadingData(false);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const currentUser = data.session?.user ?? null;
        setUser(currentUser);
        setAuthChecked(true);
        if (currentUser) {
          void loadCustomerAccount(currentUser);
        } else {
          loadedUserIdRef.current = null;
          setLoadingData(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setAuthChecked(true);
        setLoadingData(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        const currentUser = session?.user ?? null;
        setUser(currentUser);
        setAuthChecked(true);

        if (currentUser) {
          if (
            event === "SIGNED_IN" ||
            event === "USER_UPDATED" ||
            loadedUserIdRef.current !== currentUser.id
          ) {
            void loadCustomerAccount(currentUser, event === "USER_UPDATED");
          } else {
            setLoadingData(false);
          }
        } else {
          loadedUserIdRef.current = null;
          fetchingUserIdRef.current = null;
          setOrders([]);
          setTrackedOrder(null);
          setLoadingData(false);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadCustomerAccount]);

  const handleTrackOrderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError("");
    const cleaned = trackOrderIdInput.replace(/^#/, "").trim().toLowerCase();
    if (!cleaned) {
      setTrackError("Apna Order ID likhein (maslan GM-123456).");
      setTrackedOrder(null);
      return;
    }

    const found = orders.find(
      (ord) =>
        ord.id.toLowerCase() === cleaned ||
        ord.id.toLowerCase().includes(cleaned)
    );

    if (!found) {
      setTrackedOrder(null);
      setTrackError(
        "Is Order ID se aapke account mein koi order nahi mila. Order ID dubara check karein."
      );
      return;
    }

    setTrackedOrder(found);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    setSavingAddress(true);
    setStatusMessage("");
    setErrorMessage("");

    const payload = {
      full_name: fullName.trim(),
      email: user.email || email.trim(),
      phone: phone.trim(),
      city: city.trim(),
      address: address.trim(),
      updated_at: new Date().toISOString(),
    };

    try {
      const { data: existing, error: selectErr } = await supabase
        .from("customer_profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

      if (selectErr) {
        throw new Error(
          extractSupabaseError(selectErr, "Profile check karne mein masla aaya.")
        );
      }

      if (existing) {
        const { error: updateErr } = await supabase
          .from("customer_profiles")
          .update(payload)
          .eq("id", user.id);

        if (updateErr) {
          throw new Error(
            extractSupabaseError(
              updateErr,
              "Address update karne mein masla aaya."
            )
          );
        }
      } else {
        const { error: insertErr } = await supabase
          .from("customer_profiles")
          .insert({ id: user.id, ...payload });

        if (insertErr) {
          throw new Error(
            extractSupabaseError(
              insertErr,
              "Address save karne mein masla aaya."
            )
          );
        }
      }

      setStatusMessage("Aapki profile aur delivery address save ho gayi hai.");
    } catch (err: unknown) {
      setErrorMessage(
        extractSupabaseError(err, "Address save karne mein masla aaya.")
      );
    } finally {
      setSavingAddress(false);
    }
  };

  const handleLogout = async () => {
    loadedUserIdRef.current = null;
    fetchingUserIdRef.current = null;
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    router.push("/");
  };

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalSpent = orders.reduce(
    (sum, ord) => sum + Number(ord.unit_price || 0) * Number(ord.qty || 1),
    0
  );

  const isCancelledOrder = (trackedOrder?.status || "")
    .toLowerCase()
    .includes("cancel");
  const currentStepIdx = trackedOrder
    ? getStatusStepIndex(trackedOrder.status)
    : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F1A] text-slate-100">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetHome={() => router.push("/")}
        onOpenCart={() => setCartOpen(true)}
        wishlistCount={wishlistCount}
        totalItems={totalItems}
      />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {!authChecked || loadingData ? (
          <div className="py-24 text-center text-sm text-slate-400">
            Loading your account...
          </div>
        ) : !user ? (
          <div className="max-w-lg mx-auto my-10 bg-[#141B2D] border border-slate-700/80 rounded-2xl p-8 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-[#2563EB]/20 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center mx-auto">
              <svg
                className="w-7 h-7"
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
            </div>
            <h1 className="text-2xl font-black text-white">
              My Customer Account
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Apne orders track karne, delivery address save karne aur personal
              dashboard dekhne ke liye Log in karein ya naya account banayein.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setLoginModalMode("login");
                  setLoginModalOpen(true);
                }}
                className="px-7 py-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer transition"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginModalMode("register");
                  setLoginModalOpen(true);
                }}
                className="px-7 py-3 rounded-full bg-[#1C253B] hover:bg-slate-800 border border-slate-600 text-slate-100 text-sm font-bold cursor-pointer transition"
              >
                Create Account
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                  Customer Portal
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-white mt-0.5">
                  My Account
                </h1>
              </div>

              <div className="text-xs sm:text-sm text-slate-300">
                Hello, <strong className="text-white">{fullName || email}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <aside className="lg:col-span-3 bg-[#141B2D] border border-slate-700/80 rounded-2xl p-3 space-y-1.5 shadow-xl">
                <div className="px-3.5 py-3 mb-1 border-b border-slate-800">
                  <div className="text-sm font-extrabold text-white truncate">
                    {fullName || "Customer"}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {email}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage("");
                    setErrorMessage("");
                    setActiveTab("dashboard");
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-left cursor-pointer transition ${
                    activeTab === "dashboard"
                      ? "bg-[#2563EB] text-white shadow-[0_6px_18px_rgba(37,99,235,0.4)]"
                      : "text-slate-300 hover:bg-[#1C253B] hover:text-white"
                  }`}
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <rect x="3" y="3" width="7" height="7" rx="1.5" />
                    <rect x="14" y="3" width="7" height="7" rx="1.5" />
                    <rect x="3" y="14" width="7" height="7" rx="1.5" />
                    <rect x="14" y="14" width="7" height="7" rx="1.5" />
                  </svg>
                  <span>Dashboard</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage("");
                    setErrorMessage("");
                    setActiveTab("orders");
                  }}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold text-left cursor-pointer transition ${
                    activeTab === "orders"
                      ? "bg-[#2563EB] text-white shadow-[0_6px_18px_rgba(37,99,235,0.4)]"
                      : "text-slate-300 hover:bg-[#1C253B] hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <svg
                      className="w-4 h-4 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10"
                      />
                    </svg>
                    <span>Orders</span>
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      activeTab === "orders"
                        ? "bg-white/20 text-white"
                        : "bg-slate-800 text-[#38BDF8]"
                    }`}
                  >
                    {orders.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage("");
                    setErrorMessage("");
                    setTrackError("");
                    setActiveTab("track");
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-left cursor-pointer transition ${
                    activeTab === "track"
                      ? "bg-[#2563EB] text-white shadow-[0_6px_18px_rgba(37,99,235,0.4)]"
                      : "text-slate-300 hover:bg-[#1C253B] hover:text-white"
                  }`}
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6Z"
                    />
                    <circle cx="7.5" cy="17.5" r="1.5" />
                    <circle cx="17.5" cy="17.5" r="1.5" />
                  </svg>
                  <span>Track Order</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage("");
                    setErrorMessage("");
                    setActiveTab("addresses");
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-left cursor-pointer transition ${
                    activeTab === "addresses"
                      ? "bg-[#2563EB] text-white shadow-[0_6px_18px_rgba(37,99,235,0.4)]"
                      : "text-slate-300 hover:bg-[#1C253B] hover:text-white"
                  }`}
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z"
                    />
                    <circle cx="12" cy="11" r="2.2" />
                  </svg>
                  <span>Addresses</span>
                </button>

                <div className="pt-1.5 mt-1.5 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-red-400 hover:bg-red-950/50 hover:text-red-300 text-left cursor-pointer transition"
                  >
                    <svg
                      className="w-4 h-4 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
                      />
                    </svg>
                    <span>Log out</span>
                  </button>
                </div>
              </aside>

              <section className="lg:col-span-9 bg-[#141B2D] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl min-h-[420px]">
                {statusMessage && (
                  <div className="mb-5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-300">
                    {statusMessage}
                  </div>
                )}

                {errorMessage && (
                  <div className="mb-5 rounded-xl bg-red-950/70 border border-red-500/40 px-4 py-3 text-xs sm:text-sm font-semibold text-red-300">
                    {errorMessage}
                  </div>
                )}

                {activeTab === "dashboard" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black text-white">
                        Dashboard
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                        From your account dashboard you can view your{" "}
                        <button
                          type="button"
                          onClick={() => setActiveTab("orders")}
                          className="text-[#38BDF8] underline underline-offset-4 font-bold cursor-pointer"
                        >
                          recent orders
                        </button>
                        ,{" "}
                        <button
                          type="button"
                          onClick={() => setActiveTab("track")}
                          className="text-[#38BDF8] underline underline-offset-4 font-bold cursor-pointer"
                        >
                          track your parcel
                        </button>
                        , and manage your{" "}
                        <button
                          type="button"
                          onClick={() => setActiveTab("addresses")}
                          className="text-[#38BDF8] underline underline-offset-4 font-bold cursor-pointer"
                        >
                          shipping &amp; delivery address
                        </button>
                        .
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="bg-[#0F1524] border border-slate-800 rounded-xl p-5">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Total Orders
                        </div>
                        <div className="text-2xl font-black text-white mt-1">
                          {orders.length}
                        </div>
                      </div>

                      <div className="bg-[#0F1524] border border-slate-800 rounded-xl p-5">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Total Spent
                        </div>
                        <div className="text-2xl font-black text-[#38BDF8] mt-1">
                          Rs. {totalSpent.toLocaleString()}
                        </div>
                      </div>

                      <div className="bg-[#0F1524] border border-slate-800 rounded-xl p-5">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Saved City
                        </div>
                        <div className="text-lg font-extrabold text-white mt-1.5 truncate">
                          {city || "Not set yet"}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#0F1524] border border-slate-800 rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-white">
                          Account Details
                        </h3>
                        <button
                          type="button"
                          onClick={() => setActiveTab("addresses")}
                          className="text-xs font-bold text-[#38BDF8] hover:underline cursor-pointer"
                        >
                          Edit Details →
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-300">
                        <div>
                          <span className="text-slate-400">Name: </span>
                          <strong className="text-white">
                            {fullName || "—"}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Email: </span>
                          <strong className="text-white">{email || "—"}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Phone: </span>
                          <strong className="text-white">{phone || "—"}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Address: </span>
                          <strong className="text-white">
                            {address
                              ? `${address}${city ? `, ${city}` : ""}`
                              : "No address saved yet"}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "orders" && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xl sm:text-2xl font-black text-white">
                          My Orders
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Sirf aapke account se place kiye gaye orders yahan
                          show hotay hain.
                        </p>
                      </div>

                      <Link
                        href="/collections/all"
                        className="px-4 py-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition"
                      >
                        Continue Shopping →
                      </Link>
                    </div>

                    {orders.length === 0 ? (
                      <div className="border border-dashed border-slate-700 rounded-2xl p-10 text-center space-y-3 bg-[#0F1524]/60">
                        <p className="text-sm font-semibold text-slate-300">
                          Aapke account mein abhi koi order mojood nahi hai.
                        </p>
                        <Link
                          href="/collections/all"
                          className="inline-block px-5 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition"
                        >
                          Browse Products
                        </Link>
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-slate-800 rounded-xl">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="bg-[#0F1524] text-slate-300 border-b border-slate-800">
                            <tr>
                              <th className="py-3.5 px-4 font-bold">Order ID</th>
                              <th className="py-3.5 px-4 font-bold">Products</th>
                              <th className="py-3.5 px-4 font-bold">Qty</th>
                              <th className="py-3.5 px-4 font-bold">Total</th>
                              <th className="py-3.5 px-4 font-bold">Status</th>
                              <th className="py-3.5 px-4 font-bold">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80">
                            {orders.map((ord) => (
                              <tr
                                key={ord.id}
                                className="hover:bg-[#1A233A]/60 transition"
                              >
                                <td className="py-3.5 px-4 font-bold text-[#38BDF8]">
                                  #{ord.id}
                                </td>
                                <td className="py-3.5 px-4 text-slate-200">
                                  {ord.product_name}
                                </td>
                                <td className="py-3.5 px-4 text-slate-300">
                                  {ord.qty}
                                </td>
                                <td className="py-3.5 px-4 font-extrabold text-white">
                                  Rs.{" "}
                                  {(
                                    Number(ord.unit_price || 0) *
                                    Number(ord.qty || 1)
                                  ).toLocaleString()}
                                </td>
                                <td className="py-3.5 px-4">
                                  <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-[#2563EB]/20 text-[#38BDF8] border border-[#38BDF8]/30">
                                    {ord.status || "Processing"}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setTrackOrderIdInput(ord.id);
                                      setTrackedOrder(ord);
                                      setTrackError("");
                                      setActiveTab("track");
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-[#0F1524] hover:bg-[#2563EB] border border-slate-700 hover:border-[#38BDF8] text-xs font-bold text-slate-200 hover:text-white cursor-pointer transition"
                                  >
                                    Track →
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "track" && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black text-white">
                        Track Your Order
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-400 mt-1">
                        Apna Order ID likhein ya neeche apne recent order par
                        click karke live status dekhein.
                      </p>
                    </div>

                    <form
                      onSubmit={handleTrackOrderSearch}
                      className="flex flex-col sm:flex-row gap-3"
                    >
                      <input
                        type="text"
                        value={trackOrderIdInput}
                        onChange={(e) => setTrackOrderIdInput(e.target.value)}
                        placeholder="Enter Order ID (e.g. GM-123456)"
                        className="flex-1 bg-[#0F1524] border border-slate-700 focus:border-[#38BDF8] text-white rounded-xl px-4 py-3 text-sm focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-7 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer transition shrink-0 shadow-[0_6px_18px_rgba(37,99,235,0.4)]"
                      >
                        Track Order
                      </button>
                    </form>

                    {orders.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-400">
                          Your Orders:
                        </span>
                        {orders.map((ord) => (
                          <button
                            key={ord.id}
                            type="button"
                            onClick={() => {
                              setTrackOrderIdInput(ord.id);
                              setTrackedOrder(ord);
                              setTrackError("");
                            }}
                            className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer transition ${
                              trackedOrder?.id === ord.id
                                ? "bg-[#2563EB] text-white border-[#38BDF8]"
                                : "bg-[#0F1524] text-slate-300 border-slate-700 hover:border-[#38BDF8]"
                            }`}
                          >
                            #{ord.id}
                          </button>
                        ))}
                      </div>
                    )}

                    {trackError && (
                      <div className="rounded-xl bg-red-950/70 border border-red-500/40 px-4 py-3 text-xs sm:text-sm font-semibold text-red-300">
                        {trackError}
                      </div>
                    )}

                    {trackedOrder ? (
                      <div className="bg-[#0F1524] border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                          <div>
                            <div className="text-xs text-slate-400">
                              Tracking Order
                            </div>
                            <div className="text-lg font-black text-[#38BDF8]">
                              #{trackedOrder.id}
                            </div>
                            <div className="text-xs text-slate-300 mt-0.5">
                              {trackedOrder.product_name} × {trackedOrder.qty}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-sm font-black text-white">
                              Rs.{" "}
                              {(
                                Number(trackedOrder.unit_price || 0) *
                                Number(trackedOrder.qty || 1)
                              ).toLocaleString()}
                            </div>
                            <span
                              className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-bold border ${
                                isCancelledOrder
                                  ? "bg-red-950/80 text-red-300 border-red-500/40"
                                  : "bg-[#2563EB]/20 text-[#38BDF8] border-[#38BDF8]/30"
                              }`}
                            >
                              {trackedOrder.status || "Processing"}
                            </span>
                          </div>
                        </div>

                        {isCancelledOrder ? (
                          <div className="rounded-xl bg-red-950/50 border border-red-500/30 p-4 text-xs sm:text-sm text-red-200">
                            Yeh order cancel kar diya gaya hai. Mazeed maloomat
                            ke liye{" "}
                            <Link
                              href="/contact"
                              className="underline font-bold text-white"
                            >
                              Customer Support
                            </Link>{" "}
                            se rabta karein.
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {TRACKING_STEPS.map((step, idx) => {
                              const done = idx <= currentStepIdx;
                              const isCurrent = idx === currentStepIdx;

                              return (
                                <div
                                  key={step.key}
                                  className="flex items-start gap-4"
                                >
                                  <div className="flex flex-col items-center">
                                    <div
                                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black border ${
                                        done
                                          ? "bg-[#2563EB] text-white border-[#38BDF8] shadow-[0_0_14px_rgba(56,189,248,0.45)]"
                                          : "bg-[#141B2D] text-slate-500 border-slate-700"
                                      }`}
                                    >
                                      {done ? "✓" : idx + 1}
                                    </div>
                                    {idx < TRACKING_STEPS.length - 1 && (
                                      <div
                                        className={`w-0.5 h-8 mt-1 ${
                                          idx < currentStepIdx
                                            ? "bg-[#38BDF8]"
                                            : "bg-slate-800"
                                        }`}
                                      />
                                    )}
                                  </div>

                                  <div className="pt-1">
                                    <div
                                      className={`text-sm font-extrabold ${
                                        done ? "text-white" : "text-slate-500"
                                      }`}
                                    >
                                      {step.title}{" "}
                                      {isCurrent && (
                                        <span className="ml-2 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#38BDF8]/20 text-[#38BDF8]">
                                          Current
                                        </span>
                                      )}
                                    </div>
                                    <p
                                      className={`text-xs mt-0.5 ${
                                        done
                                          ? "text-slate-300"
                                          : "text-slate-500"
                                      }`}
                                    >
                                      {step.desc}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      !trackError && (
                        <div className="border border-dashed border-slate-700 rounded-2xl p-10 text-center text-xs sm:text-sm text-slate-400 bg-[#0F1524]/60">
                          Abhi aapke account mein track karne ke liye koi order
                          nahi hai.
                        </div>
                      )
                    )}
                  </div>
                )}

                {activeTab === "addresses" && (
                  <div className="space-y-5">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black text-white">
                        Addresses &amp; Profile Details
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Yeh details checkout ke waqt automatically fill ho
                        jayengi.
                      </p>
                    </div>

                    <form onSubmit={handleSaveAddress} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1.5">
                            Full Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="e.g. Ali Raza"
                            className="w-full bg-[#0F1524] border border-slate-700 focus:border-[#38BDF8] text-white rounded-xl px-4 py-3 text-sm focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1.5">
                            Phone Number *
                          </label>
                          <input
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="0300-1234567"
                            className="w-full bg-[#0F1524] border border-slate-700 focus:border-[#38BDF8] text-white rounded-xl px-4 py-3 text-sm focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1.5">
                            City *
                          </label>
                          <input
                            type="text"
                            required
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="e.g. Islamabad / Lahore"
                            className="w-full bg-[#0F1524] border border-slate-700 focus:border-[#38BDF8] text-white rounded-xl px-4 py-3 text-sm focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1.5">
                            Email Address
                          </label>
                          <input
                            type="email"
                            disabled
                            value={email}
                            className="w-full bg-[#0F1524]/60 border border-slate-800 text-slate-400 rounded-xl px-4 py-3 text-sm cursor-not-allowed"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Complete Delivery Address *
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="House #, Street, Sector / Area"
                          className="w-full bg-[#0F1524] border border-slate-700 focus:border-[#38BDF8] text-white rounded-xl px-4 py-3 text-sm focus:outline-none"
                        />
                      </div>

                      <div className="pt-1">
                        <button
                          type="submit"
                          disabled={savingAddress}
                          className="px-8 py-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer transition shadow-[0_6px_20px_rgba(37,99,235,0.4)]"
                        >
                          {savingAddress ? "Saving..." : "Save Address"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      <StoreFooter />

      <CartAndCheckout
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateQty}
        onClearCart={handleClearCart}
      />

      <AccountModal
        open={loginModalOpen}
        initialMode={loginModalMode}
        onClose={() => setLoginModalOpen(false)}
        onAuthChange={(u: User | null, prof: CustomerProfileData | null) => {
          setUser(u);
          if (u) {
            void loadCustomerAccount(u, true);
            if (prof) {
              setFullName(prof.fullName);
              setEmail(prof.email);
              setPhone(prof.phone);
              setCity(prof.city);
              setAddress(prof.address);
            }
          }
        }}
        onOpenCart={() => setCartOpen(true)}
      />
    </div>
  );
}