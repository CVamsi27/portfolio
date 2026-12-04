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
export const COMPANION_RELEASE_TAG = "companion-v0.3.0";
export const COMPANION_VERSION = "0.3.0";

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
    bytes: 5131527,
    sha256: "128db2fd6abc332807b5fca8197c1cad341e79fda15101772e0492bf5fa7aa97",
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
    bytes: 22467,
    sha256: "7bdaa05436409fa9cf282e8080c26e465776440f698fc04b29b6f049c6f5f8ef",
    available: true,
    signed: true,
  },
  iosCompanionZip: {
    filename: "nova-ios-companion.zip",
    href: `${RELEASE_ASSET_BASE}/nova-ios-companion.zip`,
    bytes: 14539,
    sha256: "65e4d7a7aa2614a04dd796df7882eaf0bc7224e6aa55ed5325115d6e8f77225c",
    available: true,
  },
};

export function formatPackageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
