import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GuestLoop — A better digital front desk for hotels",
  description: "Publish hotel-approved information, manage guest requests, test an AI concierge and create room QR codes in one calm workspace.",
  applicationName: "GuestLoop",
  robots: { index: true, follow: true },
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
  return <html lang="en"><body>{children}</body></html>;
}
