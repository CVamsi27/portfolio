import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import {
  Bebas_Neue,
  DM_Sans,
  IBM_Plex_Mono,
  Inter,
  JetBrains_Mono,
  Newsreader,
  Space_Grotesk,
} from "next/font/google";
import "./globals.css";
import "./ui-system.css";
import "./nova-workspace.css";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/common/ThemeProvider";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PWARegister from "@/components/PWARegister";
import PersonalAccessGate from "@/components/auth/PersonalAccessGate";
import { isPersonalHost } from "@/lib/personal-access";
import { PERSONAL_ORIGIN, PORTFOLIO_ORIGIN } from "@/lib/site";
import { Toaster } from "@/components/ui/toaster";
import ReminderNudges from "@/components/ReminderNudges";
import ScrollToTop from "@/components/ScrollToTop";
import DistractionInterceptor from "@/components/study/DistractionInterceptor";
import {
  getBrandForHost,
  isTrackerHost,
  PORTFOLIO_BRAND,
  TRACKER_BRAND,
} from "@/lib/brand";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});
const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-ibm-plex-mono",
});

const novaDisplay = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-nova-display",
});

const editorialSerif = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-editorial-serif",
});

const editorialSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-editorial-sans",
});

const editorialMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-editorial-mono",
});

async function requestBrand() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "";
  const trackerSurface =
    requestHeaders.get("x-product-surface") === "tracker" || isTrackerHost(host);
  return trackerSurface ? TRACKER_BRAND : getBrandForHost(host);
}

export async function generateMetadata(): Promise<Metadata> {
  const brand = await requestBrand();
  const isTracker = brand === TRACKER_BRAND;

  return {
    metadataBase: new URL(isTracker ? PERSONAL_ORIGIN : PORTFOLIO_ORIGIN),
    title: isTracker
      ? `${TRACKER_BRAND.name} | Personal Operating System`
      : PORTFOLIO_BRAND.title,
    description: brand.description,
    manifest: "/manifest.webmanifest",
    ...(isTracker
      ? {
          robots: {
            index: false,
            follow: false,
            nocache: true,
            googleBot: { index: false, follow: false },
          },
        }
      : {}),
    appleWebApp: {
      capable: true,
      title: isTracker ? TRACKER_BRAND.name : PORTFOLIO_BRAND.siteName,
      statusBarStyle: "black-translucent",
    },
    icons: {
      icon: brand.iconPath,
      apple: isTracker ? "/icons/icon-192.png" : PORTFOLIO_BRAND.iconPath,
    },
    openGraph: {
      type: "website" as const,
      url: isTracker ? PERSONAL_ORIGIN : PORTFOLIO_ORIGIN,
      title: isTracker ? `${TRACKER_BRAND.name} | Personal Operating System` : PORTFOLIO_BRAND.title,
      description: brand.description,
      images: [
        {
          url: isTracker ? "/icons/icon-512.png" : PORTFOLIO_BRAND.ogImagePath,
          width: 1200,
          height: 630,
          alt: isTracker ? `${TRACKER_BRAND.name} Personal Operating System` : "Vamsi Krishna portfolio",
        },
      ],
    },
    twitter: {
      card: "summary_large_image" as const,
      ...(isTracker ? {} : { creator: "@Vamsikrishna99C" }),
      title: isTracker ? `${TRACKER_BRAND.name} | Personal Operating System` : PORTFOLIO_BRAND.title,
      description: brand.description,
      images: [isTracker ? "/icons/icon-512.png" : PORTFOLIO_BRAND.ogImagePath],
    },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await requestBrand();
  return {
    themeColor: brand === TRACKER_BRAND ? TRACKER_BRAND.themeColor : "#08080a",
    viewportFit: "cover",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const brand = await requestBrand();
  const trackerSurface = brand === TRACKER_BRAND;
  const personalHost = isPersonalHost((await headers()).get("host") ?? "");

  const jsonLd = !trackerSurface
    ? {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Person",
            "@id": `${PORTFOLIO_ORIGIN}/#person`,
            name: "Vamsi Krishna Chandaluri",
            alternateName: "Vamsi Krishna",
            url: PORTFOLIO_ORIGIN,
            jobTitle: "Senior Full Stack Engineer",
            description: brand.description,
            knowsAbout: [
              "TypeScript",
              "React",
              "Next.js",
              "Node.js",
              "NestJS",
              "PostgreSQL",
              "Prisma",
              "Distributed Systems",
              "Full Stack Architecture",
              "Microservices",
            ],
            sameAs: [
              "https://github.com/CVamsi27",
              "https://github.com/CVamsi27/software-developer-bible",
              "https://study.buildora.work",
              "https://www.linkedin.com/in/vamsikrishnachandaluri/",
              "https://x.com/Vamsikrishna99C",
              "https://stackoverflow.com/users/14019992/vamsi-krishna",
              "https://leetcode.com/u/cvamsik99/",
            ],
          },
          {
            "@type": "ProfilePage",
            "@id": `${PORTFOLIO_ORIGIN}/#profilepage`,
            url: PORTFOLIO_ORIGIN,
            name: PORTFOLIO_BRAND.title,
            mainEntity: { "@id": `${PORTFOLIO_ORIGIN}/#person` },
          },
          {
            "@type": "WebSite",
            "@id": `${PORTFOLIO_ORIGIN}/#website`,
            url: PORTFOLIO_ORIGIN,
            name: PORTFOLIO_BRAND.siteName,
            publisher: { "@id": `${PORTFOLIO_ORIGIN}/#person` },
          },
        ],
      }
    : null;

  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link rel="icon" href={brand.iconPath} type="image/svg+xml" />
        {jsonLd ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />
        ) : null}
      </head>
      <body
        className={cn(
          inter.variable,
          spaceGrotesk.variable,
          ibmPlexMono.variable,
          novaDisplay.variable,
          editorialSerif.variable,
          editorialSans.variable,
          editorialMono.variable,
          "font-sans antialiased",
          trackerSurface ? "tracker-surface" : "portfolio-surface",
        )}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[9999] focus:rounded-lg focus:border focus:border-[var(--portfolio-accent)] focus:bg-[var(--portfolio-paper)] focus:px-4 focus:py-2 focus:font-utility focus:text-xs focus:font-semibold focus:text-[var(--portfolio-accent)] focus:shadow-lg focus:outline-none"
          >
            Skip to main content
          </a>
          <main id="main-content" className="relative flex flex-col min-h-screen">
            {personalHost || trackerSurface ? (
              <>
                <PersonalAccessGate initialIsPersonal={personalHost}>
                  <Navbar initialIsTracker={trackerSurface} />
                  {trackerSurface ? (
                    <PersonalAccessGate
                      allowLogin={false}
                      initialIsPersonal={personalHost}
                    >
                      <Suspense fallback={null}>
                        <DistractionInterceptor />
                      </Suspense>
                    </PersonalAccessGate>
                  ) : null}
                  <div className="flex-1">{children}</div>
                  <Toaster />
                  <PersonalAccessGate
                    allowLogin={false}
                    initialIsPersonal={personalHost}
                  >
                    {trackerSurface ? <ReminderNudges /> : null}
                  </PersonalAccessGate>
                  <ScrollToTop isPortfolio={false} />
                  <Footer initialIsTracker={trackerSurface} />
                </PersonalAccessGate>
                {trackerSurface ? <PWARegister /> : null}
              </>
            ) : (
              <>
                <Navbar initialIsTracker={false} />
                <div className="flex-1">{children}</div>
                <Toaster />
                <ScrollToTop isPortfolio={true} />
                <Footer initialIsTracker={false} />
              </>
            )}
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
