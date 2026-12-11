import type { Metadata } from "next";
import { Cinzel, Inter } from "next/font/google";
import { Suspense } from "react";

import { AchievementWatcher } from "@/components/achievements/achievement-watcher";
import { AnnouncementBanner } from "@/components/layout/announcement-banner";
import { EasterEggs } from "@/components/layout/easter-eggs";
import { EmberBackground } from "@/components/layout/ember-background";
import { PageTransition } from "@/components/layout/page-transition";
import { RemembranceGate } from "@/components/layout/remembrance-gate";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { VIGIL_THEME_SCRIPT } from "@/lib/dates-that-matter";
import { siteUrl } from "@/lib/site-url";

import "./globals.css";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "600", "700", "900"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "A7X Stat Tracker",
    template: "%s · A7X Stat Tracker",
  },
  description: "Songs, quizzes and listening stats for Avenged Sevenfold fans.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${cinzel.variable} ${inter.variable} h-full antialiased`}
      // The vigil script (#47) may set data-theme before React hydrates.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: VIGIL_THEME_SCRIPT }} />
      </head>
      <body className="isolate flex min-h-full flex-col">
        <EmberBackground />
        <a
          href="#main"
          className="bg-gold-400 font-display text-ink-950 sr-only z-[60] rounded-sm px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <SiteHeader />
        <Suspense fallback={null}>
          <AnnouncementBanner />
        </Suspense>
        <PageTransition>
          <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
            {children}
          </main>
        </PageTransition>
        <SiteFooter />
        <EasterEggs />
        <Suspense fallback={null}>
          <AchievementWatcher />
        </Suspense>
        <Suspense fallback={null}>
          <RemembranceGate />
        </Suspense>
      </body>
    </html>
  );
}
