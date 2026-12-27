import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./design/theme/theme.css";
import ThemeBootstrap from "./design/theme/ThemeBootstrap";
import { ThemeProvider } from "./design/theme/ThemeProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ARTECNA OS",
  applicationName: "ARTECNA OS",
  other: { "artecna-versione": process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "locale" },
  description: "Cantieri, preventivi, sopralluoghi e Quaderno 3D per la tua impresa edile.",
  appleWebApp: {
    capable: true,
    title: "ARTECNA OS",
    statusBarStyle: "default",
  },
  icons: {
    apple: [
      { url: "/branding/artecna-apple-167.png", sizes: "167x167", type: "image/png" },
      { url: "/branding/artecna-apple-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#102f50",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="it"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head><ThemeBootstrap /></head>
      <body className="min-h-full flex flex-col"><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
