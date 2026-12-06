/**
 * Asset URL → data URL fetcher. The templates reference assets
 * by their dev-server URLs (Vite-resolved paths). When the
 * editor creates a project from a template, it fetches each
 * URL, converts it to a data URL, and assigns an asset id.
 *
 * The asset id is `asset:<uuid>`. The scene's `texture` field
 * references this id with the `asset:` prefix.
 */

import type { Asset } from './projectStore';

/** A template asset is an URL-based placeholder; resolveAsset
 *  fetches its content and returns a full Asset with a dataUrl. */
export interface TemplateAsset {
  name: string;
  kind: Asset['kind'];
  url: string;
}

const cryptoRandomId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

/** Fetch a single URL and convert to a data URL. */
export async function fetchAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Resolve a list of template assets, returning Asset[] with data URLs. */
export async function resolveAssets(assets: TemplateAsset[]): Promise<Asset[]> {
  const out: Asset[] = [];
  for (const t of assets) {
    try {
      const dataUrl = await fetchAsDataUrl(t.url);
      const asset: Asset = { id: `asset:${cryptoRandomId()}`, name: t.name, kind: t.kind, dataUrl };
      if (t.kind === 'image') {
        try {
          const dims = await probeImageDimensions(dataUrl);
          asset.width = dims.width;
          asset.height = dims.height;
        } catch { /* ignore */ }
      }
      out.push(asset);
    } catch (err) {
      // Skip the asset; the user can import it manually later.
      console.warn(`[templates] could not fetch ${t.url}:`, err);
    }
  }
  return out;
}

/** Decode a data-URL image and return its dimensions. */
function probeImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}
