/**
 * Normalizes uploaded designs, sketches, SVGs, or live camera frames
 * into a crisp, size-capped JPEG data URL suitable for Gemini visual search.
 */

const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.86;

function drawScaledOntoWhiteCanvas(
  source: HTMLImageElement | HTMLVideoElement,
  srcWidth: number,
  srcHeight: number
): { dataUrl: string; width: number; height: number } {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(safeW, safeH));
  const targetW = Math.max(1, Math.round(safeW * scale));
  const targetH = Math.max(1, Math.round(safeH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة معالج الصور في المتصفح.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(source, 0, 0, targetW, targetH);

  return {
    dataUrl: canvas.toDataURL('image/jpeg', JPEG_QUALITY),
    width: targetW,
    height: targetH,
  };
}

export function captureVideoFrameForVisualSearch(
  video: HTMLVideoElement
): { dataUrl: string; width: number; height: number } {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error('الكاميرا غير جاهزة لالتقاط الصورة بعد.');
  }
  return drawScaledOntoWhiteCanvas(video, video.videoWidth, video.videoHeight);
}

export async function prepareDesignFileForVisualSearch(
  file: File
): Promise<{ dataUrl: string; width: number; height: number; originalDataUrl: string }> {
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('حجم الصورة يتجاوز 12 ميجابايت. اختر صورة أصغر.');
  }

  const originalDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة ملف الصورة.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('الصيغة غير مدعومة أو الملف تالف. يرجى اختيار PNG أو JPG أو WEBP أو SVG.'));
    image.src = originalDataUrl;
  });

  const normalized = drawScaledOntoWhiteCanvas(
    img,
    img.naturalWidth || 800,
    img.naturalHeight || 800
  );

  return {
    ...normalized,
    originalDataUrl,
  };
}
