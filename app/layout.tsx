import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Sometimes Hotel | Guest Concierge",
  description: "A boutique stay in the heart of Beyoğlu, Istanbul. Explore rooms, discover the neighbourhood and contact our team.",
  applicationName: "Sometimes Hotel",
  metadataBase: new URL("https://guest-concierge-abdulraman123-ais-projects.vercel.app"),
  openGraph: { title: "Sometimes Hotel | Guest Concierge", description: "A boutique stay in Istanbul.", type: "website", locale: "en_US", siteName: "Sometimes Hotel" },
  twitter: { card: "summary_large_image", title: "Sometimes Hotel | Guest Concierge", description: "A boutique stay in Istanbul." }
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
