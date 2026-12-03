import manifest from "../../public/downloads/manifest.json";

export interface CompanionPackageInfo {
  filename: string;
  href: string;
  bytes: number;
  sha256: string | null;
  available: boolean;
  buildVariant?: string;
  signed?: boolean;
}

export const COMPANION_VERSION = manifest.version;

export const COMPANION_PACKAGES: {
  androidApk: CompanionPackageInfo;
  iphoneProfile: CompanionPackageInfo;
  iphoneShortcut: CompanionPackageInfo;
  iosCompanionZip: CompanionPackageInfo;
} = manifest.packages;

export function formatPackageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
