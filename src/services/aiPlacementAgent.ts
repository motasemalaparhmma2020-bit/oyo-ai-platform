import { PRODUCTS } from '../constants.ts';
import type {
  AIPlacementPlan,
  CustomizationState,
  DesignOptionPreset,
  DesignOptionPresetId,
  PlacementLayerInstruction,
  PrintTemplateSpec,
  PrintZoneId,
} from '../types.ts';

interface LayerBox {
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

export function boxesOverlap(a: LayerBox, b: LayerBox, margin = 0.012): boolean {
  const ax2 = a.xRatio + a.widthRatio;
  const ay2 = a.yRatio + a.heightRatio;
  const bx2 = b.xRatio + b.widthRatio;
  const by2 = b.yRatio + b.heightRatio;
  return !(
    ax2 + margin <= b.xRatio ||
    bx2 + margin <= a.xRatio ||
    ay2 + margin <= b.yRatio ||
    by2 + margin <= a.yRatio
  );
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function resolveActiveTexts(cust: CustomizationState) {
  const storeName = (cust.storeName ?? cust.headline ?? '').trim();
  const businessActivityText = (cust.businessActivityText ?? '').trim();
  const addressText = (cust.addressText ?? '').trim();
  const phoneText = (cust.phoneText ?? '').trim();
  const promoText = (cust.promoText ?? '').trim();
  const legacySubtitle = (cust.subtitle ?? '').trim();
  return {
    storeName,
    businessActivityText,
    addressText: addressText || (!phoneText ? legacySubtitle : ''),
    phoneText,
    promoText,
  };
}

export async function createCompactLogoThumbnailForAi(
  dataUrl: string | null | undefined,
  maxDim = 256
): Promise<string | null> {
  if (!dataUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (!w || !h) {
        resolve(null);
        return;
      }
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const tw = Math.max(32, Math.round(w * scale));
      const th = Math.max(32, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.clearRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);
      try {
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function pickRecommendedDesignPresetId(cust: CustomizationState): DesignOptionPresetId {
  if (cust.designOptionId) return cust.designOptionId;
  if (cust.logoAnalysis?.orientation === 'wide') return 'modern-editorial';
  if ((cust.promoText ?? '').trim().length > 0) return 'luxury-framed';
  return 'classic-centered';
}

export function validateAndClampPlacementLayout(
  rawPlan: Partial<AIPlacementPlan> & { layers?: PlacementLayerInstruction[] },
  cust: CustomizationState,
  template: PrintTemplateSpec
): AIPlacementPlan {
  const side =
    template.sides.find((s) => s.id === (cust.activeSide ?? template.sides[0].id)) ??
    template.sides[0];

  const minX = clamp(side.safeMarginMm / side.widthMm, 0.04, 0.14);
  const maxX = 1 - minX;
  const foldTopRatio =
    side.foldLinesMm && side.foldLinesMm.length > 0
      ? clamp((side.foldLinesMm[0].offsetMm + 8) / side.heightMm, 0.08, 0.28)
      : 0;
  const minY = Math.max(clamp(side.safeMarginMm / side.heightMm, 0.05, 0.14), foldTopRatio);
  const maxY = 1 - clamp(side.safeMarginMm / side.heightMm, 0.05, 0.14);

  const presetId: DesignOptionPresetId =
    rawPlan.designOptionId &&
    template.designPresets.some((p) => p.id === rawPlan.designOptionId)
      ? rawPlan.designOptionId
      : pickRecommendedDesignPresetId(cust);
  const preset: DesignOptionPreset =
    template.designPresets.find((p) => p.id === presetId) ?? template.designPresets[0];

  const fixes: string[] = Array.isArray(rawPlan.validationFixesAr)
    ? [...rawPlan.validationFixesAr]
    : [];

  const texts = resolveActiveTexts(cust);
  const incomingLayers = Array.isArray(rawPlan.layers) ? rawPlan.layers : [];

  const requiredIds: PlacementLayerInstruction['id'][] = [];
  if (cust.logoDataUrl) requiredIds.push('customer_logo');
  if (texts.storeName) requiredIds.push('shop_name');
  if (texts.promoText) requiredIds.push('promo_badge');
  if (texts.addressText) requiredIds.push('address_line');
  if (texts.phoneText) requiredIds.push('phone_line');

  const slotForId: Record<
    PlacementLayerInstruction['id'],
    Exclude<PrintZoneId, 'ornament_zone'>
  > = {
    customer_logo: 'logo_zone',
    shop_name: 'title_zone',
    promo_badge: 'promo_zone',
    address_line: 'address_zone',
    phone_line: 'contact_zone',
  };

  const sourceForId: Record<
    PlacementLayerInstruction['id'],
    PlacementLayerInstruction['source']
  > = {
    customer_logo: 'original_upload',
    shop_name: 'customer_text',
    promo_badge: 'customer_promo',
    address_line: 'customer_address',
    phone_line: 'customer_phone',
  };

  const onlyLogoPresent =
    Boolean(cust.logoDataUrl) &&
    !texts.storeName &&
    !texts.promoText &&
    !texts.addressText &&
    !texts.phoneText;
  const textOnlyNoLogo = !cust.logoDataUrl;
  const isLandscapeSubstrate = side.widthMm / Math.max(1, side.heightMm) >= 1.45;
  const validatedLayers: PlacementLayerInstruction[] = [];

  for (const id of requiredIds) {
    const defaultSlot = slotForId[id];
    const presetSlot = preset.slotLayout[defaultSlot];
    const candidate = incomingLayers.find((l) => l.id === id);

    const slot =
      candidate?.slot && preset.slotLayout[candidate.slot]
        ? candidate.slot
        : defaultSlot;
    const zoneRect = template.printZones[slot] ?? template.printZones[defaultSlot];
    const basePlacement = preset.slotLayout[slot] ?? presetSlot;

    const requestedScale =
      typeof candidate?.scale === 'number' && Number.isFinite(candidate.scale)
        ? candidate.scale
        : basePlacement.maxScale;
    let clampedScale = clamp(requestedScale, 0.45, 1.0);

    let w = clamp(
      (candidate?.widthRatio ?? basePlacement.widthRatio) *
        (id === 'customer_logo' ? clampedScale / Math.max(0.5, basePlacement.maxScale) : 1),
      0.16,
      maxX - minX
    );
    let h = clamp(
      (candidate?.heightRatio ?? basePlacement.heightRatio) *
        (id === 'customer_logo' ? clampedScale / Math.max(0.5, basePlacement.maxScale) : 1),
      0.06,
      maxY - minY
    );

    if (id === 'customer_logo') {
      if (onlyLogoPresent) {
        // Hero-center the uploaded artwork naturally across the main focal area
        w = clamp((maxX - minX) * 0.72, 0.28, maxX - minX);
        h = clamp((maxY - minY) * 0.62, 0.24, maxY - minY);
      }
      if (cust.logoAnalysis) {
        const ar = cust.logoAnalysis.aspectRatio || 1;
        if (ar >= 1.35) {
          w = Math.min(maxX - minX, Math.max(w, zoneRect.widthRatio * (onlyLogoPresent ? 0.96 : 0.9)));
          h = clamp(w / ar, 0.09, onlyLogoPresent ? maxY - minY : zoneRect.heightRatio);
        } else if (ar <= 0.78) {
          h = Math.min(onlyLogoPresent ? (maxY - minY) * 0.72 : zoneRect.heightRatio, Math.max(h, 0.16));
          w = clamp(h * ar, 0.14, maxX - minX);
        }
        if (
          cust.logoAnalysis.estimatedDpiAtPrintZone > 0 &&
          cust.logoAnalysis.estimatedDpiAtPrintZone < side.minDpi
        ) {
          const shrink = clamp(cust.logoAnalysis.estimatedDpiAtPrintZone / side.minDpi, 0.68, 0.94);
          w = Math.max(0.16, w * shrink);
          h = Math.max(0.1, h * shrink);
          clampedScale = round3(clampedScale * shrink);
          fixes.push('تم ضبط حجم الشعار تلقائياً للحفاظ على أعلى حدة طباعة ممكنة ضمن المساحة الآمنة.');
        }
      }
    } else if (id === 'shop_name' && texts.storeName.length > 22) {
      // Allow wider comfortable width for longer Arabic business names
      w = clamp(Math.max(w, (maxX - minX) * 0.92), 0.22, maxX - minX);
      h = clamp(Math.max(h, isLandscapeSubstrate ? 0.18 : 0.14), 0.08, maxY - minY);
    }

    const align = candidate?.alignment ?? basePlacement.alignment ?? 'center';
    let x = candidate?.xRatio ?? basePlacement.xRatio;
    if (align === 'center' && candidate?.xRatio === undefined) {
      x = onlyLogoPresent
        ? minX + (maxX - minX - w) / 2
        : basePlacement.xRatio + (basePlacement.widthRatio - w) / 2;
    }

    // Clamp strictly inside safe print area [minX..maxX, minY..maxY]
    if (w > maxX - minX) {
      w = maxX - minX;
      fixes.push(`تم تقليص عرض عنصر "${id}" ليتوافق مع حدود هامش الأمان.`);
    }
    if (h > maxY - minY) {
      h = maxY - minY;
      fixes.push(`تم تقليص ارتفاع عنصر "${id}" ليتوافق مع حدود هامش الأمان.`);
    }

    const origX = x;
    let y = candidate?.yRatio ?? basePlacement.yRatio;
    if (id === 'customer_logo' && onlyLogoPresent && candidate?.yRatio === undefined) {
      y = minY + (maxY - minY - h) * 0.44;
    } else if (id === 'shop_name' && textOnlyNoLogo && candidate?.yRatio === undefined) {
      // Reclaim upper logo focal area cleanly when no logo is present
      y = Math.max(minY, Math.min(y, minY + (maxY - minY) * 0.24));
    }
    const origY = y;

    x = clamp(x, minX, maxX - w);
    y = clamp(y, minY, maxY - h);

    if (Math.abs(x - origX) > 0.01 || Math.abs(y - origY) > 0.01) {
      fixes.push(`تم تصحيح موضع "${id}" ليبقى بالكامل داخل منطقة الطباعة المعتمدة.`);
    }

    validatedLayers.push({
      id,
      source: sourceForId[id],
      slot,
      xRatio: round3(x),
      yRatio: round3(y),
      widthRatio: round3(w),
      heightRatio: round3(h),
      scale: round3(clampedScale),
      alignment: align,
      locked_content: true,
    });
  }

  // Deterministic 2D AABB Collision Check & Auto-Separation
  let overlapDetected = false;
  for (let i = 0; i < validatedLayers.length; i++) {
    for (let j = i + 1; j < validatedLayers.length; j++) {
      const top = validatedLayers[i];
      const bot = validatedLayers[j];
      if (boxesOverlap(top, bot, 0.008)) {
        overlapDetected = true;
        // Shift lower element cleanly downward or shrink upper height
        const neededY = top.yRatio + top.heightRatio + 0.018;
        if (neededY + bot.heightRatio <= maxY) {
          bot.yRatio = round3(neededY);
        } else {
          // Compress vertically while preserving bounds
          const availableSpan = maxY - top.yRatio - 0.018;
          if (availableSpan > 0.14) {
            top.heightRatio = round3(Math.max(0.06, top.heightRatio * 0.8));
            bot.yRatio = round3(clamp(top.yRatio + top.heightRatio + 0.016, minY, maxY - bot.heightRatio));
          }
        }
        fixes.push(`تم اكتشاف تداخل بين (${top.id}) و(${bot.id}) ومعالجته تلقائياً داخل منطقة الأمان.`);
      }
    }
  }

  // Verify no remaining overlaps after auto-separation
  let remainingOverlap = false;
  for (let i = 0; i < validatedLayers.length; i++) {
    for (let j = i + 1; j < validatedLayers.length; j++) {
      if (boxesOverlap(validatedLayers[i], validatedLayers[j], 0.002)) {
        remainingOverlap = true;
      }
    }
  }

  return {
    template_id: `${template.productId}_${side.id}_v${template.templateVersion}`,
    background: 'fixed_white',
    preserve_product: true,
    designOptionId: preset.id,
    sourceEngine: rawPlan.sourceEngine ?? 'smart-layout-rules',
    reasoningAr:
      rawPlan.reasoningAr ||
      `توزيع معتمد بنمط "${preset.labelAr}" مع الحفاظ الكامل على شكل المنتج وخلفية الاستوديو البيضاء ونصوص العميل حرفياً.`,
    layers: validatedLayers,
    validation_required: true,
    validationPassed: !remainingOverlap,
    validationFixesAr: Array.from(new Set(fixes)),
    overlapDetected,
    updatedAt: new Date().toISOString(),
  };
}

export function generateDeterministicPlacementPlan(
  cust: CustomizationState,
  template: PrintTemplateSpec
): AIPlacementPlan {
  const presetId = pickRecommendedDesignPresetId(cust);
  const preset =
    template.designPresets.find((p) => p.id === presetId) ?? template.designPresets[0];

  const isWide = cust.logoAnalysis?.orientation === 'wide';
  const orientationNote = cust.logoDataUrl
    ? isWide
      ? 'تم اكتشاف شعار عريض وموازنة عرضه داخل منطقة الشعار العليا مع ترحيل النصوص للأسفل.'
      : 'تم توسيط الشعار المرفوع داخل منطقة الطباعة العليا وتوزيع الاسم والعنوان والهاتف أسفله بتوازن بصري.'
    : 'توزيع متوازن لعناصر الهوية النصية والعنوان والهاتف ضمن مناطق الطباعة المعتمدة.';

  return validateAndClampPlacementLayout(
    {
      designOptionId: preset.id,
      sourceEngine: 'smart-layout-rules',
      reasoningAr: orientationNote,
    },
    cust,
    template
  );
}

export async function requestAiPlacementPlan(
  cust: CustomizationState,
  template: PrintTemplateSpec
): Promise<AIPlacementPlan> {
  const prod = PRODUCTS.find((p) => p.id === cust.productId) ?? PRODUCTS[0];
  const side =
    template.sides.find((s) => s.id === (cust.activeSide ?? template.sides[0].id)) ??
    template.sides[0];

  const texts = resolveActiveTexts(cust);
  const logoPreviewDataUrl = cust.logoDataUrl
    ? await createCompactLogoThumbnailForAi(cust.logoDataUrl, 256)
    : null;

  try {
    const response = await fetch('/api/ai/placement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: prod.id,
        productNameAr: prod.nameAr,
        shape3d: prod.shape3d ?? prod.id,
        templateId: `${prod.id}_${side.id}_v${template.templateVersion}`,
        colorHex: cust.colorHex,
        inkColorHex: cust.inkColorHex ?? cust.accentHex,
        materialId: cust.materialId,
        methodId: cust.methodId,
        finishId: cust.finishId,
        sideSpec: {
          id: side.id,
          widthMm: side.widthMm,
          heightMm: side.heightMm,
          safeMarginMm: side.safeMarginMm,
        },
        approvedZones: template.printZones,
        availablePresets: template.designPresets.map((p) => ({
          id: p.id,
          labelAr: p.labelAr,
          descriptionAr: p.descriptionAr,
        })),
        preferredPresetId: cust.designOptionId,
        hasLogo: Boolean(cust.logoDataUrl),
        logoPreviewDataUrl,
        logoMetrics: cust.logoAnalysis
          ? {
              format: cust.logoAnalysis.format,
              aspectRatio: cust.logoAnalysis.aspectRatio,
              orientation: cust.logoAnalysis.orientation,
              hasTransparency: cust.logoAnalysis.hasTransparency,
              hasOpaqueBackground: cust.logoAnalysis.hasOpaqueBackground,
              detectedBgHex: cust.logoAnalysis.detectedBgHex,
              estimatedDpiAtPrintZone: cust.logoAnalysis.estimatedDpiAtPrintZone,
            }
          : null,
        hasStoreName: Boolean(texts.storeName),
        storeNameLength: texts.storeName.length,
        hasActivityText: Boolean(texts.businessActivityText),
        activityLength: texts.businessActivityText.length,
        hasPromoText: Boolean(texts.promoText),
        promoLength: texts.promoText.length,
        hasAddressText: Boolean(texts.addressText),
        addressLength: texts.addressText.length,
        hasPhoneText: Boolean(texts.phoneText),
        phoneLength: texts.phoneText.length,
      }),
    });

    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const raw = (await response.json()) as Partial<AIPlacementPlan>;
        if (raw && Array.isArray(raw.layers)) {
          return validateAndClampPlacementLayout(raw, cust, template);
        }
      }
    }
  } catch {
    // Graceful deterministic fallback
  }

  return generateDeterministicPlacementPlan(cust, template);
}
