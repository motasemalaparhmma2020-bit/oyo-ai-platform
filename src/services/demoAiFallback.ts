import type { AiAgentResponse, AiDesignIdea } from '../types.ts';

interface FallbackAgentInput {
  message: string;
  customerProfile?: {
    name?: string;
    businessType?: string;
    cityId?: string;
    dialect?: string;
  };
  currentProduct?: {
    id?: string;
    nameAr?: string;
  };
}

interface FallbackIdeasInput {
  productName?: string;
  businessType?: string;
  customerName?: string;
  city?: string;
}

const CITY_MATCHERS: Array<{ keywords: string[]; city: string }> = [
  { keywords: ['صنعاء', 'حدة', 'السبعين'], city: 'صنعاء' },
  { keywords: ['عدن', 'كريتر', 'المنصورة'], city: 'عدن' },
  { keywords: ['تعز', 'الحوبان'], city: 'تعز' },
  { keywords: ['إب', 'اب '], city: 'إب' },
  { keywords: ['ذمار'], city: 'ذمار' },
  { keywords: ['المكلا', 'حضرموت', 'سيئون'], city: 'المكلا' },
  { keywords: ['الرياض', 'جدة', 'السعودية'], city: 'الرياض' },
  { keywords: ['دبي', 'أبوظبي', 'الامارات', 'الإمارات'], city: 'دبي' },
];

export function detectArabicDialect(text: string, fallback = 'صنعاني / فصحى'): string {
  const t = text.trim();
  if (/اشتي|ذلحين|مابش|حياك الله|قوي|سوي لي|صنعاء/.test(t)) return 'صنعاني';
  if (/شوف|باقي|عدن|كريتر|المنصورة|بكم ذا/.test(t)) return 'عدني';
  if (/تعز|داير|أبسر|شغله/.test(t)) return 'تعزي';
  if (/حضرموت|المكلا|سيئون|باهي|زايد/.test(t)) return 'حضرمي';
  if (/أبغى|ابي|ابغى|يا هلا|الرياض|دبي|سعودي|خليجي/.test(t)) return 'خليجي';
  return fallback;
}

export function buildDemoAgentResponse(input: FallbackAgentInput): AiAgentResponse {
  const msg = (input.message || '').trim();
  const dialect = detectArabicDialect(msg, input.customerProfile?.dialect || 'صنعاني / فصحى');

  let matchedCity: string | undefined;
  for (const item of CITY_MATCHERS) {
    if (item.keywords.some((k) => msg.includes(k))) {
      matchedCity = item.city;
      break;
    }
  }

  let extractedName: string | undefined;
  const nameMatch = msg.match(/(?:اسمي|أنا|انا)\s+([^\s،,.!]{2,18})/);
  if (nameMatch?.[1] && !['أبغى', 'اشتي', 'اريد', 'أريد'].includes(nameMatch[1])) {
    extractedName = nameMatch[1];
  }

  const isWedding = /عرس|زفاف|زواج|دعو|فرح|عروس|كروت/.test(msg);
  const isRwnaqPackaging =
    /عباي|بوكس|كرتون|كراتين|عود|تول|أوقية|وقية|ثمن|لوقو|ليبل|شريطة|شرائط|كفر|فساتين/.test(
      msg
    );
  const isCafe = /كافيه|قهوة|مطعم|مقهى|شاي|عصير|مأكولات|بقالة|كوب|أكواب/.test(msg);
  const isBusiness = /شركة|متجر|محل|عيادة|صيدلية|مكتب|فواتير|لوح|تيشرت|كارت|بزنس/.test(msg);

  const greetingPrefix =
    dialect === 'صنعاني'
      ? 'حياك الله يا غالي، أبشر!'
      : dialect === 'عدني'
        ? 'أهلاً بك يا طيب، على راسي!'
        : dialect === 'خليجي'
          ? 'يا هلا ومرحباً بك في OYO AI!'
          : 'أهلاً بك في منصة OYO AI!';

  if (isRwnaqPackaging) {
    const brandLabel = extractedName ? `براند ${extractedName}` : 'OYO AI للتغليف';
    return {
      reply: `${greetingPrefix} تم تجهيز تشكيلة التغليف والعبايات والعود من OYO AI: بوكسات عبايات، كراتين شحن بيضاء، أكياس ورق مقوى A3/A4، علب عود فاخرة، ولوقوهات وشرائط بطباعة شعارك. اختر المنتج وشاهده 3D الآن!`,
      detectedDialect: dialect,
      demoMode: true,
      crmUpdate: {
        ...(extractedName ? { name: extractedName } : {}),
        ...(matchedCity ? { city: matchedCity } : {}),
        businessType: 'متجر عبايات / عود / تجارة إلكترونية',
        segment: 'عميل تغليف وبراندات VIP',
        intentSummary: 'يبحث عن بوكسات عبايات وكراتين شحن وعلب عود وشرائط ولوقوهات OYO AI',
      },
      designSuggestion: {
        headline: brandLabel,
        subtitle: `تغليف فاخر بشعارك • OYO AI (${matchedCity || 'صنعاء'})`,
        colorHex: '#FFFFFF',
        reason: 'لون أبيض نقي يبرز طباعة الشعار بلون واحد بجودة OYO AI',
      },
      recommendedProductIds: [
        'rwnaq-abaya-box-400',
        'rwnaq-carton-white-400',
        'rwnaq-bag-a3',
        'rwnaq-oud-oqia',
        'rwnaq-logo-leather',
        'rwnaq-ribbon-satin',
      ],
    };
  }

  if (isWedding) {
    const familyLabel = extractedName ? `أفراح آل ${extractedName}` : 'أفراح آل القحطاني';
    return {
      reply: `${greetingPrefix} جهزت لك طقم الأعراس الملكي على المعاينة 3D الآن مع كروت الدعوة وأكياس التوزيعات والملصقات. تم تحديث ملفك وحساب التوصيل إلى ${matchedCity || 'نطاقك'} بأقل تكلفة شحن عبر OYO AI.`,
      detectedDialect: dialect,
      demoMode: true,
      crmUpdate: {
        ...(extractedName ? { name: extractedName } : {}),
        ...(matchedCity ? { city: matchedCity } : {}),
        businessType: 'تجهيز مناسبة زفاف',
        segment: 'عميل أعراس مهتم VIP',
        intentSummary: 'يبحث عن دعوات أعراس وأكياس وتوزيعات مخصصة',
      },
      designSuggestion: {
        headline: familyLabel,
        subtitle: `ليلة العمر • تشرفنا بحضوركم (${matchedCity || 'صنعاء'})`,
        colorHex: '#881337',
        reason: 'لون عنابي ملكي مطعم بالذهبي مناسب لدعوات وأكياس الأعراس',
      },
      recommendedProductIds: ['wedding-card', 'wedding-bag', 'sticker'],
    };
  }

  if (isCafe) {
    const brandName = extractedName ? `كافيه ${extractedName}` : 'كافيه ومحمصة النخبة';
    return {
      reply: `${greetingPrefix} لمشروع الكافيه والمطعم أنصحك بباقة الهوية الكاملة: أكواب مطبوعة بشعارك + ملصقات تغليف حرارية + دفتر فواتير. طبّقت لك تصميماً جاهزاً على المجسم ثلاثي الأبعاد الآن مع خصم الكميات وتوصيل سريع عبر OYO AI.`,
      detectedDialect: dialect,
      demoMode: true,
      crmUpdate: {
        ...(extractedName ? { name: extractedName } : {}),
        ...(matchedCity ? { city: matchedCity } : {}),
        businessType: 'كافيه ومطعم',
        segment: 'صاحب مشروع ضيافة نشط',
        intentSummary: 'تجهيز أكواب وملصقات وفواتير مطبوعة للنشاط التجاري',
      },
      designSuggestion: {
        headline: brandName,
        subtitle: `طعم أصيل • توصيل سريع (${matchedCity || 'عدن'})`,
        colorHex: '#0F766E',
        reason: 'تصميم تركواز فاخر يبرز الشعار على الأكواب والملصقات',
      },
      recommendedProductIds: ['mug', 'sticker', 'invoice-book'],
    };
  }

  if (isBusiness) {
    const bizTitle = extractedName ? `مؤسسة ${extractedName}` : 'مؤسسة النخبة التجارية';
    return {
      reply: `${greetingPrefix} جهزنا لك باقة الأعمال المتكاملة (كروت شخصية + دفاتر فواتير يدوية + تيشرتات فريق العمل + لوحات إعلانية). يمكنك تعديل النص والألوان ورفع شعارك ومشاهدة النتيجة 3D قبل اعتماد الطلب في OYO AI.`,
      detectedDialect: dialect,
      demoMode: true,
      crmUpdate: {
        ...(extractedName ? { name: extractedName } : {}),
        ...(matchedCity ? { city: matchedCity } : {}),
        businessType: 'شركة / نشاط تجاري',
        segment: 'عميل شركات B2B',
        intentSummary: 'تطوير الهوية المطبوعة والفواتير والكروت واللوحات الإعلانية',
      },
      designSuggestion: {
        headline: bizTitle,
        subtitle: `الجودة والاحترافية • ${matchedCity || 'صنعاء'}`,
        colorHex: '#1D4ED8',
        reason: 'أزرق مؤسسي احترافي يعزز ثقة العملاء',
      },
      recommendedProductIds: ['business-card', 'invoice-book', 'billboard', 'tshirt'],
    };
  }

  return {
    reply: `${greetingPrefix} فهمت طلبك لـ "${input.currentProduct?.nameAr || 'منتجات الطباعة المخصصة'}". جهزت لك تحديثاً مقترحاً على التصميم 3D، ويمكنك تجربة كوبون OYO10 أو OYO20 عند إتمام الطلب، مع تجهيز وتوصيل مباشر إلى ${matchedCity || 'مدينتك'} عبر OYO AI.`,
    detectedDialect: dialect,
    demoMode: true,
    crmUpdate: {
      ...(extractedName ? { name: extractedName } : {}),
      ...(matchedCity ? { city: matchedCity } : {}),
      intentSummary: `استفسار ذكي عن ${input.currentProduct?.nameAr || 'المطبوعات'}: ${msg.slice(0, 60)}`,
    },
    designSuggestion: {
      headline: extractedName ? `تصميم ${extractedName}` : 'OYO AI للطباعة والتغليف',
      subtitle: `${matchedCity || 'اليمن والخليج'} • معاينة 3D معتمدة`,
      colorHex: '#0F172A',
      reason: 'اقتراح ذكي متناسق مع هوية العرض السريع',
    },
    recommendedProductIds: ['rwnaq-abaya-box-400', 'rwnaq-bag-a3', 'wedding-card'],
  };
}

export function buildDemoDesignIdeas(input: FallbackIdeasInput): {
  ideas: AiDesignIdea[];
  demoMode: boolean;
} {
  const brand = (input.customerName || 'العميل').split(' ')[0] || 'النخبة';
  const city = (input.city || 'صنعاء').split(' - ')[0];
  const product = input.productName || 'المنتج المخصص';
  const isWedding = /عرس|زفاف|دعو/.test(`${product} ${input.businessType || ''}`);

  if (isWedding) {
    return {
      demoMode: true,
      ideas: [
        {
          title: 'عنابي ملكي مذهب',
          headline: `أفراح آل ${brand}`,
          subtitle: `تشرفنا بحضوركم • ${city} 2026`,
          colorHex: '#881337',
        },
        {
          title: 'كلاسيكي زمردي فاخر',
          headline: `ليلة زفاف ${brand}`,
          subtitle: 'دامت أفراحكم العامرة • دعوة خاصة',
          colorHex: '#064E3B',
        },
        {
          title: 'كحلي سهرة عصري',
          headline: `مبارك لآل ${brand}`,
          subtitle: `حفل الاستقبال والضيافة • ${city}`,
          colorHex: '#1E3A8A',
        },
      ],
    };
  }

  return {
    demoMode: true,
    ideas: [
      {
        title: 'هوية تجارية حديثة',
        headline: `${brand} للتميز`,
        subtitle: `${product} • ${city}`,
        colorHex: '#1D4ED8',
      },
      {
        title: 'تصميم ضيافة دافئ',
        headline: `علامة ${brand}`,
        subtitle: 'جودة طباعة أصلية ومضمونة',
        colorHex: '#0F766E',
      },
      {
        title: 'إصدار VIP أسود وذهبي',
        headline: `نخبة ${brand}`,
        subtitle: `تصميم مخصص عبر OYO AI • ${city}`,
        colorHex: '#0F172A',
      },
    ],
  };
}
