"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Product } from "@/data/storeData";
import { resolveMediaUrl } from "@/data/storeConfig";

export interface CartItem {
  product: Product;
  qty: number;
}

interface CartAndCheckoutProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (productId: number, delta: number) => void;
  onClearCart: () => void;
  catalogProducts?: Product[];
  onAddToCart?: (product: Product) => void;
}

export const CART_STORAGE_KEY = "glowmore_cart_items_v1";
export const RESUME_CHECKOUT_KEY = "glowmore_resume_checkout_v1";

function getErrorMessage(err: unknown, fallback: string): string {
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

export default function CartAndCheckout({
  open,
  onClose,
  cart,
  onUpdateQty,
  onClearCart,
  catalogProducts = [],
  onAddToCart,
}: CartAndCheckoutProps) {
  const router = useRouter();
  const checkoutBoxRef = useRef<HTMLFormElement | null>(null);

  const [authChecking, setAuthChecking] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");

  // Saved profile address states
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [hasSavedAddress, setHasSavedAddress] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);

  // Checkout & Log in modal states
  const [showCheckoutForm, setShowCheckoutForm] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regCity, setRegCity] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");

  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");
  const [orderError, setOrderError] = useState("");

  const scrollToCheckoutForm = () => {
    setTimeout(() => {
      checkoutBoxRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 60);
  };

  const syncLoggedInProfile = async (
    currentUser: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, unknown>;
    } | null,
    shouldResumeCheckout: boolean
  ) => {
    if (!currentUser) {
      setUserId(null);
      setUserEmail("");
      setHasSavedAddress(false);
      setEditingAddress(false);
      setShowCheckoutForm(false);
      return;
    }

    setUserId(currentUser.id);
    setUserEmail(currentUser.email || "");
    setLoginModalOpen(false);
    setAuthError("");

    let resolvedName =
      (currentUser.user_metadata?.full_name as string | undefined)?.trim() ||
      "";
    let resolvedPhone =
      (currentUser.user_metadata?.phone as string | undefined)?.trim() || "";
    let resolvedCity =
      (currentUser.user_metadata?.city as string | undefined)?.trim() || "";
    let resolvedAddress =
      (currentUser.user_metadata?.address as string | undefined)?.trim() || "";

    if (supabase) {
      try {
        const { data: profile } = await supabase
          .from("customer_profiles")
          .select("full_name, phone, city, address")
          .eq("id", currentUser.id)
          .maybeSingle();

        if (profile) {
          resolvedName = (profile.full_name || resolvedName).trim();
          resolvedPhone = (profile.phone || resolvedPhone).trim();
          resolvedCity = (profile.city || resolvedCity).trim();
          resolvedAddress = (profile.address || resolvedAddress).trim();
        }
      } catch {
        // fallback to metadata
      }
    }

    setCustomerName(resolvedName);
    setPhone(resolvedPhone);
    setCity(resolvedCity);
    setAddress(resolvedAddress);

    const addressSaved = Boolean(
      resolvedName && resolvedPhone && resolvedCity && resolvedAddress
    );
    setHasSavedAddress(addressSaved);
    setEditingAddress(!addressSaved);

    if (shouldResumeCheckout) {
      try {
        localStorage.removeItem(RESUME_CHECKOUT_KEY);
      } catch {
        // ignore storage errors
      }
      setShowCheckoutForm(true);
      scrollToCheckoutForm();
    }
  };

  useEffect(() => {
    if (!open) return;

    let shouldResume = false;
    try {
      shouldResume = localStorage.getItem(RESUME_CHECKOUT_KEY) === "1";
    } catch {
      shouldResume = false;
    }

    if (!supabase) {
      setAuthChecking(false);
      return;
    }

    let active = true;
    setAuthChecking(true);

    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!active) return;
        await syncLoggedInProfile(data.user ?? null, shouldResume);
      } catch {
        if (active) {
          setUserId(null);
          setShowCheckoutForm(false);
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    })();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        const resumeNow =
          localStorage.getItem(RESUME_CHECKOUT_KEY) === "1" || showCheckoutForm;
        void syncLoggedInProfile(session?.user ?? null, resumeNow);
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [open]);

  useEffect(() => {
    if (showCheckoutForm) {
      scrollToCheckoutForm();
    }
  }, [showCheckoutForm]);

  const suggestedProducts = useMemo(() => {
    const cartIds = new Set(cart.map((c) => c.product.id));
    return catalogProducts.filter((p) => !cartIds.has(p.id)).slice(0, 3);
  }, [catalogProducts, cart]);

  if (!open) return null;

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const subtotalAmount = cart.reduce(
    (sum, item) => sum + item.product.salePrice * item.qty,
    0
  );

  const showAddressInputs = !hasSavedAddress || editingAddress;

  const handleRemoveItem = (item: CartItem) => {
    onUpdateQty(item.product.id, -item.qty);
  };

  const handleViewCartPage = () => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
    onClose();
    router.push("/cart");
  };

  const handleCheckoutButtonClick = () => {
    if (!userId) {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
        localStorage.setItem(RESUME_CHECKOUT_KEY, "1");
      } catch {
        // ignore storage errors
      }
      setShowCheckoutForm(false);
      setAuthError("");
      setAuthNotice("");
      setAuthMode("login");
      setLoginModalOpen(true);
      return;
    }

    setShowCheckoutForm(true);
    scrollToCheckoutForm();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    setAuthSubmitting(true);
    setAuthError("");
    setAuthNotice("");

    try {
      if (authMode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: loginEmail.trim(),
          password: loginPassword,
        });
        if (error) throw error;
        await syncLoggedInProfile(data.user ?? null, true);
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: loginEmail.trim(),
          password: loginPassword,
          options: {
            data: {
              full_name: regName.trim(),
              phone: regPhone.trim(),
              city: regCity.trim(),
              address: regAddress.trim(),
            },
          },
        });
        if (error) throw error;

        if (data.user) {
          await supabase.from("customer_profiles").upsert({
            id: data.user.id,
            full_name: regName.trim(),
            phone: regPhone.trim(),
            city: regCity.trim(),
            address: regAddress.trim(),
          });
        }

        if (data.session && data.user) {
          await syncLoggedInProfile(data.user, true);
        } else {
          setAuthNotice(
            "Account created. Please check your email to verify, then log in to continue your order."
          );
          setAuthMode("login");
        }
      }
    } catch (err: unknown) {
      setAuthError(
        getErrorMessage(err, "Authentication failed. Please try again.")
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!loginEmail.trim()) {
      setAuthError("Please enter your email first.");
      return;
    }
    if (!supabase) return;

    setAuthSubmitting(true);
    setAuthError("");
    setAuthNotice("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        loginEmail.trim()
      );
      if (error) throw error;
      setAuthNotice("Password reset link sent to your email.");
    } catch (err: unknown) {
      setAuthError(
        getErrorMessage(err, "Unable to send password reset email.")
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!userId) {
      handleCheckoutButtonClick();
      return;
    }

    setSubmittingOrder(true);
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
        const currentUserId = authData.user?.id ?? userId;
        const currentUserEmail = authData.user?.email ?? userEmail ?? "";

        await supabase.from("customer_profiles").upsert({
          id: currentUserId,
          full_name: customerName.trim(),
          phone: phone.trim(),
          city: city.trim(),
          address: address.trim(),
        });

        const fullPayload: Record<string, unknown> = {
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
        };

        let { error } = await supabase.from("orders").insert(fullPayload);

        if (error && /schema cache|column/i.test(error.message || "")) {
          const fallbackPayload: Record<string, unknown> = {
            id: orderId,
            user_id: currentUserId,
            customer_name: customerName.trim(),
            phone: phone.trim(),
            product_name: summaryNames,
            qty: totalItems,
            unit_price: firstItem.product.salePrice,
            status: "Processing",
          };
          const retry = await supabase.from("orders").insert(fallbackPayload);
          error = retry.error;
        }

        if (error) throw error;
      }

      setHasSavedAddress(true);
      setEditingAddress(false);
      setOrderMessage(
        `Order #${orderId} has been confirmed. Thank you, ${customerName}!`
      );
      onClearCart();
      try {
        localStorage.removeItem(CART_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      setShowCheckoutForm(false);
    } catch (err: unknown) {
      setOrderError(
        getErrorMessage(err, "Unable to place your order. Please try again.")
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <>
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 60,
          backgroundColor: "rgba(0, 0, 0, 0.55)",
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <div className="bg-white text-slate-900 w-full max-w-md h-full flex flex-col justify-between shadow-2xl overflow-hidden">
          {/* Top Header */}
          <div className="px-6 pt-5 pb-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xl font-semibold text-slate-900 tracking-tight">
              Shopping cart
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shopping Cart"
              className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-800 cursor-pointer transition"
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

          {/* Scrollable Cart Body */}
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
            {orderMessage && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold p-3.5 rounded-xl">
                {orderMessage}
              </div>
            )}

            {orderError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3.5 rounded-xl">
                {orderError}
              </div>
            )}

            {cart.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  Your shopping cart is empty.
                </p>
                <p className="text-xs text-slate-500">
                  Add a product to continue.
                </p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100">
                  {cart.map((item) => {
                    const firstUrl = extractFirstMediaUrl(
                      item.product.imagePath
                    );
                    const imgSrc = firstUrl
                      ? resolveMediaUrl(firstUrl, "")
                      : "";
                    const lineSalePrice = item.product.salePrice * item.qty;
                    const lineOriginalPrice =
                      (item.product.originalPrice || 0) * item.qty;
                    const productHref = `/products/${item.product.id}`;

                    return (
                      <div
                        key={item.product.id}
                        className="py-4 flex items-start gap-4"
                      >
                        <Link
                          href={productHref}
                          onClick={onClose}
                          className="w-20 h-20 rounded-xl bg-white border border-slate-100 hover:border-slate-300 flex items-center justify-center overflow-hidden shrink-0 p-1.5 transition"
                        >
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={item.product.name}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-3xl">
                              {item.product.emoji || "🎧"}
                            </span>
                          )}
                        </Link>

                        <div className="flex-1 min-w-0 space-y-1">
                          <Link
                            href={productHref}
                            onClick={onClose}
                            className="block text-sm font-medium text-slate-900 hover:underline leading-snug line-clamp-2"
                          >
                            {item.product.name}
                          </Link>
                          {item.product.subtitle && (
                            <div className="text-xs text-slate-500 truncate">
                              {item.product.subtitle}
                            </div>
                          )}
                          <div className="flex items-baseline gap-2 pt-0.5">
                            {lineOriginalPrice > lineSalePrice && (
                              <span className="text-xs text-slate-400 line-through">
                                Rs.{lineOriginalPrice.toLocaleString()}
                              </span>
                            )}
                            <span className="text-sm font-semibold text-red-600">
                              Rs.{lineSalePrice.toLocaleString()}
                            </span>
                          </div>

                          <div className="flex items-center gap-4 pt-2">
                            <div className="inline-flex items-center border border-slate-300 rounded-md h-8 px-2 gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateQty(item.product.id, -1)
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
                                onClick={() => onUpdateQty(item.product.id, 1)}
                                aria-label="Increase quantity"
                                className="text-slate-700 hover:text-black text-sm font-medium cursor-pointer"
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item)}
                              className="text-xs text-slate-600 hover:text-slate-950 underline underline-offset-4 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {suggestedProducts.length > 0 && onAddToCart && (
                  <div className="pt-2 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-slate-900">
                        Customers also bought
                      </h4>
                    </div>

                    <div className="space-y-2">
                      {suggestedProducts.map((rec) => {
                        const recUrl = extractFirstMediaUrl(rec.imagePath);
                        const recImg = recUrl
                          ? resolveMediaUrl(recUrl, "")
                          : "";
                        const recHref = `/products/${rec.id}`;
                        return (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 bg-white"
                          >
                            <Link
                              href={recHref}
                              onClick={onClose}
                              className="flex items-center gap-3 min-w-0 group"
                            >
                              <div className="w-11 h-11 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 p-1">
                                {recImg ? (
                                  <img
                                    src={recImg}
                                    alt={rec.name}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <span className="text-lg">
                                    {rec.emoji || "⚡"}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 group-hover:underline truncate">
                                  {rec.name}
                                </div>
                                <div className="text-xs font-semibold text-slate-700">
                                  Rs.{rec.salePrice.toLocaleString()}
                                </div>
                              </div>
                            </Link>

                            <button
                              type="button"
                              onClick={() => onAddToCart(rec)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-900 hover:text-white text-xs font-semibold text-slate-800 shrink-0 cursor-pointer transition"
                            >
                              + Add
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Logged-in User Checkout Form */}
                {showCheckoutForm && userId && (
                  <form
                    ref={checkoutBoxRef}
                    onSubmit={handlePlaceOrder}
                    className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    {showAddressInputs ? (
                      <>
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          Delivery Details
                        </div>

                        <input
                          type="text"
                          required
                          placeholder="Full Name"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-slate-900"
                        />
                        <input
                          type="tel"
                          required
                          placeholder="Phone Number"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-slate-900"
                        />
                        <input
                          type="text"
                          required
                          placeholder="City"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-slate-900"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Delivery Address"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-slate-900"
                        />
                      </>
                    ) : (
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800">
                            Saved Address
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingAddress(true)}
                            className="text-[11px] font-semibold text-slate-700 hover:text-black underline cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                        <div className="font-semibold text-slate-900">
                          {customerName} • {phone}
                        </div>
                        <div className="text-slate-600">
                          {address}, {city}
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="w-full bg-black hover:bg-slate-800 text-white font-semibold py-2.5 rounded-full text-xs cursor-pointer transition"
                    >
                      {submittingOrder ? "Confirming..." : "Confirm Order"}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>

          {/* Bottom Summary & Buttons */}
          {cart.length > 0 && (
            <div className="px-6 pt-3 pb-5 border-t border-slate-200 bg-white space-y-3">
              <p className="text-xs text-slate-500">
                Free delivery on orders above Rs. 2,500 • Cash on Delivery
                available.
              </p>

              <div className="flex items-baseline justify-between">
                <span className="text-base font-medium text-slate-900">
                  Subtotal
                </span>
                <span className="text-base font-bold text-slate-950">
                  Rs.{subtotalAmount.toLocaleString()} PKR
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleViewCartPage}
                  className="w-full py-3.5 px-4 rounded-full border border-slate-900 text-slate-900 hover:bg-slate-50 text-sm font-semibold cursor-pointer transition"
                >
                  View cart
                </button>

                <button
                  type="button"
                  disabled={authChecking}
                  onClick={handleCheckoutButtonClick}
                  className="w-full py-3.5 px-4 rounded-full bg-black hover:bg-slate-900 text-white text-sm font-semibold cursor-pointer transition"
                >
                  {authChecking ? "Checking..." : "Check out"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Log in Modal when Guest Clicks Check out */}
      {loginModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            backgroundColor: "rgba(0, 0, 0, 0.7)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div className="bg-white text-slate-900 w-full max-w-2xl rounded-2xl p-6 sm:p-10 shadow-2xl relative space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-3xl sm:text-4xl font-medium text-slate-950 tracking-tight">
                {authMode === "login" ? "Log in" : "Create account"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setLoginModalOpen(false);
                  try {
                    localStorage.removeItem(RESUME_CHECKOUT_KEY);
                  } catch {
                    // ignore storage errors
                  }
                }}
                aria-label="Close Log in modal"
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-800 cursor-pointer transition"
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

            {authError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-3 rounded-lg">
                {authError}
              </div>
            )}

            {authNotice && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold p-3 rounded-lg">
                {authNotice}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === "register" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-500 rounded-md px-4 py-3.5 text-sm focus:outline-none focus:border-slate-900"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Phone Number *"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-500 rounded-md px-4 py-3.5 text-sm focus:outline-none focus:border-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="City *"
                    value={regCity}
                    onChange={(e) => setRegCity(e.target.value)}
                    className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-500 rounded-md px-4 py-3.5 text-sm focus:outline-none focus:border-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Delivery Address *"
                    value={regAddress}
                    onChange={(e) => setRegAddress(e.target.value)}
                    className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-500 rounded-md px-4 py-3.5 text-sm focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}

              <input
                type="email"
                required
                placeholder="Email *"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-500 rounded-md px-4 py-3.5 text-sm focus:outline-none focus:border-slate-900"
              />

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Password *"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full bg-white border border-slate-300 text-slate-900 placeholder:text-slate-500 rounded-md pl-4 pr-11 py-3.5 text-sm focus:outline-none focus:border-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                </button>
              </div>

              {authMode === "login" && (
                <div>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-xs text-slate-700 hover:text-black underline underline-offset-4 cursor-pointer"
                  >
                    Forgot your password?
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-5 pt-2">
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="px-9 py-3 rounded-full bg-black hover:bg-slate-800 text-white text-sm font-medium cursor-pointer transition"
                >
                  {authSubmitting
                    ? "Please wait..."
                    : authMode === "login"
                    ? "Log in"
                    : "Create account"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthError("");
                    setAuthNotice("");
                    setAuthMode((prev) =>
                      prev === "login" ? "register" : "login"
                    );
                  }}
                  className="text-xs text-slate-800 hover:text-black underline underline-offset-4 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {authMode === "login"
                      ? "New customer? Create your account"
                      : "Already have an account? Log in"}
                  </span>
                  <span>↗</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}