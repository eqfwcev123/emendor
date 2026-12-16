import { CAPTURE_BUCKET } from "@emendor/shared";
import { createAdminClient } from "./supabase/admin";

export async function createUploadUrl(key: string) {
  const admin = createAdminClient();
  if (!admin) throw new Error("Add the Supabase secret key before a capture can be hosted.");
  const { data, error } = await admin.storage.from(CAPTURE_BUCKET).createSignedUploadUrl(key);
  if (error || !data) throw new Error(error?.message || "Could not prepare the upload.");
  return data.signedUrl;
}

export async function removeObjects(keys: string[]) {
  if (keys.length === 0) return;
  const admin = createAdminClient();
  if (!admin) throw new Error("Add the Supabase secret key.");
  const { error } = await admin.storage.from(CAPTURE_BUCKET).remove(keys);
  if (error) throw new Error(error.message);
}

export function publicObjectUrl(key: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  if (!base) return null;
  const path = key.split("/").map(encodeURIComponent).join("/");
  return `${base}/storage/v1/object/public/${CAPTURE_BUCKET}/${path}`;
}
