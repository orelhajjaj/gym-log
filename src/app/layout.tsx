import type { Metadata, Viewport } from "next";
import "./globals.css";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "אימון",
  description: "תוכנית חיטוב — 12 שבועות",
  applicationName: "אימון",
  manifest: `${base}/manifest.json`,
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "אימון",
  },
  icons: {
    icon: [{ url: `${base}/icon-192.png`, sizes: "192x192", type: "image/png" }],
    apple: [{ url: `${base}/apple-touch-icon.png`, sizes: "180x180", type: "image/png" }],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#121410",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body>
        {children}
        <noscript>האפליקציה צריכה JavaScript.</noscript>
      </body>
    </html>
  );
}
