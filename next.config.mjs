/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const downloadHeaders = (contentType, filename) => [
  { key: "Content-Type", value: contentType },
  {
    key: "Content-Disposition",
    value: `attachment; filename="${filename}"`,
  },
  { key: "Cache-Control", value: "private, no-store, max-age=0" },
];

const nextConfig = {
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/downloads/:path*.apk",
        headers: downloadHeaders(
          "application/vnd.android.package-archive",
          "nova-companion-android.apk",
        ),
      },
      {
        source: "/downloads/:path*.mobileconfig",
        headers: downloadHeaders(
          "application/x-apple-aspen-config",
          "nova-iphone.mobileconfig",
        ),
      },
      {
        source: "/downloads/:path*.shortcut",
        headers: downloadHeaders(
          "application/octet-stream",
          "nova-apple-health-sync.shortcut",
        ),
      },
      {
        source: "/downloads/:path*.zip",
        headers: downloadHeaders(
          "application/zip",
          "nova-ios-companion.zip",
        ),
      },
    ];
  },
};

export default nextConfig;
