import { createClient } from "@supabase/supabase-js";
import type { PersonalUser } from "../personal-access.ts";

/** Verify a Bearer access token from a browser/native request using Supabase Auth. */
export async function authenticatedRequest(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!url || !key || !token) return null;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  return error ? null : (data.user as (typeof data.user & PersonalUser) | null);
}
