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

export const metadata: Metadata = {
  title: "GLOW MORE AUDIO & ACCESSORIES — Smart Accessories. Better Life.",
  description:
    "Shop premium earbuds, power banks, smart watches, and mobile accessories across Pakistan with Cash on Delivery.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#151b2b] text-slate-100 selection:bg-[#2563EB] selection:text-white">
        {children}
      </body>
    </html>
  );
}