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
export const COMPANION_RELEASE_TAG = "companion-v0.3.2";
export const COMPANION_VERSION = "0.3.2";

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
    bytes: 5180679,
    sha256: "eb0886fe7d2908a896bc4b0c1f8cf572594c457ab8e52cdaa02cdebd347ad298",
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
    sha256: "8d1a6ef7536b941f4bcaa88ef67c57f6b3c6844c8edd74892f45326eca262833",
    available: true,
    signed: true,
  },
  iosCompanionZip: {
    filename: "nova-ios-companion.zip",
    href: `${RELEASE_ASSET_BASE}/nova-ios-companion.zip`,
    bytes: 14539,
    sha256: "9f2581bd081e884a79c3fc73e1626a09e21c411114338e408d5ed71d91a36ae1",
    available: true,
  },
};

export function formatPackageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
