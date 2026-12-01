"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { COLLECTIONS, PRODUCTS, CollectionItem, Product } from "@/data/storeData";
import { fetchStoreDataFromSupabase, getCachedStoreData } from "@/data/storeConfig";
import Navbar from "@/components/Navbar";
import StoreFooter from "@/components/StoreFooter";
import CartAndCheckout, { CartItem } from "@/components/CartAndCheckout";

const WHATSAPP_NUMBER = "923129205098";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function ContactPage() {
  const [collections, setCollections] = useState<CollectionItem[]>(COLLECTIONS);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [searchQuery, setSearchQuery] = useState("");
  const [wishlistIds] = useState<number[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState("Order Inquiry");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const cached = getCachedStoreData();
    if (cached) {
      if (cached.collections?.length) setCollections(cached.collections);
      if (cached.products?.length) setProducts(cached.products);
    }

    let active = true;
    (async () => {
      try {
        const remote = await fetchStoreDataFromSupabase();
        if (!active || !remote) return;
        if (remote.collections?.length) setCollections(remote.collections);
        if (remote.products?.length) setProducts(remote.products);
      } catch {
        // ignore fallback error
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { product, qty: 1 }];
    });
    setCartOpen(true);
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const totalItems = cart.reduce((sum, i) => sum + i.qty, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      const { error } = await supabase.from("contact_messages").insert([
        {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          topic,
          message: message.trim(),
        },
      ]);

      if (error) throw error;
      setSubmitted(true);
    } catch {
      setSubmitError(
        "Unable to send your message right now. Please try again or contact us on WhatsApp."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hello Glowmore Audio & Accessories! I need assistance with my inquiry."
  )}`;

  return (
    <div className="min-h-screen bg-[#131A2C] text-slate-100 flex flex-col">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onResetHome={() => setSearchQuery("")}
        onOpenCart={() => setCartOpen(true)}
        wishlistCount={wishlistIds.length}
        totalItems={totalItems}
        selectedCollection="All"
        collections={collections}
        products={products}
        onAddToCart={addToCart}
      />

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-16 space-y-12 flex-1">
        {/* Top Rounded Dark Banner */}
        <section
          style={{
            background:
              "linear-gradient(135deg, #090D16 0%, #111827 55%, #172554 100%)",
          }}
          className="w-full rounded-2xl border border-slate-700/80 py-14 sm:py-16 px-6 text-center shadow-xl"
        >
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
            Contact Us
          </h1>
          <div className="mt-3 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-300">
            <Link href="/" className="hover:text-[#38BDF8] transition">
              Home
            </Link>
            <span className="text-slate-500">&rsaquo;</span>
            <span className="text-white font-medium">Contact Us</span>
          </div>
        </section>

        {/* Two-Column Content: Visit Our Store (Left) + Get in Touch (Right) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start px-1 sm:px-2">
          {/* Left Column */}
          <div className="lg:col-span-5 space-y-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Visit Our Store
            </h2>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-[#38BDF8]">Location</h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Islamabad, Pakistan
              </p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-[#38BDF8]">Phone</h3>
              <p className="text-xs sm:text-sm text-slate-300">
                03129205098
              </p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-[#38BDF8]">Email</h3>
              <p className="text-xs sm:text-sm text-slate-300">
                glowmoreofficial@gmail.com
              </p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-[#38BDF8]">Support Hours</h3>
              <p className="text-xs sm:text-sm text-slate-300">
                Monday – Saturday: 10:00 AM – 8:00 PM (PKT)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold transition shadow-md"
              >
                WhatsApp Support
              </a>
              <a
                href="tel:03129205098"
                className="px-4 py-2 rounded-xl bg-[#1C243B] hover:bg-[#243050] border border-slate-600 text-slate-100 text-xs font-bold transition"
              >
                Call Store
              </a>
            </div>

            {/* Social Icons Row */}
            <div className="flex items-center gap-2.5 pt-1">
              <a
                href="#footer-section"
                aria-label="Facebook"
                className="w-8 h-8 rounded-full bg-[#1C243B] hover:bg-[#2563EB] border border-slate-700 text-slate-200 hover:text-white flex items-center justify-center text-xs font-black transition"
              >
                f
              </a>
              <a
                href="#footer-section"
                aria-label="Instagram"
                className="w-8 h-8 rounded-full bg-[#1C243B] hover:bg-[#2563EB] border border-slate-700 text-slate-200 hover:text-white flex items-center justify-center text-xs font-bold transition"
              >
                ◎
              </a>
              <a
                href="#footer-section"
                aria-label="YouTube"
                className="w-8 h-8 rounded-full bg-[#1C243B] hover:bg-[#2563EB] border border-slate-700 text-slate-200 hover:text-white flex items-center justify-center text-[10px] font-black transition"
              >
                ▶
              </a>
              <a
                href="#footer-section"
                aria-label="TikTok"
                className="w-8 h-8 rounded-full bg-[#1C243B] hover:bg-[#2563EB] border border-slate-700 text-slate-200 hover:text-white flex items-center justify-center text-xs font-black transition"
              >
                ♪
              </a>
              <a
                href="#footer-section"
                aria-label="LinkedIn"
                className="w-8 h-8 rounded-full bg-[#1C243B] hover:bg-[#2563EB] border border-slate-700 text-slate-200 hover:text-white flex items-center justify-center text-xs font-black transition"
              >
                in
              </a>
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Get in Touch
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                If you&apos;ve got great products you&apos;re making or are
                looking to work with us, drop us a line.
              </p>
            </div>

            {submitted ? (
              <div className="bg-[#1C243B] border border-emerald-500/40 rounded-2xl p-6 space-y-3">
                <p className="text-sm font-bold text-emerald-300">
                  Thank you, {name}! Your message ({topic}) has been received.
                </p>
                <p className="text-xs text-slate-300">
                  We will get back to you shortly at {email}.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName("");
                    setEmail("");
                    setPhone("");
                    setTopic("Order Inquiry");
                    setMessage("");
                  }}
                  className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer transition"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Name *"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-[#1C243B] border border-slate-700/80 focus:border-[#38BDF8] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none transition"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email *"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[#1C243B] border border-slate-700/80 focus:border-[#38BDF8] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none transition"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="tel"
                    placeholder="Phone / WhatsApp (Optional)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-[#1C243B] border border-slate-700/80 focus:border-[#38BDF8] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none transition"
                  />
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    aria-label="Inquiry Topic"
                    className="w-full bg-[#1C243B] border border-slate-700/80 focus:border-[#38BDF8] rounded-xl px-4 py-3 text-sm text-white focus:outline-none cursor-pointer transition"
                  >
                    <option value="Order Inquiry">Order Inquiry</option>
                    <option value="Warranty & Replacement">
                      Warranty &amp; Replacement
                    </option>
                    <option value="Bulk / Reseller">Bulk / Reseller</option>
                    <option value="General Support">General Support</option>
                  </select>
                </div>

                <textarea
                  rows={5}
                  required
                  placeholder="Message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full bg-[#1C243B] border border-slate-700/80 focus:border-[#38BDF8] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none transition"
                />

                {submitError && (
                  <p className="text-xs text-rose-400">{submitError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer transition shadow-[0_6px_20px_rgba(37,99,235,0.38)]"
                >
                  {submitting ? "Sending..." : "Send Message"}
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Professional Store Highlights Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="bg-[#1C243B] border border-slate-700/80 rounded-2xl p-5 space-y-1">
            <div className="text-xs font-extrabold uppercase text-[#38BDF8]">
              Nationwide COD &amp; Dispatch
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Fast delivery and Cash on Delivery (COD) service available across
              Pakistan.
            </p>
          </div>
          <div className="bg-[#1C243B] border border-slate-700/80 rounded-2xl p-5 space-y-1">
            <div className="text-xs font-extrabold uppercase text-[#38BDF8]">
              100% Authentic Audio Gear
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every product is quality-checked and delivered with an official
              brand warranty.
            </p>
          </div>
          <div className="bg-[#1C243B] border border-slate-700/80 rounded-2xl p-5 space-y-1">
            <div className="text-xs font-extrabold uppercase text-[#38BDF8]">
              Fast Customer Response
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Direct WhatsApp and email support for order tracking, product
              guidance, and warranty claims.
            </p>
          </div>
        </section>
      </main>

      <StoreFooter />

      <CartAndCheckout
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={updateQty}
        onClearCart={() => setCart([])}
      />
    </div>
  );
}