import type { Metadata } from "next";
import { Bodoni_Moda, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Shell } from "@/components/shell";
import "./globals.css";

const plexSans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], weight: ["600"], variable: "--font-bodoni", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Dan admin", template: "%s · Dan admin" },
  description: "Dan's own admin: every shop, the platform's services, and Dan's actions.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={`${plexSans.variable} ${plexMono.variable} ${bodoni.variable}`}>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
