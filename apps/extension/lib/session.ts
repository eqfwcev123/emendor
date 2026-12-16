import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { browser } from "wxt/browser";

const SESSION_KEY = "emendor.session";

export type StoredSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

export function appUrl() {
  return (import.meta.env.WXT_APP_URL || "http://localhost:3001").replace(/\/$/, "");
}

let client: SupabaseClient | null = null;

function supabase() {
  const url = import.meta.env.WXT_SUPABASE_URL;
  const key = import.meta.env.WXT_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (!client) {
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export async function readSession(): Promise<StoredSession | null> {
  const bag = await browser.storage.local.get(SESSION_KEY);
  const value = bag[SESSION_KEY] as StoredSession | undefined;
  if (!value?.accessToken || !value.refreshToken) return null;
  return value;
}

async function writeSession(session: StoredSession | null) {
  if (!session) {
    await browser.storage.local.remove(SESSION_KEY);
    return;
  }
  await browser.storage.local.set({ [SESSION_KEY]: session });
}

export async function getAccessToken() {
  const session = await readSession();
  if (!session) return null;
  if (session.expiresAt * 1000 > Date.now() + 60_000) return session.accessToken;
  const auth = supabase();
  if (!auth) return session.accessToken;
  const { data, error } = await auth.auth.refreshSession({ refresh_token: session.refreshToken });
  if (error || !data.session) {
    await writeSession(null);
    return null;
  }
  await writeSession({
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: data.session.expires_at ?? 0,
  });
  return data.session.access_token;
}

export async function signIn() {
  // The identity permission is left out while sign-in is turned off.
  if (!browser.identity) throw new Error("Sign-in is turned off in this version of Emendor.");
  const redirect = browser.identity.getRedirectURL();
  const url = `${appUrl()}/login?source=extension&callback=${encodeURIComponent(redirect)}`;
  const response = await browser.identity.launchWebAuthFlow({ url, interactive: true });
  if (!response) throw new Error("Sign-in closed before it finished.");
  const params = new URLSearchParams(new URL(response).hash.slice(1));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const expiresAt = Number(params.get("expires_at") || 0);
  if (!accessToken || !refreshToken) throw new Error("Sign-in did not return a session.");
  await writeSession({ accessToken, refreshToken, expiresAt });
}

export async function signOut() {
  await writeSession(null);
}
