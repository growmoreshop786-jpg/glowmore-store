"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export interface CustomerProfileData {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  address: string;
}

export interface CustomerOrderRow {
  id: string;
  product_name: string;
  qty: number;
  unit_price: number;
  status: string;
  created_at?: string;
}

interface AccountModalProps {
  open: boolean;
  initialMode?: "login" | "register";
  onClose: () => void;
  onAuthChange?: (user: User | null, profile: CustomerProfileData | null) => void;
  onOpenCart?: () => void;
}

function FloatingInput({
  label,
  type = "text",
  value,
  onChange,
  required = false,
  autoComplete,
  rightElement,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  autoComplete?: string;
  rightElement?: React.ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const isActive = focused || value.length > 0;

  return (
    <div
      className={`relative rounded-[6px] border bg-white transition-colors ${
        focused
          ? "border-[#B8860B] ring-1 ring-[#B8860B]/30"
          : "border-[#D4D4D8] hover:border-[#A1A1AA]"
      }`}
    >
      <input
        type={type}
        required={required}
        autoComplete={autoComplete}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`w-full bg-transparent text-neutral-900 text-sm px-3.5 ${
          rightElement ? "pr-11" : ""
        } ${
          isActive ? "pt-5 pb-1.5" : "py-3.5"
        } focus:outline-none transition-all`}
      />
      <span
        onClick={() => setFocused(true)}
        className={`pointer-events-none absolute left-3.5 text-neutral-500 transition-all duration-150 ${
          isActive
            ? "top-1.5 text-[11px] font-medium text-neutral-500"
            : "top-1/2 -translate-y-1/2 text-sm"
        }`}
      >
        {label}
      </span>
      {rightElement && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          {rightElement}
        </div>
      )}
    </div>
  );
}

export default function AccountModal({
  open,
  initialMode = "login",
  onClose,
  onAuthChange,
  onOpenCart,
}: AccountModalProps) {
  const [mode, setMode] = useState<"login" | "register" | "forgot">(initialMode);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");

  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<"profile" | "orders">("profile");
  const [myOrders, setMyOrders] = useState<CustomerOrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg("");
    setInfoMsg("");
  }, [initialMode, open]);

  const loadUserProfileAndOrders = async (currentUser: User | null) => {
    if (!supabase || !currentUser) {
      setMyOrders([]);
      onAuthChange?.(null, null);
      return;
    }

    const fallbackProfile: CustomerProfileData = {
      id: currentUser.id,
      fullName:
        (currentUser.user_metadata?.full_name as string | undefined) ||
        currentUser.email?.split("@")[0] ||
        "Customer",
      email: currentUser.email || "",
      phone: (currentUser.user_metadata?.phone as string | undefined) || "",
      city: "",
      address: "",
    };

    try {
      const { data: profileRow } = await supabase
        .from("customer_profiles")
        .select("*")
        .eq("id", currentUser.id)
        .maybeSingle();

      const mergedProfile: CustomerProfileData = profileRow
        ? {
            id: currentUser.id,
            fullName: profileRow.full_name || fallbackProfile.fullName,
            email: profileRow.email || fallbackProfile.email,
            phone: profileRow.phone || fallbackProfile.phone,
            city: profileRow.city || "",
            address: profileRow.address || "",
          }
        : fallbackProfile;

      if (!profileRow) {
        await supabase.from("customer_profiles").upsert({
          id: currentUser.id,
          full_name: mergedProfile.fullName,
          email: mergedProfile.email,
          phone: mergedProfile.phone,
          city: mergedProfile.city,
          address: mergedProfile.address,
        });
      }

      setFullName(mergedProfile.fullName);
      setPhone(mergedProfile.phone);
      setCity(mergedProfile.city);
      setAddress(mergedProfile.address);
      onAuthChange?.(currentUser, mergedProfile);
    } catch {
      onAuthChange?.(currentUser, fallbackProfile);
    }

    try {
      const { data: orderRows } = await supabase
        .from("orders")
        .select("id, product_name, qty, unit_price, status, created_at")
        .eq("user_id", currentUser.id)
        .order("created_at", { ascending: false });

      if (Array.isArray(orderRows)) {
        setMyOrders(orderRows as CustomerOrderRow[]);
      }
    } catch {
      setMyOrders([]);
    }
  };

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => {
      const currentUser = data.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        loadUserProfileAndOrders(currentUser);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const currentUser = session?.user ?? null;
        setUser(currentUser);
        if (currentUser) {
          loadUserProfileAndOrders(currentUser);
        } else {
          setMyOrders([]);
          onAuthChange?.(null, null);
        }
      }
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (open && user) {
      loadUserProfileAndOrders(user);
    }
  }, [open, user]);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    if (!supabase) {
      setErrorMsg("Supabase configure nahi hai.");
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      setUser(data.user);
      await loadUserProfileAndOrders(data.user);
      setPassword("");
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Email ya password galat hai."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    if (!supabase) {
      setErrorMsg("Supabase configure nahi hai.");
      return;
    }

    if (password.length < 6) {
      setErrorMsg("Password kam az kam 6 characters ka hona chahiye.");
      return;
    }

    setLoading(true);
    try {
      const cleanEmail = email.trim();
      const cleanName = fullName.trim();
      const cleanPhone = phone.trim();

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName,
            phone: cleanPhone,
          },
        },
      });
      if (error) throw error;

      if (data.user) {
        await supabase.from("customer_profiles").upsert({
          id: data.user.id,
          full_name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          city: city.trim(),
          address: address.trim(),
        });
      }

      if (data.session && data.user) {
        setUser(data.user);
        await loadUserProfileAndOrders(data.user);
        setPassword("");
        onClose();
      } else {
        setInfoMsg(
          "Account ban gaya hai! Agar email verification on hai to apna inbox check karein, warna Sign In karein."
        );
        setMode("login");
        setPassword("");
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Account banane mein masla aaya."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    if (!supabase || !email.trim()) {
      setErrorMsg("Apna registered email likhein.");
      return;
    }

    setLoading(true);
    try {
      const redirectTo =
        typeof window !== "undefined" ? window.location.origin : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        redirectTo ? { redirectTo } : undefined
      );
      if (error) throw error;
      setInfoMsg("Password reset link aapke email par bhej diya gaya hai.");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Reset email bhejne mein masla aaya."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    setLoading(true);
    setErrorMsg("");
    setInfoMsg("");

    try {
      const updatedProfile: CustomerProfileData = {
        id: user.id,
        fullName: fullName.trim(),
        email: user.email || email.trim(),
        phone: phone.trim(),
        city: city.trim(),
        address: address.trim(),
      };

      const { error } = await supabase.from("customer_profiles").upsert({
        id: user.id,
        full_name: updatedProfile.fullName,
        email: updatedProfile.email,
        phone: updatedProfile.phone,
        city: updatedProfile.city,
        address: updatedProfile.address,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;

      onAuthChange?.(user, updatedProfile);
      setInfoMsg("Profile aur delivery details save ho gayin.");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Profile save karne mein masla aaya."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    setLoading(true);
    await supabase.auth.signOut();
    setLoading(false);
    setUser(null);
    setMyOrders([]);
    onAuthChange?.(null, null);
    setMode("login");
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full bg-white text-neutral-900 rounded-[4px] shadow-[0_24px_70px_rgba(0,0,0,0.45)] ${
          user ? "max-w-2xl p-6 sm:p-8" : "max-w-[740px] px-6 sm:px-11 py-8 sm:py-10"
        }`}
      >
        {/* Top-Right Close (X) Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account modal"
          className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-900 cursor-pointer transition shrink-0"
          style={{ position: "absolute", top: "24px", right: "24px" }}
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
              d="M6 6l12 12M18 6 6 18"
            />
          </svg>
        </button>

        {errorMsg && (
          <div className="mb-4 rounded-[6px] bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 rounded-[6px] bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {infoMsg}
          </div>
        )}

        {/* LOGGED-IN CUSTOMER DASHBOARD (Strictly Isolated by user.id) */}
        {user ? (
          <div className="space-y-6">
            <div className="pr-8 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
              <div>
                <h2 className="text-2xl font-normal text-neutral-950">
                  My Account
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">{user.email}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("profile")}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition ${
                    activeTab === "profile"
                      ? "bg-black text-white"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                >
                  Profile
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("orders")}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition ${
                    activeTab === "orders"
                      ? "bg-black text-white"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                  }`}
                >
                  My Orders ({myOrders.length})
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loading}
                  className="px-4 py-1.5 rounded-full text-xs font-medium border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer transition"
                >
                  Log out
                </button>
              </div>
            </div>

            {activeTab === "profile" ? (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FloatingInput
                    label="Full name *"
                    required
                    value={fullName}
                    onChange={setFullName}
                  />
                  <FloatingInput
                    label="Phone number *"
                    type="tel"
                    required
                    value={phone}
                    onChange={setPhone}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FloatingInput
                    label="City *"
                    required
                    value={city}
                    onChange={setCity}
                  />
                  <FloatingInput
                    label="Delivery address *"
                    required
                    value={address}
                    onChange={setAddress}
                  />
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={loading}
                    className="h-11 px-8 rounded-full bg-black hover:bg-neutral-800 text-white text-sm font-medium cursor-pointer transition"
                  >
                    {loading ? "Saving..." : "Save details"}
                  </button>

                  {onOpenCart && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCart();
                      }}
                      className="text-xs font-medium underline underline-offset-4 text-neutral-800 hover:text-black cursor-pointer"
                    >
                      Open Cart &amp; Checkout ↗
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {myOrders.length === 0 ? (
                  <div className="text-center py-10 border border-dashed border-neutral-200 rounded-[6px] space-y-2">
                    <p className="text-sm text-neutral-700">
                      Aapke account mein abhi koi order nahi hai.
                    </p>
                    {onOpenCart && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCart();
                        }}
                        className="text-xs font-medium underline underline-offset-4 text-neutral-900 cursor-pointer"
                      >
                        Go to Cart ↗
                      </button>
                    )}
                  </div>
                ) : (
                  myOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="border border-neutral-200 rounded-[6px] p-4 flex flex-wrap items-center justify-between gap-3 bg-neutral-50/60"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-neutral-900">
                          Order #{ord.id}
                        </div>
                        <div className="text-xs text-neutral-600">
                          {ord.product_name} × {ord.qty}
                        </div>
                      </div>

                      <div className="text-right space-y-1">
                        <div className="text-sm font-semibold text-neutral-950">
                          Rs.{" "}
                          {(
                            Number(ord.unit_price || 0) * Number(ord.qty || 1)
                          ).toLocaleString()}
                        </div>
                        <span className="inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-neutral-200 text-neutral-800">
                          {ord.status || "Processing"}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ) : mode === "login" ? (
          /* LOG IN VIEW (Matches Reference Card Layout) */
          <div className="space-y-6">
            <h2 className="text-[32px] leading-tight font-normal text-neutral-950 tracking-tight pr-8">
              Log in
            </h2>

            <form onSubmit={handleLogin} className="space-y-4">
              <FloatingInput
                label="Email *"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={setEmail}
              />

              <FloatingInput
                label="Password *"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={setPassword}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="text-neutral-500 hover:text-neutral-800 cursor-pointer p-1"
                  >
                    {showPassword ? (
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M3 3l18 18M10.58 10.58a2 2 0 0 0 2.83 2.83"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M9.88 4.24A9.94 9.94 0 0 1 12 4c5.05 0 9.27 3.11 11 8a11.83 11.83 0 0 1-4.17 5.31"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M6.61 6.61A11.8 11.8 0 0 0 1 12c1.73 4.89 5.95 8 11 8a9.77 9.77 0 0 0 4.95-1.32"
                        />
                      </svg>
                    ) : (
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"
                        />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                }
              />

              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg("");
                    setInfoMsg("");
                    setMode("forgot");
                  }}
                  className="text-xs text-neutral-800 underline underline-offset-4 hover:text-black cursor-pointer"
                >
                  Forgot your password?
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-6">
                <button
                  type="submit"
                  disabled={loading}
                  className="h-11 px-11 rounded-full bg-black hover:bg-neutral-800 text-white text-sm font-medium cursor-pointer transition shrink-0"
                >
                  {loading ? "Logging in..." : "Log in"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg("");
                    setInfoMsg("");
                    setMode("register");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-neutral-900 underline underline-offset-4 hover:text-black cursor-pointer"
                >
                  <span>New customer? Create your account</span>
                  <span aria-hidden="true">↗</span>
                </button>
              </div>
            </form>
          </div>
        ) : mode === "register" ? (
          /* CREATE ACCOUNT VIEW */
          <div className="space-y-5">
            <h2 className="text-[30px] leading-tight font-normal text-neutral-950 tracking-tight pr-8">
              Create your account
            </h2>

            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FloatingInput
                  label="Full name *"
                  required
                  value={fullName}
                  onChange={setFullName}
                />
                <FloatingInput
                  label="Phone number *"
                  type="tel"
                  required
                  value={phone}
                  onChange={setPhone}
                />
              </div>

              <FloatingInput
                label="Email *"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={setEmail}
              />

              <FloatingInput
                label="Password (min 6 chars) *"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="new-password"
                value={password}
                onChange={setPassword}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FloatingInput
                  label="City"
                  value={city}
                  onChange={setCity}
                />
                <FloatingInput
                  label="Delivery address"
                  value={address}
                  onChange={setAddress}
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-6">
                <button
                  type="submit"
                  disabled={loading}
                  className="h-11 px-9 rounded-full bg-black hover:bg-neutral-800 text-white text-sm font-medium cursor-pointer transition shrink-0"
                >
                  {loading ? "Creating..." : "Create account"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg("");
                    setInfoMsg("");
                    setMode("login");
                  }}
                  className="text-xs font-medium text-neutral-900 underline underline-offset-4 hover:text-black cursor-pointer"
                >
                  Already have an account? Log in
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* FORGOT PASSWORD VIEW */
          <div className="space-y-5">
            <h2 className="text-[28px] leading-tight font-normal text-neutral-950 tracking-tight pr-8">
              Reset your password
            </h2>

            <form onSubmit={handleForgotPassword} className="space-y-4">
              <FloatingInput
                label="Email *"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={setEmail}
              />

              <div className="pt-1 flex flex-wrap items-center gap-6">
                <button
                  type="submit"
                  disabled={loading}
                  className="h-11 px-8 rounded-full bg-black hover:bg-neutral-800 text-white text-sm font-medium cursor-pointer transition"
                >
                  {loading ? "Sending..." : "Send reset link"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg("");
                    setInfoMsg("");
                    setMode("login");
                  }}
                  className="text-xs font-medium text-neutral-900 underline underline-offset-4 hover:text-black cursor-pointer"
                >
                  Back to Log in
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}