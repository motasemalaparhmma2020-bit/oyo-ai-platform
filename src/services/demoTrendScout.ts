import { TREND_DEPARTMENTS } from '../constants.ts';
import {
  ProductId,
  type TrendDepartmentId,
  type TrendScoutRecord,
} from '../types.ts';

interface DemoTrendPreset {
  titleAr: string;
  tagAr: string;
  copyAr: string;
  headline: string;
  subtitle: string;
  palette: [string, string, string];
  dimensions: string;
  finish: string;
  motif: string;
  demandScore: number;
  marketAvgYer: number;
  oyoPriceYer: number;
  slaHours: number;
  researcher: string;
  designer: string;
  pricer: string;
  marketer: string;
  pmDecision: string;
  sources: Array<{ title: string; uri: string }>;
}

const DEPARTMENT_PRESETS: Record<TrendDepartmentId, DemoTrendPreset[]> = {
  weddings: [
    {
      titleAr: 'دعوة زفاف شفافة بظرف لؤلؤي وختم شمعي مذهب',
      tagAr: 'إصدار جديد ✨ الأكثر بحثاً',
      copyAr: 'تصميم أوروبي-خليجي أنيق مقاس 130×180 مم بخط عربي مذهب وظرف لؤلؤي فاخر.',
      headline: 'أفراح آل النخبة السعيدة',
      subtitle: 'بكم تكتمل الفرحة • دعوة زفاف خاصة 2026',
      palette: ['#7A1727', '#F3D283', '#FAF6EE'],
      dimensions: '130×180 مم (A7) • ورق قطني لؤلؤي 400 جم + أكريليك',
      finish: 'ختم شمعي مذهب + طباعة Foil بارزة + ربطة شريط حرير',
      motif: 'توازن بصري فاخر: إطار ملكي عنابي مع تذهيب 14pt وشعار مونوغرام متقاطع.',
      demandScore: 97,
      marketAvgYer: 390,
      oyoPriceYer: 245,
      slaHours: 6,
      researcher: 'رصد أعلى صور دعوات الأفراح تفاعلاً في Google وInstagram بمواصفات الظرف اللؤلؤي والختم الشمعي.',
      designer: 'تم حفظ البصمة البصرية (#7A1727 + #F3D283) ومعايرة موضع التذهيب للطباعة الحرارية 3D.',
      pricer: 'سعر السوق 390 ر.ي — وفّرنا إنتاجها محلياً بـ 245 ر.ي (توفير 37%) بزمن 6 ساعات.',
      marketer: 'نشر في شريط "إصدارات جديدة" مع استهداف فوري للمقبلين على الزواج.',
      pmDecision: 'معتمد للإنتاج السريع وتجهيز القالب عبر خطوط تنفيذ OYO AI.',
      sources: [
        { title: 'Google Search — Wax Seal & Pearl Wedding Invitation Trends', uri: 'https://www.google.com/search?q=wax+seal+pearl+envelope+wedding+invitation+trends' },
      ],
    },
  ],
  bags: [
    {
      titleAr: 'كيس قماش غير منسوج (Non-Woven) حراري بمقبض مثقوب 120 GSM',
      tagAr: 'جديد اليوم 🛍️ اقتصادي للمحلات',
      copyAr: 'مقاس 35×40 سم خفيف وقابل لإعادة الاستخدام بتكلفة منخفضة للغاية للبوتيكات والصيدليات.',
      headline: 'متجرك في يد كل عميل',
      subtitle: 'قماش Non-Woven 120 GSM • مقاس 35×40 سم',
      palette: ['#144435', '#FDE68A', '#F8FAFC'],
      dimensions: '35×40×10 سم • Non-Woven 120 GSM مقاوم للرطوبة',
      finish: 'لحام حراري بدون خياطة + طباعة سلك سكرين أو DTF عالية الثبات',
      motif: 'لون أخضر زمردي مشبع مع شعار عالي الوضوح ومساحة طباعة 22×26 سم.',
      demandScore: 91,
      marketAvgYer: 620,
      oyoPriceYer: 410,
      slaHours: 7,
      researcher: 'مسح طلب المتاجر والصيدليات على الأكياس القماشية الاقتصادية 120 GSM البديلة للبلاستيك.',
      designer: 'حفظ البصمة البصرية (#144435 + #FDE68A) ومطابقة نسب الحقيبة ثلاثية الأبعاد 35×40 سم.',
      pricer: 'متوسط السوق 620 ر.ي — سعر OYO AI المباشر 410 ر.ي (أقل بـ 34%) للكميات من 100 كيس.',
      marketer: 'بث مباشر في "إصدارات جديدة" + ربطها بتوصيات المتاجر والكافيهات.',
      pmDecision: 'إضافة فورية للقسم القماشي مع شحن مباشر خلال 7 ساعات.',
      sources: [
        { title: 'Google Search — Non-Woven 120 GSM Retail Bags Sizing', uri: 'https://www.google.com/search?q=custom+non+woven+tote+bag+120gsm+sizes+pricing' },
      ],
    },
  ],
  cards: [
    {
      titleAr: 'كرت أعمال شفاف Frosted PVC + حبر أبيض وذهبي مقاوم للماء',
      tagAr: 'إصدار حصري 🔥 تقنية جديدة',
      copyAr: 'كرت بلاستيكي مصنفر مقاس 85×55 مم لا يتمزق ولا يتأثر بالماء مع رمز تواصل رقمي QR.',
      headline: 'شركتك بلمسة عصرية لا تُنسى',
      subtitle: 'Frosted PVC 500 Micron • مقاوم للماء + QR',
      palette: ['#0F172A', '#38BDF8', '#E2E8F0'],
      dimensions: '85×55 مم • PVC مصنفر 500 ميكرون زوايا دائرية',
      finish: 'طباعة UV مقاومة للخدش + زاوية R3 + باركود QR فوري',
      motif: 'شفافية ضبابية أنيقة مع تباين سماوي وكحلي وحواف دائرية آمنة.',
      demandScore: 92,
      marketAvgYer: 195,
      oyoPriceYer: 130,
      slaHours: 8,
      researcher: 'رصد رواج كروت PVC المصنفرة والبطاقات الرقمية المزودة بـ QR عبر منصات التصميم.',
      designer: 'ضبط البصمة البصرية (#0F172A + #38BDF8) وقالب الزوايا المستديرة داخل استوديو 3D.',
      pricer: 'سعر السوق 195 ر.ي — تسعير OYO AI المباشر 130 ر.ي (توفير 33%) بجودة UV أعلى.',
      marketer: 'نشر كإصدار تقني جديد لرواد الأعمال وشركات العقار والعيادات.',
      pmDecision: 'اعتماد الإطلاق الفوري مع إتاحة المعاينة ثلاثية الأبعاد قبل الطباعة.',
      sources: [
        { title: 'Google Search — Frosted PVC Business Cards UV QR 2026', uri: 'https://www.google.com/search?q=frosted+pvc+transparent+business+cards+UV+QR' },
      ],
    },
  ],
  invoices: [
    {
      titleAr: 'دفتر فواتير مكربن A4 ثلاثي النسخ بترقيم أحمر وختم QR ضريبي',
      tagAr: 'جديد اليوم 🧾 للمؤسسات',
      copyAr: 'مقاس A4 (210×297 مم) ورق NCR ذاتي الكربون 3 نسخ (أبيض/أصفر/وردي) مع تجليد متين وتخريم دقيق.',
      headline: 'مؤسستك التجارية للفواتير المعتمدة',
      subtitle: 'A4 NCR 3-Ply • 50 مجموعة مرقمة تسلسلياً',
      palette: ['#EFF6FF', '#0066FF', '#1E293B'],
      dimensions: '210×297 مم (A4) أو A5 • ورق مكربن ذاتياً 60 GSM',
      finish: '3 نسخ ملونة + ترقيم تسلسلي 6 أرقام + تخريم فصلي نظيف',
      motif: 'ترويسة زرقاء مؤسسية (#0066FF) على جدول فاتورة واضح مع خانة توقيع وختم.',
      demandScore: 90,
      marketAvgYer: 2100,
      oyoPriceYer: 1490,
      slaHours: 10,
      researcher: 'تحليل طلب الشركات والمحلات على دفاتر الفواتير المرقمة A4/A5 بخاصية النسخ التلقائي بدون كربون خارجي.',
      designer: 'بناء البصمة البصرية (#EFF6FF + #0066FF) وتوزيع حقول الكمية والصنف والإجمالي أوتوماتيكياً.',
      pricer: 'متوسط السوق 2,100 ر.ي — سعر OYO AI المباشر 1,490 ر.ي (توفير 29%).',
      marketer: 'تفعيل الباقة في "إصدارات جديدة" مع خصم الكميات لطلب 20 و50 و100 دفتر.',
      pmDecision: 'تحويل المواصفات الآلية لخطوط الأوفست والترقيم في صنعاء وعدن والمكلا.',
      sources: [
        { title: 'Google Search — Custom NCR 3-Part Carbonless Invoice Books', uri: 'https://www.google.com/search?q=custom+NCR+3+part+carbonless+invoice+book+printing' },
      ],
    },
  ],
  mugs: [
    {
      titleAr: 'كوب سيراميك مج 11 أونصة بطباعة 360° ومقبض ملون (حافة ذهبية)',
      tagAr: 'إصدار جديد ☕ ترند الكافيهات',
      copyAr: 'سيراميك عالي اللمعان 11oz مقاوم لغسالة الصحون مع طباعة سبلميشن بانورامية لا تبهت.',
      headline: 'قهوة الصباح بهوية براندك',
      subtitle: 'سيراميك AAA 11oz • طباعة 360° ضد الخدش',
      palette: ['#1F2937', '#F59E0B', '#FFFFFF'],
      dimensions: '82×95 مم (11oz / 330 مل) • مساحة تصميم 200×90 مم',
      finish: 'طلاء Polymer AAA للحرارة العالية + مقبض وحافة بلون مخصص',
      motif: 'أسود مطفي غني مع تباين ذهبي دافئ وشعار التفافي بزاوية 360°.',
      demandScore: 92,
      marketAvgYer: 1750,
      oyoPriceYer: 1290,
      slaHours: 7,
      researcher: 'جمع صور وأفكار أكواب الكافيهات المتخصصة والشركات على Instagram وGoogle.',
      designer: 'تثبيت البصمة البصرية (#1F2937 + #F59E0B) وضبط نسبة التفاف الأسطوانة 3D.',
      pricer: 'سعر السوق 1,750 ر.ي — OYO AI تقدم الكوب بـ 1,290 ر.ي (أقل بـ 26%).',
      marketer: 'نشر فوري في قسم "إصدارات جديدة" مع باقات 12 و24 و50 كوب.',
      pmDecision: 'اعتماد الإنتاج الفوري لدى استوديوهات السبلميشن الشريكة.',
      sources: [
        { title: 'Google Search — Custom 11oz Ceramic Sublimation Mug Trends', uri: 'https://www.google.com/search?q=custom+11oz+sublimation+ceramic+mug+cafe+trends' },
      ],
    },
  ],
  apparel: [
    {
      titleAr: 'تيشرت طواقم Heavyweight 240 GSM مطبوع بتقنية DTF فائق الثبات',
      tagAr: 'جديد اليوم 👕 قطن 100%',
      copyAr: 'قصة عصرية مريحة 240 GSM مقاوم للانكماش مع طباعة صدر وظهر عالية الدقة للفرق والمقاهي.',
      headline: 'طاقم العمل الموحد — 2026',
      subtitle: 'قطن ممشط 240 GSM • طباعة DTF ألوان مشبعة',
      palette: ['#181A20', '#F3C14B', '#F8FAFC'],
      dimensions: 'مقاسات S إلى 3XL • مساحة طباعة 28×35 سم',
      finish: 'قطن 240 جم مضاد للوبر + حبر DTF مرن يتحمل 60 غسلة',
      motif: 'أسود فحمي مع شارة صدر ذهبية نظيفة وتناسق متوازن على الجذع 3D.',
      demandScore: 94,
      marketAvgYer: 3800,
      oyoPriceYer: 2750,
      slaHours: 9,
      researcher: 'تحليل ترند تيشرتات المقاهي والفعاليات بوزن 240 GSM عالية الكثافة.',
      designer: 'حفظ البصمة البصرية (#181A20 + #F3C14B) ومطابقة خامة القماش في المحرك ثلاثي الأبعاد.',
      pricer: 'متوسط السوق 3,800 ر.ي — تسعير OYO AI المباشر 2,750 ر.ي (توفير 28%) بخصم حتى 30%.',
      marketer: 'إطلاق مباشر في "إصدارات جديدة" وتفعيل باقة 10 إلى 100 قطعة.',
      pmDecision: 'تخصيص خطوط DTF سريعة في صنعاء وعدن والرياض لتنفيذ الطلب خلال 9 ساعات.',
      sources: [
        { title: 'Google Search — Heavyweight 240 GSM DTF Staff T-Shirts', uri: 'https://www.google.com/search?q=heavyweight+240gsm+cotton+tshirt+DTF+printing' },
      ],
    },
  ],
  stickers: [
    {
      titleAr: 'لواصق ميتاليك ذهبي ومجسم UV DTF ضد الماء لعبوات العطور والتغليف',
      tagAr: 'إصدار جديد 🏷️ ثلاثي الأبعاد',
      copyAr: 'مقاوم كلياً للماء والزيوت والبرودة بتأثير بارز فاخر يلتصق على الزجاج والبلاستيك والكراتين.',
      headline: 'تغليف يرفع قيمة منتجك',
      subtitle: 'فينيل UV DTF مذهب • قص ليزر حسب الشكل',
      palette: ['#111827', '#FBBF24', '#FFFFFF'],
      dimensions: '50×50 مم إلى 100×100 مم • فينيل مقاوم للماء + لمعة UV',
      finish: 'طباعة بارزة بدون خلفية أو قص ديجيتال دائري مع تذهيب',
      motif: 'إطار مزدوج ذهبي على أسود فخم يعطي تبايناً عالياً لعبوات العطور والقهوة.',
      demandScore: 95,
      marketAvgYer: 110,
      oyoPriceYer: 68,
      slaHours: 5,
      researcher: 'رصد أعلى تصاميم ملصقات التغليف والعطور والكافيهات مبيعاً في المتاجر العالمية.',
      designer: 'استخلاص البصمة البصرية (#111827 + #FBBF24) وضبط مسار القص الدائري في المعاينة 3D.',
      pricer: 'السعر الشائع 110 ر.ي — OYO AI تقدمها بـ 68 ر.ي فقط (توفير 38%).',
      marketer: 'بث في شريط "إصدارات جديدة" وتوصية تلقائية لعملاء التغليف والمشروبات.',
      pmDecision: 'أسرع خط تنفيذ (5 ساعات) مع شحن مباشر عبر OYO AI.',
      sources: [
        { title: 'Google Search — Waterproof Metallic UV DTF Packaging Stickers', uri: 'https://www.google.com/search?q=waterproof+metallic+gold+foil+packaging+stickers' },
      ],
    },
  ],
  billboards: [
    {
      titleAr: 'لوحة واجهة أكريليك بارزة 3D بإضاءة LED محيطية (Backlit)',
      tagAr: 'جديد المشاريع 🪧 ضمان 3 سنوات',
      copyAr: 'حروف أو وجه مضيء بإضاءة LED موفرة للكهرباء ومقاومة لأشعة الشمس والأمطار لمداخل المحلات.',
      headline: 'واجهة محلك تضيء الشارع',
      subtitle: 'هيكل ألمنيوم + أكريليك 5 مم + LED مقاوم للماء IP65',
      palette: ['#0F172A', '#FBBF24', '#E2E8F0'],
      dimensions: '200×80 سم أو 300×100 سم • أكريليك 5 مم + ألمنيوم',
      finish: 'إضاءة LED خلفية دافئة + طباعة فلكس UV تدوم 5 سنوات',
      motif: 'خلفية داكنة أنيقة تبرز الإضاءة الصفراء الذهبية للشعار ليلًا ونهاراً.',
      demandScore: 89,
      marketAvgYer: 48000,
      oyoPriceYer: 36500,
      slaHours: 24,
      researcher: 'تحليل أحدث نماذج واجهات الكافيهات والمراكز التجارية المضيئة بتقنية Backlit LED.',
      designer: 'تثبيت البصمة البصرية (#0F172A + #FBBF24) في نموذج اللوحة المضيئة 3D.',
      pricer: 'السوق 48,000 ر.ي — OYO AI توفرها بـ 36,500 ر.ي (توفير 24%) شاملة التركيب الكهربائي.',
      marketer: 'توجيه مباشر لأصحاب المحلات والعيادات في "إصدارات جديدة".',
      pmDecision: 'إسناد التنفيذ لورش اللوحات الإعلانية القريبة من موقع العميل خلال 24 ساعة.',
      sources: [
        { title: 'Google Search — 3D Acrylic Backlit LED Storefront Signage', uri: 'https://www.google.com/search?q=3D+acrylic+backlit+LED+storefront+signage+specs' },
      ],
    },
  ],
};

export function buildDemoTrendScoutResult(input: {
  departmentId: TrendDepartmentId;
  focusNote?: string;
  channels?: Array<'Google Search' | 'Instagram' | 'Facebook'>;
}): { record: TrendScoutRecord; demoMode: boolean } {
  const dept = TREND_DEPARTMENTS.find((d) => d.id === input.departmentId) ?? TREND_DEPARTMENTS[0];
  const presets = DEPARTMENT_PRESETS[dept.id] ?? DEPARTMENT_PRESETS.weddings;
  const preset = presets[Math.floor(Math.random() * presets.length)];
  const focus = input.focusNote?.trim();
  const savingsPercent = Math.max(
    18,
    Math.round(((preset.marketAvgYer - preset.oyoPriceYer) / preset.marketAvgYer) * 100)
  );

  const channels: Array<'Google Search' | 'Instagram' | 'Facebook'> =
    input.channels && input.channels.length > 0
      ? input.channels
      : ['Google Search', 'Instagram', 'Facebook'];

  const record: TrendScoutRecord = {
    id: `rel-${dept.id}-${Date.now().toString(36)}`,
    departmentId: dept.id,
    departmentLabelAr: dept.labelAr,
    targetProductId: dept.targetProductId as ProductId,
    sourceChannels: channels,
    sourceUrls: preset.sources,
    productTitleAr: focus ? `${preset.titleAr} (${focus})` : preset.titleAr,
    marketingTagAr: preset.tagAr,
    marketingCopyAr: preset.copyAr,
    headlinePreset: focus ? `${preset.headline} • ${focus}` : preset.headline,
    subtitlePreset: preset.subtitle,
    fingerprint: {
      fingerprintId: `FP-${dept.id.slice(0, 2).toUpperCase()}-${Math.floor(1000 + Math.random() * 8999)}`,
      paletteHexes: [...preset.palette],
      dimensionsSpec: preset.dimensions,
      materialFinish: preset.finish,
      visualMotifAr: preset.motif,
      demandScore: preset.demandScore,
      trendVelocityLabel: preset.demandScore >= 94 ? 'مرتفع جداً 🔥' : 'صاعد بقوة 📈',
    },
    marketAvgPriceYer: preset.marketAvgYer,
    oyoPriceYer: preset.oyoPriceYer,
    savingsPercent,
    estimatedSlaHours: preset.slaHours,
    agentRolesLog: {
      researcher: focus ? `${preset.researcher} (تركيز: ${focus})` : preset.researcher,
      designer: preset.designer,
      pricer: preset.pricer,
      marketer: preset.marketer,
      pmDecision: preset.pmDecision,
    },
    status: 'published',
    discoveredAt: `اليوم ${new Date().toLocaleTimeString('ar-YE')}`,
  };

  return { record, demoMode: true };
}
