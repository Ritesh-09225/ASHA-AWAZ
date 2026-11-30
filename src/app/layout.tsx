import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { RegisterSW } from "@/components/register-sw";

export const metadata: Metadata = {
  title: "आशा आवाज़ · ASHA Awaaz",
  description:
    "Voice-first visit recorder for ASHA/Anganwadi workers. Speak in Hindi, English or Hinglish — the app fills the form, reads it back, accepts spoken corrections and saves offline.",
  applicationName: "ASHA Awaaz",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "आशा आवाज़",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0f766e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hi" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster />
        <RegisterSW />
      </body>
    </html>
  );
}
