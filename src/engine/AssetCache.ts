/**
 * Asset cache — keyed by path, returns loaded texture + sheet
 * metadata. The actual loading is browser-side (Image + HTMLCanvas),
 * but the cache is data-only: an entry is `{ image, width, height }`
 * once resolved, and `undefined` while pending. The renderer fills
 * the cache; the engine never blocks on it.
 *
 * This is the minimum surface the engine needs. Sprite sheets are
 * built lazily from a `SpriteSheetDescriptor`; raw textures are
 * stored as-is and used by `Sprite` directly.
 */

export type LoadedImage = {
  image: HTMLImageElement;
  width: number;
  height: number;
};

export class AssetCache {
  private readonly images = new Map<string, Promise<LoadedImage>>();

  load(path: string): Promise<LoadedImage> {
    const existing = this.images.get(path);
    if (existing) return existing;
    const promise = new Promise<LoadedImage>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve({ image: img, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error(`asset: failed to load ${path}`));
      img.src = path;
    });
    this.images.set(path, promise);
    return promise;
  }

  has(path: string): boolean {
    return this.images.has(path);
  }

  /** Test seam: inject a pre-loaded image into the cache. */
  set(path: string, image: HTMLImageElement): void {
    const w = image.naturalWidth || image.width;
    const h = image.naturalHeight || image.height;
    this.images.set(path, Promise.resolve({ image, width: w, height: h }));
  }
}
