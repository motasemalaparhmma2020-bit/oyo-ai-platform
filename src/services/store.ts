import {
  CITIES,
  CURRENCIES,
  DEFAULT_SIZE_OPTIONS,
  DEFAULT_THICKNESS_OPTIONS,
  INITIAL_SCOUT_RELEASES,
  ORDER_STATUS_STEPS,
  PAYMENT_METHODS,
  PREVIEW_FEE_YER,
  PRINT_INK_SWATCHES,
  PRODUCTS,
} from '../constants.ts';
import {
  type AiAlternativePreviewId,
  type AiChatMessage,
  type CartItem,
  CurrencyCode,
  type CustomerProfile,
  type CustomizationState,
  DeliverySpeed,
  type DesignDocument,
  type OrderAuditEntry,
  type OrderRecord,
  OrderStatus,
  PaymentMethodId,
  type PreflightReport,
  type PricingBreakdown,
  type PrintHubSubType,
  type PrintTemplateSpec,
  type ProductDefinition,
  ProductId,
  ProductionOrderStatus,
  type SavedDesignVersion,
  type TrendScoutRecord,
} from '../types.ts';
import {
  createCompactLogoThumbnailForAi,
  generateDeterministicPlacementPlan,
  requestAiPlacementPlan,
  validateAndClampPlacementLayout,
} from './aiPlacementAgent.ts';
import { requestAiStudioPreviewMeta } from './aiService.ts';
import { analyzeLogoMetadata } from './logoAnalyzer.ts';
import { runPreflightCheck } from './preflightEngine.ts';
import { calculateOrderQuote } from './pricingEngine.ts';
import { routeOrderToNearestVendor } from './printRouter.ts';
import {
  buildDesignDocumentFromCustomization,
  getPrintTemplate,
} from './printTemplates.ts';
import { generateStudioPreviewPackage } from './studioMockupRenderer.ts';
import { generatePrintableSvg } from './svgDocumentExporter.ts';

const STORAGE_KEY = 'oyo_ai_platform_state_v3';

interface PersistedData {
  profile: CustomerProfile;
  orders: OrderRecord[];
  currency: CurrencyCode;
  cart: CartItem[];
  customization?: CustomizationState;
  savedDesignVersions?: SavedDesignVersion[];
  trendReleases?: TrendScoutRecord[];
  dailyAutoScoutEnabled?: boolean;
  lastScoutRunAt?: string;
}

function defaultGuestProfile(): CustomerProfile {
  return {
    id: 'guest-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
    isGuest: true,
    name: '',
    phone: '',
    businessType: '',
    cityId: 'sanaa',
    addressDetail: CITIES[0].districtDefaultAr,
    dialect: 'صنعاني / فصحى',
    segment: 'زائر ضيف (بدون تسجيل مسبق)',
    intentSummary: 'يستكشف المنتجات ويصمم طلبه مباشرة كضيف',
    visitsCount: 1,
    previewsBilledCount: 0,
    previewsUnsettledCount: 0,
    totalSpentYer: 0,
    recommendedProductIds: [
      ProductId.RwnaqAbayaBox400,
      ProductId.RwnaqBagA3,
      ProductId.WeddingCard,
    ],
    events: [
      {
        timestamp: new Date().toLocaleTimeString('ar-YE'),
        type: 'visit',
        summaryAr: 'بدء جلسة تصميم كضيف في منصة OYO AI.',
      },
    ],
  };
}

function loadPersisted(): PersistedData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      const validProductIds = new Set<string>(Object.values(ProductId));
      const profile = { ...defaultGuestProfile(), ...(parsed.profile ?? {}) };
      profile.visitsCount = (profile.visitsCount || 0) + 1;
      if (Array.isArray(profile.recommendedProductIds)) {
        profile.recommendedProductIds = profile.recommendedProductIds.filter((id) =>
          validProductIds.has(id)
        );
      }
      if (!profile.recommendedProductIds || profile.recommendedProductIds.length === 0) {
        profile.recommendedProductIds = [
          ProductId.RwnaqAbayaBox400,
          ProductId.RwnaqBagA3,
          ProductId.WeddingCard,
        ];
      }
      const safeCart = Array.isArray(parsed.cart)
        ? parsed.cart.filter((item) => item && validProductIds.has(item.productId))
        : [];
      const safeCustomization =
        parsed.customization && validProductIds.has(parsed.customization.productId)
          ? parsed.customization
          : undefined;
      const safeVersions = Array.isArray(parsed.savedDesignVersions)
        ? parsed.savedDesignVersions.filter(
            (v) => v && v.customization && validProductIds.has(v.customization.productId)
          )
        : [];
      return {
        profile,
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        currency: parsed.currency ?? CurrencyCode.YER,
        cart: safeCart,
        customization: safeCustomization,
        savedDesignVersions: safeVersions,
        trendReleases:
          Array.isArray(parsed.trendReleases) && parsed.trendReleases.length > 0
            ? parsed.trendReleases
            : [...INITIAL_SCOUT_RELEASES],
        dailyAutoScoutEnabled:
          typeof parsed.dailyAutoScoutEnabled === 'boolean' ? parsed.dailyAutoScoutEnabled : true,
        lastScoutRunAt: parsed.lastScoutRunAt || 'اليوم 03:00 ص (تلقائي)',
      };
    }
  } catch {
    // Fallback to clean guest state
  }
  return {
    profile: defaultGuestProfile(),
    orders: [],
    currency: CurrencyCode.YER,
    cart: [],
    savedDesignVersions: [],
    trendReleases: [...INITIAL_SCOUT_RELEASES],
    dailyAutoScoutEnabled: true,
    lastScoutRunAt: 'اليوم 03:00 ص (تلقائي)',
  };
}

export type StoreListener = () => void;

export class OyoStore {
  private listeners = new Set<StoreListener>();
  public profile: CustomerProfile;
  public orders: OrderRecord[];
  public currency: CurrencyCode;
  public cart: CartItem[];
  public trendReleases: TrendScoutRecord[];
  public dailyAutoScoutEnabled: boolean;
  public lastScoutRunAt: string;
  public selectedPaymentMethod: PaymentMethodId = PaymentMethodId.CashOnDelivery;
  public deliverySpeed: DeliverySpeed = DeliverySpeed.Standard;
  public deliveryTimeMode: 'now' | 'later' = 'now';
  public couponCode = '';
  public orderNotes = '';
  public customization: CustomizationState;
  public chatMessages: AiChatMessage[];
  public customCoords: { lat: number; lng: number } | null = null;
  public gpsStatusLabel: string | null = null;
  public lastToastMessage: string | null = null;
  public lastConfirmedOrder: OrderRecord | null = null;
  public savedDesignVersions: SavedDesignVersion[] = [];
  public isAiPlacementBusy = false;
  public readonly isDemoMode = true;

  constructor() {
    const loaded = loadPersisted();
    this.profile = loaded.profile;
    this.orders = loaded.orders;
    this.currency = loaded.currency;
    this.cart = loaded.cart;
    this.savedDesignVersions = loaded.savedDesignVersions ?? [];
    this.trendReleases = loaded.trendReleases ?? [...INITIAL_SCOUT_RELEASES];
    this.dailyAutoScoutEnabled = loaded.dailyAutoScoutEnabled ?? true;
    this.lastScoutRunAt = loaded.lastScoutRunAt ?? 'اليوم 03:00 ص (تلقائي)';

    const baseProd =
      (loaded.customization
        ? PRODUCTS.find((p) => p.id === loaded.customization?.productId)
        : undefined) ?? PRODUCTS[0];
    const baseTpl = getPrintTemplate(baseProd.id);
    const initialInkHex = baseProd.swatches[0].accentHex;
    const initialInkName =
      PRINT_INK_SWATCHES.find((i) => i.hex.toLowerCase() === initialInkHex.toLowerCase())?.labelAr ?? 'ذهبي';
    const defaultCust: CustomizationState = {
      productId: baseProd.id,
      colorHex: baseProd.swatches[0].hex,
      accentHex: initialInkHex,
      inkColorHex: initialInkHex,
      inkColorNameAr: initialInkName,
      sizeOptionId: DEFAULT_SIZE_OPTIONS[0].id,
      sizeLabelAr: DEFAULT_SIZE_OPTIONS[0].labelAr,
      thicknessId: DEFAULT_THICKNESS_OPTIONS[0].id,
      thicknessLabelAr: DEFAULT_THICKNESS_OPTIONS[0].labelAr,
      printSidesCount: 1,
      designColorsCount: 1,
      headline: baseProd.defaultHeadline,
      subtitle: baseProd.defaultSubtitle,
      storeName: baseProd.defaultHeadline,
      addressText: baseProd.defaultSubtitle,
      phoneText: '',
      promoText: '',
      businessActivityText: '',
      designOptionId: 'classic-centered',
      logoDataUrl: null,
      originalLogoDataUrl: null,
      logoName: null,
      logoAnalysis: null,
      approveOpaqueLogoBg: false,
      aiStudioPreviewUrl: null,
      aiAlternativePreviews: [],
      activeAlternativeId: null,
      aiStudioFeeAdded: false,
      quantity: baseProd.defaultQuantity,
      materialId: baseTpl.materials[0].id,
      methodId: baseTpl.methods[0].id,
      finishId: baseTpl.finishes[0].id,
      colorsCount: 1,
      activeSide: baseTpl.sides[0].id,
    };
    const mergedCust: CustomizationState = loaded.customization
      ? {
          ...defaultCust,
          ...loaded.customization,
          storeName: loaded.customization.storeName ?? loaded.customization.headline ?? defaultCust.storeName,
          addressText:
            loaded.customization.addressText ?? loaded.customization.subtitle ?? defaultCust.addressText,
          inkColorHex: loaded.customization.inkColorHex ?? loaded.customization.accentHex ?? defaultCust.inkColorHex,
        }
      : defaultCust;
    mergedCust.placementPlan = validateAndClampPlacementLayout(
      mergedCust.placementPlan ?? { designOptionId: mergedCust.designOptionId },
      mergedCust,
      baseTpl
    );
    this.customization = mergedCust;

    const greetingName = this.profile.name.trim() || 'بك';
    this.chatMessages = [
      {
        role: 'assistant',
        dialectTag: this.profile.dialect,
        timestamp: new Date().toLocaleTimeString('ar-YE'),
        text: `حياك الله يا ${greetingName}! أنا مساعد OYO AI الذكي. يمكنك التصفح والتصميم بحرية كضيف بدون تسجيل، وعند اعتماد طلبك سنجهزه ونوصله لعنوانك عبر OYO AI.`,
      },
    ];

    this.persist();
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    this.persist();
    for (const listener of this.listeners) {
      listener();
    }
  }

  private persist() {
    try {
      const data: PersistedData = {
        profile: this.profile,
        orders: this.orders,
        currency: this.currency,
        cart: this.cart,
        customization: this.customization,
        savedDesignVersions: this.savedDesignVersions.slice(0, 10),
        trendReleases: this.trendReleases,
        dailyAutoScoutEnabled: this.dailyAutoScoutEnabled,
        lastScoutRunAt: this.lastScoutRunAt,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }

  getActiveProduct(): ProductDefinition {
    return PRODUCTS.find((p) => p.id === this.customization.productId) ?? PRODUCTS[0];
  }

  getActivePrintTemplate(): PrintTemplateSpec {
    return getPrintTemplate(this.customization.productId);
  }

  getActiveDesignDocument(): DesignDocument {
    return buildDesignDocumentFromCustomization(this.customization, {
      activeSide: this.customization.activeSide,
      logoNaturalWidth: this.customization.logoNaturalWidth,
      logoNaturalHeight: this.customization.logoNaturalHeight,
    });
  }

  runActivePreflight(): PreflightReport {
    return runPreflightCheck(this.getActiveDesignDocument(), this.getActivePrintTemplate(), {
      logoAnalysis: this.customization.logoAnalysis,
      approveOpaqueLogoBg: this.customization.approveOpaqueLogoBg,
    });
  }

  getActivePricingBreakdown(deliveryFeeYer = 0): PricingBreakdown {
    const prod = this.getActiveProduct();
    const tpl = this.getActivePrintTemplate();
    const sizeOpt = DEFAULT_SIZE_OPTIONS.find((s) => s.id === this.customization.sizeOptionId);
    const thickOpt = DEFAULT_THICKNESS_OPTIONS.find((t) => t.id === this.customization.thicknessId);
    return calculateOrderQuote({
      product: prod,
      template: tpl,
      quantity: this.customization.quantity,
      materialId: this.customization.materialId ?? tpl.materials[0].id,
      methodId: this.customization.methodId ?? tpl.methods[0].id,
      finishId: this.customization.finishId ?? tpl.finishes[0].id,
      colorsCount: this.customization.colorsCount ?? 1,
      designColorsCount: this.customization.designColorsCount ?? this.customization.colorsCount ?? 1,
      printSidesCount: this.customization.printSidesCount ?? 1,
      sizeMultiplier: sizeOpt?.costMultiplier ?? 1,
      thicknessMultiplier: thickOpt?.costMultiplier ?? 1,
      aiStudioFeeYer: this.customization.aiStudioFeeAdded ? PREVIEW_FEE_YER : 0,
      deliveryFeeYer,
    });
  }

  exportActiveFlatSvg(includeGuides = true): string {
    return generatePrintableSvg(this.getActiveDesignDocument(), this.getActivePrintTemplate(), {
      side: this.customization.activeSide,
      includeGuides,
    });
  }

  formatPrice(yerAmount: number, overrideCurrency?: CurrencyCode): string {
    const code = overrideCurrency ?? this.currency;
    const cfg = CURRENCIES[code];
    if (code === CurrencyCode.YER) {
      return `${Math.round(yerAmount).toLocaleString('en-US')} ${cfg.symbol}`;
    }
    const converted = yerAmount / cfg.yerPerUnit;
    const formatted =
      converted < 10 ? converted.toFixed(2) : Math.round(converted).toLocaleString('en-US');
    return `${formatted} ${cfg.symbol}`;
  }

  getTierDiscountPercent(prod: ProductDefinition, quantity: number): number {
    const exactTier = prod.tiers.find((t) => t.quantity === quantity);
    if (exactTier) return exactTier.discountPercent;
    if (quantity >= 500) return 12;
    if (quantity >= 250) return 8;
    if (quantity >= 100) return 4;
    return 0;
  }

  getUnitPriceForProduct(prod: ProductDefinition, quantity: number): number {
    const tierDisc = this.getTierDiscountPercent(prod, quantity);
    return Math.round(prod.baseUnitPriceYer * (1 - tierDisc / 100));
  }

  getCurrentUnitPriceYer(): number {
    return this.getActivePricingBreakdown(0).unitFinalYer;
  }

  getCurrentSubtotalYer(): number {
    const breakdown = this.getActivePricingBreakdown(0);
    return breakdown.productionSubtotalYer + breakdown.oyoMarginYer + breakdown.aiStudioFeeYer;
  }

  getUnsettledPreviewFeeYer(): number {
    return this.profile.previewsUnsettledCount * PREVIEW_FEE_YER;
  }

  getCartSubtotalYer(): number {
    return this.cart.reduce((sum, item) => sum + item.subtotalYer, 0);
  }

  getCouponDiscountYer(): number {
    // Rule 10: Fake promotional coupon codes disabled until verified campaign rules exist in DB.
    return 0;
  }

  selectProduct(productId: ProductId) {
    const prevProd = this.getActiveProduct();
    const prod = PRODUCTS.find((p) => p.id === productId);
    if (!prod) return;
    const tpl = getPrintTemplate(prod.id);

    const prevStoreName = (this.customization.storeName ?? this.customization.headline ?? '').trim();
    const prevAddr = (this.customization.addressText ?? this.customization.subtitle ?? '').trim();
    const hasCustomBrandName = prevStoreName.length > 0 && prevStoreName !== prevProd.defaultHeadline;
    const hasCustomAddress = prevAddr.length > 0 && prevAddr !== prevProd.defaultSubtitle;

    const nextStoreName = hasCustomBrandName ? prevStoreName : prod.defaultHeadline;
    const nextAddress = hasCustomAddress ? prevAddr : prod.defaultSubtitle;

    const nextInkHex = prod.swatches[0].accentHex;
    const nextInkName =
      PRINT_INK_SWATCHES.find((i) => i.hex.toLowerCase() === nextInkHex.toLowerCase())?.labelAr ?? 'ذهبي';
    const nextCust: CustomizationState = {
      ...this.customization,
      productId: prod.id,
      colorHex: prod.swatches[0].hex,
      accentHex: nextInkHex,
      inkColorHex: nextInkHex,
      inkColorNameAr: nextInkName,
      sizeOptionId: DEFAULT_SIZE_OPTIONS[0].id,
      sizeLabelAr: DEFAULT_SIZE_OPTIONS[0].labelAr,
      thicknessId: DEFAULT_THICKNESS_OPTIONS[0].id,
      thicknessLabelAr: DEFAULT_THICKNESS_OPTIONS[0].labelAr,
      printSidesCount: 1,
      designColorsCount: 1,
      headline: nextStoreName,
      subtitle: nextAddress,
      storeName: nextStoreName,
      addressText: nextAddress,
      quantity: prod.defaultQuantity,
      materialId: tpl.materials[0].id,
      methodId: tpl.methods[0].id,
      finishId: tpl.finishes[0].id,
      colorsCount: 1,
      activeSide: tpl.sides[0].id,
      aiGeneratedNote: undefined,
      aiStudioPreviewUrl: null,
      aiAlternativePreviews: [],
      activeAlternativeId: null,
      aiStudioFeeAdded: false,
    };

    if (nextCust.logoDataUrl) {
      nextCust.logoAnalysis = analyzeLogoMetadata({
        dataUrl: nextCust.logoDataUrl,
        fileName: nextCust.logoName,
        naturalWidth: nextCust.logoNaturalWidth,
        naturalHeight: nextCust.logoNaturalHeight,
        hasTransparency: nextCust.logoAnalysis?.hasTransparency,
        hasOpaqueBackground: nextCust.logoAnalysis?.hasOpaqueBackground,
        detectedBgHex: nextCust.logoAnalysis?.detectedBgHex,
        templateSide: tpl.sides[0],
        logoZoneWidthRatio: tpl.printZones.logo_zone.widthRatio,
        approveOpaqueLogoBg: nextCust.approveOpaqueLogoBg,
      });
    }

    nextCust.placementPlan = generateDeterministicPlacementPlan(nextCust, tpl);
    this.customization = nextCust;
    this.recordEvent('customize', `تصفح وتخصيص: ${prod.nameAr}`);
    this.emit();
  }

  selectPrintHubSubType(sub: PrintHubSubType) {
    this.selectProduct(sub.targetProductId);
    const prod = this.getActiveProduct();
    const patch: Partial<CustomizationState> = {};
    if (sub.presetColorHex) patch.colorHex = sub.presetColorHex;
    if (sub.presetInkHex) {
      patch.inkColorHex = sub.presetInkHex;
      patch.accentHex = sub.presetInkHex;
      patch.inkColorNameAr =
        PRINT_INK_SWATCHES.find((i) => i.hex.toLowerCase() === sub.presetInkHex!.toLowerCase())?.labelAr ??
        'ذهبي';
    }
    if (sub.presetSizeId) {
      const sz = DEFAULT_SIZE_OPTIONS.find((s) => s.id === sub.presetSizeId);
      if (sz) {
        patch.sizeOptionId = sz.id;
        patch.sizeLabelAr = sz.labelAr;
      }
    }
    if (sub.presetThicknessId) {
      const th = DEFAULT_THICKNESS_OPTIONS.find((t) => t.id === sub.presetThicknessId);
      if (th) {
        patch.thicknessId = th.id;
        patch.thicknessLabelAr = th.labelAr;
      }
    }
    patch.aiGeneratedNote = `${sub.titleAr} • ${sub.gsmOrSpecAr}`;
    if (Object.keys(patch).length > 0) {
      this.updateCustomization(patch);
    }
    this.showToast(`✨ تم فتح استوديو ${prod.nameAr} (${sub.titleAr})`);
  }

  updateCustomization(partial: Partial<CustomizationState>) {
    const merged: CustomizationState = {
      ...this.customization,
      ...partial,
    };

    if ('inkColorHex' in partial && partial.inkColorHex) {
      merged.accentHex = partial.inkColorHex;
      if (!('inkColorNameAr' in partial)) {
        merged.inkColorNameAr =
          PRINT_INK_SWATCHES.find((i) => i.hex.toLowerCase() === partial.inkColorHex!.toLowerCase())?.labelAr ??
          merged.inkColorNameAr ??
          'مخصص';
      }
    }

    if ('storeName' in partial && !('headline' in partial)) {
      merged.headline = partial.storeName ?? '';
    } else if ('headline' in partial && !('storeName' in partial)) {
      merged.storeName = partial.headline ?? '';
    }

    if ('addressText' in partial && !('subtitle' in partial)) {
      merged.subtitle = partial.addressText ?? '';
    } else if ('subtitle' in partial && !('addressText' in partial)) {
      merged.addressText = partial.subtitle ?? '';
    }

    if (partial.logoDataUrl === null) {
      merged.originalLogoDataUrl = null;
      merged.logoAnalysis = null;
      merged.approveOpaqueLogoBg = false;
    }

    const tpl = getPrintTemplate(merged.productId);
    const activeSide =
      tpl.sides.find((s) => s.id === (merged.activeSide ?? tpl.sides[0].id)) ?? tpl.sides[0];

    if (merged.logoDataUrl && ('approveOpaqueLogoBg' in partial || 'activeSide' in partial)) {
      merged.logoAnalysis = analyzeLogoMetadata({
        dataUrl: merged.logoDataUrl,
        fileName: merged.logoName,
        naturalWidth: merged.logoNaturalWidth,
        naturalHeight: merged.logoNaturalHeight,
        hasTransparency: merged.logoAnalysis?.hasTransparency,
        hasOpaqueBackground: merged.logoAnalysis?.hasOpaqueBackground,
        detectedBgHex: merged.logoAnalysis?.detectedBgHex,
        templateSide: activeSide,
        logoZoneWidthRatio: tpl.printZones.logo_zone.widthRatio,
        approveOpaqueLogoBg: merged.approveOpaqueLogoBg,
      });
    }

    const presetChanged =
      'designOptionId' in partial &&
      partial.designOptionId !== undefined &&
      !('placementPlan' in partial);
    const planBase = presetChanged
      ? { designOptionId: partial.designOptionId, sourceEngine: 'smart-layout-rules' as const }
      : (merged.placementPlan ?? { designOptionId: merged.designOptionId });

    merged.placementPlan = validateAndClampPlacementLayout(planBase, merged, tpl);
    this.customization = merged;
    this.emit();

    const visualInputChanged =
      'colorHex' in partial ||
      'inkColorHex' in partial ||
      'logoDataUrl' in partial ||
      'storeName' in partial ||
      'addressText' in partial ||
      'phoneText' in partial ||
      'businessActivityText' in partial ||
      'promoText' in partial;
    if (visualInputChanged && this.customization.aiStudioPreviewUrl && !('aiStudioPreviewUrl' in partial)) {
      void this.refreshActiveStudioPreview();
    }
  }

  private async refreshActiveStudioPreview(): Promise<void> {
    const prod = this.getActiveProduct();
    const pkg = await generateStudioPreviewPackage(this.customization, prod);
    this.customization = {
      ...this.customization,
      aiStudioPreviewUrl: pkg.mainPreviewUrl,
      aiAlternativePreviews: pkg.alternatives,
    };
    this.emit();
  }

  async generateInstantQuickPreview(): Promise<void> {
    const prod = this.getActiveProduct();
    const tpl = this.getActivePrintTemplate();
    const activeAlt = this.customization.activeAlternativeId || 'top-badge';
    const nextCust: CustomizationState = {
      ...this.customization,
      activeAlternativeId: activeAlt,
      placementPlan: validateAndClampPlacementLayout(
        { designOptionId: this.customization.designOptionId ?? 'classic-centered', sourceEngine: 'smart-layout-rules' },
        this.customization,
        tpl
      ),
    };
    const pkg = await generateStudioPreviewPackage(nextCust, prod);
    this.customization = {
      ...nextCust,
      aiStudioPreviewUrl: pkg.mainPreviewUrl,
      aiAlternativePreviews: pkg.alternatives,
    };
    this.showToast('⚡ تم تجهيز المعاينة السريعة المجانية بالبيانات والشعار!');
    this.emit();
  }

  async runAiStudioNanoPreview(): Promise<void> {
    const prod = this.getActiveProduct();
    const tpl = this.getActivePrintTemplate();
    const storeNameVal = (this.customization.storeName ?? this.customization.headline ?? '').trim();
    const logoPreviewDataUrl = this.customization.logoDataUrl
      ? await createCompactLogoThumbnailForAi(this.customization.logoDataUrl, 256)
      : null;

    const meta = await requestAiStudioPreviewMeta({
      productId: prod.id,
      productNameAr: prod.nameAr,
      shape3d: prod.shape3d ?? prod.id,
      colorHex: this.customization.colorHex,
      inkColorHex: this.customization.inkColorHex ?? this.customization.accentHex,
      sizeLabelAr: this.customization.sizeLabelAr,
      thicknessLabelAr: this.customization.thicknessLabelAr,
      printSidesCount: this.customization.printSidesCount,
      hasLogo: Boolean(this.customization.logoDataUrl),
      logoMetrics: this.customization.logoAnalysis
        ? {
            aspectRatio: this.customization.logoAnalysis.aspectRatio,
            orientation: this.customization.logoAnalysis.orientation,
            hasTransparency: this.customization.logoAnalysis.hasTransparency,
            hasOpaqueBackground: this.customization.logoAnalysis.hasOpaqueBackground,
          }
        : null,
      logoPreviewDataUrl,
      hasStoreName: Boolean(storeNameVal),
      storeNameLength: storeNameVal.length,
      businessActivityText: this.customization.businessActivityText,
      hasPromoText: Boolean((this.customization.promoText ?? '').trim()),
      hasAddressText: Boolean((this.customization.addressText ?? this.customization.subtitle ?? '').trim()),
      hasPhoneText: Boolean((this.customization.phoneText ?? '').trim()),
    });

    const aiPlan = await requestAiPlacementPlan(
      { ...this.customization, designOptionId: meta.designOptionId },
      tpl
    );

    const nextCust: CustomizationState = {
      ...this.customization,
      designOptionId: meta.designOptionId,
      activeAlternativeId: meta.recommendedAlternativeId,
      placementPlan: aiPlan,
      aiStudioFeeAdded: true,
      aiGeneratedNote: meta.artDirectionNoteAr,
    };

    const pkg = await generateStudioPreviewPackage(nextCust, prod);
    this.customization = {
      ...nextCust,
      aiStudioPreviewUrl: pkg.mainPreviewUrl,
      aiAlternativePreviews: pkg.alternatives,
    };
    this.recordEvent(
      'preview_100yer',
      `معاينة استوديو OYO AI لـ ${prod.nameAr} (+${PREVIEW_FEE_YER} ر.ي)`
    );
    this.showToast(`✨ تم توليد معاينة استوديو AI و3 تصاميم بديلة (+${PREVIEW_FEE_YER} ر.ي تُضاف للسلة)`);
    this.emit();
  }

  selectAlternativePreview(altId: AiAlternativePreviewId) {
    const prod = this.getActiveProduct();
    const tpl = this.getActivePrintTemplate();
    const found = this.customization.aiAlternativePreviews?.find((a) => a.id === altId);
    const nextDesignOption =
      found?.designOptionId ??
      (altId === 'center-hero'
        ? 'modern-editorial'
        : altId === 'luxury-pattern'
          ? 'luxury-framed'
          : 'classic-centered');

    const nextBagHex = found?.bagHex ?? this.customization.colorHex;
    const nextInkHex = found?.inkHex ?? this.customization.inkColorHex ?? this.customization.accentHex;
    const nextInkName =
      PRINT_INK_SWATCHES.find((i) => i.hex.toLowerCase() === nextInkHex.toLowerCase())?.labelAr ??
      this.customization.inkColorNameAr;

    const updated: CustomizationState = {
      ...this.customization,
      activeAlternativeId: altId,
      designOptionId: nextDesignOption,
      colorHex: nextBagHex,
      inkColorHex: nextInkHex,
      accentHex: nextInkHex,
      inkColorNameAr: nextInkName,
      aiStudioPreviewUrl: found?.previewDataUrl ?? this.customization.aiStudioPreviewUrl,
    };
    updated.placementPlan = validateAndClampPlacementLayout(
      { designOptionId: nextDesignOption, sourceEngine: 'smart-layout-rules' },
      updated,
      tpl
    );
    this.customization = updated;
    this.showToast(`🎁 تم تطبيق التصميم البديل: ${found?.titleAr ?? altId} على ${prod.nameAr}`);
    this.emit();
  }

  async applyAiPlacementAgent(): Promise<void> {
    if (this.isAiPlacementBusy) return;
    this.isAiPlacementBusy = true;
    this.emit();
    try {
      const tpl = this.getActivePrintTemplate();
      const plan = await requestAiPlacementPlan(this.customization, tpl);
      const nextAltId: AiAlternativePreviewId =
        this.customization.logoDataUrl &&
        !((this.customization.storeName ?? '').trim()) &&
        !((this.customization.addressText ?? '').trim())
          ? 'center-hero'
          : this.customization.activeAlternativeId || 'top-badge';
      this.customization = {
        ...this.customization,
        designOptionId: plan.designOptionId,
        activeAlternativeId: nextAltId,
        placementPlan: plan,
        aiGeneratedNote: plan.reasoningAr,
      };
      await this.refreshActiveStudioPreview();
      this.showToast(
        plan.sourceEngine === 'gemini-art-director'
          ? '✨ وزّع المدير الفني AI الشعار والنصوص تلقائياً على المنتج الحقيقي'
          : '✨ تم ضبط توزيع الشعار والنصوص تلقائياً على المنتج الحقيقي'
      );
    } finally {
      this.isAiPlacementBusy = false;
      this.emit();
    }
  }

  saveDesignVersion(labelAr?: string): SavedDesignVersion {
    const nextNum =
      this.savedDesignVersions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
    const prod = this.getActiveProduct();
    const version: SavedDesignVersion = {
      id: `ver-${Date.now().toString(36)}`,
      versionNumber: nextNum,
      savedAt: new Date().toLocaleTimeString('ar-YE'),
      labelAr: labelAr || `${prod.nameAr.slice(0, 18)} • نسخة ${nextNum}`,
      customization: JSON.parse(JSON.stringify(this.customization)) as CustomizationState,
    };
    this.savedDesignVersions = [version, ...this.savedDesignVersions].slice(0, 10);
    this.showToast(`💾 تم حفظ نسخة التصميم #${nextNum}`);
    this.emit();
    return version;
  }

  restoreDesignVersion(versionId: string) {
    const found = this.savedDesignVersions.find((v) => v.id === versionId);
    if (!found) return;
    const tpl = getPrintTemplate(found.customization.productId);
    const restored = JSON.parse(JSON.stringify(found.customization)) as CustomizationState;
    restored.placementPlan = validateAndClampPlacementLayout(
      restored.placementPlan ?? { designOptionId: restored.designOptionId },
      restored,
      tpl
    );
    this.customization = restored;
    this.showToast(`↩ تمت استعادة نسخة التصميم #${found.versionNumber}`);
    this.emit();
  }

  setCurrency(currency: CurrencyCode) {
    this.currency = currency;
    this.emit();
  }

  setPaymentMethod(method: PaymentMethodId) {
    this.selectedPaymentMethod = method;
    this.emit();
  }

  setDeliverySpeed(speed: DeliverySpeed) {
    this.deliverySpeed = speed;
    this.emit();
  }

  setDeliveryTimeMode(mode: 'now' | 'later') {
    this.deliveryTimeMode = mode;
    this.emit();
  }

  setCouponCode(code: string) {
    this.couponCode = code;
    this.emit();
  }

  setOrderNotes(notes: string) {
    this.orderNotes = notes;
    this.emit();
  }

  updateProfile(partial: Partial<CustomerProfile>) {
    const nextIsGuest =
      partial.name !== undefined || partial.phone !== undefined
        ? !(partial.name ?? this.profile.name).trim() || !(partial.phone ?? this.profile.phone).trim()
        : this.profile.isGuest;
    this.profile = { ...this.profile, ...partial, isGuest: nextIsGuest };
    if (partial.cityId) {
      this.customCoords = null;
      this.gpsStatusLabel = null;
      const city = CITIES.find((c) => c.id === partial.cityId);
      if (city) {
        if (!partial.addressDetail) {
          this.profile.addressDetail = city.districtDefaultAr;
        }
        if (city.region === 'gcc' && this.currency === CurrencyCode.YER) {
          this.currency = city.defaultCurrency;
        }
      }
    }
    this.emit();
  }

  setCustomCoords(coords: { lat: number; lng: number } | null, label?: string | null) {
    this.customCoords = coords;
    this.gpsStatusLabel = label ?? null;
    if (coords) {
      let bestCity = CITIES[0];
      let bestDist = Infinity;
      for (const c of CITIES) {
        const d = Math.hypot(c.lat - coords.lat, c.lng - coords.lng);
        if (d < bestDist) {
          bestDist = d;
          bestCity = c;
        }
      }
      if (bestDist < 1.5 && this.profile.cityId !== bestCity.id) {
        this.profile.cityId = bestCity.id;
        this.profile.addressDetail = bestCity.districtDefaultAr;
      }
    }
    this.emit();
  }

  requestPaidPreview(): { count: number; feeYer: number } {
    this.profile.previewsBilledCount += 1;
    this.profile.previewsUnsettledCount += 1;
    const prod = this.getActiveProduct();
    this.recordEvent(
      'preview_100yer',
      `طلب معاينة 3D معتمدة لـ ${prod.nameAr} (${PREVIEW_FEE_YER} ر.ي)`
    );
    this.showToast(`تم اعتماد المعاينة الثلاثية الأبعاد (+${PREVIEW_FEE_YER} ر.ي تُضاف للفاتورة)`);
    this.emit();
    return {
      count: this.profile.previewsUnsettledCount,
      feeYer: this.getUnsettledPreviewFeeYer(),
    };
  }

  addCurrentToCart(stepDelta = 0) {
    const prod = this.getActiveProduct();
    const tpl = this.getActivePrintTemplate();
    const preflight = this.runActivePreflight();
    if (!preflight.passed) {
      const firstErr = preflight.issues.find((i) => i.severity === 'error');
      this.showToast(
        firstErr ? `⚠️ ${firstErr.messageAr}` : '⚠️ صحح أخطاء الفحص المبدئي قبل الإضافة للسلة'
      );
      return;
    }

    const qty = Math.max(1, this.customization.quantity + stepDelta);
    const sizeOpt = DEFAULT_SIZE_OPTIONS.find((s) => s.id === this.customization.sizeOptionId);
    const thickOpt = DEFAULT_THICKNESS_OPTIONS.find((t) => t.id === this.customization.thicknessId);
    const quote = calculateOrderQuote({
      product: prod,
      template: tpl,
      quantity: qty,
      materialId: this.customization.materialId ?? tpl.materials[0].id,
      methodId: this.customization.methodId ?? tpl.methods[0].id,
      finishId: this.customization.finishId ?? tpl.finishes[0].id,
      colorsCount: this.customization.colorsCount ?? 1,
      designColorsCount: this.customization.designColorsCount ?? this.customization.colorsCount ?? 1,
      printSidesCount: this.customization.printSidesCount ?? 1,
      sizeMultiplier: sizeOpt?.costMultiplier ?? 1,
      thicknessMultiplier: thickOpt?.costMultiplier ?? 1,
      aiStudioFeeYer: this.customization.aiStudioFeeAdded ? PREVIEW_FEE_YER : 0,
      deliveryFeeYer: 0,
    });
    const subtotalYer = quote.productionSubtotalYer + quote.oyoMarginYer + quote.aiStudioFeeYer;
    const flatSvgSnapshot = this.exportActiveFlatSvg(false);

    const item: CartItem = {
      id: 'item-' + Date.now().toString(36),
      productId: prod.id,
      productNameAr: prod.nameAr,
      colorHex: this.customization.colorHex,
      accentHex: this.customization.accentHex,
      inkColorHex: this.customization.inkColorHex,
      inkColorNameAr: this.customization.inkColorNameAr,
      sizeLabelAr: this.customization.sizeLabelAr ?? sizeOpt?.labelAr,
      thicknessLabelAr: this.customization.thicknessLabelAr ?? thickOpt?.labelAr,
      printSidesCount: this.customization.printSidesCount ?? 1,
      designColorsCount: this.customization.designColorsCount ?? 1,
      aiStudioPreviewIncluded: Boolean(this.customization.aiStudioFeeAdded),
      headline: (this.customization.storeName ?? this.customization.headline) || prod.defaultHeadline,
      subtitle: (this.customization.addressText ?? this.customization.subtitle) || prod.defaultSubtitle,
      hasLogo: Boolean(this.customization.logoDataUrl),
      logoDataUrl: this.customization.logoDataUrl,
      quantity: qty,
      unitPriceYer: quote.unitFinalYer,
      discountPercent: quote.quantityDiscountPercent,
      subtotalYer,
      materialId: this.customization.materialId ?? tpl.materials[0].id,
      methodId: this.customization.methodId ?? tpl.methods[0].id,
      finishId: this.customization.finishId ?? tpl.finishes[0].id,
      colorsCount: this.customization.colorsCount ?? 1,
      pricingBreakdown: quote,
      preflightPassed: preflight.passed,
      flatSvgSnapshot,
    };
    this.cart = [item, ...this.cart];
    this.recordEvent('add_to_cart', `أضاف ${prod.nameAr} (الكمية ${qty}) إلى السلة مع ملف SVG جاهز للطباعة`);
    this.showToast(`تمت إضافة "${prod.nameAr}" مع ملف الإنتاج للسلة!`);
    this.emit();
  }

  updateCartItemQuantity(itemId: string, delta: number) {
    this.cart = this.cart.map((item) => {
      if (item.id !== itemId) return item;
      const prod = PRODUCTS.find((p) => p.id === item.productId) ?? PRODUCTS[0];
      const tiers = prod.quantities;
      let newQty: number;
      if ((delta === 1 || delta === -1) && tiers.length > 0) {
        const currentIdx = tiers.indexOf(item.quantity);
        if (currentIdx !== -1) {
          const nextIdx = Math.min(tiers.length - 1, Math.max(0, currentIdx + delta));
          newQty = tiers[nextIdx];
        } else {
          // Snap to nearest tier step above or below
          const sorted = [...tiers].sort((a, b) => a - b);
          if (delta > 0) {
            newQty = sorted.find((q) => q > item.quantity) ?? sorted[sorted.length - 1];
          } else {
            newQty = [...sorted].reverse().find((q) => q < item.quantity) ?? sorted[0];
          }
        }
      } else {
        newQty = Math.max(1, item.quantity + delta);
      }

      const tpl = getPrintTemplate(prod.id);
      const sizeOpt = DEFAULT_SIZE_OPTIONS.find((s) => s.labelAr === item.sizeLabelAr);
      const thickOpt = DEFAULT_THICKNESS_OPTIONS.find((t) => t.labelAr === item.thicknessLabelAr);
      const quote = calculateOrderQuote({
        product: prod,
        template: tpl,
        quantity: newQty,
        materialId: item.materialId ?? tpl.materials[0].id,
        methodId: item.methodId ?? tpl.methods[0].id,
        finishId: item.finishId ?? tpl.finishes[0].id,
        colorsCount: item.colorsCount ?? 1,
        designColorsCount: item.designColorsCount ?? item.colorsCount ?? 1,
        printSidesCount: item.printSidesCount ?? 1,
        sizeMultiplier: sizeOpt?.costMultiplier ?? 1,
        thicknessMultiplier: thickOpt?.costMultiplier ?? 1,
        aiStudioFeeYer: item.aiStudioPreviewIncluded ? PREVIEW_FEE_YER : 0,
        deliveryFeeYer: 0,
      });

      return {
        ...item,
        quantity: newQty,
        unitPriceYer: quote.unitFinalYer,
        discountPercent: quote.quantityDiscountPercent,
        subtotalYer: quote.productionSubtotalYer + quote.oyoMarginYer + quote.aiStudioFeeYer,
        pricingBreakdown: quote,
      };
    });
    this.emit();
  }

  removeCartItem(itemId: string) {
    this.cart = this.cart.filter((i) => i.id !== itemId);
    this.emit();
  }

  placeOrder(): OrderRecord | null {
    if (this.cart.length === 0) {
      this.showToast('السلة فارغة — أضف منتجاً أولاً');
      return null;
    }

    const cleanName = this.profile.name.trim();
    const cleanPhone = this.profile.phone.trim();
    if (cleanName.length < 2 || cleanPhone.length < 7) {
      this.showToast('أدخل الاسم الكامل ورقم الجوال/الواتساب لاعتماد الطلب في OYO AI');
      return null;
    }

    const primaryTpl = getPrintTemplate(this.cart[0].productId);
    const activeMethod =
      primaryTpl.methods.find((m) => m.id === this.cart[0].methodId) ?? primaryTpl.methods[0];
    const routing = routeOrderToNearestVendor(
      this.profile.cityId,
      this.cart,
      this.deliverySpeed,
      this.customCoords,
      activeMethod.colorSpace
    );
    const city = CITIES.find((c) => c.id === this.profile.cityId) ?? CITIES[0];
    const payment =
      PAYMENT_METHODS.find((p) => p.id === this.selectedPaymentMethod) ?? PAYMENT_METHODS[0];
    const previewFeesCount = this.profile.previewsUnsettledCount;
    const previewFeesTotalYer = previewFeesCount * PREVIEW_FEE_YER;
    const couponDiscountYer = this.getCouponDiscountYer();
    const subtotalYer = this.getCartSubtotalYer();
    const grandTotalYer = Math.max(
      0,
      subtotalYer - couponDiscountYer + previewFeesTotalYer + routing.deliveryFeeYer
    );

    const nowIso = new Date().toISOString();
    const actorRole = this.profile.isGuest ? 'guest' : 'customer';
    const auditLog: OrderAuditEntry[] = [
      {
        id: 'aud-1',
        timestamp: nowIso,
        actorRole,
        actorLabel: cleanName,
        action: 'إنشاء وتخصيص التصميم في الاستوديو',
        toStatus: ProductionOrderStatus.Draft,
      },
      {
        id: 'aud-2',
        timestamp: nowIso,
        actorRole: 'system',
        actorLabel: 'محرك الفحص المبدئي (Preflight)',
        action: 'التحقق من المقاسات والهوامش وجودة الألوان',
        fromStatus: ProductionOrderStatus.Draft,
        toStatus: ProductionOrderStatus.Preflight,
      },
      {
        id: 'aud-3',
        timestamp: nowIso,
        actorRole,
        actorLabel: cleanName,
        action: 'اعتماد العميل لمواصفات الطباعة وعرض السعر',
        fromStatus: ProductionOrderStatus.Preflight,
        toStatus: ProductionOrderStatus.CustomerApproval,
      },
      {
        id: 'aud-4',
        timestamp: nowIso,
        actorRole: 'system',
        actorLabel: 'محرك التسعير والمطابقة الحتمي',
        action: `تثبيت التسعير (${grandTotalYer.toLocaleString('en-US')} ر.ي) وبدء التجهيز في OYO AI`,
        fromStatus: ProductionOrderStatus.CustomerApproval,
        toStatus: ProductionOrderStatus.Submitted,
      },
    ];

    const primaryItem = this.cart[0];
    const preflightReport = this.runActivePreflight();

    const order: OrderRecord = {
      orderNumber: `${305 + this.orders.length}`,
      createdAt: new Date().toLocaleString('ar-YE'),
      customerName: cleanName,
      customerPhone: cleanPhone,
      cityId: city.id,
      cityNameAr: city.nameAr,
      addressDetail: this.profile.addressDetail || city.districtDefaultAr,
      businessType: this.profile.businessType || 'عميل مباشر',
      items: [...this.cart],
      previewFeesCount,
      previewFeesTotalYer,
      couponDiscountYer,
      deliverySpeed: this.deliverySpeed,
      deliveryFeeYer: routing.deliveryFeeYer,
      grandTotalYer,
      currencyDisplay: this.currency,
      paymentMethodId: payment.id,
      paymentLabelAr: payment.nameAr,
      deliveryTimeMode: this.deliveryTimeMode,
      orderNotes: this.orderNotes,
      assignedVendor: routing.vendor,
      vendorDistanceKm: routing.distanceKm,
      estimatedDeliveryHours: routing.estimatedDeliveryHours,
      status: OrderStatus.RoutedToVendor,
      productionStatus: ProductionOrderStatus.Submitted,
      auditLog,
      pricingBreakdown: primaryItem.pricingBreakdown,
      preflightReport,
      flatSvgSnapshot: primaryItem.flatSvgSnapshot ?? this.exportActiveFlatSvg(false),
      invoiceHash: `INV-${Date.now().toString(36).toUpperCase()}`,
    };

    this.orders = [order, ...this.orders];
    this.lastConfirmedOrder = order;
    this.cart = [];
    this.profile.isGuest = false;
    this.profile.previewsUnsettledCount = 0;
    this.profile.totalSpentYer += grandTotalYer;
    this.profile.segment =
      this.orders.length >= 2 ? 'عميل متكرر VIP' : 'عميل فعلي (أتم طلبه الأول)';
    this.recordEvent(
      'order',
      `طلب #${order.orderNumber} (${order.productionStatus}) — قيد التجهيز في OYO AI (${city.nameAr.split(' - ')[0]})`
    );
    this.emit();
    return order;
  }

  advanceOrderStatus(orderNumber: string) {
    const order = this.orders.find((o) => o.orderNumber === orderNumber);
    if (!order) return;
    const idx = ORDER_STATUS_STEPS.findIndex((s) => s.status === order.status);
    if (idx >= 0 && idx < ORDER_STATUS_STEPS.length - 1) {
      const nextLegacy = ORDER_STATUS_STEPS[idx + 1].status;
      const prodMap: Record<OrderStatus, ProductionOrderStatus> = {
        [OrderStatus.Received]: ProductionOrderStatus.Submitted,
        [OrderStatus.RoutedToVendor]: ProductionOrderStatus.VendorAccepted,
        [OrderStatus.Printing]: ProductionOrderStatus.InProduction,
        [OrderStatus.OutForDelivery]: ProductionOrderStatus.ReadyToShip,
        [OrderStatus.Delivered]: ProductionOrderStatus.Delivered,
      };
      const prevProd = order.productionStatus ?? ProductionOrderStatus.Submitted;
      const nextProd = prodMap[nextLegacy];
      order.status = nextLegacy;
      order.productionStatus = nextProd;
      order.auditLog = [
        ...(order.auditLog ?? []),
        {
          id: `aud-${Date.now().toString(36)}`,
          timestamp: new Date().toISOString(),
          actorRole: 'system',
          actorLabel: 'نظام OYO AI',
          action: `تحديث حالة الإنتاج: ${prevProd} → ${nextProd}`,
          fromStatus: prevProd,
          toStatus: nextProd,
        },
      ];
      this.emit();
    }
  }

  addChatMessage(msg: AiChatMessage) {
    this.chatMessages = [...this.chatMessages, msg];
    this.emit();
  }

  recordEvent(type: CustomerProfile['events'][number]['type'], summaryAr: string) {
    this.profile.events = [
      ...this.profile.events.slice(-14),
      {
        timestamp: new Date().toLocaleTimeString('ar-YE'),
        type,
        summaryAr,
      },
    ];
  }

  showToast(message: string) {
    this.lastToastMessage = message;
    this.emit();
  }

  clearToast() {
    this.lastToastMessage = null;
    this.emit();
  }

  getPublishedReleases(): TrendScoutRecord[] {
    return this.trendReleases.filter((r) => r.status === 'published');
  }

  addTrendScoutRecord(record: TrendScoutRecord) {
    this.trendReleases = [record, ...this.trendReleases.filter((r) => r.id !== record.id)];
    this.lastScoutRunAt = `الآن • ${new Date().toLocaleTimeString('ar-YE')}`;
    this.emit();
  }

  toggleTrendReleaseStatus(id: string) {
    this.trendReleases = this.trendReleases.map((r) =>
      r.id === id ? { ...r, status: r.status === 'published' ? 'queued' : 'published' } : r
    );
    this.emit();
  }

  toggleDailyAutoScout() {
    this.dailyAutoScoutEnabled = !this.dailyAutoScoutEnabled;
    this.emit();
  }

  applyReleaseToCustomizer(release: TrendScoutRecord) {
    const prod = PRODUCTS.find((p) => p.id === release.targetProductId) ?? PRODUCTS[0];
    const tpl = getPrintTemplate(prod.id);
    const nextHeadline = release.headlinePreset || prod.defaultHeadline;
    const nextSubtitle = release.subtitlePreset || prod.defaultSubtitle;
    const nextCust: CustomizationState = {
      ...this.customization,
      productId: prod.id,
      colorHex: release.fingerprint.paletteHexes[0] || prod.swatches[0].hex,
      accentHex: release.fingerprint.paletteHexes[1] || prod.swatches[0].accentHex,
      headline: nextHeadline,
      subtitle: nextSubtitle,
      storeName: nextHeadline,
      addressText: nextSubtitle,
      quantity: prod.defaultQuantity,
      materialId: tpl.materials[0].id,
      methodId: tpl.methods[0].id,
      finishId: tpl.finishes[0].id,
      colorsCount: 1,
      activeSide: tpl.sides[0].id,
      aiGeneratedNote: `${release.fingerprint.dimensionsSpec} • ${release.fingerprint.materialFinish}`,
    };
    nextCust.placementPlan = generateDeterministicPlacementPlan(nextCust, tpl);
    this.customization = nextCust;
    this.recordEvent('customize', `معاينة إصدار جديد: ${release.productTitleAr}`);
    this.emit();
  }

  resetDemoData() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    this.profile = defaultGuestProfile();
    this.orders = [];
    this.cart = [];
    this.trendReleases = [...INITIAL_SCOUT_RELEASES];
    this.dailyAutoScoutEnabled = true;
    this.lastScoutRunAt = 'اليوم 03:00 ص (تلقائي)';
    this.currency = CurrencyCode.YER;
    this.selectedPaymentMethod = PaymentMethodId.CashOnDelivery;
    this.deliverySpeed = DeliverySpeed.Standard;
    this.couponCode = '';
    this.orderNotes = '';
    this.customCoords = null;
    this.gpsStatusLabel = null;
    this.lastConfirmedOrder = null;
    this.savedDesignVersions = [];
    this.customization = {
      ...this.customization,
      logoDataUrl: null,
      originalLogoDataUrl: null,
      logoName: null,
      logoNaturalWidth: undefined,
      logoNaturalHeight: undefined,
      logoAnalysis: null,
      approveOpaqueLogoBg: false,
      phoneText: '',
      promoText: '',
      storeName: undefined,
      addressText: undefined,
    };
    this.selectProduct(PRODUCTS[0].id);
    this.showToast('تمت إعادة تعيين الجلسة إلى وضع الضيف النظيف بنجاح!');
  }
}

export const oyoStore = new OyoStore();

