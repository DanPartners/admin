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
  description: "Dan's own admin: what waits for Dan, every shop, and Dan's actions.",
  robots: { index: false, follow: false },
  // On an iPhone's home screen. The rest of the installed app is in src/app/manifest.ts.
  appleWebApp: { capable: true, title: "Dan admin", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // What a phone or an installed window has above the app: like the page on a phone, and like the menu where that stands beside the page.
  themeColor: [
    { media: "(width < 40em)", color: "#F4EFE4" },
    { media: "(width >= 40em)", color: "#1B1916" },
  ],
  width: "device-width",
  initialScale: 1,
  // The page goes under the notch and the home line, and its bars keep clear of them (src/app/frame.css).
  viewportFit: "cover",
  // On Android the page gets shorter with the keyboard. An iPhone has no such setting: see src/lib/keyboard.ts.
  interactiveWidget: "resizes-content",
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
