import type { Metadata, Viewport } from "next";
import { Figtree, Newsreader } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui";
import { ServiceWorker } from "@/components/ServiceWorker";

const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", display: "swap", style: ["normal", "italic"], axes: ["opsz"] });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "TwoFold · Less mental load. More life together.", template: "%s · TwoFold" },
  description: "The shared brain for two people managing one life. Say what's going on; TwoFold sorts it into tasks, lists, reminders and plans you both see.",
  applicationName: "TwoFold",
  appleWebApp: { capable: true, title: "TwoFold", statusBarStyle: "default" },
  openGraph: { type: "website", siteName: "TwoFold", title: "TwoFold · Less mental load. More life together.", description: "The shared brain for two people managing one life." },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f7f3ec",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${newsreader.variable} ${figtree.variable}`}>
      <body className="min-h-dvh">
        <ToastProvider>
          <ServiceWorker />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
