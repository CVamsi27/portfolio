import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { isTrackerHost } from "@/lib/brand";
import { isPersonalHost } from "@/lib/personal-access";
import { PORTFOLIO_ORIGIN } from "@/lib/site";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "";
  const isPersonal =
    requestHeaders.get("x-product-surface") === "tracker" ||
    isPersonalHost(host) ||
    isTrackerHost(host);

  if (isPersonal) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/auth/",
          "/login",
          "/hub",
          "/trackers",
          "/plan",
          "/health",
          "/roadmap",
          "/settings",
          "/motivation",
          "/goal",
          "/todo",
          "/review",
          "/dashboard",
          "/archive",
          "/share",
          "/shared-with-me",
          "/log",
          "/more",
          "/routine",
          "/food",
          "/workout-tracking",
          "/intermittent-fasting",
          "/weight-loss",
          "/downloads/",
          "/images/motivation/",
        ],
      },
    ],
    sitemap: `${PORTFOLIO_ORIGIN}/sitemap.xml`,
    host: PORTFOLIO_ORIGIN,
  };
}
