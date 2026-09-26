import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { Providers } from "@/components/providers";
import { requestOrigin } from "@/lib/origin";
import { SITE } from "@/lib/site";
import { loadSnapshot } from "@/lib/sync/store";
import { themeCss } from "@/lib/themes";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0b0b0c" }, { media: "(prefers-color-scheme: light)", color: "#f6f4ee" }],
};

// Dynamic on purpose: the content changes without a rebuild, and preview images need the address the site is reached on.
export async function generateMetadata(): Promise<Metadata> {
  const site = loadSnapshot()?.snapshot.site;
  const title = site?.title ?? SITE.name;
  const description = site?.description ?? SITE.description;
  return {
    metadataBase: new URL(await requestOrigin()),
    title: { default: title, template: `%s | ${title}` },
    description,
    applicationName: title,
    alternates: { types: { "application/atom+xml": "/feed.xml" } },
    ...(site?.logo ? { icons: { icon: site.logo } } : {}),
    openGraph: { siteName: title, title, description, type: "website", images: [{ url: "/og", width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head><style dangerouslySetInnerHTML={{ __html: themeCss() }} /></head>
      <body className="min-h-full"><Providers>{children}</Providers></body>
    </html>
  );
}
