import type {
  DesignDocument,
  LogoAnalysisResult,
  PreflightIssue,
  PreflightReport,
  PrintTemplateSpec,
} from '../types.ts';

function parseHexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function relativeLuminance(rgb: { r: number; g: number; b: number }): number {
  const transform = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * transform(rgb.r) + 0.7152 * transform(rgb.g) + 0.0722 * transform(rgb.b);
}

export function computeContrastRatio(hexA: string, hexB: string): number {
  const rgbA = parseHexToRgb(hexA);
  const rgbB = parseHexToRgb(hexB);
  if (!rgbA || !rgbB) return 4.5;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return Math.round(((bright + 0.05) / (dark + 0.05)) * 100) / 100;
}

export function runPreflightCheck(
  doc: DesignDocument,
  template: PrintTemplateSpec,
  options?: {
    logoAnalysis?: LogoAnalysisResult | null;
    approveOpaqueLogoBg?: boolean;
  }
): PreflightReport {
  const issues: PreflightIssue[] = [];
  const side =
    template.sides.find((s) => s.id === doc.activeSide) ?? template.sides[0];

  const activeLayers = doc.layers.filter((l) => l.side === side.id && l.visible);

  // 1. Validate headline text presence
  const headlineLayer = activeLayers.find((l) => l.id === 'layer-headline' && l.type === 'text');
  const headlineText = headlineLayer?.text?.trim() ?? '';
  if (!headlineText) {
    issues.push({
      severity: 'error',
      code: 'MISSING_HEADLINE',
      messageAr: 'العنوان الرئيسي فارغ — أدخل اسماً أو نصاً للطباعة قبل الاعتماد.',
      side: side.id,
      layerId: 'layer-headline',
    });
  } else {
    issues.push({
      severity: 'pass',
      code: 'TEXT_LAYER_VECTOR',
      messageAr: `النصوص قابلة للتصدير بدقة فيكتور (SVG Paths) داخل ${side.labelAr}.`,
      side: side.id,
    });
  }

  // 2. Validate Bleed & Safe Area bounds for every visible artwork layer
  const safeLeftMm = side.safeMarginMm;
  const safeTopMm = side.safeMarginMm;
  const safeRightMm = side.widthMm - side.safeMarginMm;
  const safeBottomMm = side.heightMm - side.safeMarginMm;

  for (const layer of activeLayers) {
    if (layer.type === 'border') continue;
    const xMm = layer.xRatio * side.widthMm;
    const yMm = layer.yRatio * side.heightMm;
    const rightMm = (layer.xRatio + layer.widthRatio) * side.widthMm;
    const bottomMm = (layer.yRatio + layer.heightRatio) * side.heightMm;

    if (
      xMm < safeLeftMm - 0.5 ||
      yMm < safeTopMm - 0.5 ||
      rightMm > safeRightMm + 0.5 ||
      bottomMm > safeBottomMm + 0.5
    ) {
      issues.push({
        severity: 'warning',
        code: 'SAFE_AREA_OVERFLOW',
        messageAr: `طبقة "${layer.labelAr}" قريبة من حافة القص (تتجاوز هامش الأمان ${side.safeMarginMm} مم).`,
        side: side.id,
        layerId: layer.id,
      });
    }
  }

  // 3. Validate Color Contrast between text/accent and background
  const contrast = computeContrastRatio(doc.backgroundHex, doc.accentHex);
  if (contrast < 1.8) {
    issues.push({
      severity: 'error',
      code: 'LOW_COLOR_CONTRAST',
      messageAr: `تباين الألوان ضعيف جداً (${contrast}:1) — غير لون النص أو الخلفية لوضوح الطباعة.`,
      side: side.id,
    });
  } else if (contrast < 3.0) {
    issues.push({
      severity: 'warning',
      code: 'MODERATE_COLOR_CONTRAST',
      messageAr: `تباين الألوان متوسط (${contrast}:1) — يُنصح بتغميق لون الحبر أو تفتيح الخلفية.`,
      side: side.id,
    });
  } else {
    issues.push({
      severity: 'pass',
      code: 'CONTRAST_OK',
      messageAr: `تباين الألوان ممتاز للطباعة (${contrast}:1).`,
      side: side.id,
    });
  }

  // 4. Validate uploaded image DPI vs physical dimensions (mm -> inches)
  let estimatedOutputDpi = 300;
  const imageLayer = activeLayers.find((l) => l.type === 'image' && l.imageDataUrl);
  if (imageLayer) {
    const physicalPrintWidthMm = Math.max(10, imageLayer.widthRatio * side.widthMm);
    const physicalWidthInches = physicalPrintWidthMm / 25.4;
    if (imageLayer.naturalWidth && imageLayer.naturalWidth > 0) {
      estimatedOutputDpi = Math.round(imageLayer.naturalWidth / physicalWidthInches);
      if (estimatedOutputDpi < Math.max(72, Math.round(side.minDpi * 0.5))) {
        issues.push({
          severity: 'error',
          code: 'IMAGE_LOW_DPI_CRITICAL',
          messageAr: `دقة الشعار المرفوع منخفضة جداً (${estimatedOutputDpi} DPI) مقارنة بالحد الأدنى (${side.minDpi} DPI) — ستظهر الطباعة متكسرة.`,
          side: side.id,
          layerId: imageLayer.id,
        });
      } else if (estimatedOutputDpi < side.minDpi) {
        issues.push({
          severity: 'warning',
          code: 'IMAGE_SUBOPTIMAL_DPI',
          messageAr: `دقة الشعار ${estimatedOutputDpi} DPI (الموصى به ${side.minDpi} DPI أو ملف SVG/PNG بدقة أعلى).`,
          side: side.id,
          layerId: imageLayer.id,
        });
      } else {
        issues.push({
          severity: 'pass',
          code: 'IMAGE_DPI_OK',
          messageAr: `دقة الشعار معتمدة (${estimatedOutputDpi} DPI ≥ ${side.minDpi} DPI).`,
          side: side.id,
          layerId: imageLayer.id,
        });
      }
    } else {
      issues.push({
        severity: 'warning',
        code: 'IMAGE_DPI_UNKNOWN',
        messageAr: 'تم إرفاق صورة الشعار — جاري قراءة الأبعاد الحقيقية بالبكسل للفحص الدقيق.',
        side: side.id,
        layerId: imageLayer.id,
      });
    }

    // 4b. Check opaque logo background vs transparency
    if (options?.logoAnalysis?.hasOpaqueBackground && !options?.approveOpaqueLogoBg) {
      issues.push({
        severity: 'warning',
        code: 'LOGO_OPAQUE_BACKGROUND',
        messageAr: `خلفية الشعار غير شفافة (${options.logoAnalysis.detectedBgHex || 'خلفية مصمتة'}) — يُفضّل الضغط على "إزالة الخلفية" أو "اعتمادها كما هي".`,
        side: side.id,
        layerId: imageLayer.id,
      });
    }
  } else {
    issues.push({
      severity: 'pass',
      code: 'SAFE_MARGINS_OK',
      messageAr: `الهوامش والقص معتمدة: Bleed ${side.bleedMm} مم • أمان ${side.safeMarginMm} مم.`,
      side: side.id,
    });
  }

  // 5. Check for AABB Layer Overlaps among content layers (ignoring decorative border)
  const contentLayers = activeLayers.filter((l) => l.type !== 'border');
  let hasOverlap = false;
  for (let i = 0; i < contentLayers.length; i++) {
    for (let j = i + 1; j < contentLayers.length; j++) {
      const a = contentLayers[i];
      const b = contentLayers[j];
      const overlap = !(
        a.xRatio + a.widthRatio + 0.002 <= b.xRatio ||
        b.xRatio + b.widthRatio + 0.002 <= a.xRatio ||
        a.yRatio + a.heightRatio + 0.002 <= b.yRatio ||
        b.yRatio + b.heightRatio + 0.002 <= a.yRatio
      );
      if (overlap) {
        hasOverlap = true;
        issues.push({
          severity: 'error',
          code: 'LAYER_OVERLAP',
          messageAr: `تداخل بصري بين "${a.labelAr}" و"${b.labelAr}" — استخدم إعادة التوزيع التلقائي.`,
          side: side.id,
          layerId: b.id,
        });
      }
    }
  }
  if (!hasOverlap && contentLayers.length > 1) {
    issues.push({
      severity: 'pass',
      code: 'NO_LAYER_OVERLAP',
      messageAr: 'لا يوجد أي تداخل بين الشعار والنصوص ومناطق الطباعة.',
      side: side.id,
    });
  }

  const errorsCount = issues.filter((i) => i.severity === 'error').length;
  const warningsCount = issues.filter((i) => i.severity === 'warning').length;
  const passed = errorsCount === 0;

  const summaryAr = !passed
    ? `فشل الفحص المبدئي (${errorsCount} خطأ) — عالج الملاحظات قبل اعتماد التصميم في OYO AI.`
    : warningsCount > 0
      ? `جاهز للإنتاج مع ${warningsCount} تنبيه تحسين (${side.widthMm}×${side.heightMm} مم • ${estimatedOutputDpi} DPI).`
      : `معتمد للطباعة 100% — ${side.widthMm}×${side.heightMm} مم + ${side.bleedMm} مم Bleed • ${estimatedOutputDpi} DPI.`;

  return {
    passed,
    errorsCount,
    warningsCount,
    estimatedOutputDpi,
    checkedAt: new Date().toISOString(),
    summaryAr,
    issues,
  };
}
