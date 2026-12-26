import { ButtonKey } from '../types/builder';

export interface ProcessedImageResult {
  dataUrl: string;
  rgb565DataUrl: string;
  width: number;
  height: number;
  rgb565SampleHex: string[];
  totalPixels: number;
}

/**
 * Resizes and center-crops an uploaded image file to targetWidth x targetHeight
 * using HTML5 Canvas API, and produces an optional 16-bit RGB565 quantized preview.
 */
export async function processImageFile(
  file: File,
  targetWidth: number,
  targetHeight: number
): Promise<ProcessedImageResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    return processImageElement(img, targetWidth, targetHeight);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export function processImageElement(
  img: HTMLImageElement,
  targetWidth: number,
  targetHeight: number
): ProcessedImageResult {
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Center-crop aspect fill
  const srcRatio = img.width / img.height;
  const dstRatio = targetWidth / targetHeight;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (srcRatio > dstRatio) {
    sw = img.height * dstRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dstRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
  const dataUrl = canvas.toDataURL('image/png');

  // Quantize to RGB565 (16-bit TFT color space) for realistic ESP32 display preview
  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = imageData.data;
  const rgb565SampleHex: string[] = [];

  for (let i = 0; i < data.length; i += 4) {
    const r5 = data[i] >> 3;
    const g6 = data[i + 1] >> 2;
    const b5 = data[i + 2] >> 3;
    const rgb565 = (r5 << 11) | (g6 << 5) | b5;

    if (rgb565SampleHex.length < 24) {
      rgb565SampleHex.push(`0x${rgb565.toString(16).padStart(4, '0').toUpperCase()}`);
    }

    // Write back quantized 8-bit preview
    data[i] = (r5 << 3) | (r5 >> 2);
    data[i + 1] = (g6 << 2) | (g6 >> 4);
    data[i + 2] = (b5 << 3) | (b5 >> 2);
  }

  ctx.putImageData(imageData, 0, 0);
  const rgb565DataUrl = canvas.toDataURL('image/png');

  return {
    dataUrl,
    rgb565DataUrl,
    width: targetWidth,
    height: targetHeight,
    rgb565SampleHex,
    totalPixels: targetWidth * targetHeight,
  };
}

/**
 * Generates crisp built-in retro wallpapers on Canvas so beginners can test UI immediately.
 */
export function generateSampleWallpaper(preset: 'cybergrid' | 'sunset' | 'pixel_forest'): string {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  if (preset === 'cybergrid') {
    ctx.fillStyle = '#141722';
    ctx.fillRect(0, 0, 320, 132);
    ctx.fillStyle = '#1b1f2e';
    ctx.fillRect(0, 132, 320, 108);

    // Flat retro matte sun
    ctx.fillStyle = '#d97757';
    ctx.beginPath();
    ctx.arc(160, 88, 38, 0, Math.PI * 2);
    ctx.fill();

    // Horizon grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    for (let y = 135; y <= 240; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(320, y);
      ctx.stroke();
    }
    for (let x = -160; x <= 480; x += 36) {
      ctx.beginPath();
      ctx.moveTo(160, 132);
      ctx.lineTo(x, 240);
      ctx.stroke();
    }
  } else if (preset === 'sunset') {
    ctx.fillStyle = '#241b26';
    ctx.fillRect(0, 0, 320, 90);
    ctx.fillStyle = '#4a252a';
    ctx.fillRect(0, 90, 320, 65);
    ctx.fillStyle = '#9c5138';
    ctx.fillRect(0, 155, 320, 85);

    // Pixel mountains
    ctx.fillStyle = '#18141c';
    ctx.beginPath();
    ctx.moveTo(0, 240);
    ctx.lineTo(0, 165);
    ctx.lineTo(65, 115);
    ctx.lineTo(130, 160);
    ctx.lineTo(210, 98);
    ctx.lineTo(285, 155);
    ctx.lineTo(320, 130);
    ctx.lineTo(320, 240);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#12211a';
    ctx.fillRect(0, 0, 320, 240);

    // Stars & pixel blocks
    ctx.fillStyle = 'rgba(167, 243, 208, 0.3)';
    for (let i = 0; i < 45; i++) {
      const x = (i * 73) % 316;
      const y = (i * 41) % 130;
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.fillStyle = '#1a3326';
    ctx.fillRect(0, 170, 320, 70);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Generates realistic tactile/arcade hardware button cap icons on Canvas
 * so users can test button photo mapping in 1 click or upload their own camera photos.
 */
export function generateSampleButtonPhoto(key: ButtonKey): string {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const palette: Record<ButtonKey, { bg: string; cap: string; ring: string; glyph: string }> = {
    UP: { bg: '#1c1e24', cap: '#5a7f9e', ring: '#3d566b', glyph: '▲' },
    DOWN: { bg: '#1c1e24', cap: '#52738f', ring: '#384e61', glyph: '▼' },
    LEFT: { bg: '#1c1e24', cap: '#6c729c', ring: '#4a4e6b', glyph: '◀' },
    RIGHT: { bg: '#1c1e24', cap: '#7d6e99', ring: '#564b69', glyph: '▶' },
    A: { bg: '#21191b', cap: '#a8545d', ring: '#753940', glyph: 'A' },
    B: { bg: '#191d24', cap: '#526f99', ring: '#384c69', glyph: 'B' },
    START: { bg: '#18211d', cap: '#55856c', ring: '#3a5c4a', glyph: 'ST' },
    SELECT: { bg: '#211e18', cap: '#a6844b', ring: '#735b33', glyph: 'SL' },
    MENU: { bg: '#201a21', cap: '#94627c', ring: '#664355', glyph: '☰' },
  };

  const p = palette[key];

  // PCB housing background
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, 96, 96);

  // Outer plastic bevel
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(48, 48, 41, 0, Math.PI * 2);
  ctx.fill();

  // Tactile switch outer ring
  ctx.fillStyle = p.ring;
  ctx.beginPath();
  ctx.arc(48, 48, 35, 0, Math.PI * 2);
  ctx.fill();

  // Flat matte button cap
  ctx.fillStyle = p.cap;
  ctx.beginPath();
  ctx.arc(48, 48, 29, 0, Math.PI * 2);
  ctx.fill();

  // Symbol
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(p.glyph, 48, 50);

  return canvas.toDataURL('image/png');
}
