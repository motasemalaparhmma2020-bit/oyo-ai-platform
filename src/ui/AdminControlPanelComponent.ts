import { TREND_DEPARTMENTS } from '../constants.ts';
import { renderTrendReleaseThumbnail } from '../scene/ProductTextureFactory.ts';
import { runAdminTrendScout } from '../services/aiService.ts';
import { oyoStore } from '../services/store.ts';
import { TrendDepartmentId, TrendScoutRecord } from '../types.ts';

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

export interface AdminPanelOptions {
  selectedDept: TrendDepartmentId;
  focusNote: string;
  selectedChannels: Array<'Google Search' | 'Instagram' | 'Facebook'>;
  isRunning: boolean;
  pipelineStageLabel: string | null;
  onStateChange: (patch: {
    selectedDept?: TrendDepartmentId;
    focusNote?: string;
    selectedChannels?: Array<'Google Search' | 'Instagram' | 'Facebook'>;
    isRunning?: boolean;
    pipelineStageLabel?: string | null;
  }) => void;
  onPreviewReleaseIn3D: (release: TrendScoutRecord) => void;
  onExitAdmin: () => void;
}

export function buildAdminControlPanel(opts: AdminPanelOptions): HTMLElement {
  const wrap = el('div', 'oyo-admin-wrap');

  // 1. Confidential Admin Command Header
  const hero = el('section', 'oyo-admin-hero');
  const topRow = el('div', 'oyo-admin-hero-top');
  const titleGroup = el('div', '');
  titleGroup.append(
    el('span', 'oyo-admin-lock-pill', '🔐 لوحة تحكم الإدارة التنفيذية — مخفية تماماً عن العملاء'),
    el('h2', '', 'وكيل OYO AI المستقل للترند والإنتاج (نظام C2M)'),
    el(
      'p',
      '',
      'يبحث يومياً في Google وInstagram وFacebook، يحلل الصور والمقاسات ويحفظ البصمة البصرية، يسعّر بأقل من السوق، ويبث الإصدارات الجديدة في الواجهة.'
    )
  );
  const backBtn = el('button', 'oyo-admin-exit-btn', 'العودة لمتجر العملاء ←');
  backBtn.onclick = opts.onExitAdmin;
  topRow.append(titleGroup, backBtn);

  // Executive KPIs + Daily Cron Toggle
  const releases = oyoStore.trendReleases;
  const publishedCount = releases.filter((r) => r.status === 'published').length;
  const avgSavings =
    releases.length > 0
      ? Math.round(releases.reduce((acc, r) => acc + r.savingsPercent, 0) / releases.length)
      : 32;
  const avgSla =
    releases.length > 0
      ? Math.round(releases.reduce((acc, r) => acc + r.estimatedSlaHours, 0) / releases.length)
      : 7;

  const kpiRow = el('div', 'oyo-admin-kpi-grid');
  [
    ['البصمات المحفوظة', `${releases.length} نماذج`],
    ['منشور في إصدارات جديدة', `${publishedCount} منتجات`],
    ['ميزة السعر عن السوق', `-${avgSavings}% أقل`],
    ['متوسط سرعة التنفيذ', `${avgSla} ساعات`],
  ].forEach(([k, v]) => {
    const box = el('div', 'oyo-admin-kpi-box');
    box.append(el('small', '', k), el('strong', '', v));
    kpiRow.appendChild(box);
  });

  const cronBar = el('div', 'oyo-admin-cron-bar');
  const cronText = el(
    'div',
    'oyo-admin-cron-info',
    `⏰ الجدولة اليومية التلقائية (24h): ${
      oyoStore.dailyAutoScoutEnabled ? 'نشطة — مسح يومي تلقائي للترندات' : 'متوقفة مؤقتاً'
    } • آخر تشغيل: ${oyoStore.lastScoutRunAt}`
  );
  const cronToggle = el(
    'button',
    `oyo-admin-cron-btn ${oyoStore.dailyAutoScoutEnabled ? 'is-on' : ''}`,
    oyoStore.dailyAutoScoutEnabled ? 'تعمل يومياً ✓' : 'تفعيل الجدولة اليومية'
  );
  cronToggle.onclick = () => oyoStore.toggleDailyAutoScout();
  cronBar.append(cronText, cronToggle);

  hero.append(topRow, kpiRow, cronBar);
  wrap.appendChild(hero);

  // 2. Chief Agent Launcher Card
  const launcher = el('section', 'oyo-section-card');
  launcher.append(
    el('h3', 'oyo-sec-title', '🚀 توجيه الوكيل التنفيذي (باحث + مصمم + مسعّر + مسوق + مدير مشروع)')
  );

  const deptLabel = el('small', 'oyo-admin-label', '1) اختر القسم المستهدف للبحث والتحليل والإدخال:');
  const deptGrid = el('div', 'oyo-admin-dept-grid');
  TREND_DEPARTMENTS.forEach((d) => {
    const chip = el(
      'button',
      `oyo-admin-dept-chip ${opts.selectedDept === d.id ? 'is-active' : ''}`,
      d.labelAr
    );
    chip.onclick = () => opts.onStateChange({ selectedDept: d.id });
    deptGrid.appendChild(chip);
  });

  const srcLabel = el('small', 'oyo-admin-label', '2) مصادر الاستكشاف والصور المنشورة:');
  const srcRow = el('div', 'oyo-admin-src-row');
  const allChannels: Array<'Google Search' | 'Instagram' | 'Facebook'> = [
    'Google Search',
    'Instagram',
    'Facebook',
  ];
  allChannels.forEach((ch) => {
    const active = opts.selectedChannels.includes(ch);
    const btn = el(
      'button',
      `oyo-admin-src-chip ${active ? 'is-active' : ''}`,
      `${active ? '✓ ' : ''}${ch}`
    );
    btn.onclick = () => {
      const next = active
        ? opts.selectedChannels.filter((c) => c !== ch)
        : [...opts.selectedChannels, ch];
      opts.onStateChange({
        selectedChannels: next.length > 0 ? next : ['Google Search'],
      });
    };
    srcRow.appendChild(btn);
  });

  const focusIn = el('input', 'oyo-input-light') as HTMLInputElement;
  focusIn.id = 'oyo-admin-scout-focus';
  focusIn.placeholder =
    'توجيه خاص للوكيل (اختياري): مثلاً "أعراس فاخرة 2026" أو "أكياس قطنية للكافيهات" أو "فواتير مكربنة"...';
  focusIn.value = opts.focusNote;
  focusIn.oninput = () => opts.onStateChange({ focusNote: focusIn.value });

  const actionRow = el('div', 'oyo-admin-actions-row');
  const runBtn = el(
    'button',
    'oyo-admin-run-btn',
    opts.isRunning
      ? opts.pipelineStageLabel || 'جاري البحث والتحليل بالخلفية...'
      : '🔎 تشغيل الوكيل الآن: بحث جوجل + حفظ البصمة + تسعير + نشر'
  );
  runBtn.disabled = opts.isRunning;
  runBtn.onclick = async () => {
    opts.onStateChange({
      isRunning: true,
      pipelineStageLabel: '1/4 الباحث يستعلم Google والمنصات عن أحدث النماذج...',
    });
    const timer = window.setTimeout(() => {
      opts.onStateChange({
        pipelineStageLabel: '2/4 استخلاص البصمة البصرية + المقاسات + تسعير أقل من السوق...',
      });
    }, 900);
    try {
      const result = await runAdminTrendScout({
        departmentId: opts.selectedDept,
        focusNote: opts.focusNote,
        channels: opts.selectedChannels,
      });
      window.clearTimeout(timer);
      oyoStore.addTrendScoutRecord(result.record);
      oyoStore.showToast(
        `تم استكشاف "${result.record.productTitleAr}" وبثه في قسم إصدارات جديدة للعملاء!`
      );
      opts.onStateChange({
        isRunning: false,
        pipelineStageLabel: null,
        focusNote: '',
      });
    } catch {
      window.clearTimeout(timer);
      opts.onStateChange({ isRunning: false, pipelineStageLabel: null });
    }
  };

  actionRow.append(runBtn);
  launcher.append(deptLabel, deptGrid, srcLabel, srcRow, focusIn, actionRow);
  wrap.appendChild(launcher);

  // 3. Visual Fingerprint Vault & Competitor Intelligence Feed
  const vaultSec = el('section', 'oyo-section-card');
  const vaultHead = el('div', 'oyo-row-between-light');
  vaultHead.append(
    el('h3', 'oyo-sec-title', '🧬 سجل البصمات البصرية والتحليل السوقي (النماذج المكتشفة)'),
    el('span', 'oyo-admin-count-pill', `${releases.length} بصمة محفوظة`)
  );
  vaultSec.appendChild(vaultHead);

  const cardsList = el('div', 'oyo-admin-records-list');
  releases.forEach((rec) => {
    const card = el('article', `oyo-admin-rec-card ${rec.status === 'published' ? 'is-live' : ''}`);

    // Top visual + identity row
    const top = el('div', 'oyo-admin-rec-top');
    const thumb = el('img', 'oyo-admin-rec-thumb') as HTMLImageElement;
    thumb.src = renderTrendReleaseThumbnail(rec);
    thumb.alt = rec.productTitleAr;

    const info = el('div', 'oyo-admin-rec-info');
    const badges = el('div', 'oyo-admin-rec-badges');
    badges.append(
      el('span', 'oyo-admin-fp-badge', `🧬 ${rec.fingerprint.fingerprintId}`),
      el('span', 'oyo-admin-vel-badge', rec.fingerprint.trendVelocityLabel),
      el(
        'span',
        `oyo-admin-state-badge ${rec.status === 'published' ? 'is-pub' : 'is-draft'}`,
        rec.status === 'published' ? 'منشور في المتجر ✓' : 'مخفي عن المتجر'
      )
    );

    const title = el('strong', 'oyo-admin-rec-title', rec.productTitleAr);
    const meta = el(
      'small',
      'oyo-admin-rec-meta',
      `القسم: ${rec.departmentLabelAr} • المقاس: ${rec.fingerprint.dimensionsSpec}`
    );
    const paletteRow = el('div', 'oyo-admin-palette-row');
    paletteRow.append(el('small', '', 'البصمة اللونية:'));
    rec.fingerprint.paletteHexes.forEach((hex) => {
      const sw = el('span', 'oyo-admin-swatch-chip', hex);
      sw.style.backgroundColor = hex;
      sw.style.color = '#ffffff';
      sw.style.textShadow = '0 1px 2px rgba(0,0,0,0.85)';
      paletteRow.appendChild(sw);
    });

    info.append(badges, title, meta, paletteRow);
    top.append(thumb, info);

    // Market price vs OYO price comparison strip
    const priceStrip = el('div', 'oyo-admin-price-strip');
    priceStrip.append(
      el(
        'span',
        '',
        `السوق المنافس: ${oyoStore.formatPrice(rec.marketAvgPriceYer)}`
      ),
      el(
        'strong',
        'oyo-price-red',
        `سعر OYO AI الأقل: ${oyoStore.formatPrice(rec.oyoPriceYer)} (-${rec.savingsPercent}%)`
      ),
      el('span', '', `⏱️ تنفيذ: ${rec.estimatedSlaHours} ساعات`),
      el('span', '', `📈 الطلب: ${rec.fingerprint.demandScore}/100`)
    );

    // 5-in-1 Agent Roles Execution Summary
    const rolesBox = el('div', 'oyo-admin-roles-box');
    [
      ['🔍 الباحث:', rec.agentRolesLog.researcher],
      ['🎨 المصمم:', `${rec.agentRolesLog.designer} — (${rec.fingerprint.visualMotifAr})`],
      ['💰 التسعير:', rec.agentRolesLog.pricer],
      ['📣 التسويق:', rec.agentRolesLog.marketer],
      ['🧭 مدير المشروع:', rec.agentRolesLog.pmDecision],
    ].forEach(([lbl, txt]) => {
      const row = el('div', 'oyo-admin-role-line');
      row.append(el('strong', '', lbl), el('span', '', txt));
      rolesBox.appendChild(row);
    });

    // Verified sources links
    if (rec.sourceUrls.length > 0) {
      const srcLinks = el('div', 'oyo-admin-links-row');
      srcLinks.append(el('small', '', 'مصادر البحث:'));
      rec.sourceUrls.slice(0, 3).forEach((s) => {
        const a = el('a', 'oyo-admin-src-link', s.title) as HTMLAnchorElement;
        a.href = s.uri;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        srcLinks.appendChild(a);
      });
      rolesBox.appendChild(srcLinks);
    }

    // Card Footer Controls
    const ctrlRow = el('div', 'oyo-admin-ctrl-row');
    const toggleBtn = el(
      'button',
      `oyo-btn-blue-outline-sm`,
      rec.status === 'published' ? 'إخفاء من واجهة العملاء ⏸️' : 'بث في إصدارات جديدة 🚀'
    );
    toggleBtn.onclick = () => oyoStore.toggleTrendReleaseStatus(rec.id);

    const open3dBtn = el('button', 'oyo-btn-teal-sm', 'تجربة التصميم 3D 🎨');
    open3dBtn.onclick = () => opts.onPreviewReleaseIn3D(rec);

    ctrlRow.append(toggleBtn, open3dBtn);

    card.append(top, priceStrip, rolesBox, ctrlRow);
    cardsList.appendChild(card);
  });

  vaultSec.appendChild(cardsList);
  wrap.appendChild(vaultSec);

  return wrap;
}
