import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";
import { CookbookProvider } from "@/components/CookbookProvider";

const fraunces = Fraunces({
  variable: "--font-display-serif",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Unser Kochbuch – Familien-Rezepte & Thermomix",
    template: "%s | Unser Kochbuch",
  },
  description:
    "Privates Familien-Kochbuch mit intelligenter Personen-Skalierung, Thermomix-Kochmodus und FamilyOS-Einkaufsliste.",
  applicationName: "Unser Kochbuch",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Unser Kochbuch",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#C4562B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="de"
      className={`${fraunces.variable} ${plusJakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <CookbookProvider>{children}</CookbookProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
