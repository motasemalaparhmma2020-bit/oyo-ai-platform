import type { DesignDocument, PrintSideId, PrintTemplateSpec } from '../types.ts';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isSafeDataImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  return /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(url.trim());
}

export function generatePrintableSvg(
  doc: DesignDocument,
  template: PrintTemplateSpec,
  options?: {
    side?: PrintSideId;
    includeGuides?: boolean;
  }
): string {
  const targetSideId = options?.side ?? doc.activeSide;
  const side =
    template.sides.find((s) => s.id === targetSideId) ?? template.sides[0];
  const includeGuides = options?.includeGuides ?? true;

  const bleed = side.bleedMm;
  const totalWidth = Math.round((side.widthMm + bleed * 2) * 100) / 100;
  const totalHeight = Math.round((side.heightMm + bleed * 2) * 100) / 100;
  const trimX = bleed;
  const trimY = bleed;
  const trimW = side.widthMm;
  const trimH = side.heightMm;

  const scaleFactor = Math.max(0.45, Math.min(2.8, Math.min(trimW, trimH) / 100));
  const headlineSizeMm = Math.round(7.5 * scaleFactor * 10) / 10;
  const subtitleSizeMm = Math.round(4.1 * scaleFactor * 10) / 10;
  const strokeW = Math.round(0.65 * scaleFactor * 100) / 100;

  const artworkParts: string[] = [];

  // Layer 1: Accent Border within Trim Area
  const borderLayer = doc.layers.find((l) => l.type === 'border' && l.visible);
  if (borderLayer) {
    const bx = trimX + borderLayer.xRatio * trimW;
    const by = trimY + borderLayer.yRatio * trimH;
    const bw = borderLayer.widthRatio * trimW;
    const bh = borderLayer.heightRatio * trimH;
    const rx = Math.round(Math.min(bw, bh) * 0.03 * 10) / 10;
    artworkParts.push(
      `    <rect id="layer-border" x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${bw.toFixed(2)}" height="${bh.toFixed(2)}" rx="${rx}" fill="none" stroke="${escapeXml(doc.accentHex)}" stroke-width="${strokeW}" />`
    );
  }

  // Layer 2: Uploaded Logo (Embedded Base64 Image in physical mm box)
  const logoLayer = doc.layers.find((l) => l.type === 'image' && l.visible && isSafeDataImageUrl(l.imageDataUrl));
  if (logoLayer && logoLayer.imageDataUrl) {
    const lx = trimX + logoLayer.xRatio * trimW;
    const ly = trimY + logoLayer.yRatio * trimH;
    const lw = logoLayer.widthRatio * trimW;
    const lh = logoLayer.heightRatio * trimH;
    artworkParts.push(
      `    <image id="layer-logo" x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${lw.toFixed(2)}" height="${lh.toFixed(2)}" preserveAspectRatio="xMidYMid meet" href="${logoLayer.imageDataUrl}" />`
    );
  }

  // Layer 3: Headline / Store Name Text
  const headlineLayer = doc.layers.find((l) => l.id === 'layer-headline' && l.visible);
  if (headlineLayer && headlineLayer.text?.trim()) {
    const cx = trimX + (headlineLayer.xRatio + headlineLayer.widthRatio / 2) * trimW;
    const cy = trimY + (headlineLayer.yRatio + headlineLayer.heightRatio * 0.65) * trimH;
    artworkParts.push(
      `    <text id="layer-headline" x="${cx.toFixed(2)}" y="${cy.toFixed(2)}" text-anchor="middle" direction="rtl" unicode-bidi="plaintext" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="${headlineSizeMm}" font-weight="700" fill="${escapeXml(headlineLayer.colorHex || doc.accentHex)}">${escapeXml(headlineLayer.text.trim())}</text>`
    );
  }

  // Layer 3b: Promotion / Offer Pill
  const promoLayer = doc.layers.find((l) => l.id === 'layer-promo' && l.visible);
  if (promoLayer && promoLayer.text?.trim()) {
    const px = trimX + promoLayer.xRatio * trimW;
    const py = trimY + promoLayer.yRatio * trimH;
    const pw = promoLayer.widthRatio * trimW;
    const ph = promoLayer.heightRatio * trimH;
    const cx = px + pw / 2;
    const cy = py + ph * 0.65;
    const promoFontSize = Math.round(subtitleSizeMm * 0.95 * 10) / 10;
    artworkParts.push(
      `    <g id="layer-promo"><rect x="${px.toFixed(2)}" y="${py.toFixed(2)}" width="${pw.toFixed(2)}" height="${ph.toFixed(2)}" rx="${(ph * 0.45).toFixed(2)}" fill="${escapeXml(promoLayer.colorHex || doc.accentHex)}" fill-opacity="0.16" stroke="${escapeXml(promoLayer.colorHex || doc.accentHex)}" stroke-width="${Math.max(0.25, strokeW * 0.65).toFixed(2)}" /><text x="${cx.toFixed(2)}" y="${cy.toFixed(2)}" text-anchor="middle" direction="rtl" unicode-bidi="plaintext" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="${promoFontSize}" font-weight="700" fill="${escapeXml(promoLayer.colorHex || doc.accentHex)}">${escapeXml(promoLayer.text.trim())}</text></g>`
    );
  }

  // Layer 4: Address / Subtitle Text
  const subtitleLayer = doc.layers.find((l) => l.id === 'layer-subtitle' && l.visible);
  if (subtitleLayer && subtitleLayer.text?.trim()) {
    const cx = trimX + (subtitleLayer.xRatio + subtitleLayer.widthRatio / 2) * trimW;
    const cy = trimY + (subtitleLayer.yRatio + subtitleLayer.heightRatio * 0.6) * trimH;
    artworkParts.push(
      `    <text id="layer-subtitle" x="${cx.toFixed(2)}" y="${cy.toFixed(2)}" text-anchor="middle" direction="rtl" unicode-bidi="plaintext" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="${subtitleSizeMm}" font-weight="500" opacity="0.92" fill="${escapeXml(subtitleLayer.colorHex || doc.accentHex)}">${escapeXml(subtitleLayer.text.trim())}</text>`
    );
  }

  // Layer 5: Phone Number (Locked Verbatim with LTR Digit Isolation)
  const phoneLayer = doc.layers.find((l) => l.id === 'layer-phone' && l.visible);
  if (phoneLayer && phoneLayer.text?.trim()) {
    const cx = trimX + (phoneLayer.xRatio + phoneLayer.widthRatio / 2) * trimW;
    const cy = trimY + (phoneLayer.yRatio + phoneLayer.heightRatio * 0.62) * trimH;
    artworkParts.push(
      `    <text id="layer-phone" x="${cx.toFixed(2)}" y="${cy.toFixed(2)}" text-anchor="middle" direction="ltr" unicode-bidi="isolate" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="${subtitleSizeMm}" font-weight="700" fill="${escapeXml(phoneLayer.colorHex || doc.accentHex)}">${escapeXml(phoneLayer.text.trim())}</text>`
    );
  }

  // Optional Non-Printing Guides Group (Trim, Safe Area, Fold Lines)
  let guidesGroup = '';
  if (includeGuides) {
    const safeX = trimX + side.safeMarginMm;
    const safeY = trimY + side.safeMarginMm;
    const safeW = Math.max(4, trimW - side.safeMarginMm * 2);
    const safeH = Math.max(4, trimH - side.safeMarginMm * 2);
    const guideStroke = Math.max(0.25, Math.round(scaleFactor * 0.35 * 100) / 100);
    const dashLen = Math.max(1.2, Math.round(scaleFactor * 2.2 * 10) / 10);

    const foldEls = (side.foldLinesMm ?? [])
      .map((fl) => {
        if (fl.axis === 'y') {
          const y = trimY + fl.offsetMm;
          return `    <line x1="${trimX.toFixed(2)}" y1="${y.toFixed(2)}" x2="${(trimX + trimW).toFixed(2)}" y2="${y.toFixed(2)}" stroke="#F59E0B" stroke-width="${guideStroke}" stroke-dasharray="${dashLen} ${dashLen}" />`;
        }
        const x = trimX + fl.offsetMm;
        return `    <line x1="${x.toFixed(2)}" y1="${trimY.toFixed(2)}" x2="${x.toFixed(2)}" y2="${(trimY + trimH).toFixed(2)}" stroke="#F59E0B" stroke-width="${guideStroke}" stroke-dasharray="${dashLen} ${dashLen}" />`;
      })
      .join('\n');

    guidesGroup = `
  <g id="oyoprint-guides" data-non-printing="true">
    <!-- Trim Cut Line (Cyan) -->
    <rect x="${trimX.toFixed(2)}" y="${trimY.toFixed(2)}" width="${trimW.toFixed(2)}" height="${trimH.toFixed(2)}" fill="none" stroke="#00A8E8" stroke-width="${guideStroke}" stroke-dasharray="${dashLen} ${(dashLen * 0.6).toFixed(2)}" />
    <!-- Safe Margin Area (Green) -->
    <rect x="${safeX.toFixed(2)}" y="${safeY.toFixed(2)}" width="${safeW.toFixed(2)}" height="${safeH.toFixed(2)}" fill="none" stroke="#16A34A" stroke-width="${guideStroke}" stroke-dasharray="${(dashLen * 0.7).toFixed(2)} ${(dashLen * 0.7).toFixed(2)}" />
${foldEls}
  </g>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}mm" height="${totalHeight}mm" viewBox="0 0 ${totalWidth} ${totalHeight}" data-product-id="${escapeXml(doc.productId)}" data-side="${escapeXml(side.id)}" data-template-version="${escapeXml(template.templateVersion)}">
  <title>${escapeXml(doc.productId)} - ${escapeXml(side.labelAr)} (${trimW}x${trimH}mm + ${bleed}mm bleed)</title>
  <g id="oyoprint-bleed">
    <rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="${escapeXml(doc.backgroundHex)}" />
  </g>
  <g id="oyoprint-artwork">
${artworkParts.join('\n')}
  </g>${guidesGroup}
</svg>`;
}
