import {
  type AiAlternativePreview,
  type AiAlternativePreviewId,
  type CustomizationState,
  type ProductDefinition,
  ProductId,
  type ProductShape3D,
} from '../types.ts';

export type StudioSubstrateFinish =
  | 'gloss-plastic'
  | 'cotton-weave'
  | 'nonwoven'
  | 'ceramic'
  | 'matte-paper'
  | 'foil-dark'
  | 'vinyl'
  | 'backlit-led'
  | 'metallic-plaque'
  | 'satin-ribbon';

export interface Quad2D {
  tl: [number, number];
  tr: [number, number];
  br: [number, number];
  bl: [number, number];
}

export interface ProductSurfaceSpec {
  id: string;
  quad: Quad2D;
  finish: StudioSubstrateFinish;
  aspectRatio: number;
  tintable: boolean;
  defaultSurfaceHex: string;
  cylindricalCurvature?: number;
  foldShadowStrength: number;
  specularStrength: number;
  cleanHeaderPatchQuad?: Quad2D;
  paperPatchHex?: string;
}

type ImageUrlResolver = (url?: string | null) => string | undefined;
let registeredImageUrlResolver: ImageUrlResolver = (url) => url ?? undefined;

export function registerStudioImageUrlResolver(resolver: ImageUrlResolver): void {
  registeredImageUrlResolver = resolver;
}

const DEFAULT_QUAD: Quad2D = {
  tl: [0.24, 0.28],
  tr: [0.76, 0.28],
  br: [0.76, 0.78],
  bl: [0.24, 0.78],
};

function rectToQuad(x: number, y: number, w: number, h: number): Quad2D {
  return {
    tl: [x, y],
    tr: [x + w, y],
    br: [x + w, y + h],
    bl: [x, y + h],
  };
}

export const PRODUCT_SURFACE_SPECS: Record<ProductId | ProductShape3D | string, ProductSurfaceSpec> = {
  [ProductId.WeddingCard]: {
    id: ProductId.WeddingCard,
    quad: rectToQuad(0.495, 0.308, 0.352, 0.515),
    finish: 'matte-paper',
    aspectRatio: 127 / 178,
    tintable: true,
    defaultSurfaceHex: '#F7F5F0',
    foldShadowStrength: 0.24,
    specularStrength: 0.04,
  },
  [ProductId.WeddingBag]: {
    id: ProductId.WeddingBag,
    quad: {
      tl: [0.315, 0.34],
      tr: [0.752, 0.335],
      br: [0.762, 0.822],
      bl: [0.332, 0.848],
    },
    finish: 'gloss-plastic',
    aspectRatio: 260 / 320,
    tintable: true,
    defaultSurfaceHex: '#E8E6E1',
    foldShadowStrength: 0.3,
    specularStrength: 0.34,
  },
  [ProductId.FabricBag]: {
    id: ProductId.FabricBag,
    quad: rectToQuad(0.282, 0.485, 0.436, 0.382),
    finish: 'cotton-weave',
    aspectRatio: 300 / 400,
    tintable: true,
    defaultSurfaceHex: '#E8DEC8',
    foldShadowStrength: 0.36,
    specularStrength: 0.03,
  },
  [ProductId.FabricBagNonWoven]: {
    id: ProductId.FabricBagNonWoven,
    quad: {
      tl: [0.272, 0.435],
      tr: [0.662, 0.445],
      br: [0.668, 0.882],
      bl: [0.278, 0.86],
    },
    finish: 'nonwoven',
    aspectRatio: 300 / 400,
    tintable: true,
    defaultSurfaceHex: '#1D3B73',
    foldShadowStrength: 0.34,
    specularStrength: 0.05,
  },
  [ProductId.FabricBagDrawstring]: {
    id: ProductId.FabricBagDrawstring,
    quad: rectToQuad(0.328, 0.425, 0.344, 0.405),
    finish: 'cotton-weave',
    aspectRatio: 200 / 300,
    tintable: true,
    defaultSurfaceHex: '#D8C7AE',
    foldShadowStrength: 0.38,
    specularStrength: 0.02,
  },
  [ProductId.PlasticCustomBag]: {
    id: ProductId.PlasticCustomBag,
    quad: {
      tl: [0.33, 0.312],
      tr: [0.742, 0.312],
      br: [0.755, 0.85],
      bl: [0.34, 0.872],
    },
    finish: 'gloss-plastic',
    aspectRatio: 200 / 300,
    tintable: true,
    defaultSurfaceHex: '#43A3DB',
    foldShadowStrength: 0.28,
    specularStrength: 0.38,
  },
  [ProductId.TShirt]: {
    id: ProductId.TShirt,
    quad: rectToQuad(0.335, 0.25, 0.33, 0.44),
    finish: 'cotton-weave',
    aspectRatio: 280 / 360,
    tintable: true,
    defaultSurfaceHex: '#252629',
    foldShadowStrength: 0.4,
    specularStrength: 0.02,
  },
  [ProductId.Mug]: {
    id: ProductId.Mug,
    quad: rectToQuad(0.21, 0.29, 0.43, 0.49),
    finish: 'ceramic',
    aspectRatio: 1.0,
    tintable: true,
    defaultSurfaceHex: '#F3F4F6',
    cylindricalCurvature: 0.34,
    foldShadowStrength: 0.22,
    specularStrength: 0.42,
  },
  [ProductId.Sticker]: {
    id: ProductId.Sticker,
    quad: {
      tl: [0.245, 0.245],
      tr: [0.785, 0.26],
      br: [0.715, 0.675],
      bl: [0.188, 0.705],
    },
    finish: 'vinyl',
    aspectRatio: 1.0,
    tintable: true,
    defaultSurfaceHex: '#F5F6F8',
    foldShadowStrength: 0.2,
    specularStrength: 0.3,
  },
  [ProductId.BusinessCard]: {
    id: ProductId.BusinessCard,
    quad: {
      tl: [0.385, 0.258],
      tr: [0.768, 0.354],
      br: [0.548, 0.542],
      bl: [0.17, 0.402],
    },
    finish: 'foil-dark',
    aspectRatio: 85 / 55,
    tintable: true,
    defaultSurfaceHex: '#2A2C30',
    foldShadowStrength: 0.28,
    specularStrength: 0.08,
  },
  [ProductId.InvoiceBook]: {
    id: ProductId.InvoiceBook,
    quad: {
      tl: [0.228, 0.284],
      tr: [0.772, 0.284],
      br: [0.782, 0.432],
      bl: [0.218, 0.432],
    },
    cleanHeaderPatchQuad: {
      tl: [0.22, 0.28],
      tr: [0.78, 0.28],
      br: [0.79, 0.436],
      bl: [0.21, 0.436],
    },
    paperPatchHex: '#F7F5EE',
    finish: 'matte-paper',
    aspectRatio: 148 / 52,
    tintable: false,
    defaultSurfaceHex: '#F7F5EE',
    foldShadowStrength: 0.14,
    specularStrength: 0.02,
  },
  [ProductId.Billboard]: {
    id: ProductId.Billboard,
    quad: {
      tl: [0.242, 0.275],
      tr: [0.808, 0.298],
      br: [0.808, 0.675],
      bl: [0.242, 0.718],
    },
    finish: 'backlit-led',
    aspectRatio: 1.72,
    tintable: true,
    defaultSurfaceHex: '#FFF8EC',
    foldShadowStrength: 0.14,
    specularStrength: 0.18,
  },
  // Shape fallbacks for packaging catalog items
  'abaya-box': {
    id: 'abaya-box',
    quad: {
      tl: [0.24, 0.28],
      tr: [0.76, 0.28],
      br: [0.78, 0.72],
      bl: [0.22, 0.72],
    },
    finish: 'matte-paper',
    aspectRatio: 1.35,
    tintable: true,
    defaultSurfaceHex: '#FFFFFF',
    foldShadowStrength: 0.22,
    specularStrength: 0.08,
  },
  'shipping-carton': {
    id: 'shipping-carton',
    quad: {
      tl: [0.25, 0.34],
      tr: [0.74, 0.34],
      br: [0.74, 0.76],
      bl: [0.25, 0.76],
    },
    finish: 'matte-paper',
    aspectRatio: 1.2,
    tintable: true,
    defaultSurfaceHex: '#F8FAFC',
    foldShadowStrength: 0.24,
    specularStrength: 0.04,
  },
  'paper-bag': {
    id: 'paper-bag',
    quad: {
      tl: [0.28, 0.34],
      tr: [0.72, 0.34],
      br: [0.73, 0.8],
      bl: [0.27, 0.8],
    },
    finish: 'matte-paper',
    aspectRatio: 0.9,
    tintable: true,
    defaultSurfaceHex: '#F8FAFC',
    foldShadowStrength: 0.26,
    specularStrength: 0.08,
  },
  'dress-cover': {
    id: 'dress-cover',
    quad: rectToQuad(0.32, 0.24, 0.36, 0.36),
    finish: 'nonwoven',
    aspectRatio: 1.3,
    tintable: true,
    defaultSurfaceHex: '#18181B',
    foldShadowStrength: 0.3,
    specularStrength: 0.04,
  },
  'oud-box': {
    id: 'oud-box',
    quad: rectToQuad(0.26, 0.32, 0.48, 0.42),
    finish: 'matte-paper',
    aspectRatio: 1.5,
    tintable: true,
    defaultSurfaceHex: '#18181B',
    foldShadowStrength: 0.22,
    specularStrength: 0.14,
  },
  'woven-label': {
    id: 'woven-label',
    quad: rectToQuad(0.2, 0.35, 0.6, 0.3),
    finish: 'cotton-weave',
    aspectRatio: 2.2,
    tintable: false,
    defaultSurfaceHex: '#F8FAFC',
    foldShadowStrength: 0.22,
    specularStrength: 0.04,
  },
  'leather-logo': {
    id: 'leather-logo',
    quad: rectToQuad(0.22, 0.34, 0.56, 0.32),
    finish: 'matte-paper',
    aspectRatio: 1.9,
    tintable: false,
    defaultSurfaceHex: '#92400E',
    foldShadowStrength: 0.24,
    specularStrength: 0.1,
  },
  'metal-logo': {
    id: 'metal-logo',
    quad: rectToQuad(0.22, 0.35, 0.56, 0.3),
    finish: 'metallic-plaque',
    aspectRatio: 2.1,
    tintable: false,
    defaultSurfaceHex: '#D4AF37',
    foldShadowStrength: 0.2,
    specularStrength: 0.35,
  },
  'ribbon-roll': {
    id: 'ribbon-roll',
    quad: rectToQuad(0.22, 0.42, 0.56, 0.2),
    finish: 'satin-ribbon',
    aspectRatio: 2.8,
    tintable: false,
    defaultSurfaceHex: '#FFFFFF',
    foldShadowStrength: 0.2,
    specularStrength: 0.26,
  },
};

export function getSurfaceSpecForProduct(prod: ProductDefinition): ProductSurfaceSpec {
  return (
    PRODUCT_SURFACE_SPECS[prod.id] ??
    PRODUCT_SURFACE_SPECS[prod.shape3d ?? prod.id] ?? {
      id: prod.id,
      quad: DEFAULT_QUAD,
      finish: 'matte-paper',
      aspectRatio: 1,
      tintable: true,
      defaultSurfaceHex: '#FFFFFF',
      foldShadowStrength: 0.24,
      specularStrength: 0.08,
    }
  );
}

function clampHex(hex: string | undefined, fallback: string): string {
  if (hex && /^#[0-9A-Fa-f]{6}$/.test(hex)) return hex;
  return fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = clampHex(hex, '#2196F3').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const chan = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function isDarkHex(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b < 135;
}

function colorDistanceRgb(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
}

function shadeHex(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  const apply = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v + (factor >= 0 ? (255 - v) * factor : v * factor))));
  const toH = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toH(apply(r))}${toH(apply(g))}${toH(apply(b))}`;
}

function loadImageElement(src: string, crossOrigin?: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function isImageCleanForCanvas(img: HTMLImageElement): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    probe.width = 2;
    probe.height = 2;
    const pctx = probe.getContext('2d');
    if (!pctx) return false;
    pctx.drawImage(img, 0, 0, 2, 2);
    pctx.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    return false;
  }
}

const photoCache = new Map<string, HTMLImageElement>();

async function loadPhotoForCanvas(rawUrl?: string | null): Promise<HTMLImageElement | null> {
  const resolved = registeredImageUrlResolver(rawUrl) ?? rawUrl ?? undefined;
  if (!resolved) return null;

  const cached = photoCache.get(resolved);
  if (cached) return cached;

  // Local / Vite bundled / data URLs load directly
  if (!/^https?:\/\//i.test(resolved)) {
    const img = await loadImageElement(resolved, 'anonymous');
    if (img && isImageCleanForCanvas(img)) {
      photoCache.set(resolved, img);
      return img;
    }
    return null;
  }

  // External CDN URL: try direct CORS first, then fallback to /api/proxy-image
  const direct = await loadImageElement(resolved, 'anonymous');
  if (direct && isImageCleanForCanvas(direct)) {
    photoCache.set(resolved, direct);
    return direct;
  }

  const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(resolved)}`;
  const proxied = await loadImageElement(proxyUrl, 'anonymous');
  if (proxied && isImageCleanForCanvas(proxied)) {
    photoCache.set(resolved, proxied);
    return proxied;
  }

  return null;
}

/**
 * Automatically removes uniform opaque rectangular backgrounds (white/colored studio boxes)
 * from uploaded logos using edge-connected color distance flood-fill + anti-aliased alpha ramp.
 */
function isolateLogoGraphicCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const w = Math.min(512, Math.max(64, img.naturalWidth || img.width || 256));
  const h = Math.min(512, Math.max(64, img.naturalHeight || img.height || 256));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Sample corners to check if image already has transparent border or a solid box background
    const cornerCoords = [
      [1, 1],
      [w - 2, 1],
      [1, h - 2],
      [w - 2, h - 2],
    ];
    let transparentCorners = 0;
    const opaqueCorners: Array<{ r: number; g: number; b: number }> = [];
    for (const [cx, cy] of cornerCoords) {
      const idx = (cy * w + cx) * 4;
      if (data[idx + 3] < 210) {
        transparentCorners++;
      } else {
        opaqueCorners.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
      }
    }

    if (transparentCorners >= 2 || opaqueCorners.length < 3) {
      return canvas;
    }

    const avgBg = {
      r: opaqueCorners.reduce((s, c) => s + c.r, 0) / opaqueCorners.length,
      g: opaqueCorners.reduce((s, c) => s + c.g, 0) / opaqueCorners.length,
      b: opaqueCorners.reduce((s, c) => s + c.b, 0) / opaqueCorners.length,
    };

    const cornerSpread = Math.max(
      ...opaqueCorners.map((c) => colorDistanceRgb(c, avgBg))
    );
    if (cornerSpread > 34) {
      // Full bleed photographic or gradient graphic — preserve intact
      return canvas;
    }

    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const pushIfBg = (x: number, y: number) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const pos = y * w + x;
      if (visited[pos]) return;
      const i = pos * 4;
      const dist = Math.sqrt(
        (data[i] - avgBg.r) ** 2 + (data[i + 1] - avgBg.g) ** 2 + (data[i + 2] - avgBg.b) ** 2
      );
      if (dist <= 44) {
        visited[pos] = 1;
        queue[qTail++] = pos;
      }
    };

    for (let x = 0; x < w; x++) {
      pushIfBg(x, 0);
      pushIfBg(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      pushIfBg(0, y);
      pushIfBg(w - 1, y);
    }

    while (qHead < qTail) {
      const pos = queue[qHead++];
      const x = pos % w;
      const y = (pos - x) / w;
      pushIfBg(x + 1, y);
      pushIfBg(x - 1, y);
      pushIfBg(x, y + 1);
      pushIfBg(x, y - 1);
    }

    // Apply clean alpha removal on flood-filled region + feather immediate 1px boundary
    let removedCount = 0;
    for (let p = 0; p < total; p++) {
      if (visited[p]) {
        const i = p * 4;
        const dist = Math.sqrt(
          (data[i] - avgBg.r) ** 2 + (data[i + 1] - avgBg.g) ** 2 + (data[i + 2] - avgBg.b) ** 2
        );
        if (dist <= 26) {
          data[i + 3] = 0;
        } else {
          data[i + 3] = Math.round(data[i + 3] * ((dist - 26) / 18));
        }
        removedCount++;
      }
    }

    // Only apply if flood fill removed a genuine surrounding frame without wiping the whole graphic
    if (removedCount > total * 0.04 && removedCount < total * 0.96) {
      ctx.putImageData(imgData, 0, 0);
    }
  } catch {
    // fallback unmodified canvas
  }

  return canvas;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function ensureLegibleInkHex(
  requestedInk: string,
  substrateHex: string,
  isBillboardLed: boolean
): string {
  const cleanInk = clampHex(requestedInk, '#111827');
  if (isBillboardLed) {
    // On glowing backlit LED screens, dark ink stands out crisply against light diffuser or gold/white against dark
    const subLum = relativeLuminance(substrateHex);
    if (subLum > 0.55 && contrastRatio(cleanInk, substrateHex) < 2.2) return '#0F172A';
    if (subLum <= 0.55 && contrastRatio(cleanInk, substrateHex) < 2.2) return '#FDE68A';
    return cleanInk;
  }
  if (contrastRatio(cleanInk, substrateHex) >= 1.75) {
    return cleanInk;
  }
  return isDarkHex(substrateHex) ? '#F8FAFC' : '#111827';
}

/**
 * Recolors ONLY the blank product body in a studio white-backdrop photo when user picks a
 * color swatch noticeably different from the studio photo's native color, while leaving the
 * white studio backdrop and all studio folds/highlights intact.
 */
function recolorStudioProductBody(
  ctx: CanvasRenderingContext2D,
  S: number,
  targetHex: string,
  spec: ProductSurfaceSpec
): void {
  if (!spec.tintable) return;
  const targetRgb = hexToRgb(targetHex);
  const nativeRgb = hexToRgb(spec.defaultSurfaceHex);
  if (colorDistanceRgb(targetRgb, nativeRgb) < 38) return;

  try {
    const imgData = ctx.getImageData(0, 0, S, S);
    const data = imgData.data;
    const total = S * S;

    // 1. Border-connected white studio backdrop flood-fill so background NEVER gets tinted
    const isStudioBackdrop = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const bgCornerIdx = 2 * S * 4 + 8;
    const bgRef = {
      r: data[bgCornerIdx] || 245,
      g: data[bgCornerIdx + 1] || 245,
      b: data[bgCornerIdx + 2] || 245,
    };

    const enqueueIfBg = (x: number, y: number) => {
      if (x < 0 || x >= S || y < 0 || y >= S) return;
      const p = y * S + x;
      if (isStudioBackdrop[p]) return;
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      const distBg = Math.sqrt((r - bgRef.r) ** 2 + (g - bgRef.g) ** 2 + (b - bgRef.b) ** 2);
      if (sat < 0.08 && distBg < 44 && (r + g + b) / 3 > 192) {
        isStudioBackdrop[p] = 1;
        queue[qTail++] = p;
      }
    };

    for (let x = 0; x < S; x += 2) {
      enqueueIfBg(x, 0);
      enqueueIfBg(x, S - 1);
    }
    for (let y = 0; y < S; y += 2) {
      enqueueIfBg(0, y);
      enqueueIfBg(S - 1, y);
    }
    while (qHead < qTail) {
      const pos = queue[qHead++];
      const x = pos % S;
      const y = (pos - x) / S;
      enqueueIfBg(x + 1, y);
      enqueueIfBg(x - 1, y);
      enqueueIfBg(x, y + 1);
      enqueueIfBg(x, y - 1);
    }

    const nativeLum = Math.max(48, 0.299 * nativeRgb.r + 0.587 * nativeRgb.g + 0.114 * nativeRgb.b);
    const targetLum = 0.299 * targetRgb.r + 0.587 * targetRgb.g + 0.114 * targetRgb.b;
    const isBillboard = spec.finish === 'backlit-led';

    // 2. Recolor non-backdrop product pixels preserving studio shading ratios
    for (let p = 0; p < total; p++) {
      if (isStudioBackdrop[p]) continue;
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;

      if (isBillboard) {
        // Only tint the illuminated LED diffuser screen pixels (warm bright screen, skip brushed dark frame)
        if (lum < 185) continue;
        const glowFactor = Math.min(1.08, lum / 245);
        data[i] = Math.min(255, Math.round(targetRgb.r * glowFactor));
        data[i + 1] = Math.min(255, Math.round(targetRgb.g * glowFactor));
        data[i + 2] = Math.min(255, Math.round(targetRgb.b * glowFactor));
        continue;
      }

      // Preserve gold metallic card rims / foil accents on wedding card & business card
      if ((spec.id === ProductId.BusinessCard || spec.id === ProductId.WeddingCard) && sat > 0.22 && r > b + 28) {
        continue;
      }

      // Preserve very bright floor reflections near bottom edges
      const y = Math.floor(p / S);
      if (y > S * 0.88 && sat < 0.08 && lum > 205) continue;

      const relShade = Math.max(0.28, Math.min(1.22, lum / nativeLum));
      const specBoost = lum > 234 && spec.specularStrength > 0.2 ? (lum - 234) * 4.2 : 0;

      // Blend slightly softer toward neutral shading when switching dark <-> light
      const lumAdapt = targetLum < 60 && nativeLum > 180 ? 0.92 : 1.0;

      data[i] = Math.min(255, Math.round(targetRgb.r * relShade * lumAdapt + specBoost));
      data[i + 1] = Math.min(255, Math.round(targetRgb.g * relShade * lumAdapt + specBoost));
      data[i + 2] = Math.min(255, Math.round(targetRgb.b * relShade * lumAdapt + specBoost));
    }

    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Graceful no-op if pixels unreadable
  }
}

function bilerpPoint(quad: Quad2D, u: number, v: number, S: number): [number, number] {
  const topX = quad.tl[0] + (quad.tr[0] - quad.tl[0]) * u;
  const topY = quad.tl[1] + (quad.tr[1] - quad.tl[1]) * u;
  const botX = quad.bl[0] + (quad.br[0] - quad.bl[0]) * u;
  const botY = quad.bl[1] + (quad.br[1] - quad.bl[1]) * u;
  return [(topX + (botX - topX) * v) * S, (topY + (botY - topY) * v) * S];
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(dx0, dy0);
  ctx.lineTo(dx1, dy1);
  ctx.lineTo(dx2, dy2);
  ctx.closePath();
  ctx.clip();

  const denom = sx0 * (sy2 - sy1) - sx1 * sy2 + sx2 * sy1 + (sx1 - sx2) * sy0;
  if (Math.abs(denom) < 1e-6) {
    ctx.restore();
    return;
  }

  const m11 = -(sy0 * (dx2 - dx1) - sy1 * dx2 + sy2 * dx1 + (sy1 - sy2) * dx0) / denom;
  const m12 = (sy1 * dy2 + sy0 * (dy1 - dy2) - sy2 * dy1 + (sy2 - sy1) * dy0) / denom;
  const m21 = (sx0 * (dx2 - dx1) - sx1 * dx2 + sx2 * dx1 + (sx1 - sx2) * dx0) / denom;
  const m22 = -(sx1 * dy2 + sx0 * (dy1 - dy2) - sx2 * dy1 + (sx2 - sx1) * dy0) / denom;
  const dx =
    (sx0 * (sy2 * dx1 - sy1 * dx2) + sy0 * (sx1 * dx2 - sx2 * dx1) + (sx2 * sy1 - sx1 * sy2) * dx0) /
    denom;
  const dy =
    (sx0 * (sy2 * dy1 - sy1 * dy2) + sy0 * (sx1 * dy2 - sx2 * dy1) + (sx2 * sy1 - sx1 * sy2) * dy0) /
    denom;

  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(src, 0, 0);
  ctx.restore();
}

function compositeQuadPerspective(
  ctx: CanvasRenderingContext2D,
  artworkCanvas: HTMLCanvasElement,
  quad: Quad2D,
  S: number,
  cylindricalCurvature = 0
) {
  const aw = artworkCanvas.width;
  const ah = artworkCanvas.height;

  if (cylindricalCurvature > 0.01) {
    // Cylindrical warp for ceramic mugs: vertical strips with horizontal foreshortening & subtle vertical arc
    const strips = 22;
    const qx = quad.tl[0] * S;
    const qy = quad.tl[1] * S;
    const qw = (quad.tr[0] - quad.tl[0]) * S;
    const qh = (quad.bl[1] - quad.tl[1]) * S;

    for (let i = 0; i < strips; i++) {
      const t0 = i / strips;
      const t1 = (i + 1) / strips;
      const a0 = (t0 - 0.5) * Math.PI * 0.78;
      const a1 = (t1 - 0.5) * Math.PI * 0.78;
      const u0 = 0.5 + Math.sin(a0) / (2 * Math.sin(Math.PI * 0.39));
      const u1 = 0.5 + Math.sin(a1) / (2 * Math.sin(Math.PI * 0.39));

      const x0 = qx + u0 * qw;
      const x1 = qx + u1 * qw;
      const arch0 = (1 - Math.cos(a0)) * qh * cylindricalCurvature * 0.14;
      const arch1 = (1 - Math.cos(a1)) * qh * cylindricalCurvature * 0.14;

      const sx0 = t0 * aw;
      const sx1 = t1 * aw;
      drawTexturedTriangle(
        ctx,
        artworkCanvas,
        sx0,
        0,
        sx1,
        0,
        sx1,
        ah,
        x0,
        qy + arch0,
        x1 + 0.6,
        qy + arch1,
        x1 + 0.6,
        qy + qh + arch1
      );
      drawTexturedTriangle(
        ctx,
        artworkCanvas,
        sx0,
        0,
        sx1,
        ah,
        sx0,
        ah,
        x0,
        qy + arch0,
        x1 + 0.6,
        qy + qh + arch1,
        x0,
        qy + qh + arch0
      );
    }
    return;
  }

  // Subdivided 6x6 bilinear perspective warp for clean affine triangle accuracy
  const grid = 6;
  for (let r = 0; r < grid; r++) {
    const v0 = r / grid;
    const v1 = (r + 1) / grid;
    for (let c = 0; c < grid; c++) {
      const u0 = c / grid;
      const u1 = (c + 1) / grid;

      const p00 = bilerpPoint(quad, u0, v0, S);
      const p10 = bilerpPoint(quad, u1, v0, S);
      const p11 = bilerpPoint(quad, u1, v1, S);
      const p01 = bilerpPoint(quad, u0, v1, S);

      const sx0 = u0 * aw;
      const sx1 = u1 * aw;
      const sy0 = v0 * ah;
      const sy1 = v1 * ah;

      drawTexturedTriangle(
        ctx,
        artworkCanvas,
        sx0,
        sy0,
        sx1,
        sy0,
        sx1,
        sy1,
        p00[0],
        p00[1],
        p10[0],
        p10[1],
        p11[0],
        p11[1]
      );
      drawTexturedTriangle(
        ctx,
        artworkCanvas,
        sx0,
        sy0,
        sx1,
        sy1,
        sx0,
        sy1,
        p00[0],
        p00[1],
        p11[0],
        p11[1],
        p01[0],
        p01[1]
      );
    }
  }
}

function buildPrintArtworkCanvas(
  cust: CustomizationState,
  prod: ProductDefinition,
  spec: ProductSurfaceSpec,
  effectiveMode: AiAlternativePreviewId,
  substrateHex: string,
  requestedInkHex: string,
  logoGraphicCanvas: HTMLCanvasElement | null
): HTMLCanvasElement {
  const AW = 900;
  const AH = Math.max(280, Math.min(1200, Math.round(AW / Math.max(0.45, spec.aspectRatio))));
  const art = document.createElement('canvas');
  art.width = AW;
  art.height = AH;
  const ctx = art.getContext('2d');
  if (!ctx) return art;

  ctx.clearRect(0, 0, AW, AH);

  const inkHex = ensureLegibleInkHex(
    effectiveMode === 'luxury-pattern' && isDarkHex(substrateHex) ? '#E8C56E' : requestedInkHex,
    substrateHex,
    spec.finish === 'backlit-led'
  );

  // 1. Optional Luxury Monogram Watermark & Crest Frame
  if (effectiveMode === 'luxury-pattern') {
    ctx.save();
    ctx.globalAlpha = 0.16;
    const cols = 4;
    const rows = Math.max(2, Math.round(4 / Math.max(0.6, spec.aspectRatio)));
    const cellW = AW / cols;
    const cellH = AH / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = cellW * (c + 0.5) + (r % 2 === 1 ? cellW * 0.18 : -cellW * 0.12);
        const py = cellH * (r + 0.5);
        if (logoGraphicCanvas) {
          const iconS = Math.min(cellW, cellH) * 0.44;
          const ar = logoGraphicCanvas.width / Math.max(1, logoGraphicCanvas.height);
          const iw = ar >= 1 ? iconS : iconS * ar;
          const ih = ar >= 1 ? iconS / ar : iconS;
          ctx.drawImage(logoGraphicCanvas, px - iw / 2, py - ih / 2, iw, ih);
        } else {
          ctx.strokeStyle = inkHex;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(px, py, Math.min(cellW, cellH) * 0.16, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = inkHex;
    ctx.lineWidth = Math.max(3, Math.round(AW * 0.006));
    ctx.globalAlpha = 0.85;
    roundRectPath(ctx, AW * 0.04, AH * 0.04, AW * 0.92, AH * 0.92, Math.min(AW, AH) * 0.03);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.55;
    roundRectPath(ctx, AW * 0.056, AH * 0.056, AW * 0.888, AH * 0.888, Math.min(AW, AH) * 0.022);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Resolve customer texts & uploaded artwork verbatim
  const storeName = (cust.storeName ?? cust.headline ?? '').trim();
  const activityText = (cust.businessActivityText ?? '').trim();
  const addressText = (cust.addressText ?? (!cust.phoneText ? cust.subtitle : '') ?? '').trim();
  const phoneText = (cust.phoneText ?? '').trim();
  const promoText = (cust.promoText ?? '').trim();

  const isCompactHeader = AH / AW < 0.45;
  const plan = cust.placementPlan;

  const findPlannedBox = (id: 'customer_logo' | 'shop_name' | 'promo_badge' | 'address_line' | 'phone_line') =>
    plan?.layers?.find((l) => l.id === id);

  // Special clean layout when substrate is ultra-wide header (e.g. Invoice header or Ribbon or Label)
  if (isCompactHeader) {
    const padX = AW * 0.04;
    let rightEdge = AW - padX;
    if (logoGraphicCanvas) {
      const maxH = AH * 0.78;
      const maxW = AW * 0.22;
      const ar = logoGraphicCanvas.width / Math.max(1, logoGraphicCanvas.height);
      let dw = maxW;
      let dh = dw / ar;
      if (dh > maxH) {
        dh = maxH;
        dw = dh * ar;
      }
      ctx.drawImage(logoGraphicCanvas, padX, (AH - dh) / 2, dw, dh);
    }

    ctx.save();
    ctx.fillStyle = inkHex;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const titleText = storeName || prod.defaultHeadline;
    const titlePx = Math.round(AH * 0.25);
    ctx.font = `800 ${titlePx}px Cairo, sans-serif`;
    ctx.fillText(titleText, rightEdge, AH * 0.3, AW * 0.66);

    const metaParts = [activityText, addressText].filter(Boolean).join(' • ');
    if (metaParts) {
      const subPx = Math.round(AH * 0.16);
      ctx.font = `600 ${subPx}px Cairo, sans-serif`;
      ctx.globalAlpha = 0.88;
      ctx.fillText(metaParts, rightEdge, AH * 0.58, AW * 0.66);
    }
    if (phoneText) {
      const phPx = Math.round(AH * 0.16);
      ctx.font = `800 ${phPx}px Cairo, monospace`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'right';
      ctx.globalAlpha = 0.96;
      ctx.fillText(phoneText, rightEdge, AH * 0.82, AW * 0.66);
    }
    ctx.restore();
    return art;
  }

  // Standard & Landscape Multi-layer Artwork Composer guided by AI Placement Plan
  const hasAnyText = Boolean(storeName || activityText || addressText || phoneText || promoText);
  const logoOnly = Boolean(logoGraphicCanvas && !hasAnyText);
  const effectiveTitle = storeName || (logoGraphicCanvas ? '' : prod.defaultHeadline);

  // Subtle drop-shadow for metallic/gloss realism without muddying ink
  const applyInkShadow = () => {
    if (spec.finish === 'gloss-plastic' || spec.finish === 'ceramic' || spec.finish === 'vinyl') {
      ctx.shadowColor = isDarkHex(inkHex) ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.22)';
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;
    } else if (spec.finish === 'foil-dark') {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 1;
    }
  };

  // Draw customer logo using validated AI coordinates (with proportional enlargement for center-hero / logoOnly)
  const logoPlanned = findPlannedBox('customer_logo');
  let consumedBottomY = AH * 0.08;

  if (logoGraphicCanvas) {
    let lx = (logoPlanned?.xRatio ?? 0.24) * AW;
    let ly = (logoPlanned?.yRatio ?? (effectiveMode === 'center-hero' ? 0.16 : 0.08)) * AH;
    let lw = (logoPlanned?.widthRatio ?? 0.52) * AW;
    let lh = (logoPlanned?.heightRatio ?? 0.34) * AH;

    if (logoOnly) {
      lx = AW * 0.14;
      ly = AH * 0.16;
      lw = AW * 0.72;
      lh = AH * 0.68;
    } else if (effectiveMode === 'center-hero') {
      lw = Math.min(AW * 0.72, lw * 1.18);
      lh = Math.min(AH * 0.42, lh * 1.16);
      lx = (AW - lw) / 2;
      ly = AH * 0.12;
    }

    const ar = logoGraphicCanvas.width / Math.max(1, logoGraphicCanvas.height);
    let drawW = lw;
    let drawH = drawW / ar;
    if (drawH > lh) {
      drawH = lh;
      drawW = drawH * ar;
    }
    const align = logoPlanned?.alignment ?? 'center';
    const drawX =
      align === 'left'
        ? lx
        : align === 'right'
          ? lx + lw - drawW
          : lx + (lw - drawW) / 2;
    const drawY = ly + (lh - drawH) / 2;

    ctx.save();
    applyInkShadow();
    ctx.drawImage(logoGraphicCanvas, drawX, drawY, drawW, drawH);
    ctx.restore();
    consumedBottomY = Math.max(consumedBottomY, drawY + drawH + AH * 0.035);
  }

  // Draw verbatim Arabic & numeric customer fields below or beside logo without overlap
  const drawTextBlock = (
    text: string,
    planned: ReturnType<typeof findPlannedBox> | undefined,
    fallbackTopRatio: number,
    fallbackHeightRatio: number,
    fontPxBase: number,
    fontWeight: number,
    options: { isLtr?: boolean; isPill?: boolean; alpha?: number; maxLines?: number } = {}
  ) => {
    if (!text) return;
    const boxX = (planned?.xRatio ?? 0.08) * AW;
    const boxW = (planned?.widthRatio ?? 0.84) * AW;
    const rawY = (planned?.yRatio ?? fallbackTopRatio) * AH;
    const boxY = Math.max(rawY, consumedBottomY);
    const boxH = Math.max(fontPxBase * 1.2, (planned?.heightRatio ?? fallbackHeightRatio) * AH);
    const align = options.isPill ? 'center' : planned?.alignment ?? 'center';
    const anchorX =
      align === 'left' ? boxX + 8 : align === 'right' ? boxX + boxW - 8 : boxX + boxW / 2;

    ctx.save();
    applyInkShadow();
    ctx.globalAlpha = options.alpha ?? 1;

    if (options.isPill) {
      const pillW = Math.min(boxW, AW * 0.78);
      const pillH = Math.max(fontPxBase * 1.7, Math.min(boxH, fontPxBase * 2.1));
      const pillX = boxX + (boxW - pillW) / 2;
      const pillY = boxY;
      ctx.fillStyle = inkHex;
      roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.fillStyle = isDarkHex(inkHex) ? '#FFFFFF' : '#0F172A';
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${fontWeight} ${fontPxBase}px Cairo, sans-serif`;
      ctx.fillText(text, pillX + pillW / 2, pillY + pillH / 2 + 1, pillW - 28);
      consumedBottomY = pillY + pillH + AH * 0.024;
      ctx.restore();
      return;
    }

    ctx.fillStyle = inkHex;
    ctx.direction = options.isLtr ? 'ltr' : 'rtl';
    ctx.textAlign = align === 'left' ? 'left' : align === 'right' ? 'right' : 'center';
    ctx.textBaseline = 'top';
    ctx.font = `${fontWeight} ${fontPxBase}px ${options.isLtr ? 'Cairo, monospace' : 'Cairo, sans-serif'}`;

    const lines = options.isLtr ? [text] : wrapArabicLines(ctx, text, boxW, options.maxLines ?? 2);
    const lineHeight = fontPxBase * 1.24;
    lines.forEach((line, idx) => {
      ctx.fillText(line, anchorX, boxY + idx * lineHeight, boxW);
    });
    consumedBottomY = boxY + lines.length * lineHeight + AH * 0.022;
    ctx.restore();
  };

  const baseScale = Math.min(AW, AH);
  const titleSize = Math.round(
    baseScale * (effectiveMode === 'center-hero' ? 0.068 : logoGraphicCanvas ? 0.058 : 0.072)
  );

  if (effectiveTitle) {
    drawTextBlock(
      effectiveTitle,
      findPlannedBox('shop_name'),
      logoGraphicCanvas ? 0.45 : 0.24,
      0.14,
      titleSize,
      800,
      { maxLines: 2 }
    );
  }

  if (activityText) {
    drawTextBlock(activityText, undefined, 0.56, 0.09, Math.round(baseScale * 0.042), 700, {
      alpha: 0.9,
      maxLines: 1,
    });
  }

  if (promoText) {
    drawTextBlock(
      promoText,
      findPlannedBox('promo_badge'),
      0.64,
      0.09,
      Math.round(baseScale * 0.038),
      800,
      { isPill: true }
    );
  }

  if (addressText) {
    drawTextBlock(
      addressText,
      findPlannedBox('address_line'),
      0.73,
      0.1,
      Math.round(baseScale * 0.036),
      600,
      { alpha: 0.88, maxLines: 2 }
    );
  }

  if (phoneText) {
    drawTextBlock(
      phoneText,
      findPlannedBox('phone_line'),
      0.84,
      0.09,
      Math.round(baseScale * 0.044),
      800,
      { isLtr: true, alpha: 0.98 }
    );
  }

  return art;
}

/**
 * Applies physical substrate lighting, fabric folds, and glossy highlights onto the composited
 * printed area by blending luminosity & specular reflectance from the original studio photo.
 */
function applyMaterialRealismOverlay(
  ctx: CanvasRenderingContext2D,
  basePhotoSnapshot: ImageData,
  quad: Quad2D,
  S: number,
  spec: ProductSurfaceSpec
): void {
  try {
    const out = ctx.getImageData(0, 0, S, S);
    const dst = out.data;
    const src = basePhotoSnapshot.data;

    const minX = Math.max(0, Math.floor(Math.min(quad.tl[0], quad.bl[0]) * S) - 2);
    const maxX = Math.min(S - 1, Math.ceil(Math.max(quad.tr[0], quad.br[0]) * S) + 2);
    const minY = Math.max(0, Math.floor(Math.min(quad.tl[1], quad.tr[1]) * S) - 2);
    const maxY = Math.min(S - 1, Math.ceil(Math.max(quad.bl[1], quad.br[1]) * S) + 2);

    const foldStrength = spec.foldShadowStrength;
    const specStrength = spec.specularStrength;
    const isBacklit = spec.finish === 'backlit-led';

    // Sample average luminance inside quad as neutral reference
    let lumSum = 0;
    let lumCount = 0;
    for (let y = minY; y <= maxY; y += 6) {
      for (let x = minX; x <= maxX; x += 6) {
        const i = (y * S + x) * 4;
        lumSum += 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
        lumCount++;
      }
    }
    const meanLum = lumCount > 0 ? Math.max(40, lumSum / lumCount) : 140;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = (y * S + x) * 4;
        const dr = dst[i];
        const dg = dst[i + 1];
        const db = dst[i + 2];
        const sr = src[i];
        const sg = src[i + 1];
        const sb = src[i + 2];

        // Only modulate pixels actually altered by the artwork compositor
        if (Math.abs(dr - sr) + Math.abs(dg - sg) + Math.abs(db - sb) < 5) {
          continue;
        }

        const baseLum = 0.299 * sr + 0.587 * sg + 0.114 * sb;

        if (!isBacklit && foldStrength > 0) {
          // Ratio around 1.0 modulates print ink with genuine fabric creases / box shadows
          const shadeRatio = 1 + ((baseLum / meanLum) - 1) * foldStrength;
          const clampedRatio = Math.max(0.68, Math.min(1.18, shadeRatio));
          dst[i] = Math.min(255, Math.round(dr * clampedRatio));
          dst[i + 1] = Math.min(255, Math.round(dg * clampedRatio));
          dst[i + 2] = Math.min(255, Math.round(db * clampedRatio));
        }

        // Preserve glossy plastic / ceramic / vinyl specular glare over ink
        if (specStrength > 0.05 && baseLum > 224) {
          const glare = ((baseLum - 224) / 31) * specStrength;
          dst[i] = Math.min(255, Math.round(dst[i] + (255 - dst[i]) * glare));
          dst[i + 1] = Math.min(255, Math.round(dst[i + 1] + (255 - dst[i + 1]) * glare));
          dst[i + 2] = Math.min(255, Math.round(dst[i + 2] + (255 - dst[i + 2]) * glare));
        }
      }
    }

    ctx.putImageData(out, 0, 0);
  } catch {
    // ignore if unavailable
  }
}

function drawCleanHeaderPatch(
  ctx: CanvasRenderingContext2D,
  patchQuad: Quad2D,
  patchHex: string,
  S: number
) {
  ctx.save();
  ctx.fillStyle = patchHex;
  ctx.beginPath();
  ctx.moveTo(patchQuad.tl[0] * S, patchQuad.tl[1] * S);
  ctx.lineTo(patchQuad.tr[0] * S, patchQuad.tr[1] * S);
  ctx.lineTo(patchQuad.br[0] * S, patchQuad.br[1] * S);
  ctx.lineTo(patchQuad.bl[0] * S, patchQuad.bl[1] * S);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStudioFallbackBackdrop(
  ctx: CanvasRenderingContext2D,
  S: number,
  baseHex: string,
  spec: ProductSurfaceSpec
): Quad2D {
  const bgGrad = ctx.createRadialGradient(S * 0.5, S * 0.4, S * 0.08, S * 0.5, S * 0.5, S * 0.75);
  bgGrad.addColorStop(0, '#ffffff');
  bgGrad.addColorStop(0.68, '#f4f6f9');
  bgGrad.addColorStop(1, '#e5e9f0');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, S, S);

  const shadowGrad = ctx.createRadialGradient(S * 0.5, S * 0.86, S * 0.05, S * 0.5, S * 0.86, S * 0.34);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.86, S * 0.34, S * 0.055, 0, 0, Math.PI * 2);
  ctx.fill();

  const bodyGrad = ctx.createLinearGradient(S * 0.2, S * 0.2, S * 0.8, S * 0.82);
  bodyGrad.addColorStop(0, shadeHex(baseHex, 0.14));
  bodyGrad.addColorStop(0.55, baseHex);
  bodyGrad.addColorStop(1, shadeHex(baseHex, -0.18));
  ctx.fillStyle = bodyGrad;

  const bx = S * 0.22;
  const by = S * 0.22;
  const bw = S * 0.56;
  const bh = Math.round(bw / Math.max(0.65, Math.min(1.8, spec.aspectRatio)));
  const clampedBh = Math.min(S * 0.6, bh);
  const topY = (S - clampedBh) * 0.46;

  roundRectPath(ctx, bx, topY, bw, clampedBh, S * 0.025);
  ctx.fill();

  return rectToQuad((bx + bw * 0.08) / S, (topY + clampedBh * 0.1) / S, (bw * 0.84) / S, (clampedBh * 0.8) / S);
}

export async function renderStudioMockupDataUrl(
  cust: CustomizationState,
  prod: ProductDefinition,
  mode: AiAlternativePreviewId | 'current',
  options?: {
    size?: number;
    overrideBagHex?: string;
    overrideInkHex?: string;
  }
): Promise<string> {
  if (typeof document === 'undefined') {
    return (
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"/>')
    );
  }

  const S = options?.size ?? 860;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const effectiveMode: AiAlternativePreviewId =
    mode === 'current' ? cust.activeAlternativeId || 'top-badge' : mode;

  const baseBagHex = clampHex(options?.overrideBagHex ?? cust.colorHex, '#2196F3');
  const requestedInkHex = clampHex(options?.overrideInkHex ?? cust.inkColorHex ?? cust.accentHex, '#D4AF37');
  const spec = getSurfaceSpecForProduct(prod);

  // 1. Load authentic studio product photograph (never invent fake synthetic silhouettes)
  const photo = await loadPhotoForCanvas(prod.imageUrl);
  let targetQuad = spec.quad;

  if (photo) {
    // Cover/contain center-fit onto S×S square canvas on clean white studio backdrop
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, S, S);

    const scale = Math.min(S / photo.naturalWidth, S / photo.naturalHeight);
    const dw = photo.naturalWidth * scale;
    const dh = photo.naturalHeight * scale;
    const ox = (S - dw) / 2;
    const oy = (S - dh) / 2;
    ctx.drawImage(photo, ox, oy, dw, dh);

    // Adjust quad to fit centered photo rect
    const mapPt = (pt: [number, number]): [number, number] => [
      (ox + pt[0] * dw) / S,
      (oy + pt[1] * dh) / S,
    ];
    targetQuad = {
      tl: mapPt(spec.quad.tl),
      tr: mapPt(spec.quad.tr),
      br: mapPt(spec.quad.br),
      bl: mapPt(spec.quad.bl),
    };

    // Smart swatch re-coloring strictly inside product body (leaving studio white backdrop untouched)
    recolorStudioProductBody(ctx, S, baseBagHex, spec);

    if (spec.cleanHeaderPatchQuad) {
      const mappedPatch: Quad2D = {
        tl: mapPt(spec.cleanHeaderPatchQuad.tl),
        tr: mapPt(spec.cleanHeaderPatchQuad.tr),
        br: mapPt(spec.cleanHeaderPatchQuad.br),
        bl: mapPt(spec.cleanHeaderPatchQuad.bl),
      };
      drawCleanHeaderPatch(ctx, mappedPatch, spec.paperPatchHex ?? '#F7F5EE', S);
    }
  } else {
    targetQuad = drawStudioFallbackBackdrop(ctx, S, baseBagHex, spec);
  }

  // Snapshot base substrate pixels inside target surface before printing artwork
  let baseSnapshot: ImageData | null = null;
  try {
    baseSnapshot = ctx.getImageData(0, 0, S, S);
  } catch {
    baseSnapshot = null;
  }

  // 2. Isolate customer uploaded logo background if needed so it never looks like a pasted sticker box
  const rawLogoImg = cust.logoDataUrl ? await loadPhotoForCanvas(cust.logoDataUrl) : null;
  const isolatedLogo = rawLogoImg ? isolateLogoGraphicCanvas(rawLogoImg) : null;

  // 3. Build artwork layer onto offscreen canvas guided by AI placement plan
  const effectiveSubstrateHex = spec.tintable ? baseBagHex : spec.defaultSurfaceHex;
  const artworkCanvas = buildPrintArtworkCanvas(
    cust,
    prod,
    spec,
    effectiveMode,
    effectiveSubstrateHex,
    requestedInkHex,
    isolatedLogo
  );

  // 4. Composite artwork onto calibrated product perspective quad or cylinder
  compositeQuadPerspective(ctx, artworkCanvas, targetQuad, S, spec.cylindricalCurvature ?? 0);

  // 5. Apply authentic substrate shading, fabric weave multiply & specular reflections
  if (baseSnapshot) {
    applyMaterialRealismOverlay(ctx, baseSnapshot, targetQuad, S, spec);
  }

  return canvas.toDataURL('image/png');
}

export async function generateStudioPreviewPackage(
  cust: CustomizationState,
  prod: ProductDefinition
): Promise<{
  mainPreviewUrl: string;
  alternatives: AiAlternativePreview[];
}> {
  const activeInk = cust.inkColorHex ?? cust.accentHex ?? '#D4AF37';
  const contrastBagForCenter =
    cust.colorHex.toLowerCase() === '#ffffff' || cust.colorHex.toLowerCase() === '#faf5eb'
      ? cust.colorHex
      : '#F3F4F6';
  const centerInk = isDarkHex(contrastBagForCenter) ? '#FFFFFF' : '#111827';
  const luxuryBag = '#0F1E3A';
  const luxuryInk = '#D4AF37';

  const [topBadgeUrl, centerHeroUrl, luxuryPatternUrl] = await Promise.all([
    renderStudioMockupDataUrl(cust, prod, 'top-badge', {
      size: 640,
      overrideBagHex: cust.colorHex,
      overrideInkHex: activeInk,
    }),
    renderStudioMockupDataUrl(cust, prod, 'center-hero', {
      size: 640,
      overrideBagHex: contrastBagForCenter,
      overrideInkHex: centerInk,
    }),
    renderStudioMockupDataUrl(cust, prod, 'luxury-pattern', {
      size: 640,
      overrideBagHex: luxuryBag,
      overrideInkHex: luxuryInk,
    }),
  ]);

  const alternatives: AiAlternativePreview[] = [
    {
      id: 'top-badge',
      titleAr: 'توزيع متوازن أعلى المنتج',
      subtitleAr: 'موضع الشعار والبيانات القياسي',
      badgeAr: 'توصية سريعة',
      previewDataUrl: topBadgeUrl,
      designOptionId: 'classic-centered',
      bagHex: cust.colorHex,
      inkHex: activeInk,
    },
    {
      id: 'center-hero',
      titleAr: 'شعار كبير بالوسط',
      subtitleAr: 'إبراز مركزي عالي الوضوح',
      badgeAr: 'تباين عالٍ',
      previewDataUrl: centerHeroUrl,
      designOptionId: 'modern-editorial',
      bagHex: contrastBagForCenter,
      inkHex: centerInk,
    },
    {
      id: 'luxury-pattern',
      titleAr: 'نمط متكرر فاخر',
      subtitleAr: 'ختم ذهبي مع تكرار العلامة',
      badgeAr: 'VIP فاخر',
      previewDataUrl: luxuryPatternUrl,
      designOptionId: 'luxury-framed',
      bagHex: luxuryBag,
      inkHex: luxuryInk,
    },
  ];

  const activeAlt =
    alternatives.find((a) => a.id === (cust.activeAlternativeId || 'top-badge')) ?? alternatives[0];

  const mainPreviewUrl = await renderStudioMockupDataUrl(cust, prod, activeAlt.id, {
    size: 860,
    overrideBagHex: cust.colorHex,
    overrideInkHex: activeInk,
  });

  return {
    mainPreviewUrl,
    alternatives,
  };
}
