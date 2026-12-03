/** Website access policy; a verified Supabase Google user is required before evaluating it. */
export const OWNER_PERSONAL_EMAIL = "cvamsik99@gmail.com" as const;

export const PERSONAL_ALLOWED_EMAILS = [OWNER_PERSONAL_EMAIL] as const;

export type PersonalUser = {
  email?: string;
  email_confirmed_at?: string;
  identities?: Array<{
    provider: string;
    identity_data?: Record<string, unknown>;
  }>;
};

const normalizeEmail = (email: unknown) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

export function isOwnerEmail(email: string | null | undefined): boolean {
  return normalizeEmail(email) === OWNER_PERSONAL_EMAIL;
}

export function isVerifiedGoogleUser(
  user: PersonalUser | null | undefined,
): boolean {
  const email = normalizeEmail(user?.email);
  return Boolean(
    email &&
      user?.email_confirmed_at &&
      user.identities?.some(
        (identity) =>
          identity.provider === "google" &&
          identity.identity_data?.email_verified === true &&
          normalizeEmail(identity.identity_data?.email) === email,
      ),
  );
}

export function isAllowedPersonalUser(
  user: PersonalUser | null | undefined,
): boolean {
  return isVerifiedGoogleUser(user);
}

export function isOwnerPersonalUser(
  user: PersonalUser | null | undefined,
): boolean {
  return isVerifiedGoogleUser(user) && isOwnerEmail(user?.email);
}

function hostname(host: string): string {
  try {
    return new URL(`http://${host}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export const isPersonalHost = (host: string) =>
  hostname(host) === "personal.buildora.work";

export function isPublicPortfolioHost(host: string): boolean {
  const name = hostname(host);
  return (
    name === "buildora.work" ||
    name === "www.buildora.work" ||
    name === "portfolio.buildora.work"
  );
}

export function isLocalHost(host: string): boolean {
  const name = hostname(host);
  return (
    name === "localhost" ||
    name === "127.0.0.1" ||
    name === "[::1]" ||
    name.endsWith(".local")
  );
}

export function isPublicPersonalPath(path: string): boolean {
  return (
    [
      "/login",
      "/auth/callback",
      "/sw.js",
      "/manifest.webmanifest",
      "/favicon.ico",
      "/robots.txt",
    ].includes(path) ||
    path.startsWith("/icons/") ||
    path.startsWith("/_next/static/") ||
    path === "/_next/image"
  );
}

/** Machine endpoints authenticate independently; no user-page or sharing bypass. */
export function isMachineEndpoint(path: string): boolean {
  return [
    "/api/push/dispatch",
    "/api/telegram/dispatch",
    "/api/health-connect/pair",
    "/api/health-connect/status",
    "/api/health-connect/sync",
    "/api/health-connect/widget",
  ].includes(path);
}

export function safePersonalReturn(value: string | null): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(value)
  )
    return "/hub";
  try {
    const decoded = decodeURIComponent(value);
    if (decoded.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(decoded))
      return "/hub";
    const path = new URL(value, "https://personal.buildora.work").pathname;
    if (
      path === "/login" ||
      path.startsWith("/auth/") ||
      path.startsWith("/api/")
    )
      return "/hub";
    return value;
  } catch {
    return "/hub";
  }
}
