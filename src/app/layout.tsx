import type { Metadata, Viewport } from "next";
import { Noto_Sans_Sinhala, Plus_Jakarta_Sans } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import { site } from "@/config/site";
import { baseUrl } from "@/lib/env";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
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
  themeColor: "#1652cc",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${sinhala.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
