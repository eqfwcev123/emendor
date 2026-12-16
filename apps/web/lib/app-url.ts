import { EXTENSION_ID, isExtensionCallback as isSharedExtensionCallback } from "@emendor/shared";

export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001").replace(/\/$/, "");
}

// Runs in the browser, so the override must be a NEXT_PUBLIC_ variable to be seen.
export function isExtensionCallback(value: string) {
  return isSharedExtensionCallback(value, process.env.NEXT_PUBLIC_EXTENSION_ID || EXTENSION_ID);
}

export function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/library";
  return value;
}
