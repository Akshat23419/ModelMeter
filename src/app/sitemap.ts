import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://modelmeter-eta.vercel.app";
  return [{ url: base, changeFrequency: "weekly", priority: 1 }];
}
