"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const NEWSLETTER_STORAGE_KEY = "glowmore_newsletter_subscribers_v1";
const APP_CONFIG_STORAGE_KEY = "glowmore_app_download_config_v1";
const DEFAULT_APP_URL = "https://www.growmore.pk";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function readLocalAppUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem(APP_CONFIG_STORAGE_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as { downloadUrl?: string };
    return typeof parsed?.downloadUrl === "string"
      ? parsed.downloadUrl.trim()
      : "";
  } catch {
    return "";
  }
}

export default function StoreFooter() {
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterMsg, setNewsletterMsg] = useState("");
  const [newsletterStatus, setNewsletterStatus] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");

  const [appDownloadUrl, setAppDownloadUrl] = useState<string>(DEFAULT_APP_URL);
  const [customQrUrl, setCustomQrUrl] = useState<string>("");

  useEffect(() => {
    let isMounted = true;

    const localUrl = readLocalAppUrl();
    if (localUrl) {
      setAppDownloadUrl(localUrl);
    }

    async function loadFooterSettings() {
      const fallbackLocal = readLocalAppUrl();

      if (!supabase) {
        if (isMounted && fallbackLocal) {
          setAppDownloadUrl(fallbackLocal);
        }
        return;
      }

      try {
        let foundDownloadUrl = "";
        let foundQrUrl = "";

        const { data: siteRows } = await supabase
          .from("site_settings")
          .select("key, value")
          .in("key", ["app_download_url", "app_qr_image_url"]);

        if (Array.isArray(siteRows)) {
          for (const row of siteRows) {
            const val = typeof row.value === "string" ? row.value.trim() : "";
            if (row.key === "app_download_url" && val) {
              foundDownloadUrl = val;
            }
            if (row.key === "app_qr_image_url" && val) {
              foundQrUrl = val;
            }
          }
        }

        if (!foundDownloadUrl) {
          const { data: storeRow } = await supabase
            .from("store_settings")
            .select("app_download_url")
            .eq("id", "main")
            .maybeSingle();

          const storeVal =
            storeRow &&
            typeof (storeRow as { app_download_url?: unknown })
              .app_download_url === "string"
              ? (
                  storeRow as { app_download_url: string }
                ).app_download_url.trim()
              : "";

          if (storeVal) {
            foundDownloadUrl = storeVal;
          }
        }

        if (!isMounted) return;

        const finalUrl =
          foundDownloadUrl || fallbackLocal || DEFAULT_APP_URL;
        setAppDownloadUrl(finalUrl);
        setCustomQrUrl(foundQrUrl);
      } catch {
        if (isMounted && fallbackLocal) {
          setAppDownloadUrl(fallbackLocal);
        }
      }
    }

    void loadFooterSettings();

    const handleStorageOrCustomEvent = () => {
      const updatedLocal = readLocalAppUrl();
      if (updatedLocal && isMounted) {
        setAppDownloadUrl(updatedLocal);
      }
      void loadFooterSettings();
    };

    window.addEventListener(
      "growmore-app-config-updated",
      handleStorageOrCustomEvent
    );
    window.addEventListener("storage", handleStorageOrCustomEvent);

    let siteChannel:
      | ReturnType<NonNullable<typeof supabase>["channel"]>
      | null = null;
    let storeChannel:
      | ReturnType<NonNullable<typeof supabase>["channel"]>
      | null = null;

    if (supabase) {
      siteChannel = supabase
        .channel("footer-site-settings-sync")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "site_settings" },
          () => {
            void loadFooterSettings();
          }
        )
        .subscribe();

      storeChannel = supabase
        .channel("footer-store-settings-sync")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "store_settings" },
          () => {
            void loadFooterSettings();
          }
        )
        .subscribe();
    }

    return () => {
      isMounted = false;
      window.removeEventListener(
        "growmore-app-config-updated",
        handleStorageOrCustomEvent
      );
      window.removeEventListener("storage", handleStorageOrCustomEvent);
      if (supabase && siteChannel) {
        void supabase.removeChannel(siteChannel);
      }
      if (supabase && storeChannel) {
        void supabase.removeChannel(storeChannel);
      }
    };
  }, []);

  const activeDownloadUrl = appDownloadUrl.trim() || DEFAULT_APP_URL;

  const qrImageSrc =
    customQrUrl.trim() ||
    `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(
      activeDownloadUrl
    )}`;

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newsletterEmail.trim().toLowerCase();

    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      setNewsletterStatus("error");
      setNewsletterMsg("Please enter a valid email address.");
      return;
    }

    setNewsletterStatus("saving");
    setNewsletterMsg("");

    let alreadyLocal = false;
    try {
      const raw = localStorage.getItem(NEWSLETTER_STORAGE_KEY);
      const list: string[] = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list) && list.includes(cleanEmail)) {
        alreadyLocal = true;
      } else {
        const nextList = Array.from(
          new Set([cleanEmail, ...(Array.isArray(list) ? list : [])])
        );
        localStorage.setItem(NEWSLETTER_STORAGE_KEY, JSON.stringify(nextList));
      }
    } catch {
      // ignore storage errors
    }

    if (supabase) {
      const { error } = await supabase.from("newsletter_subscribers").upsert(
        {
          email: cleanEmail,
          source: "footer_newsletter",
        },
        { onConflict: "email" }
      );

      if (error) {
        console.warn("Newsletter Supabase save fallback:", error.message);
      }
    }

    setNewsletterStatus("success");
    setNewsletterMsg(
      alreadyLocal
        ? "You're already subscribed! You'll keep receiving GrowMore updates and offers."
        : "Subscribed! You'll receive the latest GrowMore updates and exclusive offers."
    );
    setNewsletterEmail("");
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer
      id="footer-section"
      style={{
        background:
          "linear-gradient(180deg, #050508 0%, #091124 65%, #05070F 100%)",
      }}
      className="mt-10 text-white pt-9 pb-20 sm:pb-6 px-4 sm:px-8 relative border-t border-slate-800/90"
    >
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-8 border-b border-slate-800">
          {/* 1. GrowMore Brand & Social Icons */}
          <div className="lg:col-span-3 space-y-3.5">
            <a href="#hero-section" className="inline-block space-y-1.5">
              <img
                src="/website_logo.png"
                alt="GROWMORE AUDIO & ACCESSORIES"
                className="h-12 sm:h-16 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                  const fallback = e.currentTarget.nextElementSibling;
                  if (fallback) fallback.classList.remove("hidden");
                }}
              />
              <div className="hidden font-black text-xl leading-none tracking-tight text-white">
                GROW<span className="text-[#38BDF8]">MORE</span>
              </div>
              <div className="text-[11px] text-slate-400">
                Smart Accessories. Better Life.
              </div>
            </a>

            <div className="flex items-center gap-4 text-sm text-slate-400 pt-0.5">
              <a
                href="#footer-section"
                aria-label="Facebook"
                className="hover:text-[#38BDF8] font-bold transition py-1"
              >
                <span aria-hidden="true">f</span>
              </a>
              <a
                href="#footer-section"
                aria-label="Instagram"
                className="hover:text-[#38BDF8] transition py-1"
              >
                <span aria-hidden="true">◎</span>
              </a>
              <a
                href="#footer-section"
                aria-label="YouTube"
                className="hover:text-[#38BDF8] transition py-1"
              >
                <span aria-hidden="true">▶</span>
              </a>
              <a
                href="#footer-section"
                aria-label="TikTok"
                className="hover:text-[#38BDF8] transition py-1"
              >
                <span aria-hidden="true">♪</span>
              </a>
              <a
                href="#footer-section"
                aria-label="X"
                className="hover:text-[#38BDF8] font-bold transition py-1"
              >
                <span aria-hidden="true">𝕏</span>
              </a>
            </div>
          </div>

          {/* 2. Quick Links + Customer Service */}
          <div className="lg:col-span-3 grid grid-cols-2 gap-6 text-xs">
            <div>
              <h4 className="font-bold text-white mb-2.5">Quick Links</h4>
              <ul className="space-y-2 sm:space-y-1.5 text-slate-400">
                <li>
                  <a
                    href="#hero-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Home
                  </a>
                </li>
                <li>
                  <a
                    href="#products-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Shop
                  </a>
                </li>
                <li>
                  <a
                    href="#collections-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Collections
                  </a>
                </li>
                <li>
                  <a
                    href="#products-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Best Sellers
                  </a>
                </li>
                <li>
                  <a
                    href="#trust-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    About Us
                  </a>
                </li>
                <li>
                  <a
                    href="#footer-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Contact
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-white mb-2.5">Customer Service</h4>
              <ul className="space-y-2 sm:space-y-1.5 text-slate-400">
                <li>
                  <a
                    href="#footer-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    FAQs
                  </a>
                </li>
                <li>
                  <a
                    href="#footer-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Shipping Policy
                  </a>
                </li>
                <li>
                  <a
                    href="#footer-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Return Policy
                  </a>
                </li>
                <li>
                  <a
                    href="#footer-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="#footer-section"
                    className="inline-block py-0.5 hover:text-[#38BDF8] transition"
                  >
                    Terms &amp; Conditions
                  </a>
                </li>
              </ul>
            </div>
          </div>

          {/* 3. Get the GrowMore App (Larger QR Code + Direct Link) */}
          <div className="lg:col-span-3">
            <h4 className="font-bold text-xs text-white">Get the GrowMore App</h4>
            <p className="text-[11px] text-slate-400 mt-0.5 mb-3">
              Scan the QR code or tap the link below to open or download our app.
            </p>

            <div className="flex items-center gap-4 bg-[#141824]/90 border border-slate-800 rounded-xl p-3 w-fit">
              <div className="bg-white p-2 rounded-xl shrink-0 shadow-sm">
                <img
                  src={qrImageSrc}
                  alt="Scan QR code to open GrowMore App"
                  className="w-28 h-28 sm:w-32 sm:h-32 object-contain block"
                />
              </div>

              <div className="space-y-2 pr-1">
                <a
                  href={activeDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold px-3.5 py-2 rounded-lg transition"
                >
                  <span>Download App</span>
                  <span aria-hidden="true">↗</span>
                </a>
                <p className="text-[11px] text-slate-400 leading-snug max-w-[140px]">
                  Instant order tracking &amp; app-only deals
                </p>
              </div>
            </div>
          </div>

          {/* 4. Newsletter + Payment Badges */}
          <div className="lg:col-span-3 flex flex-col justify-between gap-4">
            <div>
              <h4 className="font-bold text-xs text-white">
                Subscribe to Our Newsletter
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5 mb-2.5">
                Get the latest updates and exclusive offers!
              </p>

              <form
                onSubmit={handleNewsletter}
                className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-2"
              >
                <input
                  type="email"
                  required
                  disabled={newsletterStatus === "saving"}
                  placeholder="Enter your email address"
                  value={newsletterEmail}
                  onChange={(e) => {
                    setNewsletterEmail(e.target.value);
                    if (newsletterStatus !== "idle") {
                      setNewsletterStatus("idle");
                      setNewsletterMsg("");
                    }
                  }}
                  className="w-full sm:flex-1 bg-[#141824] border border-slate-700 text-white rounded-xl sm:rounded-lg px-3.5 py-2.5 sm:py-2 text-xs placeholder:text-slate-500 focus:outline-none focus:border-[#2563EB] disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={newsletterStatus === "saving"}
                  className="w-full sm:w-auto bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-bold px-4 py-2.5 sm:py-2 rounded-xl sm:rounded-lg cursor-pointer transition shrink-0"
                >
                  {newsletterStatus === "saving" ? "Subscribing..." : "Subscribe"}
                </button>
              </form>

              {newsletterMsg && (
                <p
                  className={`text-[11px] mt-1.5 ${
                    newsletterStatus === "error"
                      ? "text-rose-400"
                      : "text-[#38BDF8]"
                  }`}
                >
                  {newsletterMsg}
                </p>
              )}
            </div>

            {/* Payment Method Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-white text-[#1E3A8A] font-black italic text-[11px] px-2.5 py-1 rounded">
                VISA
              </span>
              <span className="bg-white px-2.5 py-1 rounded inline-flex items-center">
                <span className="w-3 h-3 rounded-full bg-[#EB001B] inline-block" />
                <span className="w-3 h-3 rounded-full bg-[#F79E1B] -ml-1.5 inline-block opacity-90" />
              </span>
              <span className="bg-[#141824] text-white border border-slate-700 font-bold text-[11px] px-2.5 py-1 rounded">
                 Pay
              </span>
              <span className="bg-white text-gray-900 font-bold text-[11px] px-2.5 py-1 rounded">
                <span className="text-[#4285F4]">G</span> Pay
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
          <span>© 2026 GrowMore. All rights reserved.</span>
          <span>
            Made with <span className="text-[#38BDF8]">♥</span> for Tech Lovers
          </span>
        </div>
      </div>

      {/* Floating Scroll-to-Top Electric Blue Circle Button */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label="Scroll to top"
        className="fixed bottom-5 right-5 z-40 w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold shadow-[0_6px_20px_rgba(37,99,235,0.5)] flex items-center justify-center cursor-pointer transition"
      >
        ↑
      </button>
    </footer>
  );
}