import type { Metadata } from "next";
import Script from "next/script";
import { Chakra_Petch, Geist, Geist_Mono } from "next/font/google";
import { Header } from "@/components/Header";
import { MoneyProvider } from "@/components/Money";
import { PricesProvider, PriceWarning } from "@/components/Prices";
import { Background } from "@/components/Background";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Headings and big numbers: squared like the game's own menus.
const display = Chakra_Petch({
  variable: "--font-display-face",
  weight: ["600", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Imbalance",
  description:
    "Find profitable CS2 trade-ups and underpriced skins on your own PC.",
};

// Runs before paint so the saved theme never flashes. Dark is the default.
const themeScript = `try{if(localStorage.getItem("imbalance-theme")==="light")document.documentElement.classList.remove("dark")}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col font-sans">
        <Script id="theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <MoneyProvider>
          <PricesProvider>
            <Header />
            <Background />
            <main className="mx-auto w-full max-w-[88rem] flex-1 px-4 pt-6 pb-24 md:pb-10">
              <PriceWarning />
              {children}
            </main>
          </PricesProvider>
        </MoneyProvider>
      </body>
    </html>
  );
}
