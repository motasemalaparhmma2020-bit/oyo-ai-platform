export const ProductId = {
  WeddingCard: 'wedding-card',
  WeddingBag: 'wedding-bag',
  FabricBag: 'fabric-bag',
  FabricBagNonWoven: 'fabric-bag-nonwoven',
  FabricBagDrawstring: 'fabric-bag-drawstring',
  PlasticCustomBag: 'plastic-custom-bag',
  TShirt: 'tshirt',
  Mug: 'mug',
  Sticker: 'sticker',
  BusinessCard: 'business-card',
  InvoiceBook: 'invoice-book',
  Billboard: 'billboard',
  // منتجات التغليف والطباعة المخصصة — OYO AI
  RwnaqAbayaBox400: 'rwnaq-abaya-box-400',
  RwnaqAbayaBox600: 'rwnaq-abaya-box-600',
  RwnaqCartonWhite500: 'rwnaq-carton-white-500',
  RwnaqCartonWhite400: 'rwnaq-carton-white-400',
  RwnaqCartonWhite300: 'rwnaq-carton-white-300',
  RwnaqBagA3: 'rwnaq-bag-a3',
  RwnaqBagA4: 'rwnaq-bag-a4',
  RwnaqBag27x21: 'rwnaq-bag-27x21',
  RwnaqDressCover: 'rwnaq-dress-cover',
  RwnaqOudQuarterTola: 'rwnaq-oud-quarter-tola',
  RwnaqOudOqia: 'rwnaq-oud-oqia',
  RwnaqOudThumn: 'rwnaq-oud-thumn',
  RwnaqLogoFabric: 'rwnaq-logo-fabric',
  RwnaqLogoLeather: 'rwnaq-logo-leather',
  RwnaqLogoMetal: 'rwnaq-logo-metal',
  RwnaqLogoLeatherMetal: 'rwnaq-logo-leather-metal',
  RwnaqRibbonFabric: 'rwnaq-ribbon-fabric',
  RwnaqRibbonSatin: 'rwnaq-ribbon-satin',
} as const;
export type ProductId = (typeof ProductId)[keyof typeof ProductId];

export type ProductShape3D =
  | 'wedding-card'
  | 'wedding-bag'
  | 'fabric-bag'
  | 'tshirt'
  | 'mug'
  | 'sticker'
  | 'business-card'
  | 'invoice-book'
  | 'billboard'
  | 'abaya-box'
  | 'shipping-carton'
  | 'paper-bag'
  | 'dress-cover'
  | 'oud-box'
  | 'woven-label'
  | 'leather-logo'
  | 'metal-logo'
  | 'ribbon-roll';

export const CurrencyCode = {
  YER: 'YER',
  SAR: 'SAR',
  AED: 'AED',
  KWD: 'KWD',
  QAR: 'QAR',
  OMR: 'OMR',
  BHD: 'BHD',
} as const;
export type CurrencyCode = (typeof CurrencyCode)[keyof typeof CurrencyCode];

export const PaymentMethodId = {
  CashOnDelivery: 'cod',
  Jawali: 'jawali',
  Jeeb: 'jeeb',
  OneCash: 'one-cash',
  Floosak: 'floosak',
  KuraimiJawali: 'kuraimi-jawali',
  MadaApplePay: 'mada-applepay',
} as const;
export type PaymentMethodId = (typeof PaymentMethodId)[keyof typeof PaymentMethodId];

export const DeliverySpeed = {
  Express: 'express',
  Standard: 'standard',
  Economic: 'economic',
} as const;
export type DeliverySpeed = (typeof DeliverySpeed)[keyof typeof DeliverySpeed];

export const OrderStatus = {
  Received: 'received',
  RoutedToVendor: 'routed',
  Printing: 'printing',
  OutForDelivery: 'delivery',
  Delivered: 'delivered',
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];

export interface CurrencyConfig {
  code: CurrencyCode;
  labelAr: string;
  symbol: string;
  yerPerUnit: number;
}

export interface CityLocation {
  id: string;
  nameAr: string;
  districtDefaultAr: string;
  countryAr: string;
  region: 'yemen' | 'gcc';
  lat: number;
  lng: number;
  defaultCurrency: CurrencyCode;
}

export interface PrintVendor {
  id: string;
  nameAr: string;
  cityId: string;
  cityAr: string;
  districtAr: string;
  lat: number;
  lng: number;
  rating: number;
  completedOrders: number;
  slaHours: number;
  supportedProducts: ProductId[];
  specialtiesAr: string;
}

export interface ColorSwatch {
  nameAr: string;
  hex: string;
  accentHex: string;
}

export interface QuantityTier {
  labelAr: string;
  quantity: number;
  discountPercent: number;
  badgeText?: string;
}

export interface ProductDefinition {
  id: ProductId;
  shape3d?: ProductShape3D;
  nameAr: string;
  categoryId: string;
  categoryAr: string;
  badgeAr: string;
  discountPercent: number;
  rating: number;
  reviewsCount: number;
  soldCountLabel: string;
  baseUnitPriceYer: number;
  originalUnitPriceYer: number;
  stockCount: number;
  quantities: number[];
  tiers: QuantityTier[];
  defaultQuantity: number;
  defaultHeadline: string;
  defaultSubtitle: string;
  swatches: ColorSwatch[];
  descriptionAr: string;
  isUnitSingle?: boolean;
  merchantSlug?: 'oyo';
  brandTagAr?: string;
  imageUrl?: string;
  galleryUrls?: string[];
  dimensionsSpec?: string;
  executionTimeAr?: string;
  minOrderAr?: string;
  unitLabelAr?: string;
}

export interface ProductSizeOption {
  id: string;
  labelAr: string;
  dimensionsLabel: string;
  costMultiplier: number;
}

export interface ProductThicknessOption {
  id: string;
  labelAr: string;
  gsmLabel: string;
  costMultiplier: number;
}

export interface PrintInkOption {
  id: string;
  labelAr: string;
  hex: string;
}

export type AiAlternativePreviewId = 'top-badge' | 'center-hero' | 'luxury-pattern';

export interface AiAlternativePreview {
  id: AiAlternativePreviewId;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  previewDataUrl: string;
  designOptionId: DesignOptionPresetId;
  bagHex?: string;
  inkHex?: string;
}

export interface PrintHubSubType {
  id: string;
  titleAr: string;
  subtitleAr: string;
  gsmOrSpecAr: string;
  minQtyAr: string;
  badgeAr: string;
  targetProductId: ProductId;
  presetColorHex?: string;
  presetInkHex?: string;
  presetThicknessId?: string;
  presetSizeId?: string;
  aiSupported: boolean;
}

export interface PrintHubCategory {
  id: string;
  titleAr: string;
  subtitleAr: string;
  icon: string;
  accentColor: string;
  badgeAr: string;
  featured?: boolean;
  subTypes: PrintHubSubType[];
}

export interface CustomizationState {
  productId: ProductId;
  colorHex: string;
  accentHex: string;
  inkColorHex?: string;
  inkColorNameAr?: string;
  sizeOptionId?: string;
  sizeLabelAr?: string;
  thicknessId?: string;
  thicknessLabelAr?: string;
  printSidesCount?: 1 | 2;
  designColorsCount?: number;
  headline: string;
  subtitle: string;
  storeName?: string;
  addressText?: string;
  phoneText?: string;
  promoText?: string;
  businessActivityText?: string;
  designOptionId?: DesignOptionPresetId;
  logoDataUrl: string | null;
  originalLogoDataUrl?: string | null;
  logoName: string | null;
  logoNaturalWidth?: number;
  logoNaturalHeight?: number;
  logoAnalysis?: LogoAnalysisResult | null;
  approveOpaqueLogoBg?: boolean;
  placementPlan?: AIPlacementPlan | null;
  aiStudioPreviewUrl?: string | null;
  aiAlternativePreviews?: AiAlternativePreview[];
  activeAlternativeId?: AiAlternativePreviewId | null;
  aiStudioFeeAdded?: boolean;
  quantity: number;
  materialId?: string;
  methodId?: PrintMethodOption['id'];
  finishId?: PrintFinishOption['id'];
  colorsCount?: 1 | 2 | 4;
  activeSide?: PrintSideId;
  aiGeneratedNote?: string;
}

export interface CartItem {
  id: string;
  productId: ProductId;
  productNameAr: string;
  colorHex: string;
  accentHex: string;
  inkColorHex?: string;
  inkColorNameAr?: string;
  sizeLabelAr?: string;
  thicknessLabelAr?: string;
  printSidesCount?: 1 | 2;
  designColorsCount?: number;
  aiStudioPreviewIncluded?: boolean;
  headline: string;
  subtitle: string;
  hasLogo: boolean;
  logoDataUrl: string | null;
  quantity: number;
  unitPriceYer: number;
  discountPercent: number;
  subtotalYer: number;
  materialId?: string;
  methodId?: PrintMethodOption['id'];
  finishId?: PrintFinishOption['id'];
  colorsCount?: 1 | 2 | 4;
  pricingBreakdown?: PricingBreakdown;
  preflightPassed?: boolean;
  flatSvgSnapshot?: string;
}

export interface VendorCandidateScore {
  vendor: PrintVendor;
  distanceKm: number;
  supportsAllServices: boolean;
  supportsColorProfile?: boolean;
  matchedServicesCount: number;
  totalServicesCount: number;
  estimatedDeliveryHours: number;
  deliveryFeeYer: number;
  matchScore: number;
  isSelected: boolean;
}

export interface RoutingResult {
  vendor: PrintVendor;
  city: CityLocation;
  speed: DeliverySpeed;
  requestedProductIds: ProductId[];
  distanceKm: number;
  estimatedDeliveryHours: number;
  deliveryFeeYer: number;
  reasonAr: string;
  candidates: VendorCandidateScore[];
}

export interface OrderRecord {
  orderNumber: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  cityId: string;
  cityNameAr: string;
  addressDetail: string;
  businessType: string;
  items: CartItem[];
  previewFeesCount: number;
  previewFeesTotalYer: number;
  couponDiscountYer: number;
  deliverySpeed: DeliverySpeed;
  deliveryFeeYer: number;
  grandTotalYer: number;
  currencyDisplay: CurrencyCode;
  paymentMethodId: PaymentMethodId;
  paymentLabelAr: string;
  deliveryTimeMode: 'now' | 'later';
  orderNotes: string;
  assignedVendor: PrintVendor;
  vendorDistanceKm: number;
  estimatedDeliveryHours: number;
  status: OrderStatus;
  productionStatus?: ProductionOrderStatus;
  auditLog?: OrderAuditEntry[];
  pricingBreakdown?: PricingBreakdown;
  preflightReport?: PreflightReport;
  flatSvgSnapshot?: string;
  invoiceHash: string;
}

export const ProductionOrderStatus = {
  Draft: 'Draft',
  Preflight: 'Preflight',
  CustomerApproval: 'Customer Approval',
  Quotation: 'Quotation',
  Submitted: 'Submitted',
  VendorAccepted: 'Vendor Accepted',
  InProduction: 'In Production',
  QualityCheck: 'Quality Check',
  ReadyToShip: 'Ready to Ship',
  Delivered: 'Delivered',
} as const;
export type ProductionOrderStatus =
  (typeof ProductionOrderStatus)[keyof typeof ProductionOrderStatus];

export interface OrderAuditEntry {
  id: string;
  timestamp: string;
  actorRole: 'guest' | 'customer' | 'system' | 'vendor' | 'admin';
  actorLabel: string;
  action: string;
  fromStatus?: string;
  toStatus: string;
  note?: string;
}

export type PrintSideId = 'front' | 'back' | 'left' | 'right' | 'lid' | 'wrap';

export interface PrintTemplateSideSpec {
  id: PrintSideId;
  labelAr: string;
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  safeMarginMm: number;
  minDpi: number;
  foldLinesMm?: Array<{ axis: 'x' | 'y'; offsetMm: number; labelAr: string }>;
}

export interface PrintMaterialOption {
  id: string;
  labelAr: string;
  costMultiplier: number;
  setupFeeAddonYer: number;
}

export interface PrintMethodOption {
  id: 'digital' | 'offset' | 'dtf' | 'sublimation' | 'screen' | 'hot-foil' | 'uv-flex';
  labelAr: string;
  colorSpace: 'CMYK (FOGRA39)' | 'sRGB (Digital/DTF)' | 'Spot + CMYK';
  unitAddonYer: number;
  setupFeeYer: number;
}

export interface PrintFinishOption {
  id: 'matte' | 'gloss' | 'soft-touch' | 'spot-uv' | 'gold-foil' | 'waterproof';
  labelAr: string;
  unitAddonYer: number;
  setupFeeAddonYer: number;
}

export type PrintZoneId =
  | 'logo_zone'
  | 'title_zone'
  | 'promo_zone'
  | 'address_zone'
  | 'contact_zone'
  | 'ornament_zone';

export interface PrintZoneRect {
  id: PrintZoneId;
  labelAr: string;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

export type DesignOptionPresetId = 'classic-centered' | 'modern-editorial' | 'luxury-framed';

export interface DesignSlotPlacement {
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  alignment: 'center' | 'right' | 'left';
  maxScale: number;
}

export interface DesignOptionPreset {
  id: DesignOptionPresetId;
  labelAr: string;
  descriptionAr: string;
  slotLayout: Record<Exclude<PrintZoneId, 'ornament_zone'>, DesignSlotPlacement>;
}

export interface LogoAnalysisResult {
  format: 'png' | 'svg' | 'jpg' | 'webp' | 'unknown';
  naturalWidth: number;
  naturalHeight: number;
  aspectRatio: number;
  orientation: 'square' | 'wide' | 'tall';
  hasTransparency: boolean;
  hasOpaqueBackground: boolean;
  detectedBgHex: string | null;
  isVectorSvg: boolean;
  estimatedDpiAtPrintZone: number;
  qualityStatus: 'excellent' | 'warning' | 'error';
  issuesAr: string[];
  analyzedAt: string;
}

export interface PlacementLayerInstruction {
  id: 'customer_logo' | 'shop_name' | 'promo_badge' | 'address_line' | 'phone_line';
  source: 'original_upload' | 'customer_text' | 'customer_phone' | 'customer_address' | 'customer_promo';
  slot: Exclude<PrintZoneId, 'ornament_zone'>;
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  scale: number;
  alignment: 'center' | 'right' | 'left';
  locked_content: true;
}

export interface AIPlacementPlan {
  template_id: string;
  background: 'fixed_white';
  preserve_product: true;
  designOptionId: DesignOptionPresetId;
  sourceEngine: 'gemini-art-director' | 'smart-layout-rules';
  reasoningAr: string;
  layers: PlacementLayerInstruction[];
  validation_required: true;
  validationPassed: boolean;
  validationFixesAr: string[];
  overlapDetected: boolean;
  updatedAt: string;
}

export interface SavedDesignVersion {
  id: string;
  versionNumber: number;
  savedAt: string;
  labelAr: string;
  customization: CustomizationState;
}

export interface PrintTemplateSpec {
  productId: ProductId;
  templateVersion: string;
  sides: PrintTemplateSideSpec[];
  supportedColorProfiles: string[];
  materials: PrintMaterialOption[];
  methods: PrintMethodOption[];
  finishes: PrintFinishOption[];
  printZones: Record<PrintZoneId, PrintZoneRect>;
  designPresets: DesignOptionPreset[];
  supportsBackView?: boolean;
  notesAr: string;
}

export interface DesignLayer {
  id: string;
  side: PrintSideId;
  type: 'text' | 'image' | 'border';
  labelAr: string;
  xRatio: number; // 0..1 relative to trim width
  yRatio: number; // 0..1 relative to trim height
  widthRatio: number;
  heightRatio: number;
  rotationDeg: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  text?: string;
  fontFamily?: string;
  fontSizePt?: number;
  colorHex?: string;
  imageDataUrl?: string | null;
  naturalWidth?: number;
  naturalHeight?: number;
}

export interface DesignDocument {
  id: string;
  productId: ProductId;
  templateVersion: string;
  activeSide: PrintSideId;
  backgroundHex: string;
  accentHex: string;
  layers: DesignLayer[];
  versionNumber: number;
  updatedAt: string;
}

export interface PreflightIssue {
  severity: 'error' | 'warning' | 'pass';
  code: string;
  messageAr: string;
  side?: PrintSideId;
  layerId?: string;
}

export interface PreflightReport {
  passed: boolean;
  errorsCount: number;
  warningsCount: number;
  estimatedOutputDpi: number;
  checkedAt: string;
  summaryAr: string;
  issues: PreflightIssue[];
}

export interface PricingInput {
  product: ProductDefinition;
  template: PrintTemplateSpec;
  quantity: number;
  materialId: string;
  methodId: PrintMethodOption['id'];
  finishId: PrintFinishOption['id'];
  colorsCount: 1 | 2 | 4;
  designColorsCount?: number;
  printSidesCount?: 1 | 2;
  sizeMultiplier?: number;
  thicknessMultiplier?: number;
  aiStudioFeeYer?: number;
  deliveryFeeYer: number;
}

export interface PricingBreakdown {
  quantity: number;
  unitBaseYer: number;
  materialCostPerUnitYer: number;
  printMethodPerUnitYer: number;
  finishPerUnitYer: number;
  sidesAddonPerUnitYer: number;
  colorPlateFeeYer: number;
  extraColorFeeYer: number;
  aiStudioFeeYer: number;
  setupFeeYer: number;
  sizeFactor: number;
  quantityDiscountPercent: number;
  productionSubtotalYer: number;
  oyoMarginPercent: number;
  oyoMarginYer: number;
  deliveryFeeYer: number;
  unitFinalYer: number;
  grandTotalYer: number;
  formulaSummaryAr: string;
}

export interface CrmEvent {
  timestamp: string;
  type: 'visit' | 'customize' | 'preview_100yer' | 'add_to_cart' | 'order' | 'ai_chat';
  summaryAr: string;
}

export interface CustomerProfile {
  id: string;
  isGuest?: boolean;
  name: string;
  phone: string;
  businessType: string;
  cityId: string;
  addressDetail: string;
  dialect: string;
  segment: string;
  intentSummary: string;
  visitsCount: number;
  previewsBilledCount: number;
  previewsUnsettledCount: number;
  totalSpentYer: number;
  recommendedProductIds: ProductId[];
  events: CrmEvent[];
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
  dialectTag?: string;
  demoMode?: boolean;
  timestamp: string;
}

export interface AiAgentResponse {
  reply: string;
  detectedDialect: string;
  demoMode?: boolean;
  crmUpdate?: {
    name?: string;
    businessType?: string;
    city?: string;
    segment?: string;
    intentSummary?: string;
  };
  designSuggestion?: {
    headline?: string;
    subtitle?: string;
    colorHex?: string;
    reason?: string;
  };
  recommendedProductIds?: string[];
}

export interface AiDesignIdea {
  title: string;
  headline: string;
  subtitle: string;
  colorHex: string;
}

export interface VisualSearchResult {
  queryImageDataUrl: string;
  userNote?: string;
  detectedTypeAr: string;
  designStyleAr: string;
  categoryId: string;
  categoryLabelAr: string;
  confidencePercent: number;
  reasoningAr: string;
  suggestedSearchKeywords: string[];
  matchedProductIds: ProductId[];
  suggestedColorHex?: string;
  suggestedHeadlineAr?: string;
  analyzedAt: string;
}

export type TrendDepartmentId =
  | 'weddings'
  | 'bags'
  | 'cards'
  | 'invoices'
  | 'mugs'
  | 'apparel'
  | 'stickers'
  | 'billboards';

export interface TrendVisualFingerprint {
  fingerprintId: string;
  paletteHexes: string[];
  dimensionsSpec: string;
  materialFinish: string;
  visualMotifAr: string;
  demandScore: number;
  trendVelocityLabel: 'مرتفع جداً 🔥' | 'صاعد بقوة 📈' | 'طلب مستقر ✨';
}

export interface TrendScoutRecord {
  id: string;
  departmentId: TrendDepartmentId;
  departmentLabelAr: string;
  targetProductId: ProductId;
  sourceChannels: Array<'Google Search' | 'Instagram' | 'Facebook'>;
  sourceUrls: Array<{ title: string; uri: string }>;
  productTitleAr: string;
  marketingTagAr: string;
  marketingCopyAr: string;
  headlinePreset: string;
  subtitlePreset: string;
  fingerprint: TrendVisualFingerprint;
  marketAvgPriceYer: number;
  oyoPriceYer: number;
  savingsPercent: number;
  estimatedSlaHours: number;
  agentRolesLog: {
    researcher: string;
    designer: string;
    pricer: string;
    marketer: string;
    pmDecision: string;
  };
  status: 'published' | 'queued' | 'archived';
  discoveredAt: string;
}
