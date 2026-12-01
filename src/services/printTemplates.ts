import { PRODUCTS } from '../constants.ts';
import {
  type CustomizationState,
  type DesignDocument,
  type DesignLayer,
  type DesignOptionPreset,
  type PrintFinishOption,
  type PrintMaterialOption,
  type PrintMethodOption,
  type PrintSideId,
  type PrintTemplateSideSpec,
  type PrintTemplateSpec,
  type PrintZoneId,
  type PrintZoneRect,
  ProductId,
} from '../types.ts';

const PAPER_PACKAGING_MATERIALS: PrintMaterialOption[] = [
  { id: 'duplex-350', labelAr: 'ورق كوشيه / دوبلكس 350 جم', costMultiplier: 1.0, setupFeeAddonYer: 0 },
  { id: 'ivory-400', labelAr: 'كرتون أبيض مقوى 400 جم (سلفان)', costMultiplier: 1.12, setupFeeAddonYer: 600 },
  { id: 'kraft-320', labelAr: 'كرافت طبيعي مقوى 320 جم', costMultiplier: 0.96, setupFeeAddonYer: 0 },
];

const BAG_FABRIC_MATERIALS: PrintMaterialOption[] = [
  { id: 'art-paper-250', labelAr: 'ورق مقوى أرت كارد 250 جم', costMultiplier: 1.0, setupFeeAddonYer: 0 },
  { id: 'canvas-280', labelAr: 'قطن كانفاس 280 GSM', costMultiplier: 1.18, setupFeeAddonYer: 700 },
  { id: 'nonwoven-90', labelAr: 'قماش غير منسوج 90 جم', costMultiplier: 0.92, setupFeeAddonYer: 0 },
];

const APPAREL_MATERIALS: PrintMaterialOption[] = [
  { id: 'cotton-200', labelAr: 'قطن صافي 100% — 200 GSM', costMultiplier: 1.0, setupFeeAddonYer: 0 },
  { id: 'cotton-240', labelAr: 'قطن ثقيل فاخر 240 GSM', costMultiplier: 1.15, setupFeeAddonYer: 400 },
];

const LABEL_MATERIALS: PrintMaterialOption[] = [
  { id: 'woven-damask', labelAr: 'نسيج داماسك كثيف مقاوم للغسيل', costMultiplier: 1.0, setupFeeAddonYer: 0 },
  { id: 'genuine-pu-leather', labelAr: 'جلد صناعي فاخر محفور ليزر', costMultiplier: 1.1, setupFeeAddonYer: 500 },
  { id: 'zinc-alloy', labelAr: 'معدن زنك ألوي مصبوغ ومقصوص', costMultiplier: 1.35, setupFeeAddonYer: 1500 },
];

const PACKAGING_METHODS: PrintMethodOption[] = [
  { id: 'offset', labelAr: 'أوفست احترافي (CMYK)', colorSpace: 'CMYK (FOGRA39)', unitAddonYer: 0, setupFeeYer: 1200 },
  { id: 'digital', labelAr: 'رقمي سريع (sRGB)', colorSpace: 'sRGB (Digital/DTF)', unitAddonYer: 35, setupFeeYer: 0 },
  { id: 'screen', labelAr: 'سلك سكرين (لون موحد)', colorSpace: 'Spot + CMYK', unitAddonYer: 15, setupFeeYer: 900 },
  { id: 'hot-foil', labelAr: 'بصمة حرارية ذهبية/فضية', colorSpace: 'Spot + CMYK', unitAddonYer: 85, setupFeeYer: 1800 },
];

const TEXTILE_METHODS: PrintMethodOption[] = [
  { id: 'dtf', labelAr: 'طباعة حرارية DTF عالية الثبات', colorSpace: 'sRGB (Digital/DTF)', unitAddonYer: 0, setupFeeYer: 0 },
  { id: 'screen', labelAr: 'سلك سكرين للكميات', colorSpace: 'Spot + CMYK', unitAddonYer: 0, setupFeeYer: 1000 },
  { id: 'sublimation', labelAr: 'سبلميشن حراري مدمج', colorSpace: 'sRGB (Digital/DTF)', unitAddonYer: 25, setupFeeYer: 0 },
];

const OUTDOOR_METHODS: PrintMethodOption[] = [
  { id: 'uv-flex', labelAr: 'طباعة UV مقاومة للشمس والمطر', colorSpace: 'CMYK (FOGRA39)', unitAddonYer: 0, setupFeeYer: 1500 },
  { id: 'digital', labelAr: 'فينيل رقمي عالي الدقة', colorSpace: 'sRGB (Digital/DTF)', unitAddonYer: 40, setupFeeYer: 400 },
];

const STANDARD_FINISHES: PrintFinishOption[] = [
  { id: 'matte', labelAr: 'سلفان مطفي (Matte)', unitAddonYer: 0, setupFeeAddonYer: 0 },
  { id: 'gloss', labelAr: 'سلفان لامع (Gloss)', unitAddonYer: 10, setupFeeAddonYer: 0 },
  { id: 'soft-touch', labelAr: 'ملمس مخملي Soft-Touch', unitAddonYer: 45, setupFeeAddonYer: 500 },
  { id: 'spot-uv', labelAr: 'لمعة موضعية Spot UV', unitAddonYer: 65, setupFeeAddonYer: 900 },
  { id: 'gold-foil', labelAr: 'ختم ذهبي حراري Hot Foil', unitAddonYer: 95, setupFeeAddonYer: 1200 },
  { id: 'waterproof', labelAr: 'طبقة حماية ضد الماء والخدش', unitAddonYer: 25, setupFeeAddonYer: 300 },
];

interface RawTemplateInput {
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  safeMarginMm: number;
  minDpi: number;
  sides?: PrintTemplateSideSpec[];
  foldLinesMm?: PrintTemplateSideSpec['foldLinesMm'];
  materials?: PrintMaterialOption[];
  methods?: PrintMethodOption[];
  finishes?: PrintFinishOption[];
  profiles?: string[];
  notesAr: string;
}

function buildZonesAndPresets(frontSide: PrintTemplateSideSpec): {
  printZones: Record<PrintZoneId, PrintZoneRect>;
  designPresets: DesignOptionPreset[];
} {
  const isWideLandscape = frontSide.widthMm / Math.max(1, frontSide.heightMm) >= 1.35;
  const foldTopRatio =
    frontSide.foldLinesMm && frontSide.foldLinesMm.length > 0
      ? Math.min(0.26, Math.max(0.11, (frontSide.foldLinesMm[0].offsetMm + 8) / frontSide.heightMm))
      : 0.08;
  const safeSide = Math.max(0.06, Math.min(0.12, frontSide.safeMarginMm / frontSide.widthMm));
  const innerW = Math.round((1 - safeSide * 2) * 1000) / 1000;

  if (isWideLandscape) {
    const printZones: Record<PrintZoneId, PrintZoneRect> = {
      ornament_zone: { id: 'ornament_zone', labelAr: 'إطار وزخارف القالب', xRatio: 0.04, yRatio: 0.06, widthRatio: 0.92, heightRatio: 0.88 },
      logo_zone: { id: 'logo_zone', labelAr: 'منطقة الشعار', xRatio: safeSide, yRatio: 0.14, widthRatio: 0.3, heightRatio: 0.68 },
      title_zone: { id: 'title_zone', labelAr: 'اسم المحل / العنوان الرئيسي', xRatio: 0.4, yRatio: 0.14, widthRatio: 0.52, heightRatio: 0.24 },
      promo_zone: { id: 'promo_zone', labelAr: 'شريط العرض والتخفيض', xRatio: 0.42, yRatio: 0.4, widthRatio: 0.48, heightRatio: 0.14 },
      address_zone: { id: 'address_zone', labelAr: 'العنوان والتفاصيل', xRatio: 0.4, yRatio: 0.58, widthRatio: 0.52, heightRatio: 0.15 },
      contact_zone: { id: 'contact_zone', labelAr: 'منطقة رقم الهاتف', xRatio: 0.4, yRatio: 0.75, widthRatio: 0.52, heightRatio: 0.14 },
    };
    const designPresets: DesignOptionPreset[] = [
      {
        id: 'classic-centered',
        labelAr: 'تصميم 1: كلاسيكي جانبي',
        descriptionAr: 'الشعار يساراً والاسم والعنوان والهاتف يميناً بتوازن احترافي.',
        slotLayout: {
          logo_zone: { xRatio: 0.08, yRatio: 0.2, widthRatio: 0.28, heightRatio: 0.58, alignment: 'center', maxScale: 0.9 },
          title_zone: { xRatio: 0.4, yRatio: 0.16, widthRatio: 0.5, heightRatio: 0.22, alignment: 'right', maxScale: 1 },
          promo_zone: { xRatio: 0.46, yRatio: 0.41, widthRatio: 0.44, heightRatio: 0.13, alignment: 'right', maxScale: 1 },
          address_zone: { xRatio: 0.4, yRatio: 0.58, widthRatio: 0.5, heightRatio: 0.14, alignment: 'right', maxScale: 1 },
          contact_zone: { xRatio: 0.4, yRatio: 0.74, widthRatio: 0.5, heightRatio: 0.14, alignment: 'right', maxScale: 1 },
        },
      },
      {
        id: 'modern-editorial',
        labelAr: 'تصميم 2: حديث متمركز',
        descriptionAr: 'توزيع أفقي متماثل بتركيز على الشعار والعرض التجاري.',
        slotLayout: {
          logo_zone: { xRatio: 0.62, yRatio: 0.18, widthRatio: 0.28, heightRatio: 0.56, alignment: 'center', maxScale: 0.88 },
          title_zone: { xRatio: 0.1, yRatio: 0.18, widthRatio: 0.48, heightRatio: 0.22, alignment: 'left', maxScale: 1 },
          promo_zone: { xRatio: 0.1, yRatio: 0.43, widthRatio: 0.44, heightRatio: 0.13, alignment: 'left', maxScale: 1 },
          address_zone: { xRatio: 0.1, yRatio: 0.59, widthRatio: 0.48, heightRatio: 0.14, alignment: 'left', maxScale: 1 },
          contact_zone: { xRatio: 0.1, yRatio: 0.75, widthRatio: 0.48, heightRatio: 0.13, alignment: 'left', maxScale: 1 },
        },
      },
      {
        id: 'luxury-framed',
        labelAr: 'تصميم 3: إطار فاخر',
        descriptionAr: 'توسيط متكامل للشعار والاسم مع شريط عرض وتواصل واضح بالأسفل.',
        slotLayout: {
          logo_zone: { xRatio: 0.36, yRatio: 0.12, widthRatio: 0.28, heightRatio: 0.34, alignment: 'center', maxScale: 0.85 },
          title_zone: { xRatio: 0.14, yRatio: 0.48, widthRatio: 0.72, heightRatio: 0.16, alignment: 'center', maxScale: 1 },
          promo_zone: { xRatio: 0.24, yRatio: 0.65, widthRatio: 0.52, heightRatio: 0.1, alignment: 'center', maxScale: 1 },
          address_zone: { xRatio: 0.12, yRatio: 0.76, widthRatio: 0.38, heightRatio: 0.11, alignment: 'right', maxScale: 1 },
          contact_zone: { xRatio: 0.52, yRatio: 0.76, widthRatio: 0.36, heightRatio: 0.11, alignment: 'left', maxScale: 1 },
        },
      },
    ];
    return { printZones, designPresets };
  }

  const topStart = Math.round(Math.max(0.1, foldTopRatio) * 1000) / 1000;
  const printZones: Record<PrintZoneId, PrintZoneRect> = {
    ornament_zone: { id: 'ornament_zone', labelAr: 'إطار وزخارف القالب', xRatio: 0.05, yRatio: 0.05, widthRatio: 0.9, heightRatio: 0.9 },
    logo_zone: { id: 'logo_zone', labelAr: 'منطقة الشعار المعتمدة', xRatio: safeSide, yRatio: topStart, widthRatio: innerW, heightRatio: 0.28 },
    title_zone: { id: 'title_zone', labelAr: 'منطقة اسم المحل', xRatio: safeSide, yRatio: topStart + 0.3, widthRatio: innerW, heightRatio: 0.14 },
    promo_zone: { id: 'promo_zone', labelAr: 'شريط العرض والتخفيض', xRatio: 0.16, yRatio: topStart + 0.46, widthRatio: 0.68, heightRatio: 0.09 },
    address_zone: { id: 'address_zone', labelAr: 'منطقة العنوان', xRatio: safeSide, yRatio: topStart + 0.57, widthRatio: innerW, heightRatio: 0.1 },
    contact_zone: { id: 'contact_zone', labelAr: 'منطقة الهاتف والتواصل', xRatio: safeSide, yRatio: topStart + 0.69, widthRatio: innerW, heightRatio: 0.09 },
  };

  const designPresets: DesignOptionPreset[] = [
    {
      id: 'classic-centered',
      labelAr: 'تصميم 1: كلاسيكي متوازن',
      descriptionAr: 'الشعار في الأعلى يتوسط الواجهة وأسفله اسم المحل ثم العرض ثم العنوان والهاتف.',
      slotLayout: {
        logo_zone: { xRatio: 0.29, yRatio: topStart + 0.02, widthRatio: 0.42, heightRatio: 0.24, alignment: 'center', maxScale: 0.86 },
        title_zone: { xRatio: safeSide + 0.02, yRatio: topStart + 0.29, widthRatio: innerW - 0.04, heightRatio: 0.13, alignment: 'center', maxScale: 1 },
        promo_zone: { xRatio: 0.18, yRatio: topStart + 0.45, widthRatio: 0.64, heightRatio: 0.085, alignment: 'center', maxScale: 1 },
        address_zone: { xRatio: safeSide + 0.02, yRatio: topStart + 0.56, widthRatio: innerW - 0.04, heightRatio: 0.095, alignment: 'center', maxScale: 1 },
        contact_zone: { xRatio: safeSide + 0.04, yRatio: topStart + 0.68, widthRatio: innerW - 0.08, heightRatio: 0.09, alignment: 'center', maxScale: 1 },
      },
    },
    {
      id: 'modern-editorial',
      labelAr: 'تصميم 2: حديث وعصري',
      descriptionAr: 'شعار بارز مع محاذاة عصرية وشريط عرض مدمج بأسفل المساحة الآمنة.',
      slotLayout: {
        logo_zone: { xRatio: 0.14, yRatio: topStart + 0.03, widthRatio: 0.36, heightRatio: 0.23, alignment: 'left', maxScale: 0.84 },
        title_zone: { xRatio: safeSide + 0.02, yRatio: topStart + 0.31, widthRatio: innerW - 0.04, heightRatio: 0.13, alignment: 'right', maxScale: 1 },
        promo_zone: { xRatio: 0.14, yRatio: topStart + 0.46, widthRatio: 0.72, heightRatio: 0.085, alignment: 'right', maxScale: 1 },
        address_zone: { xRatio: safeSide + 0.02, yRatio: topStart + 0.57, widthRatio: innerW - 0.04, heightRatio: 0.095, alignment: 'right', maxScale: 1 },
        contact_zone: { xRatio: safeSide + 0.02, yRatio: topStart + 0.69, widthRatio: innerW - 0.04, heightRatio: 0.09, alignment: 'right', maxScale: 1 },
      },
    },
    {
      id: 'luxury-framed',
      labelAr: 'تصميم 3: إطار ملكي فاخر',
      descriptionAr: 'إبراز اسم المحل مع ختم الشعار أعلى الإطار وتفاصيل التواصل بالأسفل.',
      slotLayout: {
        logo_zone: { xRatio: 0.33, yRatio: topStart + 0.01, widthRatio: 0.34, heightRatio: 0.22, alignment: 'center', maxScale: 0.8 },
        title_zone: { xRatio: safeSide + 0.03, yRatio: topStart + 0.26, widthRatio: innerW - 0.06, heightRatio: 0.14, alignment: 'center', maxScale: 1 },
        promo_zone: { xRatio: 0.2, yRatio: topStart + 0.43, widthRatio: 0.6, heightRatio: 0.09, alignment: 'center', maxScale: 1 },
        address_zone: { xRatio: safeSide + 0.03, yRatio: topStart + 0.55, widthRatio: innerW - 0.06, heightRatio: 0.095, alignment: 'center', maxScale: 1 },
        contact_zone: { xRatio: safeSide + 0.04, yRatio: topStart + 0.67, widthRatio: innerW - 0.08, heightRatio: 0.09, alignment: 'center', maxScale: 1 },
      },
    },
  ];
  return { printZones, designPresets };
}

function makeSpec(productId: ProductId, cfg: RawTemplateInput): PrintTemplateSpec {
  const defaultFront: PrintTemplateSideSpec = {
    id: 'front',
    labelAr: 'الوجه الأمامي (الرئيسي)',
    widthMm: cfg.widthMm,
    heightMm: cfg.heightMm,
    bleedMm: cfg.bleedMm,
    safeMarginMm: cfg.safeMarginMm,
    minDpi: cfg.minDpi,
    foldLinesMm: cfg.foldLinesMm,
  };
  const baseSides = cfg.sides ?? [defaultFront];
  const hasBack = baseSides.some((s) => s.id === 'back');
  const sides: PrintTemplateSideSpec[] = hasBack
    ? baseSides
    : [
        ...baseSides,
        {
          ...baseSides[0],
          id: 'back',
          labelAr: 'الوجه الخلفي',
        },
      ];
  const { printZones, designPresets } = buildZonesAndPresets(sides[0]);

  return {
    productId,
    templateVersion: '2.0.0',
    sides,
    supportedColorProfiles: cfg.profiles ?? ['CMYK (FOGRA39)', 'sRGB (Digital/DTF)'],
    materials: cfg.materials ?? PAPER_PACKAGING_MATERIALS,
    methods: cfg.methods ?? PACKAGING_METHODS,
    finishes: cfg.finishes ?? STANDARD_FINISHES,
    printZones,
    designPresets,
    supportsBackView: true,
    notesAr: cfg.notesAr,
  };
}

const TEMPLATE_MAP: Record<ProductId, PrintTemplateSpec> = {
  [ProductId.WeddingCard]: makeSpec(ProductId.WeddingCard, {
    widthMm: 127,
    heightMm: 178,
    bleedMm: 3,
    safeMarginMm: 6,
    minDpi: 300,
    sides: [
      { id: 'front', labelAr: 'الوجه الأمامي (الدعوة)', widthMm: 127, heightMm: 178, bleedMm: 3, safeMarginMm: 6, minDpi: 300 },
      { id: 'back', labelAr: 'الظهر / الظرف المطابق', widthMm: 127, heightMm: 178, bleedMm: 3, safeMarginMm: 6, minDpi: 300 },
    ],
    notesAr: 'مقاس A7 القياسي 127×178 مم مع هامش قص Bleed 3 مم ومنطقة أمان 6 مم للنصوص والزخارف.',
  }),
  [ProductId.WeddingBag]: makeSpec(ProductId.WeddingBag, {
    widthMm: 260,
    heightMm: 320,
    bleedMm: 5,
    safeMarginMm: 12,
    minDpi: 250,
    foldLinesMm: [{ axis: 'y', offsetMm: 35, labelAr: 'ثنية المقبض العلوية' }],
    sides: [
      { id: 'front', labelAr: 'واجهة الكيس الأمامية', widthMm: 260, heightMm: 320, bleedMm: 5, safeMarginMm: 12, minDpi: 250, foldLinesMm: [{ axis: 'y', offsetMm: 35, labelAr: 'ثنية المقبض' }] },
      { id: 'back', labelAr: 'الجهة الخلفية', widthMm: 260, heightMm: 320, bleedMm: 5, safeMarginMm: 12, minDpi: 250 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    notesAr: 'مساحة طباعة الكيس 260×320 مم مع مراعاة ثنية المقابض العلوية 35 مم.',
  }),
  [ProductId.FabricBag]: makeSpec(ProductId.FabricBag, {
    widthMm: 300,
    heightMm: 400,
    bleedMm: 5,
    safeMarginMm: 15,
    minDpi: 220,
    sides: [
      { id: 'front', labelAr: 'الوجه الأمامي للكانفاس', widthMm: 300, heightMm: 400, bleedMm: 5, safeMarginMm: 15, minDpi: 220 },
      { id: 'back', labelAr: 'الوجه الخلفي', widthMm: 300, heightMm: 400, bleedMm: 5, safeMarginMm: 15, minDpi: 220 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    methods: TEXTILE_METHODS,
    notesAr: 'كيس قماش قطني كانفاس 280 GSM — منطقة الطباعة المركزية الآمنة داخل هوامش 15 مم.',
  }),
  [ProductId.FabricBagNonWoven]: makeSpec(ProductId.FabricBagNonWoven, {
    widthMm: 300,
    heightMm: 400,
    bleedMm: 5,
    safeMarginMm: 14,
    minDpi: 220,
    sides: [
      { id: 'front', labelAr: 'الوجه الأمامي (Non-Woven)', widthMm: 300, heightMm: 400, bleedMm: 5, safeMarginMm: 14, minDpi: 220 },
      { id: 'back', labelAr: 'الوجه الخلفي', widthMm: 300, heightMm: 400, bleedMm: 5, safeMarginMm: 14, minDpi: 220 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    methods: TEXTILE_METHODS,
    notesAr: 'قماش غير منسوج 90 GSM خفيف وعالي التحمل — طباعة وجه أو وجهين.',
  }),
  [ProductId.FabricBagDrawstring]: makeSpec(ProductId.FabricBagDrawstring, {
    widthMm: 200,
    heightMm: 300,
    bleedMm: 4,
    safeMarginMm: 12,
    minDpi: 240,
    foldLinesMm: [{ axis: 'y', offsetMm: 38, labelAr: 'مجرى الرباط العلوي' }],
    sides: [
      { id: 'front', labelAr: 'الوجه الأمامي لكيس الرباط', widthMm: 200, heightMm: 300, bleedMm: 4, safeMarginMm: 12, minDpi: 240, foldLinesMm: [{ axis: 'y', offsetMm: 38, labelAr: 'مجرى الرباط' }] },
      { id: 'back', labelAr: 'الوجه الخلفي', widthMm: 200, heightMm: 300, bleedMm: 4, safeMarginMm: 12, minDpi: 240 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    methods: TEXTILE_METHODS,
    notesAr: 'كيس قماش برباط مزدوج 200×300 مم — اترك 38 مم بالأعلى لمجرى السحب.',
  }),
  [ProductId.PlasticCustomBag]: makeSpec(ProductId.PlasticCustomBag, {
    widthMm: 200,
    heightMm: 300,
    bleedMm: 5,
    safeMarginMm: 12,
    minDpi: 240,
    foldLinesMm: [{ axis: 'y', offsetMm: 42, labelAr: 'منطقة فتحة المسكة العلوية' }],
    sides: [
      { id: 'front', labelAr: 'الوجه الأمامي', widthMm: 200, heightMm: 300, bleedMm: 5, safeMarginMm: 12, minDpi: 240, foldLinesMm: [{ axis: 'y', offsetMm: 42, labelAr: 'فتحة المسكة' }] },
      { id: 'back', labelAr: 'الوجه الخلفي', widthMm: 200, heightMm: 300, bleedMm: 5, safeMarginMm: 12, minDpi: 240 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    methods: PACKAGING_METHODS,
    notesAr: 'كيس بلاستيك مطبوع حسب الطلب — مقاس أساسي 200×300 مم قابل للتبديل إلى 300×400 أو 400×500 مم.',
  }),
  [ProductId.TShirt]: makeSpec(ProductId.TShirt, {
    widthMm: 280,
    heightMm: 360,
    bleedMm: 0,
    safeMarginMm: 10,
    minDpi: 300,
    sides: [
      { id: 'front', labelAr: 'الصدر الأمامي (28×36 سم)', widthMm: 280, heightMm: 360, bleedMm: 0, safeMarginMm: 10, minDpi: 300 },
      { id: 'back', labelAr: 'الظهر الكامل (30×40 سم)', widthMm: 300, heightMm: 400, bleedMm: 0, safeMarginMm: 12, minDpi: 300 },
    ],
    materials: APPAREL_MATERIALS,
    methods: TEXTILE_METHODS,
    profiles: ['sRGB (Digital/DTF)', 'Spot (Screen Print)'],
    notesAr: 'لوح طباعة DTF بمقاس صافي 280×360 مم — يفضل شعار PNG شفاف بدقة 300 DPI.',
  }),
  [ProductId.Mug]: makeSpec(ProductId.Mug, {
    widthMm: 200,
    heightMm: 95,
    bleedMm: 2,
    safeMarginMm: 5,
    minDpi: 300,
    sides: [
      { id: 'wrap', labelAr: 'التفاف حراري 360° (200×95 مم)', widthMm: 200, heightMm: 95, bleedMm: 2, safeMarginMm: 5, minDpi: 300 },
    ],
    materials: [
      { id: 'ceramic-11oz', labelAr: 'سيراميك 11 أونصة كوتنج سبلميشن', costMultiplier: 1.0, setupFeeAddonYer: 0 },
      { id: 'magic-mug', labelAr: 'كوب سحري حراري متغير اللون', costMultiplier: 1.25, setupFeeAddonYer: 0 },
    ],
    methods: [TEXTILE_METHODS[2], TEXTILE_METHODS[0]],
    profiles: ['sRGB (Sublimation ICC)'],
    notesAr: 'ملف التفاف الكوب 200×95 مم مع مراعاة مسافة المقبض يميناً ويساراً.',
  }),
  [ProductId.Sticker]: makeSpec(ProductId.Sticker, {
    widthMm: 70,
    heightMm: 70,
    bleedMm: 3,
    safeMarginMm: 4,
    minDpi: 300,
    materials: [
      { id: 'vinyl-white', labelAr: 'فينيل أبيض ضد الماء', costMultiplier: 1.0, setupFeeAddonYer: 0 },
      { id: 'vinyl-clear', labelAr: 'فينيل شفاف عالي النقاء', costMultiplier: 1.12, setupFeeAddonYer: 200 },
    ],
    methods: OUTDOOR_METHODS,
    notesAr: 'ملصق 70×70 مم مع 3 مم زيادة للقص الليزري Die-Cut.',
  }),
  [ProductId.BusinessCard]: makeSpec(ProductId.BusinessCard, {
    widthMm: 85,
    heightMm: 55,
    bleedMm: 3,
    safeMarginMm: 4,
    minDpi: 300,
    sides: [
      { id: 'front', labelAr: 'الوجه الأمامي (85×55 مم)', widthMm: 85, heightMm: 55, bleedMm: 3, safeMarginMm: 4, minDpi: 300 },
      { id: 'back', labelAr: 'الوجه الخلفي + QR', widthMm: 85, heightMm: 55, bleedMm: 3, safeMarginMm: 4, minDpi: 300 },
    ],
    notesAr: 'المقاس الدولي للكرت الشخصي 85×55 مم + 3 مم Bleed من كل جهة ومنطقة أمان 4 مم.',
  }),
  [ProductId.InvoiceBook]: makeSpec(ProductId.InvoiceBook, {
    widthMm: 148,
    heightMm: 210,
    bleedMm: 3,
    safeMarginMm: 8,
    minDpi: 300,
    foldLinesMm: [{ axis: 'y', offsetMm: 15, labelAr: 'منطقة التدبيس والتخريم' }],
    materials: [
      { id: 'ncr-2ply', labelAr: 'ورق مكربن NCR نسختين', costMultiplier: 1.0, setupFeeAddonYer: 0 },
      { id: 'ncr-3ply', labelAr: 'ورق مكربن NCR 3 نسخ', costMultiplier: 1.28, setupFeeAddonYer: 500 },
    ],
    notesAr: 'مقاس A5 القياسي 148×210 مم مع هامش 15 مم للتدبيس والتخريم التسلسلي.',
  }),
  [ProductId.Billboard]: makeSpec(ProductId.Billboard, {
    widthMm: 3000,
    heightMm: 1000,
    bleedMm: 50,
    safeMarginMm: 60,
    minDpi: 72,
    materials: [
      { id: 'flex-backlit', labelAr: 'فلكس مضيء + إطار حديد LED', costMultiplier: 1.0, setupFeeAddonYer: 0 },
      { id: 'acrylic-3d', labelAr: 'أكريليك بارز مع إضاءة LED', costMultiplier: 1.45, setupFeeAddonYer: 3500 },
    ],
    methods: OUTDOOR_METHODS,
    notesAr: 'مقاس اللوحة 3000×1000 مم (3×1 متر) — تقبل دقة 72-150 DPI بالمقياس الحقيقي 1:1 أو فيكتور SVG.',
  }),
  [ProductId.RwnaqAbayaBox400]: makeSpec(ProductId.RwnaqAbayaBox400, {
    widthMm: 350,
    heightMm: 250,
    bleedMm: 5,
    safeMarginMm: 12,
    minDpi: 300,
    foldLinesMm: [
      { axis: 'y', offsetMm: 50, labelAr: 'خط طي الغطاء العلوي' },
      { axis: 'x', offsetMm: 35, labelAr: 'لسان الإغلاق الجانبي' },
    ],
    sides: [
      { id: 'lid', labelAr: 'الغطاء العلوي (350×250 مم)', widthMm: 350, heightMm: 250, bleedMm: 5, safeMarginMm: 12, minDpi: 300 },
      { id: 'front', labelAr: 'الواجهة الأمامية (350×100 مم)', widthMm: 350, heightMm: 100, bleedMm: 5, safeMarginMm: 8, minDpi: 300 },
    ],
    notesAr: 'بوكس عبايات مقاس 35×25×10 سم (350×250×100 مم) — طباعة شعار بلون واحد أو عدة ألوان.',
  }),
  [ProductId.RwnaqAbayaBox600]: makeSpec(ProductId.RwnaqAbayaBox600, {
    widthMm: 400,
    heightMm: 300,
    bleedMm: 5,
    safeMarginMm: 14,
    minDpi: 300,
    foldLinesMm: [{ axis: 'y', offsetMm: 45, labelAr: 'خط طي الغطاء 9 سم' }],
    sides: [
      { id: 'lid', labelAr: 'الغطاء العلوي (400×300 مم)', widthMm: 400, heightMm: 300, bleedMm: 5, safeMarginMm: 14, minDpi: 300 },
      { id: 'front', labelAr: 'الحافة الأمامية (400×90 مم)', widthMm: 400, heightMm: 90, bleedMm: 5, safeMarginMm: 8, minDpi: 300 },
    ],
    notesAr: 'بوكس عبايات وفساتين كبير 40×30×9 سم (500 حبة/باقة).',
  }),
  [ProductId.RwnaqCartonWhite500]: makeSpec(ProductId.RwnaqCartonWhite500, {
    widthMm: 310,
    heightMm: 250,
    bleedMm: 5,
    safeMarginMm: 15,
    minDpi: 250,
    foldLinesMm: [{ axis: 'y', offsetMm: 62, labelAr: 'خط طي القلاب العلوي' }],
    notesAr: 'كرتون شحن أبيض 31×25×12.5 سم (310×250×125 مم).',
  }),
  [ProductId.RwnaqCartonWhite400]: makeSpec(ProductId.RwnaqCartonWhite400, {
    widthMm: 270,
    heightMm: 230,
    bleedMm: 5,
    safeMarginMm: 12,
    minDpi: 250,
    foldLinesMm: [{ axis: 'y', offsetMm: 45, labelAr: 'خط طي القلاب العلوي' }],
    notesAr: 'كرتون شحن أبيض وسط 27×23×9 سم.',
  }),
  [ProductId.RwnaqCartonWhite300]: makeSpec(ProductId.RwnaqCartonWhite300, {
    widthMm: 220,
    heightMm: 150,
    bleedMm: 4,
    safeMarginMm: 10,
    minDpi: 250,
    foldLinesMm: [{ axis: 'y', offsetMm: 38, labelAr: 'خط طي القلاب العلوي' }],
    notesAr: 'كرتون شحن أبيض صغير 22×15×7.5 سم.',
  }),
  [ProductId.RwnaqBagA3]: makeSpec(ProductId.RwnaqBagA3, {
    widthMm: 400,
    heightMm: 300,
    bleedMm: 5,
    safeMarginMm: 14,
    minDpi: 300,
    foldLinesMm: [{ axis: 'y', offsetMm: 35, labelAr: 'ثنية فتحة الكيس' }],
    sides: [
      { id: 'front', labelAr: 'واجهة الكيس A3 (400×300 مم)', widthMm: 400, heightMm: 300, bleedMm: 5, safeMarginMm: 14, minDpi: 300 },
      { id: 'back', labelAr: 'الوجه الخلفي (400×300 مم)', widthMm: 400, heightMm: 300, bleedMm: 5, safeMarginMm: 14, minDpi: 300 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    notesAr: 'كيس ورق مقوى A3 مقاس 40×30×15 سم.',
  }),
  [ProductId.RwnaqBagA4]: makeSpec(ProductId.RwnaqBagA4, {
    widthMm: 320,
    heightMm: 260,
    bleedMm: 5,
    safeMarginMm: 12,
    minDpi: 300,
    sides: [
      { id: 'front', labelAr: 'واجهة الكيس A4 (320×260 مم)', widthMm: 320, heightMm: 260, bleedMm: 5, safeMarginMm: 12, minDpi: 300 },
      { id: 'back', labelAr: 'الوجه الخلفي', widthMm: 320, heightMm: 260, bleedMm: 5, safeMarginMm: 12, minDpi: 300 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    notesAr: 'كيس A4 مقاس 32×26×12 سم.',
  }),
  [ProductId.RwnaqBag27x21]: makeSpec(ProductId.RwnaqBag27x21, {
    widthMm: 210,
    heightMm: 270,
    bleedMm: 4,
    safeMarginMm: 10,
    minDpi: 300,
    sides: [
      { id: 'front', labelAr: 'واجهة الكيس (210×270 مم)', widthMm: 210, heightMm: 270, bleedMm: 4, safeMarginMm: 10, minDpi: 300 },
      { id: 'back', labelAr: 'الوجه الخلفي', widthMm: 210, heightMm: 270, bleedMm: 4, safeMarginMm: 10, minDpi: 300 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    notesAr: 'كيس هدايا وعطور 27×21×10 سم.',
  }),
  [ProductId.RwnaqDressCover]: makeSpec(ProductId.RwnaqDressCover, {
    widthMm: 280,
    heightMm: 180,
    bleedMm: 0,
    safeMarginMm: 10,
    minDpi: 250,
    materials: BAG_FABRIC_MATERIALS,
    methods: TEXTILE_METHODS,
    notesAr: 'مساحة الطباعة المعتمدة على كفر الفساتين (160×70 سم) هي 28×18 سم في المنتصف العلوي.',
  }),
  [ProductId.RwnaqOudQuarterTola]: makeSpec(ProductId.RwnaqOudQuarterTola, {
    widthMm: 125,
    heightMm: 35,
    bleedMm: 3,
    safeMarginMm: 4,
    minDpi: 300,
    foldLinesMm: [{ axis: 'y', offsetMm: 17.5, labelAr: 'محور الغطاء' }],
    notesAr: 'علبة ربع توله بحشوة فوم — واجهة الغطاء 125×35 مم (ارتفاع 30 مم).',
  }),
  [ProductId.RwnaqOudOqia]: makeSpec(ProductId.RwnaqOudOqia, {
    widthMm: 130,
    heightMm: 75,
    bleedMm: 3,
    safeMarginMm: 6,
    minDpi: 300,
    sides: [
      { id: 'lid', labelAr: 'سطح علبة الأوقية (130×75 مم)', widthMm: 130, heightMm: 75, bleedMm: 3, safeMarginMm: 6, minDpi: 300 },
      { id: 'back', labelAr: 'قاعدة العلبة (130×75 مم)', widthMm: 130, heightMm: 75, bleedMm: 3, safeMarginMm: 6, minDpi: 300 },
    ],
    notesAr: 'علبة أوقية عود 13×7.5×3 سم مع درج متالايز وسلفان حماية.',
  }),
  [ProductId.RwnaqOudThumn]: makeSpec(ProductId.RwnaqOudThumn, {
    widthMm: 173,
    heightMm: 100,
    bleedMm: 3,
    safeMarginMm: 8,
    minDpi: 300,
    notesAr: 'علبة ثمن عود 17.3×10 سم بتغليف فاخر.',
  }),
  [ProductId.RwnaqLogoFabric]: makeSpec(ProductId.RwnaqLogoFabric, {
    widthMm: 60,
    heightMm: 20,
    bleedMm: 2,
    safeMarginMm: 3,
    minDpi: 300,
    materials: LABEL_MATERIALS,
    methods: TEXTILE_METHODS,
    notesAr: 'ليبل قماش منسوج 60×20 مم (يبدأ من 1.5 سم) مع ترك 3 مم أمان للخياطة الجانبية.',
  }),
  [ProductId.RwnaqLogoLeather]: makeSpec(ProductId.RwnaqLogoLeather, {
    widthMm: 50,
    heightMm: 25,
    bleedMm: 1,
    safeMarginMm: 3,
    minDpi: 300,
    materials: LABEL_MATERIALS,
    methods: PACKAGING_METHODS,
    notesAr: 'لوقو جلد محفور ليزر 50×25 مم مع هامش 3 مم عن الثقوب والحواف.',
  }),
  [ProductId.RwnaqLogoMetal]: makeSpec(ProductId.RwnaqLogoMetal, {
    widthMm: 45,
    heightMm: 18,
    bleedMm: 1,
    safeMarginMm: 2.5,
    minDpi: 300,
    materials: LABEL_MATERIALS,
    methods: PACKAGING_METHODS,
    notesAr: 'لوقو حديد ومعدن مصبوغ 45×18 مم — يتطلب تصميم فيكتور SVG حاد الحدود.',
  }),
  [ProductId.RwnaqLogoLeatherMetal]: makeSpec(ProductId.RwnaqLogoLeatherMetal, {
    widthMm: 55,
    heightMm: 28,
    bleedMm: 1.5,
    safeMarginMm: 3,
    minDpi: 300,
    materials: LABEL_MATERIALS,
    methods: PACKAGING_METHODS,
    notesAr: 'قاعدة جلد + شعار معدني بارز 55×28 مم.',
  }),
  [ProductId.RwnaqRibbonFabric]: makeSpec(ProductId.RwnaqRibbonFabric, {
    widthMm: 200,
    heightMm: 25,
    bleedMm: 1,
    safeMarginMm: 3,
    minDpi: 300,
    sides: [
      { id: 'wrap', labelAr: 'شريط قماش متكرر (وحدة 200×25 مم / 15م)', widthMm: 200, heightMm: 25, bleedMm: 1, safeMarginMm: 3, minDpi: 300 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    methods: TEXTILE_METHODS,
    notesAr: 'شريط قماش 15 متر بتكرار الشعار كل 200 مم على عرض 25 مم.',
  }),
  [ProductId.RwnaqRibbonSatin]: makeSpec(ProductId.RwnaqRibbonSatin, {
    widthMm: 200,
    heightMm: 25,
    bleedMm: 1,
    safeMarginMm: 3,
    minDpi: 300,
    sides: [
      { id: 'wrap', labelAr: 'شريط ستان ناعم (وحدة 200×25 مم / 15م)', widthMm: 200, heightMm: 25, bleedMm: 1, safeMarginMm: 3, minDpi: 300 },
    ],
    materials: BAG_FABRIC_MATERIALS,
    methods: [PACKAGING_METHODS[3], ...TEXTILE_METHODS],
    notesAr: 'شريط ستان فاخر 15 متر مع خيار البصمة الحرارية أو الطباعة الحريرية.',
  }),
};

export function getPrintTemplate(productId: ProductId): PrintTemplateSpec {
  return TEMPLATE_MAP[productId] ?? TEMPLATE_MAP[ProductId.WeddingCard];
}

export function buildDesignDocumentFromCustomization(
  cust: CustomizationState,
  options?: {
    activeSide?: PrintSideId;
    logoNaturalWidth?: number;
    logoNaturalHeight?: number;
    versionNumber?: number;
  }
): DesignDocument {
  const prod = PRODUCTS.find((p) => p.id === cust.productId) ?? PRODUCTS[0];
  const template = getPrintTemplate(prod.id);
  const requestedSide = options?.activeSide ?? cust.activeSide;
  const validSide =
    requestedSide && template.sides.some((s) => s.id === requestedSide)
      ? requestedSide
      : template.sides[0].id;

  const preset =
    template.designPresets.find((p) => p.id === (cust.designOptionId ?? cust.placementPlan?.designOptionId)) ??
    template.designPresets[0];

  const getSlotBox = (
    layerId: 'customer_logo' | 'shop_name' | 'promo_badge' | 'address_line' | 'phone_line',
    fallbackSlot: keyof typeof preset.slotLayout
  ) => {
    const planned = cust.placementPlan?.layers?.find((l) => l.id === layerId);
    if (planned) {
      return {
        xRatio: planned.xRatio,
        yRatio: planned.yRatio,
        widthRatio: planned.widthRatio,
        heightRatio: planned.heightRatio,
      };
    }
    const def = preset.slotLayout[fallbackSlot];
    return {
      xRatio: def.xRatio,
      yRatio: def.yRatio,
      widthRatio: def.widthRatio,
      heightRatio: def.heightRatio,
    };
  };

  const storeName = (cust.storeName ?? cust.headline ?? '').trim();
  const promoText = (cust.promoText ?? '').trim();
  const addressText = (cust.addressText ?? (!cust.phoneText ? cust.subtitle : '') ?? '').trim();
  const phoneText = (cust.phoneText ?? '').trim();
  const effectiveInk = cust.inkColorHex || cust.accentHex;

  const titleBox = getSlotBox('shop_name', 'title_zone');
  const addrBox = getSlotBox('address_line', 'address_zone');

  const layers: DesignLayer[] = [
    {
      id: 'layer-border',
      side: validSide,
      type: 'border',
      labelAr: 'إطار الزخرفة والهوية',
      xRatio: template.printZones.ornament_zone.xRatio,
      yRatio: template.printZones.ornament_zone.yRatio,
      widthRatio: template.printZones.ornament_zone.widthRatio,
      heightRatio: template.printZones.ornament_zone.heightRatio,
      rotationDeg: 0,
      opacity: 1,
      visible: true,
      locked: true,
      colorHex: effectiveInk,
    },
    {
      id: 'layer-headline',
      side: validSide,
      type: 'text',
      labelAr: 'اسم المحل / العنوان الرئيسي',
      xRatio: titleBox.xRatio,
      yRatio: titleBox.yRatio,
      widthRatio: titleBox.widthRatio,
      heightRatio: titleBox.heightRatio,
      rotationDeg: 0,
      opacity: 1,
      visible: Boolean(storeName),
      locked: true,
      text: storeName,
      fontFamily: 'Cairo, Tahoma, Arial, sans-serif',
      fontSizePt: 22,
      colorHex: effectiveInk,
    },
  ];

  if (promoText) {
    const promoBox = getSlotBox('promo_badge', 'promo_zone');
    layers.push({
      id: 'layer-promo',
      side: validSide,
      type: 'text',
      labelAr: 'عبارة العرض والتخفيض',
      xRatio: promoBox.xRatio,
      yRatio: promoBox.yRatio,
      widthRatio: promoBox.widthRatio,
      heightRatio: promoBox.heightRatio,
      rotationDeg: 0,
      opacity: 1,
      visible: true,
      locked: true,
      text: promoText,
      fontFamily: 'Cairo, Tahoma, Arial, sans-serif',
      fontSizePt: 14,
      colorHex: effectiveInk,
    });
  }

  if (addressText) {
    layers.push({
      id: 'layer-subtitle',
      side: validSide,
      type: 'text',
      labelAr: 'العنوان والموقع',
      xRatio: addrBox.xRatio,
      yRatio: addrBox.yRatio,
      widthRatio: addrBox.widthRatio,
      heightRatio: addrBox.heightRatio,
      rotationDeg: 0,
      opacity: 0.94,
      visible: true,
      locked: true,
      text: addressText,
      fontFamily: 'Cairo, Tahoma, Arial, sans-serif',
      fontSizePt: 12,
      colorHex: effectiveInk,
    });
  }

  if (phoneText) {
    const phoneBox = getSlotBox('phone_line', 'contact_zone');
    layers.push({
      id: 'layer-phone',
      side: validSide,
      type: 'text',
      labelAr: 'رقم الهاتف (محمي)',
      xRatio: phoneBox.xRatio,
      yRatio: phoneBox.yRatio,
      widthRatio: phoneBox.widthRatio,
      heightRatio: phoneBox.heightRatio,
      rotationDeg: 0,
      opacity: 1,
      visible: true,
      locked: true,
      text: phoneText,
      fontFamily: 'Cairo, Tahoma, Arial, sans-serif',
      fontSizePt: 13,
      colorHex: effectiveInk,
    });
  }

  if (cust.logoDataUrl) {
    const logoBox = getSlotBox('customer_logo', 'logo_zone');
    layers.push({
      id: 'layer-logo',
      side: validSide,
      type: 'image',
      labelAr: cust.logoName || 'الشعار المرفوع',
      xRatio: logoBox.xRatio,
      yRatio: logoBox.yRatio,
      widthRatio: logoBox.widthRatio,
      heightRatio: logoBox.heightRatio,
      rotationDeg: 0,
      opacity: 1,
      visible: true,
      locked: true,
      imageDataUrl: cust.logoDataUrl,
      naturalWidth: options?.logoNaturalWidth ?? cust.logoNaturalWidth,
      naturalHeight: options?.logoNaturalHeight ?? cust.logoNaturalHeight,
    });
  }

  return {
    id: `doc-${prod.id}`,
    productId: prod.id,
    templateVersion: template.templateVersion,
    activeSide: validSide,
    backgroundHex: cust.colorHex,
    accentHex: effectiveInk,
    layers,
    versionNumber: options?.versionNumber ?? 1,
    updatedAt: new Date().toISOString(),
  };
}
