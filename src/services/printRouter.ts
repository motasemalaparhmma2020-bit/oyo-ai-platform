import { CITIES, DELIVERY_TIERS, PRINT_VENDORS } from '../constants.ts';
import {
  type CartItem,
  DeliverySpeed,
  ProductId,
  type RoutingResult,
  type VendorCandidateScore,
} from '../types.ts';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatArrivalEstimateAr(hours: number): string {
  if (hours <= 8) return `خلال ${hours} ساعات (توصيل فوري اليوم)`;
  if (hours <= 16) return `خلال ${hours} ساعة (نفس اليوم / غداً صباحاً)`;
  if (hours <= 24) return `خلال ${hours} ساعة (يوم عمل واحد)`;
  const days = Math.ceil(hours / 24);
  return `خلال ${hours} ساعة (≈ ${days} أيام شحن بين المحافظات)`;
}

export function routeOrderToNearestVendor(
  cityId: string,
  itemsOrProductIds: CartItem[] | ProductId[],
  speed: DeliverySpeed = DeliverySpeed.Standard,
  customCoords?: { lat: number; lng: number } | null,
  requiredColorProfile?: string
): RoutingResult {
  const city = CITIES.find((c) => c.id === cityId) ?? CITIES[0];
  const originLat = customCoords?.lat ?? city.lat;
  const originLng = customCoords?.lng ?? city.lng;

  const rawIds: ProductId[] =
    itemsOrProductIds.length > 0 && typeof itemsOrProductIds[0] === 'string'
      ? (itemsOrProductIds as ProductId[])
      : (itemsOrProductIds as CartItem[]).map((item) => item.productId);

  const requestedProductIds = Array.from(new Set(rawIds));
  const tier = DELIVERY_TIERS.find((t) => t.id === speed) ?? DELIVERY_TIERS[1];

  const scored: VendorCandidateScore[] = PRINT_VENDORS.map((vendor) => {
    const distanceKm = Math.max(0.6, haversineKm(originLat, originLng, vendor.lat, vendor.lng));
    const matchedServicesCount = requestedProductIds.filter((pid) =>
      vendor.supportedProducts.includes(pid)
    ).length;
    const totalServicesCount = requestedProductIds.length;
    const supportsAllServices =
      totalServicesCount === 0 || matchedServicesCount === totalServicesCount;

    // Color space compatibility: full-line printers support CMYK + sRGB + Spot; craft/gift studios focus on sRGB/Spot
    const supportsColorProfile =
      !requiredColorProfile ||
      vendor.supportedProducts.length >= 15 ||
      !requiredColorProfile.includes('CMYK');

    // Heavily penalize print shops missing requested service types or color profiles
    const missingServices = Math.max(0, totalServicesCount - matchedServicesCount);
    const servicePenalty = missingServices * 650 + (supportsColorProfile ? 0 : 120);
    const ratingBonus = (vendor.rating - 4.5) * 8;
    const slaFactor = vendor.slaHours * 0.15;
    const matchScore = Math.round((distanceKm + servicePenalty + slaFactor - ratingBonus) * 10) / 10;

    const isSameCity = vendor.cityId === city.id || distanceKm <= 25;
    const deliveryFeeYer = isSameCity
      ? tier.feeYer
      : city.region === 'gcc'
        ? tier.feeYer + 2500
        : tier.feeYer + Math.min(2200, Math.round(distanceKm * 6));

    const speedTimeOffset =
      speed === DeliverySpeed.Express ? -2 : speed === DeliverySpeed.Economic ? 4 : 0;
    const baseHours = Math.max(4, Math.round(vendor.slaHours + speedTimeOffset));
    const estimatedDeliveryHours = isSameCity
      ? baseHours
      : baseHours + Math.max(6, Math.round(distanceKm / 42));

    return {
      vendor,
      distanceKm,
      supportsAllServices,
      supportsColorProfile,
      matchedServicesCount,
      totalServicesCount,
      estimatedDeliveryHours,
      deliveryFeeYer,
      matchScore,
      isSelected: false,
    };
  });

  scored.sort((a, b) => a.matchScore - b.matchScore);
  if (scored.length > 0) {
    scored[0].isSelected = true;
  }

  const best = scored[0];
  const isLocalCity = best.vendor.cityId === city.id || best.distanceKm <= 25;
  const cityLabel = city.nameAr.split(' - ')[0];

  const reasonAr = best.supportsAllServices
    ? isLocalCity
      ? `تم تحديد نطاق التوصيل المباشر في ${cityLabel} (${best.distanceKm} كم) مع دعم كافة المقاسات وملف الألوان عبر OYO AI.`
      : `تم اعتماد التوصيل الإقليمي (${cityLabel} — ${best.distanceKm} كم) لتغطية كافة مواصفات الطلب عبر OYO AI.`
    : `تم اعتماد التجهيز والتوصيل المباشر إلى ${cityLabel} (${best.distanceKm} كم) عبر OYO AI.`;

  return {
    vendor: best.vendor,
    city,
    speed,
    requestedProductIds,
    distanceKm: best.distanceKm,
    estimatedDeliveryHours: best.estimatedDeliveryHours,
    deliveryFeeYer: best.deliveryFeeYer,
    reasonAr,
    candidates: scored,
  };
}
