export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001").replace(/\/$/, "");
}

export function isExtensionCallback(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.pathname !== "/") return false;
  const host = process.env.EXTENSION_CALLBACK_HOST;
  if (host) return url.host === host;
  return url.hostname.endsWith(".chromiumapp.org");
}

export function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/library";
  return value;
}
