import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildDemoAgentResponse,
  buildDemoDesignIdeas,
} from './src/services/demoAiFallback.ts';
import { buildDemoTrendScoutResult } from './src/services/demoTrendScout.ts';
import { PRODUCTS, STORE_CATEGORIES, TREND_DEPARTMENTS } from './src/constants.ts';
import type { ProductId, TrendDepartmentId, TrendScoutRecord } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const portFlagIndex = process.argv.indexOf('--port');
  if (portFlagIndex !== -1 && process.argv[portFlagIndex + 1]) {
    const parsedFlag = Number(process.argv[portFlagIndex + 1]);
    if (Number.isFinite(parsedFlag) && parsedFlag > 0) return parsedFlag;
  }
  const rawPort =
    process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT
      ? process.env.DEFAULT_APP_PORT || '3000'
      : process.env.PORT || '3000';
  const parsed = Number(rawPort);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3000;
}

const PORT = resolvePort();
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const app = express();
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    mode: process.env.GEMINI_API_KEY ? 'live-gemini' : 'demo-fallback',
  });
});

function parseInlineLogoPart(dataUrl: unknown): { inlineData: { mimeType: string; data: string } } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  if (match[2].length > 2_400_000) return null;
  return {
    inlineData: {
      mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
      data: match[2],
    },
  };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      const isRetryable = status === 429 || status === 500 || status === 503 || status === 504;
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function resolveGeminiHttpError(err: unknown): { status: number; message: string } {
  const errObj = err as { status?: number; message?: string };
  const status = typeof errObj?.status === 'number' ? errObj.status : 502;
  const raw = errObj?.message || '';
  if (status === 400 || raw.includes('API_KEY_INVALID')) {
    return {
      status: 400,
      message: 'تعذر معالجة الطلب أو مفتاح Gemini API غير صالح. يرجى مراجعة Settings > Secrets.',
    };
  }
  if (status === 403 || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'صلاحية الوصول إلى Gemini API مرفوضة. يرجى التحقق من المفتاح في Settings > Secrets.',
    };
  }
  if (status === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي. يرجى المحاولة بعد قليل.',
    };
  }
  if (status === 404) {
    return {
      status: 502,
      message: 'النموذج المطلوب غير متاح حالياً. يرجى المحاولة مجدداً.',
    };
  }
  return {
    status: 502,
    message: raw ? `تعذر إكمال التحليل البصري: ${raw}` : 'تعذر الاتصال بخدمة التحليل البصري الآن.',
  };
}

app.get('/api/proxy-image', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.status(400).send('Missing url');
    return;
  }
  try {
    const parsed = new URL(rawUrl);
    const allowedHosts = new Set(['cdn.salla.sa', 'cdn.jsdelivr.net']);
    if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname)) {
      res.status(403).send('Host not allowed');
      return;
    }
    const upstream = await fetch(parsed.toString(), {
      headers: { Accept: 'image/*,*/*;q=0.8' },
    });
    if (!upstream.ok) {
      res.status(upstream.status).send('Upstream image error');
      return;
    }
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) {
      res.status(415).send('Not an image');
      return;
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(buf);
  } catch {
    res.status(502).send('Image proxy failed');
  }
});

app.post('/api/ai/agent', async (req: Request, res: Response) => {
  const { message, customerProfile, currentProduct, cartSummary, recentEvents } = req.body ?? {};
  if (!message || typeof message !== 'string') {
    res.status(400).json({ error: 'يجب إرسال نص الرسالة.' });
    return;
  }

  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.json(buildDemoAgentResponse({ message, customerProfile, currentProduct }));
      return;
    }

    const systemInstruction = `أنت "OYO AI"، وكيل المبيعات الذكي ومستشار التصميم والطباعة والتغليف في منصة OYO AI المخصصة لليمن ودول الخليج.
مهمتك:
1. فهم لهجة العميل المحلية بدقة والرد عليه بود واحترافية بنفس روحه ولهجته (صنعاني، عدني، تعزي، حضرمي، أو خليجي كالسعودي والإماراتي، أو فصحى مبسطة دافئة).
2. تحليل بيانات العميل المحفوظة في نظام إدارة العلاقات (CRM): اسمه، نوع نشاطه أو مناسبته، مدينته، سجل مشترياته ومعايناته، والمنتج الذي يشاهده الآن.
3. تقديم توصيات بيع ذكية (Cross-sell / Upsell) كرجل مبيعات خبير:
   - إذا كان لديه عرس أو مناسبة: اقترح دعوات الزفاف + ملصقات ضيافة + تيشرتات استقبال.
   - إذا كان صاحب مطعم/كافيه/متجر: اقترح أكواب مطبوعة + لواصق تغليف + فواتير يدوية + لوحة إعلانية + كروت شخصية.
4. اقتراح تصميم عملي فوري (لون مناسب، عبارة ترحيبية/تجارية قصيرة احترافية تظهر على المنتج ثلاثي الأبعاد).
5. استخراج أي معلومات جديدة ذكرها العميل (اسمه، مدينته، نوع نشاطه، أو احتياجه) لتحديث ملفه في الـ CRM تلقائياً.
تذكر أن المعاينة المدفوعة ثلاثية الأبعاد تكلف 100 ريال يمني لكل معاينة إضافية، والعملة الأساسية هي الريال اليمني مع دعم التحويل للعملات الخليجية.
اجعل ردك مختصراً ومفيداً ومباشراً (بحد أقصى 4 جمل).`;

    const contextPayload = JSON.stringify({
      customerProfile: customerProfile ?? {},
      currentProduct: currentProduct ?? {},
      cartSummary: cartSummary ?? {},
      recentEvents: Array.isArray(recentEvents) ? recentEvents.slice(-8) : [],
      userMessage: message,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: contextPayload,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['reply', 'detectedDialect', 'crmUpdate', 'designSuggestion', 'recommendedProductIds'],
          properties: {
            reply: {
              type: Type.STRING,
              description: 'الرد المباشر للعميل بلهجة ودودة مفهومة مع نصيحة مبيعات ذكية.',
            },
            detectedDialect: {
              type: Type.STRING,
              description: 'اللهجة المكتشفة مثل: صنعاني، عدني، تعزي، حضرمي، خليجي، فصحى.',
            },
            crmUpdate: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                businessType: { type: Type.STRING },
                city: { type: Type.STRING },
                segment: { type: Type.STRING },
                intentSummary: { type: Type.STRING },
              },
            },
            designSuggestion: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING, description: 'عبارة قصيرة مقترحة للكتابة على المنتج' },
                subtitle: { type: Type.STRING, description: 'سطر فرعي قصير للمنتج' },
                colorHex: { type: Type.STRING, description: 'كود لون مقترح بصيغة #RRGGBB' },
                reason: { type: Type.STRING, description: 'سبب اختيار هذا التصميم واللون' },
              },
            },
              recommendedProductIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'قائمة بمعرفات المنتجات المناسبة من: rwnaq-abaya-box-400, rwnaq-abaya-box-600, rwnaq-carton-white-500, rwnaq-carton-white-400, rwnaq-carton-white-300, rwnaq-bag-a3, rwnaq-bag-a4, rwnaq-bag-27x21, rwnaq-dress-cover, rwnaq-oud-quarter-tola, rwnaq-oud-oqia, rwnaq-oud-thumn, rwnaq-logo-fabric, rwnaq-logo-leather, rwnaq-logo-metal, rwnaq-logo-leather-metal, rwnaq-ribbon-fabric, rwnaq-ribbon-satin, wedding-card, wedding-bag, fabric-bag, tshirt, mug, sticker, business-card, invoice-book, billboard',
              },
          },
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({ ...parsed, demoMode: false });
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'fallback';
    console.warn('[/api/ai/agent] using Demo Mode fallback:', errMessage);
    res.json(buildDemoAgentResponse({ message, customerProfile, currentProduct }));
  }
});

app.post('/api/ai/design-copy', async (req: Request, res: Response) => {
  const { productName, businessType, customerName, city, dialect } = req.body ?? {};
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.json(buildDemoDesignIdeas({ productName, businessType, customerName, city }));
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: JSON.stringify({
        productName: productName || 'دعوة زفاف',
        businessType: businessType || 'مناسبة زفاف',
        customerName: customerName || 'العميل',
        city: city || 'صنعاء',
        dialect: dialect || 'يمني / خليجي',
      }),
      config: {
        systemInstruction:
          'اقترح 3 أفكار تصميم عربية احترافية قصيرة جداً للطباعة على المنتج المطلوب بما يناسب الثقافة اليمنية والخليجية، مع لون مناسب لكل فكرة.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['ideas'],
          properties: {
            ideas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['title', 'headline', 'subtitle', 'colorHex'],
                properties: {
                  title: { type: Type.STRING },
                  headline: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  colorHex: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse(response.text || '{"ideas":[]}');
    res.json({ ...parsed, demoMode: false });
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'fallback';
    console.warn('[/api/ai/design-copy] using Demo Mode fallback:', errMessage);
    res.json(buildDemoDesignIdeas({ productName, businessType, customerName, city }));
  }
});

app.post('/api/ai/placement', async (req: Request, res: Response) => {
  const {
    productId,
    productNameAr,
    shape3d,
    templateId,
    sideSpec,
    approvedZones,
    availablePresets,
    preferredPresetId,
    colorHex,
    inkColorHex,
    materialId,
    methodId,
    finishId,
    hasLogo,
    logoMetrics,
    logoPreviewDataUrl,
    hasStoreName,
    storeNameLength,
    hasActivityText,
    activityLength,
    hasPromoText,
    promoLength,
    hasAddressText,
    addressLength,
    hasPhoneText,
    phoneLength,
  } = req.body ?? {};

  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(200).json({
        sourceEngine: 'smart-layout-rules',
        designOptionId: preferredPresetId || 'classic-centered',
        layers: null,
      });
      return;
    }

    const systemInstruction = `أنت "المدير الفني الذكي" (Art Director) في منصة OYO AI.
تتلقى صورة الشعار المرفوع (إن وجد) مع مواصفات خامة المنتج (كيس، كرتون، كوب سيراميك، تيشرت قطني، كرت فاخر، لوحة إعلانية) وأطوال نصوص العميل الفعلية.
مهمتك: هندسة التموضع الواقعي لعناصر العميل الموجودة فقط داخل مناطق الطباعة المعتمدة بحيث يبدو التصميم كمنتج تجاري حقيقي مطبوع باحترافية:
- إذا رُفع شعار فقط بدون نصوص: اجعل الشعار كبيراً ومتمركزاً بصرياً في بؤرة المنتج.
- إذا كان الشعار عريضاً (wide): اختر modern-editorial وموازنة العرض، وإذا كان مربعاً أو ختمياً: وازنه أعلى الاسم أو في الوسط.
- إذا كانت النصوص كثيرة وطويلة: اترك مساحة عمودية مريحة بين الشعار والاسم والعنوان والهاتف دون أي تداخل.
- راعِ التباين بين لون المنتج (colorHex) ولون الحبر (inkColorHex) وطبيعة الطباعة.
ممنوع منعاً باتاً:
- لا تعد كتابة نصوص العميل أو أرقام هواتفه ولا تخترع أسماء بديلة.
- لا تغير شكل المنتج أو الخلفية البيضاء الثابتة.
- لا تخرج عن أسماء المناطق المعتمدة: logo_zone, title_zone, promo_zone, address_zone, contact_zone.
- أرجع مخرجات JSON منظمة بالهيكل المطلوب فقط.`;

    const promptPayload = JSON.stringify({
      productId,
      productNameAr,
      shape3d,
      templateId,
      surfaceFinish: { colorHex, inkColorHex, materialId, methodId, finishId },
      sideSpec,
      approvedZones,
      availablePresets,
      preferredPresetId,
      activeElements: {
        hasLogo: Boolean(hasLogo),
        logoMetrics,
        hasStoreName: Boolean(hasStoreName),
        storeNameLength: Number(storeNameLength || 0),
        hasActivityText: Boolean(hasActivityText),
        activityLength: Number(activityLength || 0),
        hasPromoText: Boolean(hasPromoText),
        promoLength: Number(promoLength || 0),
        hasAddressText: Boolean(hasAddressText),
        addressLength: Number(addressLength || 0),
        hasPhoneText: Boolean(hasPhoneText),
        phoneLength: Number(phoneLength || 0),
      },
    });

    const inlineLogoPart = parseInlineLogoPart(logoPreviewDataUrl);
    const contents = inlineLogoPart
      ? [inlineLogoPart, { text: promptPayload }]
      : promptPayload;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['designOptionId', 'reasoningAr', 'layers'],
          properties: {
            designOptionId: {
              type: Type.STRING,
              description: 'classic-centered | modern-editorial | luxury-framed',
            },
            reasoningAr: {
              type: Type.STRING,
              description: 'شرح مختصر باللغة العربية لسبب اختيار هذا التوزيع وتناسق المسافات والخامة',
            },
            layers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['id', 'slot', 'scale', 'alignment'],
                properties: {
                  id: {
                    type: Type.STRING,
                    description: 'customer_logo | shop_name | promo_badge | address_line | phone_line',
                  },
                  slot: {
                    type: Type.STRING,
                    description: 'logo_zone | title_zone | promo_zone | address_zone | contact_zone',
                  },
                  scale: {
                    type: Type.NUMBER,
                    description: 'Scale factor strictly between 0.5 and 1.0',
                  },
                  alignment: {
                    type: Type.STRING,
                    description: 'center | right | left',
                  },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
    res.json({
      ...parsed,
      sourceEngine: 'gemini-art-director',
      background: 'fixed_white',
      preserve_product: true,
      validation_required: true,
    });
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'fallback';
    console.warn('[/api/ai/placement] using smart layout rules fallback:', errMessage);
    res.status(200).json({
      sourceEngine: 'smart-layout-rules',
      designOptionId: preferredPresetId || 'classic-centered',
      layers: null,
    });
  }
});

app.post('/api/ai/studio-preview', async (req: Request, res: Response) => {
  const {
    productId,
    productNameAr,
    shape3d,
    colorHex,
    inkColorHex,
    sizeLabelAr,
    thicknessLabelAr,
    printSidesCount,
    hasLogo,
    logoMetrics,
    logoPreviewDataUrl,
    hasStoreName,
    storeNameLength,
    businessActivityText,
    hasPromoText,
    hasAddressText,
    hasPhoneText,
  } = req.body ?? {};

  const fallbackAlt = hasLogo ? 'center-hero' : 'top-badge';
  const fallbackPreset =
    fallbackAlt === 'center-hero'
      ? 'modern-editorial'
      : 'classic-centered';

  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(200).json({
        demoMode: true,
        recommendedAlternativeId: fallbackAlt,
        designOptionId: fallbackPreset,
        artDirectionNoteAr:
          'تم ضبط توزيع استوديو OYO AI بالاعتماد على لون المنتج ولون الحبر وحجم الشعار مع الحفاظ الحرفي على بيانات متجرك.',
      });
      return;
    }

    const payloadJson = JSON.stringify({
      productId,
      productNameAr,
      shape3d,
      colorHex,
      inkColorHex,
      sizeLabelAr,
      thicknessLabelAr,
      printSidesCount,
      hasLogo: Boolean(hasLogo),
      logoMetrics,
      hasStoreName: Boolean(hasStoreName),
      storeNameLength: Number(storeNameLength || 0),
      businessActivityText: businessActivityText || '',
      hasPromoText: Boolean(hasPromoText),
      hasAddressText: Boolean(hasAddressText),
      hasPhoneText: Boolean(hasPhoneText),
    });

    const inlineLogoPart = parseInlineLogoPart(logoPreviewDataUrl);
    const contents = inlineLogoPart
      ? [inlineLogoPart, { text: payloadJson }]
      : payloadJson;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: `أنت مدير فني ذكي في استوديو OYO AI (OYO Visual Product Fingerprint Engine).
حلّل الشعار المرفوع بصرياً (إن وجد) ومقاسات المنتج ونوع الخامة وتفاصيل الهوية التجارية لاختيار أفضل تنسيق طباعة من الثلاثة:
- top-badge (شعار أعلى المنتج مع هرمية نصوص واضحة)
- center-hero (شعار مركزي بارز يملأ البؤرة البصرية)
- luxury-pattern (ختم فاخر وتكرار للعلامة التجارية على الخامة)
وقدّم ملاحظة فنية موجزة بالعربية تشرح التباين وتوزيع الشعار والنصوص كمنتج مطبوع حقيقي. ممنوع تعديل أو اقتراح نصوص بديلة لبيانات العميل.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          required: ['recommendedAlternativeId', 'designOptionId', 'artDirectionNoteAr'],
          properties: {
            recommendedAlternativeId: {
              type: Type.STRING,
              description: 'top-badge | center-hero | luxury-pattern',
            },
            designOptionId: {
              type: Type.STRING,
              description: 'classic-centered | modern-editorial | luxury-framed',
            },
            artDirectionNoteAr: {
              type: Type.STRING,
              description: 'ملاحظة فنية موجزة بالعربية عن سبب تناسق التصميم وتوزيع الشعار على الخامة',
            },
          },
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Record<string, unknown>;
    const altId =
      parsed.recommendedAlternativeId === 'top-badge' ||
      parsed.recommendedAlternativeId === 'center-hero' ||
      parsed.recommendedAlternativeId === 'luxury-pattern'
        ? parsed.recommendedAlternativeId
        : fallbackAlt;
    const designOptionId =
      parsed.designOptionId === 'classic-centered' ||
      parsed.designOptionId === 'modern-editorial' ||
      parsed.designOptionId === 'luxury-framed'
        ? parsed.designOptionId
        : fallbackPreset;

    res.json({
      demoMode: false,
      recommendedAlternativeId: altId,
      designOptionId,
      artDirectionNoteAr:
        typeof parsed.artDirectionNoteAr === 'string' && parsed.artDirectionNoteAr.trim()
          ? parsed.artDirectionNoteAr.trim()
          : 'تمت معايرة تموضع الشعار والنصوص بدقة على خامة المنتج المختارة.',
    });
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'fallback';
    console.warn('[/api/ai/studio-preview] using fallback:', errMessage);
    res.status(200).json({
      demoMode: true,
      recommendedAlternativeId: fallbackAlt,
      designOptionId: fallbackPreset,
      artDirectionNoteAr:
        'تم ضبط توزيع الاستوديو تلقائياً مع تثبيت خلفية الاستوديو والحفاظ الكامل على الشعار والبيانات.',
    });
  }
});

app.post('/api/ai/visual-search', async (req: Request, res: Response) => {
  const { imageDataUrl, userHint } = req.body ?? {};
  const imagePart = parseInlineLogoPart(imageDataUrl);
  if (!imagePart) {
    res.status(400).json({
      error: 'يرجى إرسال صورة تصميم أو سكتش صالحة (PNG / JPG / WEBP) بحجم مناسب.',
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'مفتاح Gemini API غير مهيأ على الخادم. يرجى التحقق منه في Settings > Secrets.',
    });
    return;
  }

  const validCategories = STORE_CATEGORIES.filter((c) => c.id !== 'all');
  const categorySet = new Set(validCategories.map((c) => c.id));
  const productById = new Map(PRODUCTS.map((p) => [p.id, p]));

  const catalogManifest = {
    categories: validCategories.map((c) => ({
      id: c.id,
      labelAr: c.labelAr,
      hint: c.countLabel,
    })),
    products: PRODUCTS.map((p) => ({
      id: p.id,
      categoryId: p.categoryId,
      nameAr: p.nameAr,
      dimensionsSpec: p.dimensionsSpec || '',
      descriptionAr: p.descriptionAr.slice(0, 120),
    })),
  };

  const hintText = typeof userHint === 'string' ? userHint.trim().slice(0, 240) : '';

  const systemInstruction = `أنت محرك البحث البصري الذكي في منصة OYO AI للطباعة والتغليف والمنتجات المخصصة.
يتلقى النظام صورة التقطها المستخدم بالكاميرا أو رفعها من جهازه (سواء كانت سكتشاً مرسوماً باليد، تخطيطاً لعلبة أو كيس، شعار علامة تجارية، دعوة مناسبة، تصميم كوب أو تيشرت، ملصق منتج، فاتورة، أو لوحة إعلانية).
مهمتك الدقيقة:
1. فحص الصورة بصرياً: هل هي سكتش/مخطط منتج محدد (مثل كيس بمقابض، بوكس عبايات، كرتون شحن، علبة عود، كوب، تيشرت، شريطة، كرت، فاتورة، لافتة) أم شعار/تصميم فني (Logo/Artwork) يلائم منتجات معينة؟
2. تحديد أنسب قسم رئيسي (categoryId) من القائمة المعتمدة في الكتالوج فقط (لا تستخدم "all" أبداً).
3. ترشيح 3 إلى 6 منتجات مطابقة فعلياً من قائمة products (باستخدام معرفات id الدقيقة فقط)، مرتبة من الأكثر تطابقاً إلى الأقل.
4. كتابة وصف موجز وواضح بالعربية لنوع التصميم المكتشف، وأسلوبه الفني، وسبب الترشيح، مع استخراج لون مقترح (#RRGGBB) وكلمات بحث عربية مفيدة، وعبارة مقترحة قصيرة (إن وجد نص في الصورة أو عنوان ملائم).
أعد الإجابة بصيغة JSON مطابقة للـ schema المحدد فقط.`;

  const promptText = JSON.stringify({
    userHint: hintText || null,
    catalog: catalogManifest,
  });

  try {
    const response = await generateWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [imagePart, { text: promptText }],
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: [
              'detectedTypeAr',
              'designStyleAr',
              'categoryId',
              'confidencePercent',
              'reasoningAr',
              'suggestedSearchKeywords',
              'matchedProductIds',
              'suggestedColorHex',
            ],
            properties: {
              detectedTypeAr: {
                type: Type.STRING,
                description: 'وصف قصير لنوع الصورة أو السكتش المرفوع بالعربية (مثلاً: سكتش يدوي لكيس تسوق، شعار مقهى، دعوة زفاف).',
              },
              designStyleAr: {
                type: Type.STRING,
                description: 'الأسلوب البصري وتوجيه الطباعة المقترح بالعربية (مثلاً: خطوط واضحة مناسبة للطباعة بلون واحد أو DTF).',
              },
              categoryId: {
                type: Type.STRING,
                description: 'معرف القسم الأنسب من قائمة categories.id فقط.',
              },
              confidencePercent: {
                type: Type.INTEGER,
                description: 'نسبة الثقة في التصنيف من 45 إلى 99.',
              },
              reasoningAr: {
                type: Type.STRING,
                description: 'جملة أو جملتان بالعربية تشرحان سبب ربط هذا التصميم أو السكتش بالقسم والمنتجات المقترحة.',
              },
              suggestedSearchKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 إلى 5 كلمات مفتاحية عربية تعبر عن التصميم.',
              },
              matchedProductIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'قائمة من 3 إلى 6 معرفات منتجات صالحة من catalog.products.id مرتبة حسب الأهمية.',
              },
              suggestedColorHex: {
                type: Type.STRING,
                description: 'لون أساسي مستخرج أو مناسب للتصميم بصيغة #RRGGBB.',
              },
              suggestedHeadlineAr: {
                type: Type.STRING,
                description: 'النص أو العنوان المكتشف في التصميم أو عنوان طباعة مقترح قصير.',
              },
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text || '{}').trim()) as Record<string, unknown>;

    const rawMatchedIds = Array.isArray(parsed.matchedProductIds)
      ? parsed.matchedProductIds
          .filter((id): id is ProductId => typeof id === 'string' && productById.has(id as ProductId))
      : [];
    const dedupedMatched: ProductId[] = [];
    for (const pid of rawMatchedIds) {
      if (!dedupedMatched.includes(pid)) dedupedMatched.push(pid);
    }

    let resolvedCategoryId =
      typeof parsed.categoryId === 'string' && categorySet.has(parsed.categoryId)
        ? parsed.categoryId
        : '';
    if (!resolvedCategoryId && dedupedMatched.length > 0) {
      resolvedCategoryId = productById.get(dedupedMatched[0])?.categoryId ?? '';
    }
    if (!resolvedCategoryId || !categorySet.has(resolvedCategoryId)) {
      resolvedCategoryId = validCategories[0].id;
    }

    // Ensure at least 3 matched products from the identified category when needed
    const categoryProducts = PRODUCTS.filter((p) => p.categoryId === resolvedCategoryId);
    for (const cp of categoryProducts) {
      if (dedupedMatched.length >= 6) break;
      if (!dedupedMatched.includes(cp.id)) {
        if (dedupedMatched.length < 3 || cp.categoryId === resolvedCategoryId) {
          dedupedMatched.push(cp.id);
        }
      }
    }

    const matchedCategoryObj = validCategories.find((c) => c.id === resolvedCategoryId) ?? validCategories[0];
    const rawConf = typeof parsed.confidencePercent === 'number' ? Math.round(parsed.confidencePercent) : 88;
    const confidencePercent = Math.max(40, Math.min(99, rawConf));

    const keywords = Array.isArray(parsed.suggestedSearchKeywords)
      ? parsed.suggestedSearchKeywords
          .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          .map((k) => k.trim())
          .slice(0, 5)
      : [matchedCategoryObj.labelAr];

    const rawColor = typeof parsed.suggestedColorHex === 'string' ? parsed.suggestedColorHex.trim() : '';
    const suggestedColorHex = /^#[0-9A-Fa-f]{6}$/.test(rawColor) ? rawColor : '#1E3A8A';

    res.json({
      detectedTypeAr:
        typeof parsed.detectedTypeAr === 'string' && parsed.detectedTypeAr.trim()
          ? parsed.detectedTypeAr.trim()
          : `تصميم متوافق مع ${matchedCategoryObj.labelAr}`,
      designStyleAr:
        typeof parsed.designStyleAr === 'string' && parsed.designStyleAr.trim()
          ? parsed.designStyleAr.trim()
          : 'تصميم قابل للطباعة المباشرة بجودة عالية',
      categoryId: matchedCategoryObj.id,
      categoryLabelAr: matchedCategoryObj.labelAr,
      confidencePercent,
      reasoningAr:
        typeof parsed.reasoningAr === 'string' && parsed.reasoningAr.trim()
          ? parsed.reasoningAr.trim()
          : `تمت مطابقة الشكل والعناصر البصرية في الصورة مع قسم ${matchedCategoryObj.labelAr} والمنتجات المختارة أدناه.`,
      suggestedSearchKeywords: keywords,
      matchedProductIds: dedupedMatched.slice(0, 6),
      suggestedColorHex,
      suggestedHeadlineAr:
        typeof parsed.suggestedHeadlineAr === 'string' && parsed.suggestedHeadlineAr.trim()
          ? parsed.suggestedHeadlineAr.trim()
          : undefined,
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[/api/ai/visual-search] Gemini error:', err);
    const { status, message } = resolveGeminiHttpError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/admin/trend-scout', async (req: Request, res: Response) => {
  const departmentId = (req.body?.departmentId || 'weddings') as TrendDepartmentId;
  const focusNote = typeof req.body?.focusNote === 'string' ? req.body.focusNote.trim() : '';
  const channels = Array.isArray(req.body?.channels)
    ? req.body.channels
    : ['Google Search', 'Instagram', 'Facebook'];

  const dept = TREND_DEPARTMENTS.find((d) => d.id === departmentId) ?? TREND_DEPARTMENTS[0];
  const fallback = buildDemoTrendScoutResult({ departmentId: dept.id, focusNote, channels });

  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.json(fallback);
      return;
    }

    const searchPrompt = `أنت الوكيل التنفيذي المتكامل في لوحة إدارة منصة "OYO AI" (نظام تجارة إلكترونية ذكي للطباعة والتصميم في اليمن والخليج).
تؤدي 5 أدوار متكاملة بالخلفية: باحث ترندات على Google / Instagram / Facebook، ومحلل بصمة بصرية ومقاسات، ومدير مشروع، ومهندس تسعير، ومسوق.

المطلوب: استخدم أداة Google Search الآن للبحث عن أحدث وأفضل نماذج ومواصفات وأسعار السوق في قسم:
- القسم: ${dept.labelAr} (${dept.id})
- موضوع البحث الإرشادي: ${dept.defaultQuery} ${focusNote ? `— تركيز الإدارة الإضافي: ${focusNote}` : ''}
- القنوات المستهدفة: ${channels.join(' + ')}

استخلص مواصفات حقيقية ومقاسات وأوزان (GSM / mm / cm) وحلّل البصمة البصرية والتسعير بحيث يكون سعر "OYO AI" المباشر أقل من متوسط السوق بنسبة 20% إلى 38% وبزمن تنفيذ أسرع (SLA بالساعات).

أعد النتيجة ككائن JSON فقط (بدون أي شرح خارج الـ JSON) بالبنية التالية:
{
  "productTitleAr": "اسم المنتج أو الإصدار الجديد الجذاب باللغة العربية للعميل",
  "marketingTagAr": "شارة قصيرة مثل: إصدار جديد ✨ ترند 2026",
  "marketingCopyAr": "وصف تسويقي مقنع للعميل يوضح المقاس والخامة والجودة والسعر الأقل",
  "headlinePreset": "عنوان افتراضي قصير يظهر على المجسم ثلاثي الأبعاد",
  "subtitlePreset": "سطر فرعي قصير يوضح المواصفة أو المناسبة",
  "paletteHexes": ["#PRIMARY", "#ACCENT", "#SURFACE"],
  "dimensionsSpec": "المقاس الدقيق والخامة والسماكة بالملليمتر/سم والـ GSM",
  "materialFinish": "نوع اللمسة النهائية والطباعة (Foil / UV / DTF / NCR / LED...)",
  "visualMotifAr": "وصف البصمة البصرية وتوزيع العناصر",
  "demandScore": 94,
  "marketAvgPriceYer": 400,
  "oyoPriceYer": 260,
  "estimatedSlaHours": 7,
  "agentRolesLog": {
    "researcher": "ما وجده الباحث في نتائج جوجل والمنصات",
    "designer": "كيف حفظ البصمة البصرية وجهز قالب 3D",
    "pricer": "مقارنة سعر السوق بسعر OYO AI الأقل",
    "marketer": "خطة النشر في قسم إصدارات جديدة",
    "pmDecision": "قرار مدير المشروع بتمرير المواصفات لخطوط التنفيذ المعتمدة في OYO AI"
  }
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: searchPrompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const rawText = (response.text || '').trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.json(fallback);
      return;
    }

    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    const verifiedUrls: Array<{ title: string; uri: string }> = [];
    if (Array.isArray(chunks)) {
      for (const chunk of chunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } }).web;
        if (web?.uri) {
          verifiedUrls.push({
            title: web.title || web.uri,
            uri: web.uri,
          });
        }
      }
    }

    const marketAvgPriceYer =
      typeof parsed.marketAvgPriceYer === 'number' && parsed.marketAvgPriceYer > 0
        ? Math.round(parsed.marketAvgPriceYer)
        : fallback.record.marketAvgPriceYer;
    const rawOyoPrice =
      typeof parsed.oyoPriceYer === 'number' && parsed.oyoPriceYer > 0
        ? Math.round(parsed.oyoPriceYer)
        : fallback.record.oyoPriceYer;
    const oyoPriceYer =
      rawOyoPrice >= marketAvgPriceYer ? Math.round(marketAvgPriceYer * 0.72) : rawOyoPrice;
    const savingsPercent = Math.max(
      15,
      Math.round(((marketAvgPriceYer - oyoPriceYer) / marketAvgPriceYer) * 100)
    );

    const paletteHexes = Array.isArray(parsed.paletteHexes)
      ? parsed.paletteHexes
          .filter((c): c is string => typeof c === 'string' && /^#[0-9A-Fa-f]{6}$/.test(c))
          .slice(0, 3)
      : [];
    const safePalette =
      paletteHexes.length >= 2 ? paletteHexes : fallback.record.fingerprint.paletteHexes;

    const rolesRaw =
      parsed.agentRolesLog && typeof parsed.agentRolesLog === 'object'
        ? (parsed.agentRolesLog as Record<string, unknown>)
        : {};
    const demandScore =
      typeof parsed.demandScore === 'number'
        ? Math.min(99, Math.max(70, Math.round(parsed.demandScore)))
        : fallback.record.fingerprint.demandScore;

    const record: TrendScoutRecord = {
      id: `rel-${dept.id}-${Date.now().toString(36)}`,
      departmentId: dept.id,
      departmentLabelAr: dept.labelAr,
      targetProductId: dept.targetProductId,
      sourceChannels: channels,
      sourceUrls: verifiedUrls.length > 0 ? verifiedUrls.slice(0, 5) : fallback.record.sourceUrls,
      productTitleAr:
        typeof parsed.productTitleAr === 'string' && parsed.productTitleAr.trim()
          ? parsed.productTitleAr.trim()
          : fallback.record.productTitleAr,
      marketingTagAr:
        typeof parsed.marketingTagAr === 'string' && parsed.marketingTagAr.trim()
          ? parsed.marketingTagAr.trim()
          : fallback.record.marketingTagAr,
      marketingCopyAr:
        typeof parsed.marketingCopyAr === 'string' && parsed.marketingCopyAr.trim()
          ? parsed.marketingCopyAr.trim()
          : fallback.record.marketingCopyAr,
      headlinePreset:
        typeof parsed.headlinePreset === 'string' && parsed.headlinePreset.trim()
          ? parsed.headlinePreset.trim()
          : fallback.record.headlinePreset,
      subtitlePreset:
        typeof parsed.subtitlePreset === 'string' && parsed.subtitlePreset.trim()
          ? parsed.subtitlePreset.trim()
          : fallback.record.subtitlePreset,
      fingerprint: {
        fingerprintId: `FP-${dept.id.slice(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`,
        paletteHexes: safePalette,
        dimensionsSpec:
          typeof parsed.dimensionsSpec === 'string' && parsed.dimensionsSpec.trim()
            ? parsed.dimensionsSpec.trim()
            : fallback.record.fingerprint.dimensionsSpec,
        materialFinish:
          typeof parsed.materialFinish === 'string' && parsed.materialFinish.trim()
            ? parsed.materialFinish.trim()
            : fallback.record.fingerprint.materialFinish,
        visualMotifAr:
          typeof parsed.visualMotifAr === 'string' && parsed.visualMotifAr.trim()
            ? parsed.visualMotifAr.trim()
            : fallback.record.fingerprint.visualMotifAr,
        demandScore,
        trendVelocityLabel: demandScore >= 94 ? 'مرتفع جداً 🔥' : 'صاعد بقوة 📈',
      },
      marketAvgPriceYer,
      oyoPriceYer,
      savingsPercent,
      estimatedSlaHours:
        typeof parsed.estimatedSlaHours === 'number' && parsed.estimatedSlaHours > 0
          ? Math.round(parsed.estimatedSlaHours)
          : fallback.record.estimatedSlaHours,
      agentRolesLog: {
        researcher:
          typeof rolesRaw.researcher === 'string' && rolesRaw.researcher
            ? rolesRaw.researcher
            : fallback.record.agentRolesLog.researcher,
        designer:
          typeof rolesRaw.designer === 'string' && rolesRaw.designer
            ? rolesRaw.designer
            : fallback.record.agentRolesLog.designer,
        pricer:
          typeof rolesRaw.pricer === 'string' && rolesRaw.pricer
            ? rolesRaw.pricer
            : fallback.record.agentRolesLog.pricer,
        marketer:
          typeof rolesRaw.marketer === 'string' && rolesRaw.marketer
            ? rolesRaw.marketer
            : fallback.record.agentRolesLog.marketer,
        pmDecision:
          typeof rolesRaw.pmDecision === 'string' && rolesRaw.pmDecision
            ? rolesRaw.pmDecision
            : fallback.record.agentRolesLog.pmDecision,
      },
      status: 'published',
      discoveredAt: `الآن (Google Live) • ${new Date().toLocaleTimeString('ar-YE')}`,
    };

    res.json({ record, demoMode: false });
  } catch (err) {
    const errMessage = err instanceof Error ? err.message : 'fallback';
    console.warn('[/api/admin/trend-scout] using Demo Mode fallback:', errMessage);
    res.json(fallback);
  }
});

async function startServer() {
  let viteServer: { close: () => Promise<void> } | null = null;

  if (!IS_PROD) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`OYO AI server listening on http://0.0.0.0:${PORT}`);
  });

  httpServer.on('error', (err) => {
    console.error(`HTTP server error on port ${PORT}:`, err);
    process.exit(1);
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down OYO AI server...`);
    try {
      await viteServer?.close();
    } catch {
      // ignore vite close errors
    }
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
