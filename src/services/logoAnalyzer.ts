import type { LogoAnalysisResult, PrintTemplateSideSpec } from '../types.ts';

export function detectLogoFormat(
  dataUrl: string,
  fileName?: string | null
): LogoAnalysisResult['format'] {
  const lowerUrl = (dataUrl || '').toLowerCase();
  const lowerName = (fileName || '').toLowerCase();
  if (lowerUrl.startsWith('data:image/svg+xml') || lowerName.endsWith('.svg')) {
    return 'svg';
  }
  if (lowerUrl.startsWith('data:image/png') || lowerName.endsWith('.png')) {
    return 'png';
  }
  if (
    lowerUrl.startsWith('data:image/jpeg') ||
    lowerUrl.startsWith('data:image/jpg') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg')
  ) {
    return 'jpg';
  }
  if (lowerUrl.startsWith('data:image/webp') || lowerName.endsWith('.webp')) {
    return 'webp';
  }
  return 'unknown';
}

export function decodeSvgFromDataUrl(dataUrl: string): string | null {
  if (!dataUrl.toLowerCase().startsWith('data:image/svg+xml')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  const payload = dataUrl.slice(commaIdx + 1);
  try {
    if (header.includes(';base64')) {
      return typeof atob === 'function'
        ? decodeURIComponent(escape(atob(payload)))
        : Buffer.from(payload, 'base64').toString('utf8');
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

export function validateSvgSafetyAndDimensions(svgMarkup: string): {
  valid: boolean;
  reasonAr?: string;
  width: number;
  height: number;
} {
  const trimmed = svgMarkup.trim();
  if (!/<svg[\s>]/i.test(trimmed)) {
    return { valid: false, reasonAr: 'ملف SVG لا يحتوي على وسم <svg> صالح.', width: 0, height: 0 };
  }
  if (/<script[\s>]/i.test(trimmed) || /\son\w+\s*=/i.test(trimmed)) {
    return {
      valid: false,
      reasonAr: 'ملف SVG مرفوض أمنياً لاحتوائه على أكواد برمجية غير مصرح بها.',
      width: 0,
      height: 0,
    };
  }

  let width = 0;
  let height = 0;
  const vbMatch = trimmed.match(/viewBox\s*=\s*["']\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (vbMatch) {
    width = Math.round(Number(vbMatch[3]));
    height = Math.round(Number(vbMatch[4]));
  }
  const wMatch = trimmed.match(/\bwidth\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);
  const hMatch = trimmed.match(/\bheight\s*=\s*["']\s*([\d.]+)(?:px)?\s*["']/i);
  if (!width && wMatch) width = Math.round(Number(wMatch[1]));
  if (!height && hMatch) height = Math.round(Number(hMatch[1]));

  return {
    valid: true,
    width: width > 0 ? width : 1000,
    height: height > 0 ? height : 1000,
  };
}

export function analyzeLogoMetadata(input: {
  dataUrl: string;
  fileName?: string | null;
  naturalWidth?: number;
  naturalHeight?: number;
  hasTransparency?: boolean;
  hasOpaqueBackground?: boolean;
  detectedBgHex?: string | null;
  templateSide: PrintTemplateSideSpec;
  logoZoneWidthRatio?: number;
  approveOpaqueLogoBg?: boolean;
}): LogoAnalysisResult {
  const format = detectLogoFormat(input.dataUrl, input.fileName);
  const isVectorSvg = format === 'svg';

  let naturalWidth = Math.max(0, Math.round(input.naturalWidth ?? 0));
  let naturalHeight = Math.max(0, Math.round(input.naturalHeight ?? 0));
  let svgValidationError: string | null = null;

  if (isVectorSvg) {
    const svgText = decodeSvgFromDataUrl(input.dataUrl);
    if (svgText) {
      const check = validateSvgSafetyAndDimensions(svgText);
      if (!check.valid) {
        svgValidationError = check.reasonAr ?? 'ملف SVG غير صالح للطباعة.';
      } else {
        if (!naturalWidth) naturalWidth = check.width;
        if (!naturalHeight) naturalHeight = check.height;
      }
    }
  }

  const safeW = naturalWidth > 0 ? naturalWidth : 800;
  const safeH = naturalHeight > 0 ? naturalHeight : 800;
  const aspectRatio = Math.round((safeW / safeH) * 100) / 100;
  const orientation: LogoAnalysisResult['orientation'] =
    aspectRatio >= 1.28 ? 'wide' : aspectRatio <= 0.78 ? 'tall' : 'square';

  const hasTransparency = isVectorSvg ? true : Boolean(input.hasTransparency);
  const hasOpaqueBackground =
    isVectorSvg ? false : input.hasOpaqueBackground ?? (format === 'jpg');

  const zoneWidthRatio = input.logoZoneWidthRatio ?? 0.42;
  const physicalPrintWidthMm = Math.max(12, zoneWidthRatio * input.templateSide.widthMm);
  const physicalPrintWidthInches = physicalPrintWidthMm / 25.4;
  const estimatedDpiAtPrintZone = isVectorSvg
    ? 600
    : naturalWidth > 0
      ? Math.round(naturalWidth / physicalPrintWidthInches)
      : 0;

  const issuesAr: string[] = [];
  let qualityStatus: LogoAnalysisResult['qualityStatus'] = 'excellent';

  if (svgValidationError) {
    qualityStatus = 'error';
    issuesAr.push(svgValidationError);
  } else if (isVectorSvg) {
    issuesAr.push('ملف SVG فيكتوري نقي: يطبع بأعلى دقة ممكنة مهما كان المقاس بدون تكسّر.');
  } else if (estimatedDpiAtPrintZone > 0) {
    const minCriticalDpi = Math.max(72, Math.round(input.templateSide.minDpi * 0.5));
    if (estimatedDpiAtPrintZone < minCriticalDpi) {
      qualityStatus = 'error';
      issuesAr.push(
        `دقة الشعار منخفضة جداً (${estimatedDpiAtPrintZone} DPI لمقاس الطباعة — الموصى به ${input.templateSide.minDpi} DPI). ارفع نسخة أكبر أو PNG/SVG.`
      );
    } else if (estimatedDpiAtPrintZone < input.templateSide.minDpi) {
      qualityStatus = 'warning';
      issuesAr.push(
        `دقة الشعار متوسطة (${estimatedDpiAtPrintZone} DPI مقابل ${input.templateSide.minDpi} DPI المثالية) — يُنصح بتصغير الشعار قليلاً أو رفع دقة أعلى.`
      );
    } else {
      issuesAr.push(
        `دقة الشعار ممتازة للطباعة (${estimatedDpiAtPrintZone} DPI ≥ ${input.templateSide.minDpi} DPI).`
      );
    }
  }

  if (hasOpaqueBackground && !input.approveOpaqueLogoBg) {
    if (qualityStatus === 'excellent') qualityStatus = 'warning';
    issuesAr.push(
      `خلفية الشعار غير شفافة (${input.detectedBgHex || 'خلفية مصمتة'}) — يمكنك إزالة الخلفية بضغطة زر أو اعتمادها كما هي.`
    );
  } else if (hasTransparency) {
    issuesAr.push('خلفية شفافة: يندمج الشعار مباشرة على لون المنتج بدون إطار مربع.');
  }

  return {
    format,
    naturalWidth,
    naturalHeight,
    aspectRatio,
    orientation,
    hasTransparency,
    hasOpaqueBackground,
    detectedBgHex: input.detectedBgHex ?? null,
    isVectorSvg,
    estimatedDpiAtPrintZone,
    qualityStatus,
    issuesAr,
    analyzedAt: new Date().toISOString(),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export async function analyzeLogoFileInBrowser(
  dataUrl: string,
  fileName: string,
  templateSide: PrintTemplateSideSpec,
  logoZoneWidthRatio?: number
): Promise<LogoAnalysisResult> {
  const format = detectLogoFormat(dataUrl, fileName);

  if (format === 'svg') {
    const svgText = decodeSvgFromDataUrl(dataUrl);
    const check = svgText ? validateSvgSafetyAndDimensions(svgText) : { valid: true, width: 1000, height: 1000 };
    return analyzeLogoMetadata({
      dataUrl,
      fileName,
      naturalWidth: check.width || 1000,
      naturalHeight: check.height || 1000,
      hasTransparency: true,
      hasOpaqueBackground: false,
      templateSide,
      logoZoneWidthRatio,
    });
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      let hasTransparency = false;
      let hasOpaqueBackground = format === 'jpg';
      let detectedBgHex: string | null = null;

      try {
        const sampleW = Math.min(96, Math.max(16, w));
        const sampleH = Math.min(96, Math.max(16, h));
        const canvas = document.createElement('canvas');
        canvas.width = sampleW;
        canvas.height = sampleH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, sampleW, sampleH);
          ctx.drawImage(img, 0, 0, sampleW, sampleH);
          const pixels = ctx.getImageData(0, 0, sampleW, sampleH).data;
          let transparentCount = 0;
          const totalPixels = sampleW * sampleH;
          for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] < 235) transparentCount++;
          }
          hasTransparency = transparentCount / totalPixels > 0.04;

          // Sample 4 corners to detect solid opaque box background
          const cornerOffsets = [
            0,
            (sampleW - 1) * 4,
            (sampleH - 1) * sampleW * 4,
            ((sampleH - 1) * sampleW + (sampleW - 1)) * 4,
          ];
          const cornersOpaque = cornerOffsets.every((off) => pixels[off + 3] >= 240);
          if (cornersOpaque && !hasTransparency) {
            const c0 = [pixels[0], pixels[1], pixels[2]];
            const similarCorners = cornerOffsets.every((off) => {
              const dist =
                Math.abs(pixels[off] - c0[0]) +
                Math.abs(pixels[off + 1] - c0[1]) +
                Math.abs(pixels[off + 2] - c0[2]);
              return dist < 48;
            });
            hasOpaqueBackground = similarCorners || format === 'jpg';
            if (similarCorners) {
              detectedBgHex = rgbToHex(c0[0], c0[1], c0[2]);
            }
          } else if (hasTransparency) {
            hasOpaqueBackground = false;
          }
        }
      } catch {
        // Fallback if canvas pixel read is unavailable
      }

      resolve(
        analyzeLogoMetadata({
          dataUrl,
          fileName,
          naturalWidth: w,
          naturalHeight: h,
          hasTransparency,
          hasOpaqueBackground,
          detectedBgHex,
          templateSide,
          logoZoneWidthRatio,
        })
      );
    };
    img.onerror = () => {
      resolve(
        analyzeLogoMetadata({
          dataUrl,
          fileName,
          naturalWidth: 0,
          naturalHeight: 0,
          hasTransparency: false,
          hasOpaqueBackground: true,
          templateSide,
          logoZoneWidthRatio,
        })
      );
    };
    img.src = dataUrl;
  });
}

export async function removeSolidBackgroundFromLogo(
  dataUrl: string,
  tolerance = 42
): Promise<{ cleanedDataUrl: string; removedPixelsRatio: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        reject(new Error('Invalid image dimensions'));
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;

      // Average top-left and top-right border pixels as background reference
      const bgR = Math.round((data[0] + data[(w - 1) * 4]) / 2);
      const bgG = Math.round((data[1] + data[(w - 1) * 4 + 1]) / 2);
      const bgB = Math.round((data[2] + data[(w - 1) * 4 + 2]) / 2);

      let removed = 0;
      const total = w * h;
      for (let i = 0; i < data.length; i += 4) {
        const dr = data[i] - bgR;
        const dg = data[i + 1] - bgG;
        const db = data[i + 2] - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist <= tolerance) {
          data[i + 3] = 0;
          removed++;
        } else if (dist <= tolerance * 1.45) {
          // Soft anti-aliased edge feathering
          const alphaFactor = (dist - tolerance) / (tolerance * 0.45);
          data[i + 3] = Math.round(data[i + 3] * Math.min(1, Math.max(0, alphaFactor)));
        }
      }
      ctx.putImageData(imageData, 0, 0);
      resolve({
        cleanedDataUrl: canvas.toDataURL('image/png'),
        removedPixelsRatio: removed / total,
      });
    };
    img.onerror = () => reject(new Error('Could not decode logo image'));
    img.src = dataUrl;
  });
}
