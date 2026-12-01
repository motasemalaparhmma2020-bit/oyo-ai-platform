import { CITIES, DELIVERY_TIERS, PRODUCTS } from '../constants.ts';
import {
  formatArrivalEstimateAr,
  routeOrderToNearestVendor,
} from '../services/printRouter.ts';
import { oyoStore } from '../services/store.ts';
import { DeliverySpeed, ProductId } from '../types.ts';

export type RouterComponentMode = 'compact' | 'checkout' | 'full';

export interface DecentralizedRouterOptions {
  mode: RouterComponentMode;
  serviceProductIds?: ProductId[];
  showCandidatesExpanded?: boolean;
  onToggleCandidates?: () => void;
  onSelectService?: (productId: ProductId) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function requestGpsLocation() {
  if (!navigator.geolocation) {
    oyoStore.showToast('المتصفح لا يدعم تحديد الموقع التلقائي — يمكنك اختيار المدينة يدوياً.');
    return;
  }
  oyoStore.showToast('جاري تحديد موقعك بدقة عبر GPS...');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = Math.round(pos.coords.latitude * 10000) / 10000;
      const lng = Math.round(pos.coords.longitude * 10000) / 10000;
      oyoStore.setCustomCoords(
        { lat, lng },
        `GPS: ${lat.toFixed(3)}, ${lng.toFixed(3)}`
      );
      oyoStore.showToast('تم تحديث موقعك وحساب رسوم ووقت التوصيل عبر OYO AI!');
    },
    () => {
      const city = CITIES.find((c) => c.id === oyoStore.profile.cityId) ?? CITIES[0];
      const lat = city.lat + 0.008;
      const lng = city.lng - 0.006;
      oyoStore.setCustomCoords(
        { lat, lng },
        `نطاق ${city.nameAr.split(' - ')[0]} (تقريبي)`
      );
      oyoStore.showToast(`تم تحديد نطاق ${city.nameAr.split(' - ')[0]} وحساب التوصيل.`);
    },
    { enableHighAccuracy: true, timeout: 6000 }
  );
}

export function buildDecentralizedRouterComponent(
  opts: DecentralizedRouterOptions
): HTMLElement {
  const serviceIds: ProductId[] =
    opts.serviceProductIds && opts.serviceProductIds.length > 0
      ? opts.serviceProductIds
      : oyoStore.cart.length > 0
        ? oyoStore.cart.map((c) => c.productId)
        : [oyoStore.customization.productId];

  const route = routeOrderToNearestVendor(
    oyoStore.profile.cityId,
    serviceIds,
    oyoStore.deliverySpeed,
    oyoStore.customCoords
  );

  const cityLabel = route.city.nameAr.split(' - ')[0];
  const card = el(
    'section',
    `oyo-router-component is-${opts.mode}`
  );

  const head = el('div', 'oyo-router-head');
  const titleBox = el('div', 'oyo-router-title-wrap');
  titleBox.append(
    el('span', 'oyo-router-badge', '🚚 مُقدّر التوصيل والشحن — OYO AI'),
    el('small', '', oyoStore.gpsStatusLabel || `وجهة التوصيل: ${route.city.nameAr}`)
  );

  const gpsBtn = el('button', 'oyo-gps-btn', '📍 حدد موقعي GPS');
  gpsBtn.onclick = () => requestGpsLocation();
  head.append(titleBox, gpsBtn);
  card.appendChild(head);

  if (opts.mode === 'full') {
    const controls = el('div', 'oyo-router-controls');

    const citySel = el('select', 'oyo-select-light') as HTMLSelectElement;
    citySel.ariaLabel = 'اختر مدينة التوصيل';
    CITIES.forEach((c) => {
      const o = el('option', '', `${c.nameAr} (${c.countryAr})`) as HTMLOptionElement;
      o.value = c.id;
      o.selected = oyoStore.profile.cityId === c.id;
      citySel.appendChild(o);
    });
    citySel.onchange = () => oyoStore.updateProfile({ cityId: citySel.value });

    const serviceSel = el('select', 'oyo-select-light') as HTMLSelectElement;
    serviceSel.ariaLabel = 'اختر المنتج المطلوب';
    PRODUCTS.forEach((p) => {
      const o = el('option', '', `${p.categoryAr} — ${p.nameAr.slice(0, 28)}`) as HTMLOptionElement;
      o.value = p.id;
      o.selected = serviceIds[0] === p.id;
      serviceSel.appendChild(o);
    });
    serviceSel.onchange = () => {
      const pid = serviceSel.value as ProductId;
      if (opts.onSelectService) {
        opts.onSelectService(pid);
      } else {
        oyoStore.selectProduct(pid);
      }
    };

    const speedRow = el('div', 'oyo-router-speed-row');
    DELIVERY_TIERS.forEach((t) => {
      const btn = el(
        'button',
        `oyo-router-speed-pill ${oyoStore.deliverySpeed === t.id ? 'is-active' : ''}`,
        `${t.titleAr}`
      );
      btn.onclick = () => oyoStore.setDeliverySpeed(t.id as DeliverySpeed);
      speedRow.appendChild(btn);
    });

    controls.append(citySel, serviceSel, speedRow);
    card.appendChild(controls);
  } else if (opts.mode === 'compact') {
    const quickCityRow = el('div', 'oyo-router-compact-city');
    const citySel = el('select', 'oyo-select-light') as HTMLSelectElement;
    citySel.ariaLabel = 'تغيير مدينة التوصيل';
    CITIES.forEach((c) => {
      const o = el('option', '', `📍 مدينة التوصيل: ${c.nameAr}`) as HTMLOptionElement;
      o.value = c.id;
      o.selected = oyoStore.profile.cityId === c.id;
      citySel.appendChild(o);
    });
    citySel.onchange = () => oyoStore.updateProfile({ cityId: citySel.value });
    quickCityRow.appendChild(citySel);
    card.appendChild(quickCityRow);
  }

  // Customer-facing OYO AI Delivery Summary (no executing vendor identity exposed)
  const matchedBox = el('div', 'oyo-router-matched');
  const matchedTop = el('div', 'oyo-router-matched-top');
  matchedTop.append(
    el('strong', '', `OYO AI — تنفيذ وتوصيل مباشر إلى ${cityLabel}`),
    el('span', 'oyo-router-rating', '✓ تغطية مضمونة')
  );
  matchedBox.append(matchedTop);

  // 3 Metric Pills: Distance | Shipping Fee | Arrival Time
  const metrics = el('div', 'oyo-router-metrics-3');
  const mDist = el('div', 'oyo-router-metric');
  mDist.append(el('small', '', 'المسافة التقديرية'), el('strong', '', `${route.distanceKm} كم`));

  const mFee = el('div', 'oyo-router-metric');
  mFee.append(
    el('small', '', 'رسوم التوصيل'),
    el('strong', 'is-red', oyoStore.formatPrice(route.deliveryFeeYer))
  );

  const mEta = el('div', 'oyo-router-metric');
  mEta.append(
    el('small', '', 'وقت التجهيز والتسليم'),
    el('strong', 'is-blue', formatArrivalEstimateAr(route.estimatedDeliveryHours))
  );

  metrics.append(mDist, mFee, mEta);
  matchedBox.append(metrics, el('div', 'oyo-router-reason', route.reasonAr));
  card.appendChild(matchedBox);

  return card;
}
