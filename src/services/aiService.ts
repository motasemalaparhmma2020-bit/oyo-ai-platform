import type {
  AiAgentResponse,
  AiDesignIdea,
  CartItem,
  CustomerProfile,
  ProductDefinition,
  TrendDepartmentId,
  TrendScoutRecord,
  VisualSearchResult,
} from '../types.ts';
import {
  buildDemoAgentResponse,
  buildDemoDesignIdeas,
} from './demoAiFallback.ts';
import { buildDemoTrendScoutResult } from './demoTrendScout.ts';

export async function queryHiddenSalesAgent(payload: {
  message: string;
  customerProfile: CustomerProfile;
  currentProduct: ProductDefinition;
  cartSummary: { count: number; totalYer: number; items: CartItem[] };
  recentEvents: CustomerProfile['events'];
}): Promise<AiAgentResponse> {
  try {
    const response = await fetch('/api/ai/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await response.json()) as AiAgentResponse;
        if (data && typeof data.reply === 'string') {
          return data;
        }
      }
    }
  } catch {
    // Graceful fallback when running on static hosting or offline
  }

  return buildDemoAgentResponse({
    message: payload.message,
    customerProfile: payload.customerProfile,
    currentProduct: payload.currentProduct,
  });
}

export async function generateDesignIdeas(payload: {
  productName: string;
  businessType: string;
  customerName: string;
  city: string;
  dialect: string;
}): Promise<{ ideas: AiDesignIdea[]; demoMode: boolean }> {
  try {
    const response = await fetch('/api/ai/design-copy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await response.json()) as {
          ideas?: AiDesignIdea[];
          demoMode?: boolean;
        };
        if (Array.isArray(data?.ideas) && data.ideas.length > 0) {
          return {
            ideas: data.ideas,
            demoMode: Boolean(data.demoMode),
          };
        }
      }
    }
  } catch {
    // Graceful fallback when running on static hosting or offline
  }

  return buildDemoDesignIdeas(payload);
}

export async function runAdminTrendScout(payload: {
  departmentId: TrendDepartmentId;
  focusNote?: string;
  channels?: Array<'Google Search' | 'Instagram' | 'Facebook'>;
}): Promise<{ record: TrendScoutRecord; demoMode: boolean }> {
  try {
    const response = await fetch('/api/admin/trend-scout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await response.json()) as {
          record?: TrendScoutRecord;
          demoMode?: boolean;
        };
        if (data?.record && typeof data.record.id === 'string') {
          return {
            record: data.record,
            demoMode: Boolean(data.demoMode),
          };
        }
      }
    }
  } catch {
    // Graceful fallback when offline or static hosted
  }

  return buildDemoTrendScoutResult(payload);
}

export interface StudioPreviewMetaResult {
  demoMode: boolean;
  recommendedAlternativeId: 'top-badge' | 'center-hero' | 'luxury-pattern';
  designOptionId: 'classic-centered' | 'modern-editorial' | 'luxury-framed';
  artDirectionNoteAr: string;
}

export async function requestAiStudioPreviewMeta(payload: {
  productId: string;
  productNameAr: string;
  shape3d?: string;
  colorHex: string;
  inkColorHex?: string;
  sizeLabelAr?: string;
  thicknessLabelAr?: string;
  printSidesCount?: 1 | 2;
  hasLogo: boolean;
  logoMetrics?: Record<string, unknown> | null;
  logoPreviewDataUrl?: string | null;
  hasStoreName: boolean;
  storeNameLength?: number;
  businessActivityText?: string;
  hasPromoText?: boolean;
  hasAddressText?: boolean;
  hasPhoneText?: boolean;
}): Promise<StudioPreviewMetaResult> {
  const fallbackAlt = payload.hasLogo ? 'center-hero' : 'top-badge';
  const fallbackPreset = fallbackAlt === 'center-hero' ? 'modern-editorial' : 'classic-centered';
  try {
    const response = await fetch('/api/ai/studio-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (response.ok) {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await response.json()) as Partial<StudioPreviewMetaResult>;
        if (data && typeof data.recommendedAlternativeId === 'string') {
          return {
            demoMode: Boolean(data.demoMode),
            recommendedAlternativeId: data.recommendedAlternativeId as StudioPreviewMetaResult['recommendedAlternativeId'],
            designOptionId: (data.designOptionId as StudioPreviewMetaResult['designOptionId']) || fallbackPreset,
            artDirectionNoteAr:
              data.artDirectionNoteAr ||
              'تم توزيع الشعار والنصوص داخل منطقة الطباعة بنجاح.',
          };
        }
      }
    }
  } catch {
    // Graceful offline fallback
  }

  return {
    demoMode: true,
    recommendedAlternativeId: fallbackAlt,
    designOptionId: fallbackPreset,
    artDirectionNoteAr:
      'تم توزيع الشعار والنصوص داخل منطقة الطباعة بدقة استوديو OYO AI.',
  };
}

export async function searchCatalogByDesignImage(payload: {
  imageDataUrl: string;
  originalPreviewUrl?: string;
  userHint?: string;
}): Promise<VisualSearchResult> {
  const response = await fetch('/api/ai/visual-search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl: payload.imageDataUrl,
      userHint: payload.userHint || '',
    }),
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? ((await response.json()) as Record<string, unknown>)
    : null;

  if (!response.ok) {
    const errMsg =
      data && typeof data.error === 'string'
        ? data.error
        : `تعذر تحليل التصميم (رمز الخطأ ${response.status}).`;
    throw new Error(errMsg);
  }

  if (!data || typeof data.categoryId !== 'string' || !Array.isArray(data.matchedProductIds)) {
    throw new Error('استجابة غير مكتملة من خدمة البحث البصري.');
  }

  return {
    queryImageDataUrl: payload.originalPreviewUrl || payload.imageDataUrl,
    userNote: payload.userHint?.trim() || undefined,
    detectedTypeAr: String(data.detectedTypeAr || ''),
    designStyleAr: String(data.designStyleAr || ''),
    categoryId: data.categoryId,
    categoryLabelAr: String(data.categoryLabelAr || data.categoryId),
    confidencePercent: Number(data.confidencePercent || 85),
    reasoningAr: String(data.reasoningAr || ''),
    suggestedSearchKeywords: Array.isArray(data.suggestedSearchKeywords)
      ? data.suggestedSearchKeywords.map(String)
      : [],
    matchedProductIds: data.matchedProductIds as VisualSearchResult['matchedProductIds'],
    suggestedColorHex:
      typeof data.suggestedColorHex === 'string' ? data.suggestedColorHex : undefined,
    suggestedHeadlineAr:
      typeof data.suggestedHeadlineAr === 'string' ? data.suggestedHeadlineAr : undefined,
    analyzedAt:
      typeof data.analyzedAt === 'string' ? data.analyzedAt : new Date().toISOString(),
  };
}

export function resolveVisualSearchProducts(
  result: VisualSearchResult,
  products: ProductDefinition[],
  includeFullCategory = false
): Array<{ product: ProductDefinition; isDirectAiMatch: boolean }> {
  const byId = new Map(products.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const resolved: Array<{ product: ProductDefinition; isDirectAiMatch: boolean }> = [];

  for (const id of result.matchedProductIds) {
    const prod = byId.get(id);
    if (prod && !seen.has(prod.id)) {
      seen.add(prod.id);
      resolved.push({ product: prod, isDirectAiMatch: true });
    }
  }

  if (includeFullCategory) {
    for (const prod of products) {
      if (prod.categoryId === result.categoryId && !seen.has(prod.id)) {
        seen.add(prod.id);
        resolved.push({ product: prod, isDirectAiMatch: false });
      }
    }
  }

  return resolved;
}


