import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata:Metadata={title:"GuestLoop — Hotel Operations",description:"A digital guest desk for independent hotels. Manage guest requests, publish hotel information and create QR codes.",applicationName:"GuestLoop",robots:{index:true,follow:true},openGraph:{title:"GuestLoop — Hotel Operations",description:"A calmer way to run guest requests and hotel information.",type:"website"}};
export const viewport:Viewport={width:"device-width",initialScale:1,colorScheme:"dark",themeColor:"#09090e"};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="en"><body>{children}</body></html>}