import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, DM_Sans } from "next/font/google";
import { Shell } from "@/components/shell";
import "./globals.css";

// The dashboard's two typefaces (DAN-227): DM Sans for everything, Bodoni for the word "Dan". A shop's Chinese name is in the device's own.
const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-dm-sans", display: "swap" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], weight: ["600"], variable: "--font-bodoni", display: "swap" });

export const metadata: Metadata = {
  // Every page has a name of its own (DAN-226): "Shops · Dan admin".
  title: { default: "Dan admin", template: "%s · Dan admin" },
  description: "Dan's own admin: what is waiting for Dan, every shop, and Dan's actions.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#F4EFE4",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${dmSans.variable} ${bodoni.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
