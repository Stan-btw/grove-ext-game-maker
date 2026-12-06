import * as THREE from 'three';

export interface SpriteSheetData {
  texture: THREE.Texture;
  frameCount: number;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

export async function loadSpriteSheet(urls: string[]): Promise<SpriteSheetData | null> {
  if (urls.length === 0) return null;

  if (urls.length === 1) {
    const tex = new THREE.TextureLoader().load(urls[0]);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    return { texture: tex, frameCount: 1 };
  }

  const images = await Promise.all(urls.map((url) => loadImage(url)));

  const frameW = Math.max(...images.map((img) => img.width));
  const frameH = Math.max(...images.map((img) => img.height));

  const canvas = document.createElement('canvas');
  canvas.width = frameW * images.length;
  canvas.height = frameH;
  const ctx = canvas.getContext('2d')!;

  images.forEach((img, i) => {
    ctx.drawImage(img, i * frameW, 0);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = 1 / images.length;

  return { texture, frameCount: images.length };
}

export function setSpriteFrame(
  material: THREE.MeshBasicMaterial,
  sheet: SpriteSheetData,
  frameIndex: number
) {
  material.map = sheet.texture;
  if (sheet.frameCount <= 1) {
    material.needsUpdate = true;
    return;
  }
  const idx = frameIndex % sheet.frameCount;
  sheet.texture.offset.x = idx / sheet.frameCount;
  material.needsUpdate = true;
}

export function loadSingleTexture(url: string): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

export async function loadSingleSpritesheet(url: string, frameCount: number): Promise<SpriteSheetData | null> {
  const img = await loadImage(url);
  const frameW = Math.floor(img.width / frameCount);
  const frameH = img.height;

  const canvas = document.createElement('canvas');
  canvas.width = frameW * frameCount;
  canvas.height = frameH;
  const ctx = canvas.getContext('2d')!;

  for (let i = 0; i < frameCount; i++) {
    ctx.drawImage(img, i * frameW, 0, frameW, frameH, i * frameW, 0, frameW, frameH);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = 1 / frameCount;

  return { texture, frameCount };
}
