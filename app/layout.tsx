import type { Metadata, Viewport } from "next";
import "./globals.css";
import ServiceWorkerRegister from "./ServiceWorkerRegister";

export const metadata: Metadata = {
  title: "GuestLoop — A better digital front desk for hotels",
  description: "Publish hotel-approved information, manage guest requests, test an AI concierge and create room QR codes in one calm workspace.",
  applicationName: "GuestLoop",
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/guestloop-icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "GuestLoop" },
  openGraph: {
    title: "GuestLoop — A better digital front desk for hotels",
    description: "A clear, guest-friendly digital front desk for independent hotels.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
  themeColor: "#f5f1e8",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><ServiceWorkerRegister />{children}</body></html>;
}
