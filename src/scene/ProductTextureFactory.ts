import * as THREE from 'three';
import { PRODUCTS } from '../constants.ts';
import { buildDesignDocumentFromCustomization } from '../services/printTemplates.ts';
import {
  type CustomizationState,
  type ProductDefinition,
  ProductId,
  type ProductShape3D,
  type TrendScoutRecord,
} from '../types.ts';

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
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
  return lines.slice(0, 4);
}

/**
 * Strips solid corner-connected backgrounds from opaque JPG/PNG logos for clean 3D substrate printing.
 */
function isolateOpaqueLogoToCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0, w, h);
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    let hasTransparent = false;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] < 240) {
        hasTransparent = true;
        break;
      }
    }
    if (hasTransparent) return canvas;

    const corners = [
      0,
      (w - 1) * 4,
      (h - 1) * w * 4,
      ((h - 1) * w + (w - 1)) * 4,
    ];
    let r0 = 0;
    let g0 = 0;
    let b0 = 0;
    for (const c of corners) {
      r0 += data[c];
      g0 += data[c + 1];
      b0 += data[c + 2];
    }
    r0 /= 4;
    g0 /= 4;
    b0 /= 4;

    let cornerMatches = 0;
    for (const c of corners) {
      const d = Math.sqrt((data[c] - r0) ** 2 + (data[c + 1] - g0) ** 2 + (data[c + 2] - b0) ** 2);
      if (d < 36) cornerMatches++;
    }
    if (cornerMatches < 3) return canvas;

    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qH = 0;
    let qT = 0;

    const tryPush = (x: number, y: number) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const p = y * w + x;
      if (visited[p]) return;
      const i = p * 4;
      const d = Math.sqrt((data[i] - r0) ** 2 + (data[i + 1] - g0) ** 2 + (data[i + 2] - b0) ** 2);
      if (d < 46) {
        visited[p] = 1;
        queue[qT++] = p;
      }
    };

    for (let x = 0; x < w; x++) {
      tryPush(x, 0);
      tryPush(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      tryPush(0, y);
      tryPush(w - 1, y);
    }
    while (qH < qT) {
      const p = queue[qH++];
      const x = p % w;
      const y = (p - x) / w;
      tryPush(x + 1, y);
      tryPush(x - 1, y);
      tryPush(x, y + 1);
      tryPush(x, y - 1);
    }

    for (let p = 0; p < total; p++) {
      if (visited[p]) {
        data[p * 4 + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Return unmodified canvas if getImageData fails
  }
  return canvas;
}

/** Generates a crisp 2D studio product thumbnail DataURL for SHEIN-style grid cards */
export function renderProductCardThumbnail(prod: ProductDefinition): string {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const sw = prod.swatches[0];
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 440, 440);

  // Soft studio pedestal shadow
  const grad = ctx.createRadialGradient(220, 365, 20, 220, 365, 160);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(40, 280, 360, 140);

  ctx.save();
  const shape: ProductShape3D | ProductId = prod.shape3d ?? prod.id;
  if (shape === ProductId.WeddingBag) {
    // Draw OYO AI wedding bag shape
    ctx.fillStyle = sw.hex;
    ctx.beginPath();
    ctx.roundRect(105, 60, 230, 300, 14);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.strokeRect(122, 76, 196, 268);
    // Die-cut handle
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(175, 82, 90, 26, 13);
    ctx.fill();
    // Rings icon
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(206, 220, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(236, 220, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.font = '700 32px "Amiri", "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ألف مبروك', 220, 168);
    ctx.font = '600 18px "Cairo", sans-serif';
    ctx.fillText('مع أطيب التمنيات والتهاني', 220, 290);
  } else if (prod.id === ProductId.FabricBag) {
    // Cotton / Canvas Tote Bag silhouette with woven shoulder handles
    ctx.strokeStyle = sw.hex === '#FFFFFF' ? '#CBD5E1' : sw.hex;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(220, 128, 58, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(105, 118, 230, 250, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.fillRect(105, 118, 230, 18);
    ctx.font = '800 26px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('كيس قماش كانفاس', 220, 230);
    ctx.font = '600 17px "Cairo", sans-serif';
    ctx.fillText('280 GSM • صديق للبيئة', 220, 270);
  } else if (prod.id === ProductId.WeddingCard) {
    ctx.fillStyle = sw.hex;
    ctx.shadowColor = 'rgba(0,0,0,0.16)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.roundRect(105, 55, 230, 315, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(122, 72, 196, 281);
    ctx.fillStyle = sw.accentHex;
    ctx.font = '700 22px "Amiri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('بسم الله الرحمن الرحيم', 220, 125);
    ctx.fillStyle = isLightColor(sw.hex) ? '#1E293B' : '#FFFFFF';
    ctx.font = '700 28px "Amiri", sans-serif';
    ctx.fillText('دعوة زفاف ملكية', 220, 215);
    ctx.font = '600 16px "Cairo", sans-serif';
    ctx.fillText('تخصيص الاسم والشعار 3D', 220, 260);
  } else if (prod.id === ProductId.TShirt) {
    ctx.fillStyle = sw.hex;
    ctx.beginPath();
    ctx.moveTo(145, 75);
    ctx.lineTo(295, 75);
    ctx.lineTo(370, 145);
    ctx.lineTo(335, 200);
    ctx.lineTo(300, 175);
    ctx.lineTo(300, 360);
    ctx.lineTo(140, 360);
    ctx.lineTo(140, 175);
    ctx.lineTo(105, 200);
    ctx.lineTo(70, 145);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(165, 145, 110, 125);
    ctx.fillStyle = sw.accentHex;
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OYO', 220, 205);
  } else if (prod.id === ProductId.Mug) {
    ctx.strokeStyle = sw.hex === '#FFFFFF' ? '#CBD5E1' : sw.hex;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(315, 225, 45, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(125, 110, 180, 235, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.fillRect(125, 130, 180, 12);
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('شعارك 360°', 215, 235);
  } else if (prod.id === ProductId.Sticker) {
    ctx.beginPath();
    ctx.arc(220, 215, 135, 0, Math.PI * 2);
    ctx.fillStyle = sw.hex;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(220, 215, 118, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = sw.accentHex;
    ctx.stroke();
    ctx.fillStyle = isLightColor(sw.hex) ? '#0F172A' : '#FFFFFF';
    ctx.font = '800 28px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ملصق ضد الماء', 220, 222);
  } else if (prod.id === ProductId.BusinessCard) {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(75, 160, 290, 175, 12);
    ctx.fill();
    ctx.fillStyle = sw.hex;
    ctx.beginPath();
    ctx.roundRect(88, 125, 285, 175, 12);
    ctx.fill();
    ctx.fillStyle = sw.accentHex;
    ctx.fillRect(88, 125, 18, 175);
    ctx.fillStyle = isLightColor(sw.hex) ? '#0F172A' : '#FFFFFF';
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('كرت أعمال VIP', 240, 215);
  } else if (prod.id === ProductId.InvoiceBook) {
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(110, 65, 220, 300, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.fillRect(110, 65, 220, 65);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('فاتورة مبيعات', 220, 105);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    for (let y = 165; y < 330; y += 36) {
      ctx.beginPath();
      ctx.moveTo(130, y);
      ctx.lineTo(310, y);
      ctx.stroke();
    }
  } else if (shape === 'abaya-box') {
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(70, 115, 300, 210, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.fillRect(70, 115, 300, 24);
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(92, 152, 256, 152);
    ctx.fillStyle = isLightColor(sw.hex) ? '#111827' : '#FFFFFF';
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('بوكس عبايات فاخر', 220, 222);
    ctx.fillStyle = sw.accentHex;
    ctx.font = '700 16px "Cairo", sans-serif';
    ctx.fillText('OYO AI', 220, 260);
  } else if (shape === 'shipping-carton') {
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(85, 100, 270, 235, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(85, 100, 270, 42);
    ctx.fillStyle = sw.accentHex;
    ctx.fillRect(204, 100, 32, 85);
    ctx.fillStyle = isLightColor(sw.hex) ? '#111827' : '#FFFFFF';
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('كرتون شحن أبيض', 220, 232);
    ctx.fillStyle = sw.accentHex;
    ctx.font = '700 15px "Cairo", sans-serif';
    ctx.fillText('طباعة الشعار بلون واحد', 220, 270);
  } else if (shape === 'paper-bag') {
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(220, 124, 46, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = isLightColor(sw.hex) ? '#CBD5E1' : '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(105, 120, 230, 245, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('كيس ورق مقوى', 220, 230);
    ctx.font = '600 16px "Cairo", sans-serif';
    ctx.fillText('قاعدة عريضة • OYO AI', 220, 268);
  } else if (shape === 'dress-cover') {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(220, 72, 20, Math.PI * 0.85, Math.PI * 2.1);
    ctx.stroke();
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = isLightColor(sw.hex) ? '#CBD5E1' : '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(115, 115);
    ctx.lineTo(220, 88);
    ctx.lineTo(325, 115);
    ctx.lineTo(325, 375);
    ctx.lineTo(115, 375);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(220, 92);
    ctx.lineTo(220, 372);
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.font = '800 22px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('كفر فساتين وعبايات', 220, 230);
  } else if (shape === 'oud-box') {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(95, 125, 250, 200, 16);
    ctx.fill();
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(112, 110, 216, 175, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sw.accentHex;
    ctx.font = '800 24px "Amiri", "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('علب عود وسبح', 220, 198);
    ctx.font = '700 15px "Cairo", sans-serif';
    ctx.fillText('فوم مخملي • 1000 حبة', 220, 235);
  } else if (shape === 'woven-label') {
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(65, 160, 310, 120, 10);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(80, 174, 280, 92);
    ctx.setLineDash([]);
    ctx.fillStyle = isLightColor(sw.hex) ? '#111827' : '#FFFFFF';
    ctx.font = '800 26px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ليبل قماش مطرز', 220, 228);
  } else if (shape === 'leather-logo') {
    ctx.fillStyle = sw.hex;
    ctx.beginPath();
    ctx.roundRect(80, 150, 280, 140, 24);
    ctx.fill();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(94, 164, 252, 112, 16);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = sw.accentHex;
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('لوقو جلد للعبايات', 220, 228);
  } else if (shape === 'metal-logo') {
    const mGrad = ctx.createLinearGradient(85, 140, 355, 300);
    mGrad.addColorStop(0, sw.accentHex);
    mGrad.addColorStop(0.5, '#FDE68A');
    mGrad.addColorStop(1, sw.accentHex);
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.roundRect(85, 150, 270, 140, 20);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 24px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('لوقو معدن / حديد', 220, 228);
  } else if (shape === 'ribbon-roll') {
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(220, 210, 105, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(220, 210, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sw.hex;
    ctx.fillRect(190, 282, 195, 58);
    ctx.strokeRect(190, 282, 195, 58);
    ctx.fillStyle = sw.accentHex;
    ctx.font = '800 20px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('شرائط 15 متر', 288, 318);
  } else {
    // Billboard
    ctx.fillStyle = '#334155';
    ctx.fillRect(120, 260, 14, 105);
    ctx.fillRect(306, 260, 14, 105);
    ctx.fillStyle = sw.hex;
    ctx.strokeStyle = sw.accentHex;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(55, 100, 330, 165, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isLightColor(sw.hex) ? '#0F172A' : '#FFFFFF';
    ctx.font = '800 30px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('لوحة مضيئة LED', 220, 192);
  }
  ctx.restore();

  return canvas.toDataURL('image/png');
}

/** Generates a tailored 2D studio showcase artwork using a Trend Release's exact Visual Fingerprint */
export function renderTrendReleaseThumbnail(release: TrendScoutRecord): string {
  const primary = release.fingerprint.paletteHexes[0] || '#FAF6EE';
  const accent = release.fingerprint.paletteHexes[1] || '#C99B3B';
  const syntheticProd: ProductDefinition = {
    id: release.targetProductId,
    nameAr: release.productTitleAr,
    categoryId: release.departmentId,
    categoryAr: release.departmentLabelAr,
    badgeAr: `-${release.savingsPercent}%`,
    discountPercent: release.savingsPercent,
    rating: 4.9,
    reviewsCount: 100,
    soldCountLabel: 'إصدار جديد',
    baseUnitPriceYer: release.oyoPriceYer,
    originalUnitPriceYer: release.marketAvgPriceYer,
    stockCount: 500,
    quantities: [100],
    tiers: [],
    defaultQuantity: 100,
    defaultHeadline: release.headlinePreset,
    defaultSubtitle: release.subtitlePreset,
    swatches: [{ nameAr: 'بصمة الإصدار', hex: primary, accentHex: accent }],
    descriptionAr: release.marketingCopyAr,
  };
  return renderProductCardThumbnail(syntheticProd);
}

export class ProductTextureFactory {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  public texture: THREE.CanvasTexture;
  private cachedLogoSrc: string | null = null;
  private cachedLogoImg: HTMLImageElement | null = null;
  private cachedCleanLogoCanvas: HTMLCanvasElement | null = null;
  private loadingLogoSrc: string | null = null;
  private latestState: CustomizationState | null = null;

  constructor(maxAnisotropy = 4) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 1024;
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas for product texture');
    }
    this.ctx = context;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
    this.texture.needsUpdate = true;
  }

  public update(state: CustomizationState): void {
    this.latestState = state;
    if (state.logoDataUrl && state.logoDataUrl !== this.cachedLogoSrc) {
      if (this.loadingLogoSrc !== state.logoDataUrl) {
        const targetSrc = state.logoDataUrl;
        this.loadingLogoSrc = targetSrc;
        const img = new Image();
        img.onload = () => {
          this.cachedLogoSrc = targetSrc;
          this.cachedLogoImg = img;
          this.cachedCleanLogoCanvas = isolateOpaqueLogoToCanvas(img);
          this.loadingLogoSrc = null;
          if (this.latestState && this.latestState.logoDataUrl === targetSrc) {
            this.draw(this.latestState);
          }
        };
        img.onerror = () => {
          if (this.loadingLogoSrc === targetSrc) this.loadingLogoSrc = null;
        };
        img.src = targetSrc;
      }
    } else if (!state.logoDataUrl) {
      this.cachedLogoSrc = null;
      this.cachedLogoImg = null;
      this.cachedCleanLogoCanvas = null;
      this.loadingLogoSrc = null;
    }
    this.draw(state);
  }

  private draw(state: CustomizationState): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const lightBg = isLightColor(state.colorHex);
    const primaryInk = lightBg ? '#18181B' : '#FAF7F0';
    const secondaryInk = lightBg ? '#475569' : '#E2E8F0';

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = state.colorHex;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.035;
    for (let y = 0; y < H; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? '#ffffff' : '#000000';
      ctx.fillRect(0, y, W, 2);
    }
    ctx.restore();

    const prod = PRODUCTS.find((p) => p.id === state.productId);
    const shape: ProductShape3D | ProductId = prod?.shape3d ?? state.productId;

    // Use unified Artwork DesignDocument engine whenever structured fields, logo, or AI placement are active
    const useUnifiedArtworkEngine = Boolean(
      state.placementPlan ||
        state.logoDataUrl ||
        state.storeName ||
        state.addressText ||
        state.phoneText ||
        state.promoText ||
        state.designOptionId
    );

    if (useUnifiedArtworkEngine && shape !== ProductId.InvoiceBook) {
      this.drawUnifiedArtworkTexture(ctx, W, H, state, shape, primaryInk, secondaryInk);
      this.texture.needsUpdate = true;
      return;
    }

    switch (shape) {
      case ProductId.WeddingCard:
        this.drawWeddingCard(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case ProductId.WeddingBag:
        this.drawWeddingBag(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case ProductId.FabricBag:
        this.drawFabricToteBag(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case ProductId.TShirt:
        this.drawApparelOrPrintBadge(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case ProductId.Mug:
        this.drawMugWrap(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case ProductId.Sticker:
        this.drawStickerDesign(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case ProductId.BusinessCard:
        this.drawBusinessCard(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case ProductId.InvoiceBook:
        this.drawInvoiceSheet(ctx, W, H, state);
        break;
      case ProductId.Billboard:
        this.drawBillboardBanner(ctx, W, H, state, primaryInk, secondaryInk);
        break;
      case 'abaya-box':
      case 'shipping-carton':
        this.drawBoxOrCartonArtwork(ctx, W, H, state, primaryInk, secondaryInk, shape, prod?.dimensionsSpec);
        break;
      case 'paper-bag':
        this.drawPaperBagArtwork(ctx, W, H, state, primaryInk, secondaryInk, prod?.dimensionsSpec);
        break;
      case 'dress-cover':
        this.drawDressCoverArtwork(ctx, W, H, state, primaryInk, secondaryInk, prod?.dimensionsSpec);
        break;
      case 'oud-box':
        this.drawOudBoxArtwork(ctx, W, H, state, primaryInk, secondaryInk, prod?.dimensionsSpec);
        break;
      case 'woven-label':
      case 'leather-logo':
      case 'metal-logo':
        this.drawTagOrLogoArtwork(ctx, W, H, state, primaryInk, secondaryInk, shape);
        break;
      case 'ribbon-roll':
        this.drawRibbonArtwork(ctx, W, H, state, primaryInk);
        break;
    }

    this.texture.needsUpdate = true;
  }

  private drawUnifiedArtworkTexture(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    shape: ProductShape3D | ProductId,
    primaryInk: string,
    secondaryInk: string
  ) {
    const doc = buildDesignDocumentFromCustomization(state);
    const effectiveInk = state.inkColorHex || state.accentHex || primaryInk;
    const textInk = state.inkColorHex ? state.inkColorHex : primaryInk;
    const subInk = state.inkColorHex ? state.inkColorHex : secondaryInk;

    // 1. Preserve product-native structural ornaments & finishes behind customer layers
    if (shape === ProductId.Sticker) {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, W * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = state.colorHex;
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.restore();
    } else if (
      shape === ProductId.FabricBag ||
      shape === ProductId.FabricBagNonWoven ||
      shape === ProductId.FabricBagDrawstring
    ) {
      ctx.save();
      ctx.strokeStyle = isLightColor(state.colorHex)
        ? 'rgba(15, 23, 42, 0.045)'
        : 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 2;
      for (let x = 0; x < W; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      ctx.restore();
    } else if (shape === 'metal-logo') {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, effectiveInk);
      grad.addColorStop(0.5, '#FEF3C7');
      grad.addColorStop(1, effectiveInk);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    const activeLogoSource: CanvasImageSource | null = state.approveOpaqueLogoBg
      ? this.cachedLogoImg
      : (this.cachedCleanLogoCanvas ?? this.cachedLogoImg);
    const activeLogoW =
      activeLogoSource === this.cachedCleanLogoCanvas
        ? this.cachedCleanLogoCanvas?.width ?? 1
        : this.cachedLogoImg?.width ?? 1;
    const activeLogoH =
      activeLogoSource === this.cachedCleanLogoCanvas
        ? this.cachedCleanLogoCanvas?.height ?? 1
        : this.cachedLogoImg?.height ?? 1;

    // Optional luxury-pattern repeating monogram backdrop when activeAlternativeId === 'luxury-pattern'
    if (state.activeAlternativeId === 'luxury-pattern') {
      ctx.save();
      ctx.globalAlpha = 0.14;
      for (let py = 90; py < H - 60; py += 165) {
        for (let px = 85; px < W - 60; px += 165) {
          if (activeLogoSource) {
            ctx.drawImage(activeLogoSource, px - 26, py - 26, 52, 52);
          } else {
            ctx.strokeStyle = effectiveInk;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(px, py, 20, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // Border / Ornamental Frame Layer (preserves luxury look & design option style)
    const borderLayer = doc.layers.find((l) => l.type === 'border' && l.visible);
    if (borderLayer && shape !== ProductId.Sticker) {
      const bx = borderLayer.xRatio * W;
      const by = borderLayer.yRatio * H;
      const bw = borderLayer.widthRatio * W;
      const bh = borderLayer.heightRatio * H;
      ctx.save();
      ctx.strokeStyle = effectiveInk;
      ctx.lineWidth = state.designOptionId === 'luxury-framed' ? 11 : 7;
      if (shape === 'woven-label' || shape === 'leather-logo') {
        ctx.setLineDash([18, 12]);
      }
      ctx.strokeRect(bx, by, bw, bh);
      if (state.designOptionId === 'luxury-framed' || shape === ProductId.WeddingCard || shape === 'abaya-box') {
        ctx.lineWidth = 3;
        ctx.strokeRect(bx + 18, by + 18, Math.max(20, bw - 36), Math.max(20, bh - 36));
      }
      ctx.restore();
    }

    // 2. Customer Uploaded Logo Layer (Strictly Locked Content, Placed in Validated Zone)
    const logoLayer = doc.layers.find((l) => l.id === 'layer-logo' && l.visible);
    if (logoLayer) {
      const lx = logoLayer.xRatio * W;
      const ly = logoLayer.yRatio * H;
      const lw = logoLayer.widthRatio * W;
      const lh = logoLayer.heightRatio * H;
      const cx = lx + lw / 2;
      const cy = ly + lh / 2;

      if (activeLogoSource) {
        const fit = Math.min(lw / Math.max(1, activeLogoW), lh / Math.max(1, activeLogoH));
        const drawW = activeLogoW * fit;
        const drawH = activeLogoH * fit;
        ctx.save();
        ctx.drawImage(activeLogoSource, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
        ctx.restore();
      } else {
        this.drawLogo(ctx, cx, cy, Math.min(lw, lh) * 0.85, effectiveInk);
      }
    } else if (shape === ProductId.WeddingBag) {
      // Protective wedding rings emblem when no logo uploaded yet
      ctx.save();
      ctx.strokeStyle = effectiveInk;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(W / 2 - 36, H * 0.25, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2 + 36, H * 0.25, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Shop Name / Headline Layer (Locked Verbatim)
    const headLayer = doc.layers.find((l) => l.id === 'layer-headline' && l.visible);
    if (headLayer && headLayer.text?.trim()) {
      const hx = headLayer.xRatio * W;
      const hy = headLayer.yRatio * H;
      const hw = headLayer.widthRatio * W;
      const hh = headLayer.heightRatio * H;
      const align =
        state.placementPlan?.layers.find((l) => l.id === 'shop_name')?.alignment ?? 'center';
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = align === 'left' ? 'left' : align === 'right' ? 'right' : 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = shape === 'metal-logo' ? '#0F172A' : textInk;
      const fontSize = Math.max(36, Math.min(64, Math.round(hh * 0.44)));
      ctx.font = `800 ${fontSize}px "Cairo", "Amiri", sans-serif`;
      const lines = wrapArabicLines(ctx, headLayer.text.trim(), hw);
      const anchorX = align === 'left' ? hx + 10 : align === 'right' ? hx + hw - 10 : hx + hw / 2;
      const startY = hy + hh / 2 - ((lines.length - 1) * (fontSize * 1.15)) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, anchorX, startY + idx * (fontSize * 1.15), hw);
      });
      ctx.restore();
    }

    // 4. Promotion / Offer Pill Layer (Locked Verbatim)
    const promoLayer = doc.layers.find((l) => l.id === 'layer-promo' && l.visible);
    if (promoLayer && promoLayer.text?.trim()) {
      const px = promoLayer.xRatio * W;
      const py = promoLayer.yRatio * H;
      const pw = promoLayer.widthRatio * W;
      const ph = promoLayer.heightRatio * H;
      ctx.save();
      ctx.fillStyle = effectiveInk;
      ctx.beginPath();
      ctx.roundRect(px, py + ph * 0.08, pw, ph * 0.84, ph * 0.42);
      ctx.fill();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isLightColor(effectiveInk) ? '#0F172A' : '#FFFFFF';
      const fontSize = Math.max(24, Math.min(36, Math.round(ph * 0.45)));
      ctx.font = `800 ${fontSize}px "Cairo", sans-serif`;
      ctx.fillText(promoLayer.text.trim(), px + pw / 2, py + ph / 2, pw - 28);
      ctx.restore();
    }

    // 5. Address Layer (Locked Verbatim)
    const addrLayer = doc.layers.find((l) => l.id === 'layer-subtitle' && l.visible);
    if (addrLayer && addrLayer.text?.trim()) {
      const ax = addrLayer.xRatio * W;
      const ay = addrLayer.yRatio * H;
      const aw = addrLayer.widthRatio * W;
      const ah = addrLayer.heightRatio * H;
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = shape === 'metal-logo' ? '#1E293B' : subInk;
      const fontSize = Math.max(24, Math.min(34, Math.round(ah * 0.36)));
      ctx.font = `600 ${fontSize}px "Cairo", sans-serif`;
      const lines = wrapArabicLines(ctx, addrLayer.text.trim(), aw);
      const startY = ay + ah / 2 - ((lines.length - 1) * (fontSize * 1.15)) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, ax + aw / 2, startY + idx * (fontSize * 1.15), aw);
      });
      ctx.restore();
    }

    // 6. Phone Number Layer (Locked Verbatim with Strict LTR Digit Rendering)
    const phoneLayer = doc.layers.find((l) => l.id === 'layer-phone' && l.visible);
    if (phoneLayer && phoneLayer.text?.trim()) {
      const fx = phoneLayer.xRatio * W;
      const fy = phoneLayer.yRatio * H;
      const fw = phoneLayer.widthRatio * W;
      const fh = phoneLayer.heightRatio * H;
      ctx.save();
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = shape === 'metal-logo' ? '#0F172A' : effectiveInk;
      const fontSize = Math.max(26, Math.min(36, Math.round(fh * 0.42)));
      ctx.font = `800 ${fontSize}px "Cairo", sans-serif`;
      ctx.fillText(phoneLayer.text.trim(), fx + fw / 2, fy + fh / 2, fw - 20);
      ctx.restore();
    }
  }

  private drawLogo(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    maxSize: number,
    accentHex: string
  ) {
    const src = this.cachedCleanLogoCanvas ?? this.cachedLogoImg;
    if (src) {
      const sw = src === this.cachedCleanLogoCanvas ? this.cachedCleanLogoCanvas!.width : this.cachedLogoImg!.width;
      const sh = src === this.cachedCleanLogoCanvas ? this.cachedCleanLogoCanvas!.height : this.cachedLogoImg!.height;
      const ratio = Math.min(maxSize / sw, maxSize / sh);
      const w = sw * ratio;
      const h = sh * ratio;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 14;
      ctx.drawImage(src, cx - w / 2, cy - h / 2, w, h);
      ctx.restore();
    } else {
      ctx.save();
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, maxSize * 0.36, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, maxSize * 0.28, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = accentHex;
      ctx.font = 'bold 44px "Amiri", "Cairo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OYO', cx, cy + 3);
      ctx.restore();
    }
  }

  private drawWeddingBag(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(44, 44, W - 88, H - 88);

    // Interlocking wedding rings graphic for OYO AI wedding bag
    if (!this.cachedLogoImg) {
      ctx.save();
      ctx.strokeStyle = state.accentHex;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(W / 2 - 48, 520, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2 + 48, 520, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      this.drawLogo(ctx, W / 2, 510, 210, state.accentHex);
    }

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '700 84px "Amiri", "Cairo", sans-serif';
    const headlineLines = wrapArabicLines(ctx, state.headline || 'ألف مبروك', W - 180);
    headlineLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, 260 + idx * 82);
    });

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 34px "Cairo", sans-serif';
    const subLines = wrapArabicLines(ctx, state.subtitle, W - 200);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, 740 + idx * 50);
    });
  }

  private drawFabricToteBag(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    // Organic canvas weave subtle crosshatch
    ctx.save();
    ctx.strokeStyle = isLightColor(state.colorHex)
      ? 'rgba(15, 23, 42, 0.045)'
      : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(56, 56, W - 112, H - 112);

    this.drawLogo(ctx, W / 2, 320, 220, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 62px "Cairo", sans-serif';
    const headlineLines = wrapArabicLines(ctx, state.headline || 'علامتك المستدامة', W - 180);
    headlineLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, 540 + idx * 74);
    });

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 32px "Cairo", sans-serif';
    const subLines = wrapArabicLines(ctx, state.subtitle, W - 200);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, 740 + idx * 46);
    });

    ctx.fillStyle = state.accentHex;
    ctx.font = '700 24px "Cairo", sans-serif';
    ctx.fillText('100% قطن كانفاس 280 GSM — صديق للبيئة', W / 2, H - 95);
  }

  private drawWeddingCard(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.lineWidth = 3;
    ctx.strokeRect(68, 68, W - 136, H - 136);

    const corners = [
      [78, 78],
      [W - 78, 78],
      [78, H - 78],
      [W - 78, H - 78],
    ];
    ctx.fillStyle = state.accentHex;
    for (const [x, y] of corners) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-10, -10, 20, 20);
      ctx.restore();
    }

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = state.accentHex;
    ctx.font = '700 36px "Amiri", "Cairo", sans-serif';
    ctx.fillText('بسم الله الرحمن الرحيم', W / 2, 145);

    this.drawLogo(ctx, W / 2, 285, 175, state.accentHex);

    ctx.fillStyle = primaryInk;
    ctx.font = '700 58px "Amiri", "Cairo", sans-serif';
    const headlineLines = wrapArabicLines(ctx, state.headline || 'أفراحنا العامرة', W - 200);
    headlineLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, 470 + idx * 72);
    });

    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(W * 0.25, 650);
    ctx.lineTo(W * 0.75, 650);
    ctx.stroke();

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 32px "Cairo", sans-serif';
    const subLines = wrapArabicLines(ctx, state.subtitle, W - 220);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, 720 + idx * 48);
    });

    ctx.fillStyle = state.accentHex;
    ctx.font = '700 26px "Cairo", sans-serif';
    ctx.fillText('✦ تصميم مخصص — OYO AI ✦', W / 2, H - 108);
  }

  private drawApparelOrPrintBadge(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    ctx.save();
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(110, 130, W - 220, H - 260, 48);
    ctx.stroke();
    ctx.restore();

    this.drawLogo(ctx, W / 2, 340, 250, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 58px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline, W - 280);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 575 + i * 70));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 32px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle, W - 300);
    sub.forEach((l, i) => ctx.fillText(l, W / 2, 750 + i * 44));
  }

  private drawMugWrap(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    ctx.fillStyle = state.accentHex;
    ctx.fillRect(0, 70, W, 18);
    ctx.fillRect(0, H - 88, W, 18);

    this.drawLogo(ctx, W / 2, 310, 230, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 54px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline, W - 180);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 540 + i * 68));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 30px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle, W - 200);
    sub.forEach((l, i) => ctx.fillText(l, W / 2, 730 + i * 44));
  }

  private drawStickerDesign(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = state.colorHex;
    ctx.fill();
    ctx.lineWidth = 16;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(W / 2, H / 2, W * 0.4, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = state.accentHex;
    ctx.stroke();
    ctx.restore();

    this.drawLogo(ctx, W / 2, 320, 220, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 52px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline, W - 280);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 535 + i * 62));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 28px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle, W - 310);
    sub.forEach((l, i) => ctx.fillText(l, W / 2, 700 + i * 40));
  }

  private drawBusinessCard(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    ctx.fillStyle = state.accentHex;
    ctx.fillRect(0, 0, 52, H);
    ctx.fillRect(68, 0, 10, H);

    this.drawLogo(ctx, W * 0.25, H * 0.48, 220, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 58px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline, W * 0.52);
    lines.forEach((l, i) => ctx.fillText(l, W - 85, 330 + i * 74));

    ctx.fillStyle = state.accentHex;
    ctx.fillRect(W * 0.42, 500, W * 0.5, 4);

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 32px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle, W * 0.54);
    sub.forEach((l, i) => ctx.fillText(l, W - 85, 575 + i * 48));
  }

  private drawInvoiceSheet(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState
  ) {
    ctx.fillStyle = state.colorHex;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = state.accentHex;
    ctx.fillRect(40, 40, W - 80, 190);

    this.drawLogo(ctx, 155, 135, 130, '#FFFFFF');

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 44px "Cairo", sans-serif';
    ctx.fillText(state.headline || 'فاتورة مبيعات', W - 75, 115);
    ctx.font = '600 24px "Cairo", sans-serif';
    ctx.fillText(state.subtitle || 'دفتر فواتير يدوي مرقم ومكربن', W - 75, 175);

    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 265, W - 96, 590);

    ctx.fillStyle = state.accentHex + '22';
    ctx.fillRect(48, 265, W - 96, 68);
    ctx.fillStyle = '#1E293B';
    ctx.font = '700 28px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('البيان / الصنف', 670, 308);
    ctx.fillText('الكمية', 360, 308);
    ctx.fillText('الإجمالي', 165, 308);

    for (let r = 1; r <= 7; r++) {
      const y = 265 + r * 74;
      ctx.beginPath();
      ctx.moveTo(48, y);
      ctx.lineTo(W - 48, y);
      ctx.stroke();
    }
    [450, 270].forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(x, 265);
      ctx.lineTo(x, 855);
      ctx.stroke();
    });

    ctx.fillStyle = state.accentHex;
    ctx.font = '700 30px "Cairo", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('No. 000101', 60, 935);
    ctx.textAlign = 'right';
    ctx.fillText('توقيع المستلم: ...........................', W - 60, 935);
  }

  private drawBillboardBanner(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string
  ) {
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 18;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    this.drawLogo(ctx, W * 0.22, H / 2, 260, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 68px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline, W * 0.56);
    lines.forEach((l, i) => ctx.fillText(l, W - 85, 350 + i * 86));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 34px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle, W * 0.56);
    sub.forEach((l, i) => ctx.fillText(l, W - 85, 620 + i * 50));

    ctx.fillStyle = state.accentHex;
    ctx.fillRect(W - 480, H - 150, 395, 56);
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 28px "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('اطلب الآن • OYO AI', W - 282, H - 113);
  }

  private drawBoxOrCartonArtwork(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string,
    kind: 'abaya-box' | 'shipping-carton',
    dimSpec?: string
  ) {
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = kind === 'abaya-box' ? 12 : 8;
    ctx.strokeRect(46, 46, W - 92, H - 92);

    if (kind === 'abaya-box') {
      ctx.lineWidth = 3;
      ctx.strokeRect(72, 72, W - 144, H - 144);
    } else {
      // Shipping carton handling icons & barcode accent at bottom corners
      ctx.fillStyle = state.accentHex;
      ctx.fillRect(72, 72, 160, 14);
      ctx.fillRect(W - 232, 72, 160, 14);
    }

    this.drawLogo(ctx, W / 2, 290, 210, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 62px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline || 'علامتك التجارية', W - 180);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 515 + i * 76));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 32px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle || dimSpec || 'طباعة شعار لون واحد', W - 200);
    sub.forEach((l, i) => ctx.fillText(l, W / 2, 720 + i * 48));

    ctx.fillStyle = state.accentHex;
    ctx.font = '700 24px "Cairo", sans-serif';
    ctx.fillText(dimSpec || 'تغليف فاخر • OYO AI', W / 2, H - 96);
  }

  private drawPaperBagArtwork(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string,
    dimSpec?: string
  ) {
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(54, 54, W - 108, H - 108);

    this.drawLogo(ctx, W / 2, 310, 220, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 64px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline || 'علامتك التجارية', W - 180);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 540 + i * 76));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 32px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle || 'أكياس ورق مقوى فاخرة', W - 200);
    sub.forEach((l, i) => ctx.fillText(l, W / 2, 745 + i * 46));

    ctx.fillStyle = state.accentHex;
    ctx.font = '700 24px "Cairo", sans-serif';
    ctx.fillText(dimSpec || 'طباعة خاصة • OYO AI', W / 2, H - 95);
  }

  private drawDressCoverArtwork(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string,
    dimSpec?: string
  ) {
    // Center vertical zipper track look
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 8;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(W / 2, 40);
    ctx.lineTo(W / 2, H - 40);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = state.colorHex;
    ctx.fillRect(140, 220, W - 280, 560);
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(140, 220, W - 280, 560);

    this.drawLogo(ctx, W / 2, 360, 190, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '700 54px "Amiri", "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline || 'كفر عبايات وفساتين', W - 320);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 535 + i * 68));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 28px "Cairo", sans-serif';
    ctx.fillText(dimSpec || 'مقاس طويل 160×70 سم • سحاب كامل', W / 2, 725);
  }

  private drawOudBoxArtwork(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string,
    dimSpec?: string
  ) {
    ctx.strokeStyle = state.accentHex;
    ctx.lineWidth = 14;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.lineWidth = 4;
    ctx.strokeRect(76, 76, W - 152, H - 152);

    this.drawLogo(ctx, W / 2, 300, 200, state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '700 62px "Amiri", "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline || 'عود ومسك النخبة', W - 200);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 515 + i * 74));

    ctx.fillStyle = secondaryInk;
    ctx.font = '600 30px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle || dimSpec || 'إسفنج مخملي • 1000 حبة', W - 220);
    sub.forEach((l, i) => ctx.fillText(l, W / 2, 710 + i * 44));

    ctx.fillStyle = state.accentHex;
    ctx.font = '700 24px "Cairo", sans-serif';
    ctx.fillText('✦ تصميم مخصص — OYO AI ✦', W / 2, H - 102);
  }

  private drawTagOrLogoArtwork(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string,
    secondaryInk: string,
    shape: 'woven-label' | 'leather-logo' | 'metal-logo'
  ) {
    if (shape === 'metal-logo') {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, state.accentHex);
      grad.addColorStop(0.5, '#FEF3C7');
      grad.addColorStop(1, state.accentHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.save();
    ctx.strokeStyle = shape === 'metal-logo' ? '#0F172A' : state.accentHex;
    ctx.lineWidth = 10;
    if (shape !== 'metal-logo') {
      ctx.setLineDash([20, 14]);
    }
    ctx.strokeRect(56, 56, W - 112, H - 112);
    ctx.restore();

    const textColor = shape === 'metal-logo' ? '#0F172A' : primaryInk;
    const subColor = shape === 'metal-logo' ? '#1E293B' : secondaryInk;

    this.drawLogo(ctx, W * 0.28, H / 2, 220, shape === 'metal-logo' ? '#0F172A' : state.accentHex);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = textColor;
    ctx.font = '800 62px "Cairo", sans-serif';
    const lines = wrapArabicLines(ctx, state.headline || 'شعارك الفاخر', W * 0.52);
    lines.forEach((l, i) => ctx.fillText(l, W - 90, 420 + i * 74));

    ctx.fillStyle = subColor;
    ctx.font = '600 30px "Cairo", sans-serif';
    const sub = wrapArabicLines(ctx, state.subtitle || 'تصميم مخصص • OYO AI', W * 0.52);
    sub.forEach((l, i) => ctx.fillText(l, W - 90, 620 + i * 44));
  }

  private drawRibbonArtwork(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    state: CustomizationState,
    primaryInk: string
  ) {
    // Satin sheen bands
    ctx.fillStyle = state.accentHex;
    ctx.fillRect(0, 36, W, 22);
    ctx.fillRect(0, H - 58, W, 22);

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = primaryInk;
    ctx.font = '800 72px "Cairo", sans-serif';
    const label = `${state.headline || 'علامتك التجارية'}  ✦  ${state.headline || 'OYO AI'}`;
    ctx.fillText(label, W / 2, H * 0.44);

    ctx.fillStyle = state.accentHex;
    ctx.font = '700 36px "Cairo", sans-serif';
    ctx.fillText(state.subtitle || 'لفة 15 متر • طباعة متواصلة', W / 2, H * 0.66);
  }

  public dispose() {
    this.texture.dispose();
  }
}
