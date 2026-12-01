import type { PricingBreakdown, PricingInput } from '../types.ts';

const OYO_PLATFORM_MARGIN_PERCENT = 12;

export function resolveTierDiscountPercent(input: PricingInput): number {
  const exactTier = input.product.tiers.find((t) => t.quantity === input.quantity);
  if (exactTier) return exactTier.discountPercent;
  if (input.quantity >= 500) return 12;
  if (input.quantity >= 250) return 8;
  if (input.quantity >= 100) return 4;
  return 0;
}

export function calculateOrderQuote(input: PricingInput): PricingBreakdown {
  const qty = Math.max(1, Math.round(input.quantity));
  const { product, template, colorsCount, deliveryFeeYer } = input;

  const material =
    template.materials.find((m) => m.id === input.materialId) ?? template.materials[0];
  const method =
    template.methods.find((m) => m.id === input.methodId) ?? template.methods[0];
  const finish =
    template.finishes.find((f) => f.id === input.finishId) ?? template.finishes[0];

  const primarySide = template.sides[0];
  const areaMm2 = primarySide.widthMm * primarySide.heightMm;
  const baseSizeFactor = Math.min(
    1.15,
    Math.max(0.95, Math.round((0.97 + Math.log10(Math.max(100, areaMm2)) * 0.018) * 100) / 100)
  );
  const sizeMult = Math.max(0.85, input.sizeMultiplier ?? 1);
  const thicknessMult = Math.max(0.85, input.thicknessMultiplier ?? 1);
  const sizeFactor = Math.round(baseSizeFactor * sizeMult * 100) / 100;

  const quantityDiscountPercent = resolveTierDiscountPercent(input);
  const unitBaseYer = product.baseUnitPriceYer;

  const discountedBasePerUnit = unitBaseYer * (1 - quantityDiscountPercent / 100) * sizeMult * thicknessMult;
  const materialAdjustedUnit = discountedBasePerUnit * material.costMultiplier;
  const materialCostPerUnitYer = Math.round(materialAdjustedUnit - discountedBasePerUnit);

  const printMethodPerUnitYer = Math.round(method.unitAddonYer);
  const finishPerUnitYer = Math.round(finish.unitAddonYer);
  const sidesCount: 1 | 2 = input.printSidesCount === 2 ? 2 : 1;
  const sidesAddonPerUnitYer = sidesCount === 2 ? Math.round(discountedBasePerUnit * 0.16) : 0;

  const unitProductionCostYer = Math.max(
    1,
    Math.round(
      (discountedBasePerUnit +
        materialCostPerUnitYer +
        printMethodPerUnitYer +
        finishPerUnitYer +
        sidesAddonPerUnitYer) *
        (baseSizeFactor > 1.05 ? 1.03 : 1)
    )
  );

  // First color is free; every additional design color adds +800 YER setup
  const effectiveDesignColors = Math.max(1, input.designColorsCount ?? colorsCount ?? 1);
  const extraColorFeeYer =
    input.designColorsCount !== undefined
      ? Math.max(0, effectiveDesignColors - 1) * 800
      : colorsCount === 1
        ? 0
        : colorsCount === 2
          ? 750
          : 1800;
  const colorPlateFeeYer = extraColorFeeYer;
  const aiStudioFeeYer = Math.max(0, Math.round(input.aiStudioFeeYer ?? 0));
  const sidesSetupYer = sidesCount === 2 ? 500 : 0;

  const setupFeeYer = Math.round(
    material.setupFeeAddonYer +
      method.setupFeeYer +
      finish.setupFeeAddonYer +
      colorPlateFeeYer +
      sidesSetupYer
  );

  const productionSubtotalYer = unitProductionCostYer * qty + setupFeeYer;
  const oyoMarginYer = Math.round((productionSubtotalYer * OYO_PLATFORM_MARGIN_PERCENT) / 100);
  const safeDeliveryFeeYer = Math.max(0, Math.round(deliveryFeeYer));

  const grandTotalYer = productionSubtotalYer + oyoMarginYer + aiStudioFeeYer + safeDeliveryFeeYer;
  const unitFinalYer = Math.round((productionSubtotalYer + oyoMarginYer) / qty);

  const formulaSummaryAr = [
    `(${qty} × ${unitProductionCostYer.toLocaleString('en-US')} ر.ي إنتاج)`,
    setupFeeYer > 0 ? `+ تجهيز وألوان ${setupFeeYer.toLocaleString('en-US')}` : null,
    aiStudioFeeYer > 0 ? `+ استوديو AI ${aiStudioFeeYer.toLocaleString('en-US')}` : null,
    `+ هامش المنصة ${OYO_PLATFORM_MARGIN_PERCENT}% (${oyoMarginYer.toLocaleString('en-US')})`,
    safeDeliveryFeeYer > 0 ? `+ توصيل ${safeDeliveryFeeYer.toLocaleString('en-US')}` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    quantity: qty,
    unitBaseYer,
    materialCostPerUnitYer,
    printMethodPerUnitYer,
    finishPerUnitYer,
    sidesAddonPerUnitYer,
    colorPlateFeeYer,
    extraColorFeeYer,
    aiStudioFeeYer,
    setupFeeYer,
    sizeFactor,
    quantityDiscountPercent,
    productionSubtotalYer,
    oyoMarginPercent: OYO_PLATFORM_MARGIN_PERCENT,
    oyoMarginYer,
    deliveryFeeYer: safeDeliveryFeeYer,
    unitFinalYer,
    grandTotalYer,
    formulaSummaryAr,
  };
}
