import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree, Noto_Sans_Sinhala } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { site } from "@/config/site";
import { baseUrl } from "@/lib/env";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  display: "swap",
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
});

const sinhala = Noto_Sans_Sinhala({
  variable: "--font-noto-sinhala",
  subsets: ["sinhala"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const base = baseUrl();

export const metadata: Metadata = {
  ...(base && { metadataBase: new URL(base) }),
  applicationName: site.name,
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_LK",
    images: [{ url: site.educator.photo.src, width: site.educator.photo.width, height: site.educator.photo.height, alt: site.educator.photo.alt }],
  },
  title: {
    default: "SMA by Shenal | Smart Maths Academy",
    template: "%s | SMA by Shenal",
  },
  description: "Step-by-step mathematics learning for Sri Lankan school students.",
};

export const viewport: Viewport = {
  themeColor: "#2f3f3a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${figtree.variable} ${bricolage.variable} ${sinhala.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
