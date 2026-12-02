import type { Metadata, Viewport } from "next";
import { Albert_Sans, Caprasimo } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";
import { Boot } from "@/components/Boot";

const caprasimo = Caprasimo({ weight: "400", subsets: ["latin"], variable: "--font-caprasimo", display: "swap" });
const albert = Albert_Sans({ subsets: ["latin"], variable: "--font-albert", display: "swap" });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Sidequest: I'm bored. Fix it.", template: "%s · Sidequest" },
  description: "Press one button, get three great things to do with your kids right now. Real places, real weather, no planning.",
  applicationName: "Sidequest",
  appleWebApp: { capable: true, title: "Sidequest", statusBarStyle: "default" },
  openGraph: { type: "website", siteName: "Sidequest", title: "Sidequest: I'm bored. Fix it.", description: "Three great family adventures in five seconds." },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f7efe3",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${caprasimo.variable} ${albert.variable}`}>
      <body className="min-h-dvh">
        <ToastProvider>
          <Boot />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
