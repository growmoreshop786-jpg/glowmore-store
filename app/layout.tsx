import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const WEBTAB_LOGO_URL = "/webtab_logo.png?v=3";

export const metadata: Metadata = {
  title: "GLOW MORE AUDIO & ACCESSORIES — Smart Accessories. Better Life.",
  description:
    "Shop premium earbuds, power banks, smart watches, and mobile accessories across Pakistan with Cash on Delivery.",
  icons: {
    icon: [
      { url: WEBTAB_LOGO_URL, sizes: "32x32", type: "image/png" },
      { url: WEBTAB_LOGO_URL, sizes: "48x48", type: "image/png" },
      { url: WEBTAB_LOGO_URL, sizes: "192x192", type: "image/png" },
    ],
    shortcut: [{ url: WEBTAB_LOGO_URL, sizes: "32x32", type: "image/png" }],
    apple: [{ url: WEBTAB_LOGO_URL, sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="icon" href={WEBTAB_LOGO_URL} type="image/png" sizes="32x32" />
        <link rel="icon" href={WEBTAB_LOGO_URL} type="image/png" sizes="48x48" />
        <link rel="apple-touch-icon" href={WEBTAB_LOGO_URL} sizes="180x180" />
      </head>
      <body className="min-h-full flex flex-col bg-[#151b2b] text-slate-100 selection:bg-[#2563EB] selection:text-white">
        {children}
      </body>
    </html>
  );
}