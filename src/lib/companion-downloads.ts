/**
 * NOVA companion package distribution.
 *
 * Packages are published exclusively as GitHub Release assets by
 * [scripts/package-companions.mjs](../../scripts/package-companions.mjs) and
 * [.github/workflows/companion-packages.yml](../../.github/workflows/companion-packages.yml)
 * on every `companion-v*` tag. The repository carries no binaries, so the
 * links below are the single source of truth for installs.
 *
 * When shipping a new build: bump `COMPANION_RELEASE_TAG` (and
 * `COMPANION_VERSION`) together, then push the matching tag.
 */
export const GITHUB_REPO = "CVamsi27/portfolio";
export const COMPANION_RELEASE_TAG = "companion-v0.2.0";
export const COMPANION_VERSION = "0.2.0";

export const COMPANION_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const RELEASE_ASSET_BASE = `https://github.com/${GITHUB_REPO}/releases/download/${COMPANION_RELEASE_TAG}`;

export interface CompanionPackageInfo {
  filename: string;
  href: string;
  bytes: number;
  sha256: string | null;
  available: boolean;
  buildVariant?: string;
  signed?: boolean;
}

export const COMPANION_PACKAGES: {
  androidApk: CompanionPackageInfo;
  iphoneProfile: CompanionPackageInfo;
  iphoneShortcut: CompanionPackageInfo;
  iosCompanionZip: CompanionPackageInfo;
} = {
  androidApk: {
    filename: "nova-companion-android.apk",
    href: `${RELEASE_ASSET_BASE}/nova-companion-android.apk`,
    bytes: 3234090,
    sha256: "d540acd3fa8257db5cb2c94758be1a3f8a8e918eb08c55258af0fd38b01d5553",
    available: true,
    buildVariant: "release",
  },
  iphoneProfile: {
    filename: "nova-iphone.mobileconfig",
    href: `${RELEASE_ASSET_BASE}/nova-iphone.mobileconfig`,
    bytes: 11346,
    sha256: "60a52ac3ea215e163370498f4477bedf7aa2a4da321272a53cfccdabb9d4014d",
    available: true,
  },
  iphoneShortcut: {
    filename: "nova-apple-health-sync.shortcut",
    href: `${RELEASE_ASSET_BASE}/nova-apple-health-sync.shortcut`,
    bytes: 22466,
    sha256: "0728d4c8624a30cc9cd81e762b278f913f9e0df53a7e8e1959849eba062846bd",
    available: true,
    signed: true,
  },
  iosCompanionZip: {
    filename: "nova-ios-companion.zip",
    href: `${RELEASE_ASSET_BASE}/nova-ios-companion.zip`,
    bytes: 14084,
    sha256: "1b3d4f2f49a4e759c3ca53d2e39a4aa42fc3b8a36939b18fd9d7411b7cb43c1e",
    available: true,
  },
};

export function formatPackageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
