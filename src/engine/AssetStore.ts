export type LoadedImage = {
  image: HTMLImageElement;
  width: number;
  height: number;
};

/**
 * Polymorphic asset store — dispatches loading by file extension.
 *
 * - Images (`.png`, `.jpg`, `.bmp`, etc.) via `Image` — same as AssetCache.
 * - JSON (`.json`) via `fetch`.
 *
 * The store is keyed by path and returns a promise per asset. The same
 * promise is returned for concurrent calls so assets load exactly once.
 */
export class AssetStore {
  private readonly images = new Map<string, Promise<LoadedImage>>();
  private readonly jsonData = new Map<string, Promise<unknown>>();

  /** Load an image. Backward-compatible with `AssetCache.load`. */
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

  /** Load a JSON file. */
  loadJSON<T = unknown>(path: string): Promise<T> {
    const existing = this.jsonData.get(path);
    if (existing) return existing as Promise<T>;
    const promise = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`asset: failed to load JSON ${path}: ${r.status}`);
      return r.json() as Promise<T>;
    });
    this.jsonData.set(path, promise);
    return promise;
  }

  /** Check whether a path has been cached (any type). */
  has(path: string): boolean {
    return this.images.has(path) || this.jsonData.has(path);
  }

  /** Inject a pre-loaded image into the cache. */
  set(path: string, image: HTMLImageElement): void {
    const w = image.naturalWidth || image.width;
    const h = image.naturalHeight || image.height;
    this.images.set(path, Promise.resolve({ image, width: w, height: h }));
  }

  /** Remove a cached entry. */
  unload(path: string): void {
    this.images.delete(path);
    this.jsonData.delete(path);
  }

  /** Clear all caches. */
  clear(): void {
    this.images.clear();
    this.jsonData.clear();
  }
}
