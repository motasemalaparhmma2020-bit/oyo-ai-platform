import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CITIES,
  INITIAL_SCOUT_RELEASES,
  ORDER_STATUS_STEPS,
  PAYMENT_METHODS,
  PRINT_HUB_CATEGORIES,
  PRODUCTS,
  STORE_CATEGORIES,
  DEFAULT_SIZE_OPTIONS,
  DEFAULT_THICKNESS_OPTIONS,
  PREVIEW_FEE_YER,
} from '../src/constants.ts';
import { calculateOrderQuote } from '../src/services/pricingEngine.ts';
import {
  buildDesignDocumentFromCustomization,
  getPrintTemplate,
} from '../src/services/printTemplates.ts';
import {
  boxesOverlap,
  generateDeterministicPlacementPlan,
  validateAndClampPlacementLayout,
} from '../src/services/aiPlacementAgent.ts';
import { runPreflightCheck } from '../src/services/preflightEngine.ts';
import { generatePrintableSvg } from '../src/services/svgDocumentExporter.ts';
import {
  generateStudioPreviewPackage,
  getSurfaceSpecForProduct,
  PRODUCT_SURFACE_SPECS,
} from '../src/services/studioMockupRenderer.ts';
import { resolveVisualSearchProducts } from '../src/services/aiService.ts';
import type {
  CustomizationState,
  ProductShape3D,
  VisualSearchResult,
} from '../src/types.ts';

function makeCustomization(overrides: Partial<CustomizationState> = {}): CustomizationState {
  const prod = PRODUCTS[0];
  return {
    productId: prod.id,
    colorHex: prod.swatches[0].hex,
    accentHex: '#D4AF37',
    inkColorHex: '#D4AF37',
    inkColorNameAr: 'ذهبي',
    headline: 'متجر الأناقة للعبايات',
    storeName: 'متجر الأناقة للعبايات',
    subtitle: 'صنعاء - شارع حدة',
    addressText: 'صنعاء - شارع حدة',
    phoneText: '777123456',
    businessActivityText: 'ملابس وعبايات',
    promoText: 'توصيل مجاني',
    fontFamily: 'Cairo',
    logoDataUrl: null,
    originalLogoDataUrl: null,
    logoName: null,
    logoScale: 0.72,
    logoAnalysis: null,
    approveOpaqueLogoBg: false,
    colorsCount: 1,
    designColorsCount: 1,
    printSidesCount: 1,
    sizeOptionId: DEFAULT_SIZE_OPTIONS[0].id,
    sizeLabelAr: DEFAULT_SIZE_OPTIONS[0].labelAr,
    thicknessId: DEFAULT_THICKNESS_OPTIONS[0].id,
    thicknessLabelAr: DEFAULT_THICKNESS_OPTIONS[0].labelAr,
    quantity: prod.defaultQuantity,
    activeSide: 'front',
    materialId: 'hdpe-matte',
    methodId: 'screen-print',
    finishId: 'none',
    designOptionId: 'classic-centered',
    aiPlacementPlan: null,
    aiStudioFeeAdded: false,
    aiStudioPreviewUrl: null,
    aiAlternativePreviews: [],
    activeAlternativeId: 'top-badge',
    ...overrides,
  };
}

test('PRINT_HUB_CATEGORIES has 8 departments and spotlights fabric-bags with 4 AI sub-types', () => {
  assert.equal(PRINT_HUB_CATEGORIES.length, 8);
  const fabric = PRINT_HUB_CATEGORIES.find((c) => c.id === 'fabric-bags');
  assert.ok(fabric, 'fabric-bags category must exist');
  assert.equal(fabric.featured, true);
  assert.equal(fabric.subTypes.length, 4);
  for (const sub of fabric.subTypes) {
    assert.equal(sub.aiSupported, true);
    const matchedProd = PRODUCTS.find((p) => p.id === sub.targetProductId);
    assert.ok(matchedProd, `targetProductId ${sub.targetProductId} must exist in PRODUCTS`);
  }
});

test('calculateOrderQuote computes extra design colors (+800), 2-sided (+16% & +500 setup), size/thickness, and AI fee (+100)', () => {
  const prod = PRODUCTS[0];
  const tpl = getPrintTemplate(prod.id);

  const singleSide1Color = calculateOrderQuote({
    product: prod,
    template: tpl,
    quantity: 100,
    materialId: tpl.materials[0].id,
    methodId: tpl.methods[0].id,
    finishId: tpl.finishes[0].id,
    colorsCount: 1,
    designColorsCount: 1,
    printSidesCount: 1,
    sizeMultiplier: 1.0,
    thicknessMultiplier: 1.0,
    aiStudioFeeYer: 0,
    deliveryFeeYer: 0,
  });

  const twoSide3ColorWithAi = calculateOrderQuote({
    product: prod,
    template: tpl,
    quantity: 100,
    materialId: tpl.materials[0].id,
    methodId: tpl.methods[0].id,
    finishId: tpl.finishes[0].id,
    colorsCount: 2,
    designColorsCount: 3,
    printSidesCount: 2,
    sizeMultiplier: 1.15,
    thicknessMultiplier: 1.16,
    aiStudioFeeYer: PREVIEW_FEE_YER,
    deliveryFeeYer: 0,
  });

  assert.equal(singleSide1Color.extraColorFeeYer, 0);
  assert.equal(twoSide3ColorWithAi.extraColorFeeYer, 1600);
  assert.equal(twoSide3ColorWithAi.aiStudioFeeYer, 100);
  assert.ok(twoSide3ColorWithAi.sidesAddonPerUnitYer > 0);
  assert.equal(
    twoSide3ColorWithAi.setupFeeYer - singleSide1Color.setupFeeYer,
    1600 + 500
  );
  assert.ok(twoSide3ColorWithAi.grandTotalYer > singleSide1Color.grandTotalYer);
});

test('AI placement agent preserves fixed_white background, preserves verbatim text, and prevents overlap', () => {
  const prod = PRODUCTS[0];
  const tpl = getPrintTemplate(prod.id);
  const cust = makeCustomization({
    logoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    storeName: 'متجر أطياف اليمن',
    phoneText: '777998877',
  });

  const plan = generateDeterministicPlacementPlan(cust, tpl);
  assert.equal(plan.background, 'fixed_white');
  assert.equal(plan.preserve_product, true);
  assert.equal(plan.validationPassed, true);

  // Force two colliding boxes into validator and ensure it separates them cleanly
  const fixed = validateAndClampPlacementLayout(
    {
      layers: [
        {
          id: 'customer_logo',
          source: 'original_upload',
          slot: 'logo_zone',
          xRatio: 0.25,
          yRatio: 0.25,
          widthRatio: 0.5,
          heightRatio: 0.24,
          scale: 0.9,
          alignment: 'center',
          locked_content: true,
        },
        {
          id: 'shop_name',
          source: 'customer_text',
          slot: 'title_zone',
          xRatio: 0.2,
          yRatio: 0.28,
          widthRatio: 0.6,
          heightRatio: 0.14,
          scale: 1,
          alignment: 'center',
          locked_content: true,
        },
      ],
    },
    cust,
    tpl
  );

  const logoLayer = fixed.layers.find((l) => l.id === 'customer_logo')!;
  const shopLayer = fixed.layers.find((l) => l.id === 'shop_name')!;
  assert.equal(boxesOverlap(logoLayer, shopLayer, 0.002), false);

  const doc = buildDesignDocumentFromCustomization(cust, fixed);
  const headlineDocLayer = doc.layers.find((l) => l.id === 'layer-headline');
  const phoneDocLayer = doc.layers.find((l) => l.id === 'layer-phone');
  assert.equal(headlineDocLayer?.text, 'متجر أطياف اليمن');
  assert.equal(phoneDocLayer?.text, '777998877');
});

test('Preflight check & SVG export generate physical mm dimensions and valid SVG markup', () => {
  const prod = PRODUCTS[0];
  const tpl = getPrintTemplate(prod.id);
  const cust = makeCustomization({
    inkColorHex: '#111827',
    accentHex: '#111827',
    colorHex: '#FFFFFF',
  });
  const doc = buildDesignDocumentFromCustomization(cust);
  const report = runPreflightCheck(doc, tpl);
  assert.equal(report.errorsCount, 0);

  const svg = generatePrintableSvg(doc, tpl, { includeGuides: true });
  assert.ok(svg.startsWith('<?xml') || svg.includes('<svg'));
  assert.match(svg, /width="[\d.]+mm"/);
  assert.match(svg, /height="[\d.]+mm"/);
  assert.ok(svg.includes('متجر الأناقة للعبايات'));
  assert.ok(svg.includes('777123456'));
});

test('generateStudioPreviewPackage renders 3 SVG-data alternatives cleanly in Node SSR mode', async () => {
  const prod = PRODUCTS.find((p) => p.id === 'fabric-bag-luxury') ?? PRODUCTS[0];
  const cust = makeCustomization({ productId: prod.id });
  const pkg = await generateStudioPreviewPackage(cust, prod);

  assert.ok(pkg.mainPreviewUrl.startsWith('data:image/'));
  assert.equal(pkg.alternatives.length, 3);
  assert.deepEqual(
    pkg.alternatives.map((a) => a.id),
    ['top-badge', 'center-hero', 'luxury-pattern']
  );
  for (const alt of pkg.alternatives) {
    assert.ok(alt.previewDataUrl.startsWith('data:image/'));
  }
});

test('Customer-facing catalog data strictly uses OYO AI and never leaks vendors, print shops, or third-party brands', () => {
  const forbidden = /أويو بلاست|OYO Plast|OYO PLAST|رونق|rwnaq|rwnq|774997589|معتصم|نانو بنانا|أويو كافيه|OYO CAFE|مطبعة|مطابع|شريك أويو/i;
  const serialized = JSON.stringify({
    PRODUCTS: PRODUCTS.map((p) => ({
      nameAr: p.nameAr,
      categoryAr: p.categoryAr,
      badgeAr: p.badgeAr,
      brandTagAr: p.brandTagAr,
      defaultHeadline: p.defaultHeadline,
      defaultSubtitle: p.defaultSubtitle,
      descriptionAr: p.descriptionAr,
      minOrderAr: p.minOrderAr,
      executionTimeAr: p.executionTimeAr,
    })),
    PRINT_HUB_CATEGORIES: PRINT_HUB_CATEGORIES.map((c) => ({
      titleAr: c.titleAr,
      subtitleAr: c.subtitleAr,
      badgeAr: c.badgeAr,
      subTypes: c.subTypes.map((s) => ({
        titleAr: s.titleAr,
        subtitleAr: s.subtitleAr,
        gsmOrSpecAr: s.gsmOrSpecAr,
        minQtyAr: s.minQtyAr,
        badgeAr: s.badgeAr,
      })),
    })),
    STORE_CATEGORIES,
    PAYMENT_METHODS,
    ORDER_STATUS_STEPS,
    CITIES,
    INITIAL_SCOUT_RELEASES,
  });
  const match = serialized.match(forbidden);
  assert.equal(match, null, `Found forbidden customer-facing string: ${match?.[0]}`);
});

test('All 30 catalog products use real studio photographs (existing on disk for local assets) and valid surface specs', () => {
  assert.equal(PRODUCTS.length, 30);

  for (const prod of PRODUCTS) {
    assert.ok(prod.imageUrl && prod.imageUrl.length > 0, `${prod.id} must have imageUrl`);
    assert.ok(prod.galleryUrls && prod.galleryUrls.length >= 1, `${prod.id} must have galleryUrls`);

    if (prod.imageUrl.startsWith('/src/assets/')) {
      const localPath = path.resolve(process.cwd(), prod.imageUrl.slice(1));
      assert.ok(fs.existsSync(localPath), `Studio photo missing on disk: ${localPath}`);
    }

    const spec = getSurfaceSpecForProduct(prod);
    for (const pt of [spec.quad.tl, spec.quad.tr, spec.quad.br, spec.quad.bl]) {
      assert.ok(pt[0] >= 0 && pt[0] <= 1, `${prod.id} quad X out of range: ${pt[0]}`);
      assert.ok(pt[1] >= 0 && pt[1] <= 1, `${prod.id} quad Y out of range: ${pt[1]}`);
    }
  }

  const allShapes: ProductShape3D[] = [
    'wedding-card',
    'wedding-bag',
    'fabric-bag',
    'fabric-bag-nonwoven',
    'fabric-bag-drawstring',
    'plastic-custom-bag',
    'tshirt',
    'mug',
    'sticker',
    'business-card',
    'invoice-book',
    'billboard',
    'abaya-box',
    'shipping-carton',
    'paper-bag',
    'dress-cover',
    'oud-box',
    'woven-label',
    'leather-logo',
    'metal-logo',
    'ribbon-roll',
  ];
  for (const shape of allShapes) {
    assert.ok(PRODUCT_SURFACE_SPECS[shape], `Missing surface spec for shape ${shape}`);
  }
});

test('Logo-only AI placement expands hero logo cleanly with fixed_white background and zero overlap', () => {
  const prod = PRODUCTS.find((p) => p.id === 'plastic-custom-bag') ?? PRODUCTS[0];
  const tpl = getPrintTemplate(prod.id);
  const cust = makeCustomization({
    productId: prod.id,
    logoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    storeName: '',
    headline: '',
    addressText: '',
    subtitle: '',
    phoneText: '',
    promoText: '',
    businessActivityText: '',
  });
  const plan = generateDeterministicPlacementPlan(cust, tpl);
  assert.equal(plan.background, 'fixed_white');
  assert.equal(plan.preserve_product, true);
  assert.equal(plan.validationPassed, true);
  const logoLayer = plan.layers.find((l) => l.id === 'customer_logo');
  assert.ok(logoLayer, 'customer_logo layer must exist');
  assert.ok(logoLayer.widthRatio >= 0.45 && logoLayer.heightRatio >= 0.35, 'logo-only should enlarge centered logo');
});

test('resolveVisualSearchProducts orders direct AI matches first and expands category cleanly', () => {
  const result: VisualSearchResult = {
    queryImageDataUrl: 'data:image/jpeg;base64,abc',
    detectedTypeAr: 'سكتش لكيس تسوق فاخر',
    designStyleAr: 'خطوط بسيطة عالية التباين',
    categoryId: 'bags',
    categoryLabelAr: 'أكياس وكفرات',
    confidencePercent: 93,
    reasoningAr: 'يتطابق السكتش مع قسم الأكياس الورقية والقماشية.',
    suggestedSearchKeywords: ['كيس', 'أكياس', 'شعار'],
    matchedProductIds: ['rwnaq-bag-a3', 'fabric-bag'],
    suggestedColorHex: '#1E3A8A',
    analyzedAt: new Date().toISOString(),
  };

  const directOnly = resolveVisualSearchProducts(result, PRODUCTS, false);
  assert.equal(directOnly.length, 2);
  assert.equal(directOnly[0].product.id, 'rwnaq-bag-a3');
  assert.equal(directOnly[0].isDirectAiMatch, true);
  assert.equal(directOnly[1].product.id, 'fabric-bag');

  const withCategory = resolveVisualSearchProducts(result, PRODUCTS, true);
  assert.ok(withCategory.length > 2, 'should include remaining products in bags category');
  assert.equal(withCategory[0].isDirectAiMatch, true);
  assert.equal(withCategory[withCategory.length - 1].isDirectAiMatch, false);
  assert.ok(
    withCategory.every((entry) => entry.product.categoryId === 'bags'),
    'expanded items must stay in matched category'
  );
});


