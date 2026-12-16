import {
  COPY,
  type CreateCaptureRequest,
  type CreateCaptureResponse,
  type MeResponse,
  type Plan,
} from "@emendor/shared";
import { appUrl, getAccessToken } from "./session";

export type SessionState = {
  plan: Plan;
  email: string | null;
  signedIn: boolean;
};

export async function fetchPlan(): Promise<SessionState> {
  const token = await getAccessToken();
  if (!token) return { plan: "free", email: null, signedIn: false };
  const response = await fetch(`${appUrl()}/api/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return { plan: "free", email: null, signedIn: true };
  const me = (await response.json()) as MeResponse;
  return { plan: me.plan === "pro" ? "pro" : "free", email: me.email, signedIn: true };
}

function dataUrlToBlob(dataUrl: string) {
  const [meta, data] = dataUrl.split(",");
  const mime = /data:(.*?);/.exec(meta ?? "")?.[1] || "image/png";
  const binary = atob(data ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: mime });
}

export async function createMagicLink(input: {
  sourceUrl: string;
  domMarkdown: string;
  ocrMarkdown?: string;
  slices: { dataUrl: string; width: number; height: number }[];
}) {
  const token = await getAccessToken();
  if (!token) throw new Error(COPY.signInToHost);
  const body: CreateCaptureRequest = {
    sourceUrl: input.sourceUrl,
    domMarkdown: input.domMarkdown,
    ocrMarkdown: input.ocrMarkdown,
    slices: input.slices.map(({ width, height }) => ({ width, height })),
  };
  const response = await fetch(`${appUrl()}/api/captures`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as
    | (CreateCaptureResponse & { error?: string })
    | null;
  if (!response.ok || !payload?.uploads) {
    throw new Error(payload?.error || "Could not host this capture.");
  }

  for (const upload of payload.uploads) {
    const slice = input.slices[upload.index];
    if (!slice) throw new Error("A slice was missing from the upload.");
    const put = await fetch(upload.url, {
      method: "PUT",
      headers: { "Content-Type": "image/png" },
      body: dataUrlToBlob(slice.dataUrl),
    });
    if (!put.ok) throw new Error("Image upload failed.");
  }

  const finalize = await fetch(`${appUrl()}/api/captures/${payload.id}/finalize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!finalize.ok) {
    const failed = (await finalize.json().catch(() => null)) as { error?: string } | null;
    throw new Error(failed?.error || "Could not finish hosting this capture.");
  }
  return { id: payload.id, url: `${appUrl()}/c/${payload.id}`, expiresAt: payload.expiresAt };
}
