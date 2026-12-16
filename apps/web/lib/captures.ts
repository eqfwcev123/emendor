import { publicObjectUrl } from "./storage";

export type AssetRow = {
  storage_key: string;
  width: number;
  height: number;
  sort_order: number;
};

export type CaptureRow = {
  id: string;
  source_url: string | null;
  dom_markdown: string | null;
  ocr_markdown: string | null;
  created_at: string;
  ready: boolean;
  capture_assets: AssetRow[] | null;
};

export function hostOf(value: string | null) {
  if (!value) return "Untitled capture";
  try {
    return new URL(value).host;
  } catch {
    return value;
  }
}

export function assetsOf(row: { capture_assets: AssetRow[] | null }) {
  return [...(row.capture_assets ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((asset) => ({
      ...asset,
      url: publicObjectUrl(asset.storage_key),
    }));
}
