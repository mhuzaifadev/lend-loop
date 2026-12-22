import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const TAGLINE = "Borrow what you need. Lend what you don't.";

// Link previews need absolute URLs. The image itself is opengraph-image.png in this folder.
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://lendloop.mhuzaifa.com";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "LendLoop",
    template: "%s · LendLoop",
  },
  description: TAGLINE,
  openGraph: {
    type: "website",
    siteName: "LendLoop",
    title: "LendLoop",
    description: TAGLINE,
  },
  twitter: {
    card: "summary_large_image",
    title: "LendLoop",
    description: TAGLINE,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F2F2F4",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col bg-canvas text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
