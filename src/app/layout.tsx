import type { Metadata } from "next";
import type { ReactNode } from "react";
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

const title = "ModelMeter by Meterline — what is your LLM bill really costing you?";
const description =
  "ModelMeter by Meterline: free tool that shows what your LLM workload costs today and what downgrading, caching, batch pricing and routing would save.";

export const metadata: Metadata = {
  // Absolute OG/Twitter URLs need a base; set NEXT_PUBLIC_SITE_URL on deploy.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
  title,
  description,
  openGraph: { title, description, type: "website", siteName: "ModelMeter by Meterline" },
  twitter: { card: "summary_large_image", title, description },
  icons: { icon: "/favicon.ico" },
  alternates: { canonical: "/" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
