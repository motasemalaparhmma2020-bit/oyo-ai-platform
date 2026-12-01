import type { User } from 'firebase/auth';
import {
  CITIES,
  CURRENCIES,
  DEFAULT_SIZE_OPTIONS,
  DEFAULT_THICKNESS_OPTIONS,
  DELIVERY_TIERS,
  DIALECT_QUICK_PROMPTS,
  ORDER_STATUS_STEPS,
  PAYMENT_METHODS,
  PREVIEW_FEE_YER,
  PRINT_HUB_CATEGORIES,
  PRINT_INK_SWATCHES,
  PRODUCTS,
  STORE_CATEGORIES,
} from '../constants.ts';
import { resolveClientProductImageUrl } from '../assets/productImages.ts';
import { InlineProductPreview } from '../scene/InlineProductPreview.ts';
import {
  renderProductCardThumbnail,
  renderTrendReleaseThumbnail,
} from '../scene/ProductTextureFactory.ts';
import {
  generateDesignIdeas,
  queryHiddenSalesAgent,
  resolveVisualSearchProducts,
  searchCatalogByDesignImage,
} from '../services/aiService.ts';
import {
  captureVideoFrameForVisualSearch,
  prepareDesignFileForVisualSearch,
} from '../services/visualSearchImage.ts';
import {
  googleDriveSignIn,
  initDriveAuth,
  logoutDriveAuth,
} from '../services/googleDriveAuth.ts';
import {
  deleteDriveFile,
  downloadDriveFileAsDataUrl,
  DriveAuthExpiredError,
  type DriveFileItem,
  listDriveFiles,
  updateDriveFile,
  uploadFileToDrive,
} from '../services/googleDriveService.ts';
import {
  analyzeLogoFileInBrowser,
  decodeSvgFromDataUrl,
  detectLogoFormat,
  removeSolidBackgroundFromLogo,
  validateSvgSafetyAndDimensions,
} from '../services/logoAnalyzer.ts';
import { routeOrderToNearestVendor } from '../services/printRouter.ts';
import { oyoStore } from '../services/store.ts';
import {
  type AiAlternativePreviewId,
  AiDesignIdea,
  CurrencyCode,
  DeliverySpeed,
  type DesignOptionPresetId,
  OrderStatus,
  type PrintHubCategory,
  ProductDefinition,
  ProductId,
  TrendDepartmentId,
  TrendScoutRecord,
  type VisualSearchResult,
} from '../types.ts';
import { buildAdminControlPanel } from './AdminControlPanelComponent.ts';
import { buildDecentralizedRouterComponent } from './DecentralizedRouterComponent.ts';

type MainTab = 'store' | 'categories' | 'print' | 'customize' | 'cart' | 'account' | 'admin';
type CartSubView = 'cart' | 'checkout' | 'confirmed';
type StoreFilter = 'for-you' | 'bestseller' | 'discounts' | 'weddings' | 'business';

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

export class DomWorkspaceOverlay {
  private root: HTMLElement;
  private activeTab: MainTab = 'store';
  private cartSubView: CartSubView = 'cart';
  private activeCategoryId = 'all';
  private activePrintHubCategoryId: string | null = null;
  private activeFilter: StoreFilter = 'for-you';
  private heroSlideIndex = 0;
  private searchQuery = '';
  private showCurrencyMenu = false;
  private showPaymentList = true;
  private showDrawerMenu = false;
  private showAiDrawer = false;
  private showSupportModal = false;
  private showCrmInsights = false;
  private showRouterCandidates = false;
  private routerTestProductId: ProductId = ProductId.WeddingCard;
  private accountPanel: 'orders' | 'profile' | 'addresses' = 'orders';
  private xrActive = false;
  private pdpStageMode: '3d' | 'ai-preview' | 'photo' | 'flat-svg' = '3d';
  private pdp3dViewMode: '360' | 'front' | 'back' = '360';
  private pdpActivePhotoUrl: string | null = null;
  private studioInputTab: 'upload' | 'text' = 'upload';
  private studioPreviewBusy = false;
  private isFavoriteProd = false;
  private logoUploadBusy = false;
  private logoUploadError: string | null = null;

  private adminSelectedDept: TrendDepartmentId = 'invoices';
  private adminFocusNote = '';
  private adminChannels: Array<'Google Search' | 'Instagram' | 'Facebook'> = [
    'Google Search',
    'Instagram',
    'Facebook',
  ];
  private adminRunning = false;
  private adminPipelineStage: string | null = null;

  private aiBusy = false;
  private aiError: string | null = null;
  private aiIdeas: AiDesignIdea[] = [];
  private aiIdeasDemoMode = false;
  private chatDraft = '';

  private driveUser: User | null = null;
  private driveNeedsAuth = true;
  private driveAuthBusy = false;
  private driveModalOpen = false;
  private driveFiles: DriveFileItem[] = [];
  private driveLoading = false;
  private driveBusy = false;
  private driveError: string | null = null;
  private driveSearchQuery = '';
  private driveImagesOnly = true;
  private driveConfirmAction: {
    type: 'delete' | 'overwrite';
    file: DriveFileItem;
    saveKind?: 'svg' | 'preview';
  } | null = null;

  private visualSearchModalOpen = false;
  private visualSearchBusy = false;
  private visualSearchError: string | null = null;
  private visualSearchDraft: { dataUrl: string; originalPreviewUrl: string } | null = null;
  private visualSearchHint = '';
  private visualSearchResult: VisualSearchResult | null = null;
  private visualSearchShowFullCategory = false;
  private visualCameraActive = false;
  private visualCameraStream: MediaStream | null = null;
  private visualCameraError: string | null = null;

  private thumbnailCache = new Map<ProductId, string>();

  private previewHost: HTMLElement;
  private inlinePreview: InlineProductPreview | null = null;

  private unsubscribe: (() => void) | null = null;
  private unsubscribeDriveAuth: (() => void) | null = null;
  private onXrEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ active?: boolean }>).detail;
    this.xrActive = Boolean(detail?.active);
    if (this.xrActive && this.inlinePreview) {
      this.inlinePreview.dispose();
      this.inlinePreview = null;
      this.previewHost.innerHTML = '';
    }
    this.render();
  };

  private onPopState = () => {
    this.applyPathRoute(window.location.pathname);
    this.render(true);
  };

  constructor(mountTarget: HTMLElement) {
    this.root = el('div', 'oyo-app-shell');
    this.root.dir = 'rtl';
    mountTarget.appendChild(this.root);

    this.previewHost = el('div', 'oyo-inline-3d-host');
    this.applyPathRoute(window.location.pathname);

    window.addEventListener('oyo-xr-session', this.onXrEvent);
    window.addEventListener('popstate', this.onPopState);

    this.unsubscribeDriveAuth = initDriveAuth(
      (user) => {
        this.driveUser = user;
        this.driveNeedsAuth = false;
        this.render();
      },
      () => {
        this.driveUser = null;
        this.driveNeedsAuth = true;
        this.render();
      }
    );

    this.render();
    this.unsubscribe = oyoStore.subscribe(() => {
      if (this.inlinePreview) {
        this.inlinePreview.update(oyoStore.customization);
      }
      this.render();
    });
  }

  private applyPathRoute(pathname: string) {
    const clean = pathname.replace(/\/+$/, '') || '/';
    if (clean === '/categories') {
      this.activeTab = 'categories';
    } else if (clean === '/print') {
      this.activeTab = 'print';
    } else if (clean === '/customize') {
      this.activeTab = 'customize';
    } else if (clean === '/cart') {
      this.activeTab = 'cart';
    } else if (clean === '/checkout') {
      this.activeTab = 'cart';
      if (oyoStore.cart.length > 0) this.cartSubView = 'checkout';
    } else if (clean === '/account') {
      this.activeTab = 'account';
    } else if (clean === '/network') {
      this.activeTab = 'account';
      this.accountPanel = 'orders';
    } else if (clean === '/admin') {
      this.activeTab = 'admin';
    } else {
      this.activeTab = 'store';
    }
  }

  private getThumbnail(prod: ProductDefinition): string {
    let cached = this.thumbnailCache.get(prod.id);
    if (!cached) {
      cached = renderProductCardThumbnail(prod);
      this.thumbnailCache.set(prod.id, cached);
    }
    return cached;
  }

  private createProductImageEl(
    prod: ProductDefinition,
    altText?: string,
    overrideUrl?: string
  ): HTMLImageElement {
    const img = el('img') as HTMLImageElement;
    img.referrerPolicy = 'no-referrer';
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.loading = 'lazy';
    img.alt = altText ?? prod.nameAr;
    const rawSrc = overrideUrl || prod.imageUrl;
    img.src = resolveClientProductImageUrl(rawSrc) || this.getThumbnail(prod);
    img.onerror = () => {
      if (!img.dataset.fallbackApplied) {
        img.dataset.fallbackApplied = '1';
        img.src = this.getThumbnail(prod);
      }
    };
    return img;
  }

  private navigateTo(tab: MainTab, subView?: CartSubView) {
    this.activeTab = tab;
    if (tab === 'cart' && subView) {
      this.cartSubView = subView;
    } else if (tab === 'cart' && !subView && oyoStore.cart.length > 0 && this.cartSubView === 'confirmed') {
      this.cartSubView = 'cart';
    }
    this.showCurrencyMenu = false;
    this.showDrawerMenu = false;

    const targetPath =
      tab === 'store'
        ? '/'
        : tab === 'cart' && this.cartSubView === 'checkout'
          ? '/checkout'
          : `/${tab}`;
    try {
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    } catch {
      // ignore history errors in sandboxed contexts
    }

    this.render(true);
  }

  private openProductDetail(productId: ProductId) {
    oyoStore.selectProduct(productId);
    this.aiIdeas = [];
    this.pdpActivePhotoUrl = null;
    this.pdpStageMode = '3d';
    this.pdp3dViewMode = '360';
    this.logoUploadError = null;
    this.navigateTo('customize');
  }

  private openReleaseDetail(release: TrendScoutRecord) {
    oyoStore.applyReleaseToCustomizer(release);
    this.aiIdeas = [];
    this.pdpActivePhotoUrl = null;
    this.pdpStageMode = '3d';
    this.pdp3dViewMode = '360';
    this.logoUploadError = null;
    this.navigateTo('customize');
  }

  private launchXrExperience() {
    const simBtn = Array.from(document.querySelectorAll('#XRButtonWrapper button')).find((btn) =>
      btn.textContent?.toLowerCase().includes('simulator')
    ) as HTMLButtonElement | undefined;
    const anyBtn = document.querySelector('#XRButtonWrapper button') as HTMLButtonElement | null;
    const targetBtn = simBtn ?? anyBtn;
    if (targetBtn) {
      targetBtn.click();
    } else {
      oyoStore.showToast('محاكي الواقع المختلط قيد التحميل...');
    }
  }

  private exitXrExperience() {
    const exitSelectors = [
      'button[aria-label*="Exit"]',
      'button[title*="Exit"]',
      '.xr-exit-btn',
    ];
    for (const sel of exitSelectors) {
      const btn = document.querySelector(sel) as HTMLButtonElement | null;
      if (btn) {
        btn.click();
        return;
      }
    }
    this.xrActive = false;
    this.render();
  }

  private async shareMobileLink() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'OYO AI — منصة الطباعة والتصميم 3D',
          text: 'جرب تصميم وطباعة منتجاتك ثلاثية الأبعاد عبر OYO AI:',
          url,
        });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        oyoStore.showToast('تم نسخ رابط التجربة المباشر للهاتف إلى الحافظة!');
        return;
      }
    } catch {
      // ignore user cancel or permission fallback
    }
    oyoStore.showToast(`رابط الجوال: ${url}`);
  }

  private async applyImportedLogoDataUrl(dataUrl: string, fileName: string) {
    const format = detectLogoFormat(dataUrl, fileName);
    if (format === 'unknown') {
      this.logoUploadError = 'الصيغة غير مدعومة. الرجاء رفع ملف PNG أو SVG أو JPG.';
      oyoStore.showToast(`⚠️ ${this.logoUploadError}`);
      this.render();
      return;
    }

    if (format === 'svg') {
      const svgText = decodeSvgFromDataUrl(dataUrl);
      const safety = svgText
        ? validateSvgSafetyAndDimensions(svgText)
        : { valid: false, reasonAr: 'تعذر قراءة ملف SVG.', width: 0, height: 0 };
      if (!safety.valid) {
        this.logoUploadError = safety.reasonAr || 'ملف SVG غير صالح.';
        oyoStore.showToast(`⚠️ ${this.logoUploadError}`);
        this.render();
        return;
      }
    }

    this.logoUploadBusy = true;
    this.render();
    try {
      const tpl = oyoStore.getActivePrintTemplate();
      const activeSide =
        tpl.sides.find((s) => s.id === (oyoStore.customization.activeSide ?? tpl.sides[0].id)) ??
        tpl.sides[0];
      const analysis = await analyzeLogoFileInBrowser(
        dataUrl,
        fileName,
        activeSide,
        tpl.printZones.logo_zone.widthRatio
      );
      if (analysis.qualityStatus === 'error' && analysis.isVectorSvg) {
        this.logoUploadError = analysis.issuesAr[0] || 'ملف SVG مرفوض.';
        oyoStore.showToast(`⚠️ ${this.logoUploadError}`);
        return;
      }

      oyoStore.updateCustomization({
        logoDataUrl: dataUrl,
        originalLogoDataUrl: dataUrl,
        logoName: fileName,
        logoNaturalWidth: analysis.naturalWidth || undefined,
        logoNaturalHeight: analysis.naturalHeight || undefined,
        logoAnalysis: analysis,
        approveOpaqueLogoBg: false,
      });

      // Instant visual feedback + automatic AI Art Director layout calibration on studio product photo
      await oyoStore.applyAiPlacementAgent();
      if (oyoStore.customization.aiStudioPreviewUrl) {
        this.pdpStageMode = 'ai-preview';
      }
    } finally {
      this.logoUploadBusy = false;
      this.render();
    }
  }

  private handleLogoFile(file: File) {
    this.logoUploadError = null;
    if (file.size > 6 * 1024 * 1024) {
      this.logoUploadError = 'حجم ملف الشعار يتجاوز 6 ميجابايت. اختر ملفاً أصغر من 6MB.';
      oyoStore.showToast(`⚠️ ${this.logoUploadError}`);
      this.render();
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      await this.applyImportedLogoDataUrl(reader.result, file.name);
    };
    reader.readAsDataURL(file);
  }

  private stopVisualCamera() {
    if (this.visualCameraStream) {
      this.visualCameraStream.getTracks().forEach((track) => track.stop());
      this.visualCameraStream = null;
    }
    this.visualCameraActive = false;
  }

  private openVisualSearchModal() {
    this.visualSearchModalOpen = true;
    this.visualSearchError = null;
    this.visualCameraError = null;
    this.render();
  }

  private closeVisualSearchModal() {
    this.stopVisualCamera();
    this.visualSearchModalOpen = false;
    this.visualSearchBusy = false;
    this.render();
  }

  private async startVisualCamera() {
    this.visualCameraError = null;
    this.visualSearchError = null;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.visualCameraError =
        'الكاميرا المباشرة غير مدعومة في هذا المتصفح. يمكنك التصوير أو رفع صورة من الأزرار أدناه.';
      this.render();
      return;
    }
    try {
      this.stopVisualCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      this.visualCameraStream = stream;
      this.visualCameraActive = true;
      this.render();
    } catch {
      this.visualCameraError =
        'تعذر فتح الكاميرا المباشرة (تحقق من صلاحية الكاميرا). يمكنك استخدام زر تصوير الكاميرا أو رفع ملف مباشرة.';
      this.render();
    }
  }

  private async handleVisualSearchFile(file: File) {
    this.visualSearchError = null;
    this.visualCameraError = null;
    this.stopVisualCamera();
    try {
      const prepared = await prepareDesignFileForVisualSearch(file);
      this.visualSearchDraft = {
        dataUrl: prepared.dataUrl,
        originalPreviewUrl: prepared.originalDataUrl,
      };
      await this.runVisualDesignSearch();
    } catch (err) {
      this.visualSearchError =
        err instanceof Error ? err.message : 'تعذر تجهيز الصورة للبحث البصري.';
      this.render();
    }
  }

  private async captureFromVisualCamera() {
    const video = document.getElementById('oyo-visual-cam-video') as HTMLVideoElement | null;
    if (!video) return;
    try {
      const captured = captureVideoFrameForVisualSearch(video);
      this.stopVisualCamera();
      this.visualSearchDraft = {
        dataUrl: captured.dataUrl,
        originalPreviewUrl: captured.dataUrl,
      };
      await this.runVisualDesignSearch();
    } catch (err) {
      this.visualCameraError =
        err instanceof Error ? err.message : 'تعذر التقاط الصورة من الكاميرا.';
      this.render();
    }
  }

  private async runVisualDesignSearch() {
    if (!this.visualSearchDraft || this.visualSearchBusy) return;
    this.visualSearchBusy = true;
    this.visualSearchError = null;
    this.render();
    try {
      const result = await searchCatalogByDesignImage({
        imageDataUrl: this.visualSearchDraft.dataUrl,
        originalPreviewUrl: this.visualSearchDraft.originalPreviewUrl,
        userHint: this.visualSearchHint,
      });
      this.visualSearchResult = result;
      this.visualSearchShowFullCategory = false;
      this.activeCategoryId = result.categoryId;
      this.activeFilter = 'for-you';
      this.activeTab = 'store';
      this.visualSearchModalOpen = false;
      this.stopVisualCamera();
      oyoStore.showToast(
        `✨ تم تحديد القسم: ${result.categoryLabelAr} واقتراح ${result.matchedProductIds.length} منتجات مطابقة`
      );
      this.render(true);
      setTimeout(() => {
        document.getElementById('oyo-visual-result-banner')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } catch (err) {
      this.visualSearchError =
        err instanceof Error ? err.message : 'تعذر تحليل التصميم بالذكاء الاصطناعي.';
      this.render();
    } finally {
      this.visualSearchBusy = false;
      this.render();
    }
  }

  private clearVisualSearch() {
    this.visualSearchResult = null;
    this.visualSearchShowFullCategory = false;
    this.activeCategoryId = 'all';
    this.render();
  }

  private async applyVisualDesignToProduct(productId: ProductId) {
    const res = this.visualSearchResult;
    this.openProductDetail(productId);
    if (!res) return;
    if (res.suggestedHeadlineAr && !oyoStore.customization.storeName) {
      oyoStore.updateCustomization({
        storeName: res.suggestedHeadlineAr,
        headline: res.suggestedHeadlineAr,
      });
    }
    await this.applyImportedLogoDataUrl(res.queryImageDataUrl, 'visual-search-design.jpg');
  }

  private createGoogleSignInButton(onClick: () => void, disabled = false): HTMLButtonElement {
    const btn = el('button', 'gsi-material-button') as HTMLButtonElement;
    btn.type = 'button';
    btn.disabled = disabled;
    btn.innerHTML = `
      <div class="gsi-material-button-state"></div>
      <div class="gsi-material-button-content-wrapper">
        <div class="gsi-material-button-icon">
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style="display: block;">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
            <path fill="none" d="M0 0h48v48H0z"></path>
          </svg>
        </div>
        <span class="gsi-material-button-contents">Sign in with Google</span>
      </div>
    `;
    btn.onclick = onClick;
    return btn;
  }

  private async handleDriveSignIn(openModalAfter = false) {
    if (this.driveAuthBusy) return;
    this.driveAuthBusy = true;
    this.driveError = null;
    this.render();
    try {
      const res = await googleDriveSignIn();
      this.driveUser = res.user;
      this.driveNeedsAuth = false;
      oyoStore.showToast(`✅ تم ربط Google Drive (${res.user.email || res.user.displayName || 'متصل'})`);
      if (openModalAfter || this.driveModalOpen) {
        this.driveModalOpen = true;
        await this.refreshDriveFiles();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.';
      this.driveError = msg;
      oyoStore.showToast(`⚠️ ${msg}`);
    } finally {
      this.driveAuthBusy = false;
      this.render();
    }
  }

  private async handleDriveLogout() {
    await logoutDriveAuth();
    this.driveUser = null;
    this.driveNeedsAuth = true;
    this.driveFiles = [];
    this.driveModalOpen = false;
    this.driveConfirmAction = null;
    oyoStore.showToast('تم فصل جلسة Google Drive بنجاح.');
    this.render();
  }

  private async openDriveModal(imagesOnly = true) {
    this.driveImagesOnly = imagesOnly;
    this.driveModalOpen = true;
    this.driveError = null;
    this.render();
    if (!this.driveNeedsAuth) {
      await this.refreshDriveFiles();
    }
  }

  private async refreshDriveFiles() {
    if (this.driveLoading) return;
    this.driveLoading = true;
    this.driveError = null;
    this.render();
    try {
      this.driveFiles = await listDriveFiles({
        query: this.driveSearchQuery,
        imagesOnly: this.driveImagesOnly,
        pageSize: 24,
      });
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        this.driveNeedsAuth = true;
      }
      this.driveError = err instanceof Error ? err.message : 'تعذر جلب ملفات Google Drive.';
    } finally {
      this.driveLoading = false;
      this.render();
    }
  }

  private async importLogoFromDriveFile(file: DriveFileItem) {
    if (this.driveBusy) return;
    this.driveBusy = true;
    this.driveError = null;
    this.render();
    try {
      const { dataUrl } = await downloadDriveFileAsDataUrl(file.id, file.mimeType);
      this.driveModalOpen = false;
      await this.applyImportedLogoDataUrl(dataUrl, file.name);
      oyoStore.showToast(`📥 تم استيراد الشعار "${file.name}" من Google Drive وتركيبه على المنتج!`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        this.driveNeedsAuth = true;
      }
      this.driveError = err instanceof Error ? err.message : 'تعذر استيراد الملف من Google Drive.';
    } finally {
      this.driveBusy = false;
      this.render();
    }
  }

  private async buildCurrentDesignPayload(kind: 'svg' | 'preview'): Promise<{
    fileName: string;
    mimeType: string;
    content: string;
  }> {
    const prod = oyoStore.getActiveProduct();
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'svg') {
      return {
        fileName: `OYO-AI-${prod.id}-${stamp}.svg`,
        mimeType: 'image/svg+xml',
        content: oyoStore.exportActiveFlatSvg(true),
      };
    }
    if (!oyoStore.customization.aiStudioPreviewUrl) {
      await oyoStore.generateInstantQuickPreview();
    }
    const url = oyoStore.customization.aiStudioPreviewUrl;
    if (!url) {
      throw new Error('تعذر تجهيز صورة المعاينة قبل الحفظ.');
    }
    const isSvg = url.startsWith('data:image/svg+xml');
    return {
      fileName: `OYO-AI-Preview-${prod.id}-${stamp}.${isSvg ? 'svg' : 'png'}`,
      mimeType: isSvg ? 'image/svg+xml' : 'image/png',
      content: url,
    };
  }

  private async saveNewDesignToDrive(kind: 'svg' | 'preview') {
    if (this.driveBusy) return;
    this.driveBusy = true;
    this.driveError = null;
    this.render();
    try {
      const payload = await this.buildCurrentDesignPayload(kind);
      const uploaded = await uploadFileToDrive(payload);
      oyoStore.showToast(`☁️ تم حفظ "${uploaded.name}" في Google Drive بنجاح!`);
      await this.refreshDriveFiles();
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        this.driveNeedsAuth = true;
      }
      this.driveError = err instanceof Error ? err.message : 'تعذر حفظ التصميم في Google Drive.';
    } finally {
      this.driveBusy = false;
      this.render();
    }
  }

  private async executeConfirmedDriveAction() {
    const action = this.driveConfirmAction;
    if (!action || this.driveBusy) return;
    this.driveBusy = true;
    this.driveError = null;
    this.render();
    try {
      if (action.type === 'delete') {
        await deleteDriveFile(action.file.id);
        this.driveFiles = this.driveFiles.filter((f) => f.id !== action.file.id);
        oyoStore.showToast(`🗑️ تم حذف "${action.file.name}" من Google Drive.`);
      } else if (action.type === 'overwrite') {
        const kind = action.saveKind ?? 'svg';
        const payload = await this.buildCurrentDesignPayload(kind);
        const updated = await updateDriveFile({
          fileId: action.file.id,
          fileName: action.file.name,
          mimeType: payload.mimeType,
          content: payload.content,
        });
        oyoStore.showToast(`✅ تم تحديث "${updated.name}" في Google Drive.`);
        await this.refreshDriveFiles();
      }
      this.driveConfirmAction = null;
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        this.driveNeedsAuth = true;
      }
      this.driveError = err instanceof Error ? err.message : 'تعذر تنفيذ العملية على Google Drive.';
    } finally {
      this.driveBusy = false;
      this.render();
    }
  }

  private async handleRemoveLogoBackground() {
    const cust = oyoStore.customization;
    const sourceUrl = cust.originalLogoDataUrl || cust.logoDataUrl;
    if (!sourceUrl || this.logoUploadBusy) return;
    this.logoUploadBusy = true;
    this.render();
    try {
      const { cleanedDataUrl } = await removeSolidBackgroundFromLogo(sourceUrl, 44);
      const tpl = oyoStore.getActivePrintTemplate();
      const activeSide =
        tpl.sides.find((s) => s.id === (cust.activeSide ?? tpl.sides[0].id)) ?? tpl.sides[0];
      const cleanedName = (cust.logoName || 'logo').replace(/\.[^.]+$/, '') + '-transparent.png';
      const analysis = await analyzeLogoFileInBrowser(
        cleanedDataUrl,
        cleanedName,
        activeSide,
        tpl.printZones.logo_zone.widthRatio
      );
      oyoStore.updateCustomization({
        logoDataUrl: cleanedDataUrl,
        logoName: cleanedName,
        logoNaturalWidth: analysis.naturalWidth || cust.logoNaturalWidth,
        logoNaturalHeight: analysis.naturalHeight || cust.logoNaturalHeight,
        logoAnalysis: {
          ...analysis,
          hasTransparency: true,
          hasOpaqueBackground: false,
        },
        approveOpaqueLogoBg: false,
      });
      oyoStore.showToast('✨ تمت إزالة الخلفية المربعة ودمج الشعار بشفافية مباشرة على المنتج!');
    } catch {
      oyoStore.showToast('⚠️ تعذر عزل الخلفية تلقائياً لهذه الصورة.');
    } finally {
      this.logoUploadBusy = false;
      this.render();
    }
  }

  private downloadSvgFile(svgMarkup: string, filename: string) {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    oyoStore.showToast(`تم تنزيل ملف الإنتاج المسطح (${filename})`);
  }

  private async sendAiMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || this.aiBusy) return;
    this.aiBusy = true;
    this.aiError = null;
    this.chatDraft = '';
    oyoStore.addChatMessage({
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('ar-YE'),
    });
    this.render();

    try {
      const res = await queryHiddenSalesAgent({
        message: trimmed,
        customerProfile: oyoStore.profile,
        currentProduct: oyoStore.getActiveProduct(),
        cartSummary: {
          count: oyoStore.cart.length,
          totalYer: oyoStore.getCartSubtotalYer(),
          items: oyoStore.cart,
        },
        recentEvents: oyoStore.profile.events,
      });

      const matchedCity = res.crmUpdate?.city
        ? CITIES.find((c) => c.nameAr.includes(res.crmUpdate!.city!))
        : undefined;

      const validRecs = (res.recommendedProductIds ?? []).filter((id): id is ProductId =>
        Object.values(ProductId).includes(id as ProductId)
      );

      oyoStore.updateProfile({
        name: res.crmUpdate?.name || oyoStore.profile.name,
        businessType: res.crmUpdate?.businessType || oyoStore.profile.businessType,
        cityId: matchedCity?.id || oyoStore.profile.cityId,
        dialect: res.detectedDialect || oyoStore.profile.dialect,
        segment: res.crmUpdate?.segment || oyoStore.profile.segment,
        intentSummary: res.crmUpdate?.intentSummary || oyoStore.profile.intentSummary,
        recommendedProductIds:
          validRecs.length > 0 ? validRecs : oyoStore.profile.recommendedProductIds,
      });

      if (res.designSuggestion?.headline || res.designSuggestion?.colorHex) {
        oyoStore.updateCustomization({
          headline: res.designSuggestion.headline || oyoStore.customization.headline,
          subtitle: res.designSuggestion.subtitle || oyoStore.customization.subtitle,
          colorHex: /^#[0-9A-Fa-f]{6}$/.test(res.designSuggestion.colorHex || '')
            ? res.designSuggestion.colorHex!
            : oyoStore.customization.colorHex,
          aiGeneratedNote: res.designSuggestion.reason,
        });
      }

      oyoStore.addChatMessage({
        role: 'assistant',
        dialectTag: res.detectedDialect,
        demoMode: Boolean(res.demoMode),
        text: res.reply,
        timestamp: new Date().toLocaleTimeString('ar-YE'),
      });
    } catch (err) {
      this.aiError = err instanceof Error ? err.message : 'تعذر الاتصال بوكيل OYO AI';
    } finally {
      this.aiBusy = false;
      this.render();
    }
  }

  private async requestAiDesignIdeas() {
    if (this.aiBusy) return;
    this.aiBusy = true;
    this.aiError = null;
    this.render();
    try {
      const prod = oyoStore.getActiveProduct();
      const city = CITIES.find((c) => c.id === oyoStore.profile.cityId)?.nameAr ?? 'صنعاء';
      const result = await generateDesignIdeas({
        productName: prod.nameAr,
        businessType: oyoStore.profile.businessType,
        customerName: oyoStore.profile.name,
        city,
        dialect: oyoStore.profile.dialect,
      });
      this.aiIdeas = result.ideas;
      this.aiIdeasDemoMode = result.demoMode;
    } catch (err) {
      this.aiError = err instanceof Error ? err.message : 'تعذر توليد أفكار التصميم';
    } finally {
      this.aiBusy = false;
      this.render();
    }
  }

  private render(resetScroll = false) {
    const activeEl = document.activeElement as HTMLElement | null;
    const activeFocusedId = activeEl?.id || '';
    const selectionStart =
      activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement
        ? activeEl.selectionStart
        : null;

    const existingScroller = this.root.querySelector('.oyo-page-scroll');
    const prevScrollTop = resetScroll ? 0 : existingScroller?.scrollTop ?? 0;

    if (this.previewHost.parentElement) {
      this.previewHost.remove();
    }

    this.root.innerHTML = '';

    if (this.xrActive) {
      this.root.classList.add('is-xr-mode');
      const backPill = el('button', 'oyo-xr-return-pill', '← العودة لمتجر OYO AI');
      backPill.onclick = () => this.exitXrExperience();
      this.root.appendChild(backPill);
      return;
    }

    this.root.classList.remove('is-xr-mode');

    // Main Storefront Shell
    const frame = el('div', 'oyo-mobile-desktop-frame');

    frame.appendChild(this.buildTopHeader());

    if (this.activeTab === 'store' || this.activeTab === 'categories') {
      frame.appendChild(this.buildCategoryStrip());
    }

    if (oyoStore.isDemoMode) {
      frame.appendChild(this.buildDemoBanner());
    }

    if (oyoStore.lastToastMessage) {
      const toast = el('div', 'oyo-toast-light');
      toast.append(el('span', '', oyoStore.lastToastMessage));
      const closeBtn = el('button', 'oyo-toast-x', '✕');
      closeBtn.onclick = () => oyoStore.clearToast();
      toast.appendChild(closeBtn);
      frame.appendChild(toast);
    }

    const scroller = el('main', 'oyo-page-scroll');
    switch (this.activeTab) {
      case 'store':
        scroller.appendChild(this.buildStoreHomeView());
        break;
      case 'categories':
        scroller.appendChild(this.buildCategoriesSplitView());
        break;
      case 'print':
        scroller.appendChild(this.buildPrintHubView());
        break;
      case 'customize':
        scroller.appendChild(this.buildProductDetail3DView());
        break;
      case 'cart':
        scroller.appendChild(this.buildCartAndCheckoutView());
        break;
      case 'account':
        scroller.appendChild(this.buildAccountView());
        break;
      case 'admin':
        scroller.appendChild(this.buildAdminView());
        break;
    }

    frame.appendChild(scroller);
    frame.appendChild(this.buildBottomTabBar());

    if (this.showDrawerMenu) {
      frame.appendChild(this.buildNavigationDrawer());
    }
    if (this.showAiDrawer) {
      frame.appendChild(this.buildAiAgentDrawer());
    }
    if (this.showSupportModal) {
      frame.appendChild(this.buildWhatsAppSupportModal());
    }
    if (this.driveModalOpen) {
      frame.appendChild(this.buildGoogleDriveModal());
    }
    if (this.driveConfirmAction) {
      frame.appendChild(this.buildDriveConfirmModal());
    }
    if (this.visualSearchModalOpen) {
      frame.appendChild(this.buildVisualSearchModal());
    }

    this.root.appendChild(frame);

    if (this.visualSearchModalOpen && this.visualCameraActive && this.visualCameraStream) {
      const video = document.getElementById('oyo-visual-cam-video') as HTMLVideoElement | null;
      if (video && video.srcObject !== this.visualCameraStream) {
        video.srcObject = this.visualCameraStream;
        void video.play().catch(() => {
          // ignore autoplay promise rejection
        });
      }
    }

    scroller.scrollTop = prevScrollTop;

    if (activeFocusedId) {
      const restored = document.getElementById(activeFocusedId);
      if (restored instanceof HTMLInputElement || restored instanceof HTMLTextAreaElement) {
        restored.focus();
        if (selectionStart !== null) {
          try {
            restored.setSelectionRange(selectionStart, selectionStart);
          } catch {
            // ignore non-selectable inputs
          }
        }
      }
    }
  }

  private buildDemoBanner(): HTMLElement {
    const demoBar = el('div', 'oyo-demo-banner');
    demoBar.append(
      el(
        'span',
        'oyo-demo-banner-text',
        '🧪 وضع العرض التجريبي العام (Demo Mode) — تصفح وصمّم واطلب بدون تسجيل دخول أو خصم مالي'
      )
    );
    const resetDemoBtn = el('button', 'oyo-demo-reset-pill', 'إعادة ضبط ↺');
    resetDemoBtn.onclick = () => {
      oyoStore.resetDemoData();
      this.render(true);
    };
    demoBar.appendChild(resetDemoBtn);
    return demoBar;
  }

  private buildTopHeader(): HTMLElement {
    const header = el('header', 'oyo-header');

    const row = el('div', 'oyo-header-row');

    const menuBtn = el('button', 'oyo-icon-circle', '☰');
    menuBtn.ariaLabel = 'القائمة';
    menuBtn.onclick = () => {
      this.showDrawerMenu = !this.showDrawerMenu;
      this.render();
    };

    const logoBtn = el('button', 'oyo-brand-pill');
    logoBtn.onclick = () => this.navigateTo('store');
    logoBtn.append(el('span', 'oyo-brand-oyo', 'OYO'), el('small', '', 'AI'));

    const searchWrap = el('div', 'oyo-search-bar');
    const searchInput = el('input', 'oyo-search-input') as HTMLInputElement;
    searchInput.id = 'oyo-main-search';
    searchInput.placeholder = 'ابحث أو صوّر تصميماً بالكاميرا...';
    searchInput.value = this.searchQuery;
    searchInput.oninput = () => {
      this.searchQuery = searchInput.value;
      if (this.activeTab !== 'store') this.activeTab = 'store';
      this.render();
    };

    const camSearchBtn = el(
      'button',
      `oyo-search-visual-cam ${this.visualSearchResult ? 'is-active' : ''}`,
      '📷'
    ) as HTMLButtonElement;
    camSearchBtn.type = 'button';
    camSearchBtn.title = 'بحث بالكاميرا: صوّر سكتشاً أو تصميماً لاقتراح المنتجات المطابقة';
    camSearchBtn.ariaLabel = 'رفع أو تصوير تصميم من الكاميرا للبحث';
    camSearchBtn.onclick = () => this.openVisualSearchModal();

    const aiBtn = el('button', 'oyo-search-cam', '✨') as HTMLButtonElement;
    aiBtn.type = 'button';
    aiBtn.title = 'مساعد OYO AI الذكي';
    aiBtn.ariaLabel = 'مساعد OYO AI الذكي';
    aiBtn.onclick = () => {
      this.showAiDrawer = true;
      this.render();
    };

    const searchGoBtn = el('button', 'oyo-search-submit', '🔍') as HTMLButtonElement;
    searchGoBtn.type = 'button';
    searchGoBtn.ariaLabel = 'بحث';
    searchGoBtn.onclick = () => {
      this.activeTab = 'store';
      this.render();
    };
    searchWrap.append(searchInput, camSearchBtn, aiBtn, searchGoBtn);

    const currCfg = CURRENCIES[oyoStore.currency];
    const currencyWrap = el('div', 'oyo-currency-wrap');
    const currencyBtn = el('button', 'oyo-currency-pill', `${currCfg.symbol} ⇄`);
    currencyBtn.onclick = () => {
      this.showCurrencyMenu = !this.showCurrencyMenu;
      this.render();
    };
    currencyWrap.appendChild(currencyBtn);

    if (this.showCurrencyMenu) {
      const menu = el('div', 'oyo-currency-dropdown');
      Object.values(CURRENCIES).forEach((c) => {
        const opt = el(
          'button',
          `oyo-curr-opt ${oyoStore.currency === c.code ? 'is-active' : ''}`,
          `${c.symbol} — ${c.labelAr}`
        );
        opt.onclick = () => {
          oyoStore.setCurrency(c.code);
          this.showCurrencyMenu = false;
        };
        menu.appendChild(opt);
      });
      currencyWrap.appendChild(menu);
    }

    const bellBtn = el('button', 'oyo-header-action');
    bellBtn.title = 'معاينات AI المضافة والسلة';
    bellBtn.ariaLabel = 'السلة والإشعارات';
    bellBtn.append(el('span', '', '🔔'));
    if (oyoStore.profile.previewsUnsettledCount > 0) {
      bellBtn.append(el('span', 'oyo-badge-count', `${oyoStore.profile.previewsUnsettledCount}`));
    }
    bellBtn.onclick = () => this.navigateTo('cart');

    row.append(menuBtn, logoBtn, searchWrap, currencyWrap, bellBtn);
    header.appendChild(row);
    return header;
  }

  private buildCategoryStrip(): HTMLElement {
    const strip = el('nav', 'oyo-cat-strip');
    STORE_CATEGORIES.forEach((cat) => {
      const btn = el(
        'button',
        `oyo-cat-tab ${this.activeCategoryId === cat.id ? 'is-active' : ''}`,
        `${cat.icon} ${cat.labelAr}`
      );
      btn.onclick = () => {
        this.activeCategoryId = cat.id;
        this.render();
      };
      strip.appendChild(btn);
    });
    return strip;
  }

  private buildStoreHomeView(): HTMLElement {
    const wrap = el('div', 'oyo-store-home');

    // 1. OYO AI Hero Banner Carousel
    const slides = [
      {
        tag: 'OYO AI — التغليف والطباعة المخصصة',
        title: 'تغليف وطباعة ثلاثية الأبعاد بهويتك الخاصة',
        subtitle:
          'بوكسات عبايات، كراتين شحن، أكياس ورقية وقماشية، علب عود وسبح، لوقوهات، وشرائط 3D',
        cta: 'تصفح المنتجات ←',
        bgClass: 'slide-cyan',
        action: () => {
          this.activeCategoryId = 'all';
          this.activeFilter = 'bestseller';
          this.render();
          document.getElementById('oyo-home-catalog-grid')?.scrollIntoView({ behavior: 'smooth' });
        },
      },
      {
        tag: 'OYO AI — متجرك الرقمي للتخصيص الذكي',
        title: 'ارفع شعارك وشاهده فورياً بتقنية 3D و AI',
        subtitle: 'تصميم مخصص • معاينة استوديو بـ 100 ر.ي • توصيل سريع في اليمن والخليج',
        cta: 'ابدأ التخصيص 3D ←',
        bgClass: 'slide-blue',
        action: () => this.openProductDetail(ProductId.RwnaqAbayaBox400),
      },
      {
        tag: 'باقة الأعراس والمناسبات 2026',
        title: 'خصم يصل إلى 25% على الدعوات والأكياس',
        subtitle: 'اكتب اسم العروسين وارفع الشعار وشاهده مباشرة قبل الطباعة',
        cta: 'تصفح دعوات الأعراس ←',
        bgClass: 'slide-gold',
        action: () => this.openProductDetail(ProductId.WeddingCard),
      },
    ];
    const activeSlide = slides[this.heroSlideIndex % slides.length];

    const hero = el('section', `oyo-hero-banner ${activeSlide.bgClass}`);
    const heroContent = el('div', 'oyo-hero-content');
    heroContent.append(
      el('span', 'oyo-hero-tag', activeSlide.tag),
      el('h2', 'oyo-hero-title', activeSlide.title),
      el('p', 'oyo-hero-sub', activeSlide.subtitle)
    );
    const heroBtnRow = el('div', 'oyo-hero-actions');
    const heroCta = el('button', 'oyo-hero-cta', activeSlide.cta);
    heroCta.onclick = activeSlide.action;
    const xrHeroBtn = el('button', 'oyo-hero-xr-btn', 'معاينة في الواقع المختلط XR');
    xrHeroBtn.onclick = () => this.launchXrExperience();
    heroBtnRow.append(heroCta, xrHeroBtn);
    heroContent.appendChild(heroBtnRow);

    const dotsRow = el('div', 'oyo-hero-dots');
    slides.forEach((_, idx) => {
      const dot = el(
        'button',
        `oyo-hero-dot ${idx === this.heroSlideIndex ? 'is-active' : ''}`
      );
      dot.ariaLabel = `الشريحة ${idx + 1}`;
      dot.onclick = () => {
        this.heroSlideIndex = idx;
        this.render();
      };
      dotsRow.appendChild(dot);
    });

    hero.append(heroContent, dotsRow);
    wrap.appendChild(hero);

    // 2. Honest Production & Routing Info Strip (Replaces fake flash countdown per Rule 10)
    const splitBar = el('div', 'oyo-split-promo');

    const flashSide = el('div', 'oyo-promo-half');
    const flashIcon = el('span', 'oyo-promo-circle is-yellow', '📐');
    const flashTextWrap = el('div', 'oyo-promo-text');
    flashTextWrap.append(
      el('strong', '', 'ملفات إنتاج هندسية'),
      el('small', '', 'Bleed + Safe Area + SVG مسطح')
    );
    flashSide.append(flashTextWrap, flashIcon);

    const shipSide = el('div', 'oyo-promo-half');
    const shipIcon = el('span', 'oyo-promo-circle is-green', '🚚');
    const shipTextWrap = el('div', 'oyo-promo-text');
    const cityLabel = CITIES.find((c) => c.id === oyoStore.profile.cityId)?.nameAr.split(' - ')[0] ?? 'صنعاء';
    shipTextWrap.append(
      el('strong', '', 'تجهيز وتوصيل OYO AI'),
      el('small', '', `شحن وتتبع مباشر إلى ${cityLabel}`)
    );
    shipSide.append(shipTextWrap, shipIcon);

    splitBar.append(flashSide, shipSide);
    wrap.appendChild(splitBar);

    const q = this.searchQuery.trim().toLowerCase();

    // 4. Quick Category Icon Tiles Grid (12 storefront departments)
    const quickStrip = el('section', 'oyo-quick-tiles-section');
    const quickGrid = el('div', 'oyo-quick-tiles-grid');
    STORE_CATEGORIES.filter((c) => c.id !== 'all').forEach((cat) => {
      const sampleProd = PRODUCTS.find((p) => p.categoryId === cat.id) ?? PRODUCTS[0];
      const tile = el(
        'button',
        `oyo-quick-tile ${this.activeCategoryId === cat.id ? 'is-active' : ''}`
      );
      const imgWrap = el('div', 'oyo-quick-tile-img');
      imgWrap.appendChild(this.createProductImageEl(sampleProd, cat.labelAr));
      tile.append(imgWrap, el('span', '', cat.labelAr));
      tile.onclick = () => {
        this.activeCategoryId = this.activeCategoryId === cat.id ? 'all' : cat.id;
        this.render();
        document.getElementById('oyo-home-catalog-grid')?.scrollIntoView({ behavior: 'smooth' });
      };
      quickGrid.appendChild(tile);
    });
    quickStrip.appendChild(quickGrid);
    wrap.appendChild(quickStrip);

    // 4b. Customer-facing New Releases Showcase (clean shopper drops)
    const publishedReleases = oyoStore.getPublishedReleases();
    if (publishedReleases.length > 0 && !q) {
      wrap.appendChild(this.buildNewReleasesShowcase(publishedReleases));
    }

    // 5. Flash Deal Orange Bar
    const dealsHeader = el('div', 'oyo-flash-bar');
    dealsHeader.append(
      el('span', '', '🔥 عروض OYO AI المميزة — معاينة 3D'),
      el('button', 'oyo-flash-all', 'عرض الكل <')
    );
    dealsHeader.querySelector('button')!.addEventListener('click', () => this.navigateTo('categories'));
    wrap.appendChild(dealsHeader);

    // 6. SHEIN Filter Pills
    const filterPills: Array<{ id: StoreFilter; label: string }> = [
      { id: 'for-you', label: '✨ من أجلك (AI)' },
      { id: 'bestseller', label: '🏆 الأكثر مبيعاً' },
      { id: 'discounts', label: '🏷️ خصومات' },
      { id: 'weddings', label: '💍 أعراس' },
      { id: 'business', label: '🏢 للمشاريع والمحلات' },
    ];
    const filterRow = el('div', 'oyo-filter-row');
    filterPills.forEach((fp) => {
      const pill = el(
        'button',
        `oyo-filter-chip ${this.activeFilter === fp.id ? 'is-active' : ''}`,
        fp.label
      );
      pill.onclick = () => {
        this.activeFilter = fp.id;
        this.render();
      };
      filterRow.appendChild(pill);
    });
    wrap.appendChild(filterRow);

    // 7. Visual AI Search Results Banner + Product Cards Grid
    const visualRes = this.visualSearchResult;
    if (visualRes) {
      wrap.appendChild(this.buildVisualSearchResultsBanner(visualRes));
    }

    const matchSearchQuery = (prod: ProductDefinition): boolean => {
      if (!q) return true;
      const hay = [
        prod.nameAr,
        prod.categoryAr,
        prod.descriptionAr,
        prod.dimensionsSpec ?? '',
        prod.brandTagAr ?? '',
        prod.minOrderAr ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    };

    const visualEntries = visualRes
      ? resolveVisualSearchProducts(visualRes, PRODUCTS, this.visualSearchShowFullCategory).filter(
          (entry) => matchSearchQuery(entry.product)
        )
      : null;

    const filteredProducts = visualEntries
      ? visualEntries.map((e) => e.product)
      : PRODUCTS.filter((prod) => {
          if (this.activeCategoryId !== 'all' && prod.categoryId !== this.activeCategoryId) return false;
          if (this.activeFilter === 'weddings' && prod.categoryId !== 'weddings') return false;
          if (
            this.activeFilter === 'business' &&
            ![
              'boxes',
              'bags',
              'oud-boxes',
              'logos',
              'ribbons',
              'apparel',
              'mugs',
              'stickers',
              'cards',
              'invoices',
              'billboards',
            ].includes(prod.categoryId)
          ) {
            return false;
          }
          return matchSearchQuery(prod);
        }).sort((a, b) => {
          if (this.activeFilter === 'discounts') return b.discountPercent - a.discountPercent;
          if (this.activeFilter === 'bestseller') return b.reviewsCount - a.reviewsCount;
          const aRec = oyoStore.profile.recommendedProductIds.includes(a.id) ? 1 : 0;
          const bRec = oyoStore.profile.recommendedProductIds.includes(b.id) ? 1 : 0;
          return bRec - aRec;
        });

    const directVisualIds = new Set(visualRes?.matchedProductIds ?? []);

    const grid = el('div', 'oyo-grid-cards');
    grid.id = 'oyo-home-catalog-grid';
    if (filteredProducts.length === 0) {
      grid.appendChild(
        el(
          'div',
          'oyo-empty-state',
          'لا توجد منتجات مطابقة لبحثك. جرب كلمة أخرى أو ارفع تصميماً بالكاميرا.'
        )
      );
    } else {
      filteredProducts.forEach((prod) =>
        grid.appendChild(
          this.buildProductCard(prod, {
            isVisualMatch: Boolean(visualRes && directVisualIds.has(prod.id)),
          })
        )
      );
    }
    wrap.appendChild(grid);

    return wrap;
  }

  private buildVisualSearchResultsBanner(result: VisualSearchResult): HTMLElement {
    const banner = el('section', 'oyo-visual-result-banner');
    banner.id = 'oyo-visual-result-banner';

    const topRow = el('div', 'oyo-visual-result-top');
    const thumb = el('img', 'oyo-visual-result-thumb') as HTMLImageElement;
    thumb.src = result.queryImageDataUrl;
    thumb.alt = result.detectedTypeAr;

    const info = el('div', 'oyo-visual-result-info');
    const badges = el('div', 'oyo-visual-result-badges');
    badges.append(
      el('span', 'oyo-visual-cat-pill', `📂 القسم المكتشف: ${result.categoryLabelAr}`),
      el('span', 'oyo-visual-conf-pill', `🎯 تطابق ${result.confidencePercent}%`)
    );
    if (result.suggestedColorHex) {
      const colorBadge = el('span', 'oyo-visual-color-pill');
      const dot = el('i', 'oyo-swatch-mini');
      dot.style.backgroundColor = result.suggestedColorHex;
      colorBadge.append(dot, el('span', '', result.suggestedColorHex));
      badges.appendChild(colorBadge);
    }

    info.append(
      badges,
      el('h3', 'oyo-visual-result-title', result.detectedTypeAr),
      el('div', 'oyo-visual-result-style', `✨ ${result.designStyleAr}`),
      el('p', 'oyo-visual-result-reason', result.reasoningAr)
    );

    if (result.suggestedSearchKeywords.length > 0) {
      const kwRow = el('div', 'oyo-visual-keywords');
      result.suggestedSearchKeywords.forEach((kw) => {
        const chip = el('button', 'oyo-visual-kw-chip', `# ${kw}`) as HTMLButtonElement;
        chip.type = 'button';
        chip.onclick = () => {
          this.searchQuery = kw;
          this.visualSearchResult = null;
          this.activeCategoryId = 'all';
          this.render();
        };
        kwRow.appendChild(chip);
      });
      info.appendChild(kwRow);
    }

    topRow.append(thumb, info);

    const actions = el('div', 'oyo-visual-result-actions');
    const toggleAllBtn = el(
      'button',
      'oyo-btn-blue-outline-sm',
      this.visualSearchShowFullCategory
        ? `🎯 إظهار المطابق فقط (${result.matchedProductIds.length})`
        : `📂 عرض كل قسم ${result.categoryLabelAr}`
    ) as HTMLButtonElement;
    toggleAllBtn.type = 'button';
    toggleAllBtn.onclick = () => {
      this.visualSearchShowFullCategory = !this.visualSearchShowFullCategory;
      this.render();
    };

    const rescanBtn = el('button', 'oyo-btn-teal-sm', '📷 صورة / سكتش جديد') as HTMLButtonElement;
    rescanBtn.type = 'button';
    rescanBtn.onclick = () => this.openVisualSearchModal();

    const clearBtn = el('button', 'oyo-btn-dark-sm', '✕ مسح النتائج') as HTMLButtonElement;
    clearBtn.type = 'button';
    clearBtn.onclick = () => this.clearVisualSearch();

    actions.append(toggleAllBtn, rescanBtn, clearBtn);
    banner.append(topRow, actions);
    return banner;
  }

  private buildProductCard(
    prod: ProductDefinition,
    opts: { isVisualMatch?: boolean } = {}
  ): HTMLElement {
    const card = el('article', `oyo-card ${opts.isVisualMatch ? 'is-visual-match' : ''}`);

    const thumbBox = el('div', 'oyo-card-thumb');
    thumbBox.appendChild(this.createProductImageEl(prod, prod.nameAr));

    // Floating Eye Preview button
    const eyeBtn = el('button', 'oyo-card-eye-btn', '👁');
    eyeBtn.title = 'معاينة 3D سريعة';
    eyeBtn.onclick = (e) => {
      e.stopPropagation();
      this.openProductDetail(prod.id);
    };
    thumbBox.appendChild(eyeBtn);

    // Single clean discount or AI recommendation tag
    const badgeStrip = el('div', 'oyo-card-badge-overlay');
    if (opts.isVisualMatch) {
      badgeStrip.append(el('span', 'oyo-ai-rec-badge', '🎯 مطابق لتصميمك'));
    } else if (prod.badgeAr) {
      badgeStrip.append(el('span', 'oyo-red-disc-badge', prod.badgeAr));
    } else if (oyoStore.profile.recommendedProductIds.includes(prod.id)) {
      badgeStrip.append(el('span', 'oyo-ai-rec-badge', '✨ مقترح لك'));
    }
    thumbBox.appendChild(badgeStrip);
    thumbBox.onclick = () => this.openProductDetail(prod.id);

    const body = el('div', 'oyo-card-body');
    const title = el('h3', 'oyo-card-name', prod.nameAr);
    title.onclick = () => this.openProductDetail(prod.id);

    if (prod.dimensionsSpec) {
      body.appendChild(el('div', 'oyo-card-spec-line', prod.dimensionsSpec));
    }

    // Swatch dots
    const swatchDots = el('div', 'oyo-card-dots');
    prod.swatches.slice(0, 5).forEach((sw) => {
      const dot = el('span', 'oyo-swatch-mini');
      dot.style.backgroundColor = sw.hex;
      swatchDots.appendChild(dot);
    });

    // Price row (Red price + Strikethrough + SAR/YER equivalent text)
    const primaryCurr = oyoStore.currency;
    const secondaryCurr =
      primaryCurr === CurrencyCode.SAR ? CurrencyCode.YER : CurrencyCode.SAR;

    const priceBlock = el('div', 'oyo-card-prices');
    priceBlock.append(
      el('strong', 'oyo-price-red', oyoStore.formatPrice(prod.baseUnitPriceYer, primaryCurr)),
      el('s', 'oyo-price-old', oyoStore.formatPrice(prod.originalUnitPriceYer, primaryCurr))
    );

    const equivPill = el(
      'span',
      'oyo-sar-equiv-pill',
      `≈ ${oyoStore.formatPrice(prod.baseUnitPriceYer, secondaryCurr)}${prod.unitLabelAr ? ` / ${prod.unitLabelAr}` : ''}`
    );

    const ratingRow = el('div', 'oyo-card-rating-row');
    ratingRow.append(
      el('span', 'oyo-new-pill', prod.categoryAr),
      el('small', '', prod.executionTimeAr ?? 'تصميم مخصص • OYO AI')
    );

    const shopBtn = el(
      'button',
      'oyo-shop-now-btn',
      opts.isVisualMatch ? '✨ جرّب تصميمك على المنتج' : 'معاينة 3D وتخصيص'
    );
    shopBtn.onclick = () => {
      if (opts.isVisualMatch) {
        void this.applyVisualDesignToProduct(prod.id);
      } else {
        this.openProductDetail(prod.id);
      }
    };

    body.append(title, swatchDots, priceBlock, equivPill, ratingRow, shopBtn);
    card.append(thumbBox, body);
    return card;
  }

  private buildCategoriesSplitView(): HTMLElement {
    const split = el('div', 'oyo-split-categories');

    // Right sidebar (RTL)
    const sidebar = el('aside', 'oyo-cat-sidebar');
    const items = [
      { id: 'all', labelAr: 'لأجلكم فقط', icon: '✨' },
      ...STORE_CATEGORIES.filter((c) => c.id !== 'all'),
    ];
    items.forEach((item) => {
      const btn = el(
        'button',
        `oyo-sidebar-cat-btn ${this.activeCategoryId === item.id ? 'is-active' : ''}`,
        `${item.icon} ${item.labelAr}`
      );
      btn.onclick = () => {
        this.activeCategoryId = item.id;
        this.render();
      };
      sidebar.appendChild(btn);
    });

    // Left main category content
    const main = el('div', 'oyo-cat-main');
    const selectedCat =
      STORE_CATEGORIES.find((c) => c.id === this.activeCategoryId) ?? STORE_CATEGORIES[0];

    main.append(
      el('div', 'oyo-cat-section-head', `مختارات: ${selectedCat.labelAr}`)
    );

    const list = PRODUCTS.filter(
      (p) => this.activeCategoryId === 'all' || p.categoryId === this.activeCategoryId
    );

    const subGrid = el('div', 'oyo-cat-circle-grid');
    list.forEach((prod) => {
      const card = el('button', 'oyo-cat-circle-card');
      const imgWrap = el('div', 'oyo-cat-circle-thumb');
      imgWrap.appendChild(this.createProductImageEl(prod, prod.nameAr));
      card.append(
        imgWrap,
        el('strong', '', prod.nameAr),
        el('span', 'oyo-cat-price', oyoStore.formatPrice(prod.baseUnitPriceYer))
      );
      card.onclick = () => this.openProductDetail(prod.id);
      subGrid.appendChild(card);
    });

    main.appendChild(subGrid);
    split.append(sidebar, main);
    return split;
  }

  private async triggerStudioQuickPreview(switchToStage = true) {
    if (this.studioPreviewBusy) return;
    this.studioPreviewBusy = true;
    this.render();
    try {
      await oyoStore.generateInstantQuickPreview();
      if (switchToStage) this.pdpStageMode = 'ai-preview';
    } finally {
      this.studioPreviewBusy = false;
      this.render();
    }
  }

  private async triggerStudioNanoAiPreview() {
    if (this.studioPreviewBusy) return;
    this.studioPreviewBusy = true;
    this.render();
    try {
      await oyoStore.runAiStudioNanoPreview();
      this.pdpStageMode = 'ai-preview';
    } finally {
      this.studioPreviewBusy = false;
      this.render();
    }
  }

  private buildPrintHubView(): HTMLElement {
    const wrap = el('div', 'oyo-print-hub-wrap');
    const selectedCat: PrintHubCategory | undefined = this.activePrintHubCategoryId
      ? PRINT_HUB_CATEGORIES.find((c) => c.id === this.activePrintHubCategoryId)
      : undefined;

    if (!selectedCat) {
      // LEVEL 1: Print Hub Departments Grid
      const hero = el('section', 'oyo-print-hub-hero');
      const heroBadge = el('span', 'oyo-print-hub-pill', '🖨️ بوابة الطباعة المخصصة والذكاء الاصطناعي');
      const heroTitle = el('h1', '', 'اختر قسم الطباعة لتخصيص منتجك');
      const heroSub = el(
        'p',
        '',
        'اضغط على أي قسم لعرض أنواعه وخاماته المتخصصة، ثم افتح استوديو التصميم والمعاينة الفورية بالذكاء الاصطناعي.'
      );
      hero.append(heroBadge, heroTitle, heroSub);
      wrap.appendChild(hero);

      // Spotlight Banner for الأكياس القماشية
      const fabricCat = PRINT_HUB_CATEGORIES.find((c) => c.id === 'fabric-bags') ?? PRINT_HUB_CATEGORIES[0];
      const spotlight = el('section', 'oyo-print-spotlight');
      const spotText = el('div', 'oyo-print-spotlight-info');
      spotText.append(
        el('span', 'oyo-print-ai-tag', fabricCat.badgeAr),
        el('h2', '', `${fabricCat.icon} قسم ${fabricCat.titleAr} (تخصيص ذكي 100%)`),
        el('p', '', fabricCat.subtitleAr)
      );
      const spotBtn = el('button', 'oyo-print-spotlight-btn', `استعرض أنواع ${fabricCat.titleAr} ←`);
      spotBtn.onclick = () => {
        this.activePrintHubCategoryId = fabricCat.id;
        this.render(true);
      };
      spotlight.append(spotText, spotBtn);
      wrap.appendChild(spotlight);

      const grid = el('div', 'oyo-print-hub-grid');
      PRINT_HUB_CATEGORIES.forEach((cat) => {
        const card = el('article', `oyo-print-cat-card ${cat.featured ? 'is-featured' : ''}`);
        const top = el('div', 'oyo-print-cat-top');
        const iconBox = el('div', 'oyo-print-cat-icon', cat.icon);
        iconBox.style.backgroundColor = `${cat.accentColor}16`;
        iconBox.style.borderColor = `${cat.accentColor}45`;
        top.append(iconBox, el('span', 'oyo-print-cat-badge', cat.badgeAr));

        const title = el('h3', '', cat.titleAr);
        const desc = el('p', '', cat.subtitleAr);
        const foot = el('div', 'oyo-print-cat-foot');
        foot.append(
          el('small', '', `${cat.subTypes.length} أنواع متخصصة`),
          el('span', 'oyo-print-cat-go', 'عرض الأقسام الفرعية ←')
        );
        card.append(top, title, desc, foot);
        card.onclick = () => {
          this.activePrintHubCategoryId = cat.id;
          this.render(true);
        };
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
      return wrap;
    }

    // LEVEL 2: Sub-types inside selected Print Hub Category (e.g. الأكياس القماشية)
    const topBar = el('div', 'oyo-print-sub-header');
    const backBtn = el('button', 'oyo-back-pill', '→ جميع أقسام الطباعة');
    backBtn.onclick = () => {
      this.activePrintHubCategoryId = null;
      this.render(true);
    };
    const headTitle = el('div', 'oyo-print-sub-titlebox');
    headTitle.append(
      el('h2', '', `${selectedCat.icon} ${selectedCat.titleAr}`),
      el('small', '', selectedCat.subtitleAr)
    );
    const aiPill = el('span', 'oyo-print-ai-tag', '✨ معاينة استوديو OYO AI');
    topBar.append(backBtn, headTitle, aiPill);
    wrap.appendChild(topBar);

    // Quick Horizontal Switcher between all 8 Print Categories
    const quickTabs = el('div', 'oyo-print-quick-tabs');
    PRINT_HUB_CATEGORIES.forEach((cat) => {
      const chip = el(
        'button',
        `oyo-filter-chip ${cat.id === selectedCat.id ? 'is-active' : ''}`,
        `${cat.icon} ${cat.titleAr}`
      );
      chip.onclick = () => {
        this.activePrintHubCategoryId = cat.id;
        this.render();
      };
      quickTabs.appendChild(chip);
    });
    wrap.appendChild(quickTabs);

    const subGrid = el('div', 'oyo-print-subtypes-grid');
    selectedCat.subTypes.forEach((sub) => {
      const targetProd = PRODUCTS.find((p) => p.id === sub.targetProductId) ?? PRODUCTS[0];
      const subCard = el('article', 'oyo-print-sub-card');

      const media = el('div', 'oyo-print-sub-media');
      media.appendChild(this.createProductImageEl(targetProd, sub.titleAr));
      const badgesOverlay = el('div', 'oyo-card-badge-overlay');
      badgesOverlay.append(el('span', 'oyo-red-disc-badge', sub.badgeAr));
      if (sub.aiSupported) {
        badgesOverlay.append(el('span', 'oyo-ai-rec-badge', '✨ AI استوديو'));
      }
      media.appendChild(badgesOverlay);

      const body = el('div', 'oyo-print-sub-body');
      body.append(
        el('h3', '', sub.titleAr),
        el('p', '', sub.subtitleAr),
        el('div', 'oyo-print-spec-chip', `📐 ${sub.gsmOrSpecAr}`),
        el('div', 'oyo-print-minqty', `💰 ${sub.minQtyAr}`)
      );

      const actions = el('div', 'oyo-print-sub-actions');
      const customizeBtn = el('button', 'oyo-btn-blue-full', '🎨 افتح صفحة التصميم والطباعة ←');
      customizeBtn.onclick = () => {
        oyoStore.selectPrintHubSubType(sub);
        this.aiIdeas = [];
        this.pdpActivePhotoUrl = null;
        this.pdpStageMode = '3d';
        this.pdp3dViewMode = '360';
        this.logoUploadError = null;
        this.navigateTo('customize');
      };

      const instantAiBtn = el('button', 'oyo-btn-teal-outline', '✨ معاينة AI فورية');
      instantAiBtn.onclick = () => {
        oyoStore.selectPrintHubSubType(sub);
        this.aiIdeas = [];
        this.pdpActivePhotoUrl = null;
        this.logoUploadError = null;
        this.navigateTo('customize');
        void this.triggerStudioQuickPreview(true);
      };

      actions.append(customizeBtn, instantAiBtn);
      body.appendChild(actions);
      subCard.append(media, body);
      subGrid.appendChild(subCard);
    });

    wrap.appendChild(subGrid);
    return wrap;
  }

  private buildProductDetail3DView(): HTMLElement {
    const prod = oyoStore.getActiveProduct();
    const cust = oyoStore.customization;
    const tpl = oyoStore.getActivePrintTemplate();
    const preflight = oyoStore.runActivePreflight();
    const quote = oyoStore.getActivePricingBreakdown(0);
    const activeSideSpec =
      tpl.sides.find((s) => s.id === (cust.activeSide ?? tpl.sides[0].id)) ?? tpl.sides[0];
    const pdpPrimaryCurr = oyoStore.currency;
    const pdpAltCurr = pdpPrimaryCurr === CurrencyCode.SAR ? CurrencyCode.YER : CurrencyCode.SAR;
    const unitPriceYer = oyoStore.getCurrentUnitPriceYer();
    const subtotalYer = oyoStore.getCurrentSubtotalYer();
    const unitLabel = prod.unitLabelAr || 'حبة';

    const container = el('div', 'oyo-pdp-wrap oyo-pdp-desktop-grid');

    // =========================================================================
    // COLUMN 1 (Right in RTL / Sticky on Desktop): Hero Stage + Thumbnails + Info
    // =========================================================================
    const mediaCol = el('div', 'oyo-pdp-media-col');

    const stageCard = el('section', 'oyo-pdp-3d-card oyo-pdp-hero-stage');

    if (this.pdpStageMode === 'ai-preview' && cust.aiStudioPreviewUrl) {
      const aiStage = el('div', 'oyo-pdp-photo-stage is-ai-stage');
      const aiImg = el('img', 'oyo-pdp-photo-zoom') as HTMLImageElement;
      aiImg.src = cust.aiStudioPreviewUrl;
      aiImg.alt = `معاينة AI للمنتج ${prod.nameAr}`;
      aiStage.appendChild(aiImg);
      stageCard.appendChild(aiStage);

      const topStageOverlay = el('div', 'oyo-3d-top-badges');
      const activeAltTitle =
        cust.aiAlternativePreviews?.find((a) => a.id === cust.activeAlternativeId)?.titleAr ?? 'معاينة مخصصة';
      const back3d = el('button', 'oyo-3d-xr-btn', '🧊 عرض 3D');
      back3d.onclick = () => {
        this.pdpStageMode = '3d';
        this.render();
      };
      topStageOverlay.append(
        el('span', 'oyo-3d-hint-badge is-ai', `✨ استوديو AI • ${activeAltTitle}`),
        back3d
      );
      stageCard.appendChild(topStageOverlay);
    } else if (this.pdpStageMode === 'photo' && this.pdpActivePhotoUrl) {
      const photoStage = el('div', 'oyo-pdp-photo-stage');
      const photoImg = this.createProductImageEl(prod, prod.nameAr, this.pdpActivePhotoUrl);
      photoImg.className = 'oyo-pdp-photo-zoom';
      photoStage.appendChild(photoImg);
      stageCard.appendChild(photoStage);

      const topStageOverlay = el('div', 'oyo-3d-top-badges');
      const backTo3dBtn = el('button', 'oyo-3d-xr-btn', '🧊 العودة لـ 3D');
      backTo3dBtn.onclick = () => {
        this.pdpStageMode = '3d';
        this.pdpActivePhotoUrl = null;
        this.render();
      };
      topStageOverlay.append(el('span', 'oyo-3d-hint-badge', '📸 صورة المنتج المرجعية'), backTo3dBtn);
      stageCard.appendChild(topStageOverlay);
    } else if (this.pdpStageMode === 'flat-svg') {
      const flatSvg = oyoStore.exportActiveFlatSvg(true);
      const svgStage = el('div', 'oyo-pdp-svg-stage');
      const svgImg = el('img', 'oyo-pdp-svg-img') as HTMLImageElement;
      svgImg.alt = `ملف الطباعة المسطح ${prod.nameAr}`;
      svgImg.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(flatSvg)}`;
      svgStage.appendChild(svgImg);
      stageCard.appendChild(svgStage);

      const topStageOverlay = el('div', 'oyo-3d-top-badges');
      const dlBtn = el('button', 'oyo-3d-xr-btn', '⬇ تحميل SVG');
      dlBtn.onclick = () =>
        this.downloadSvgFile(oyoStore.exportActiveFlatSvg(true), `${prod.id}-${activeSideSpec.id}.svg`);
      topStageOverlay.append(
        el(
          'span',
          'oyo-3d-hint-badge',
          `📐 ${activeSideSpec.widthMm}×${activeSideSpec.heightMm} مم (+${activeSideSpec.bleedMm} مم Bleed)`
        ),
        dlBtn
      );
      stageCard.appendChild(topStageOverlay);
    } else {
      if (!this.inlinePreview) {
        this.previewHost.innerHTML = '';
        this.inlinePreview = new InlineProductPreview(this.previewHost, cust);
      } else {
        this.inlinePreview.update(cust);
      }
      stageCard.appendChild(this.previewHost);

      const topStageOverlay = el('div', 'oyo-3d-top-badges');
      const viewModeBar = el('div', 'oyo-3d-view-pills');
      ([
        ['front', 'أمام'],
        ['back', 'خلف'],
        ['360', '360°'],
      ] as const).forEach(([mode, label]) => {
        const vBtn = el(
          'button',
          `oyo-3d-view-pill ${this.pdp3dViewMode === mode ? 'is-active' : ''}`,
          label
        );
        vBtn.onclick = () => {
          this.pdp3dViewMode = mode;
          this.inlinePreview?.setViewMode(mode);
          if (mode === 'front' && tpl.sides.some((s) => s.id === 'front')) {
            oyoStore.updateCustomization({ activeSide: 'front' });
          } else if (mode === 'back' && tpl.sides.some((s) => s.id === 'back')) {
            oyoStore.updateCustomization({ activeSide: 'back' });
          }
          this.render();
        };
        viewModeBar.appendChild(vBtn);
      });
      const xrFullBtn = el('button', 'oyo-3d-xr-btn', 'الواقع المختلط XR 🥽');
      xrFullBtn.onclick = () => this.launchXrExperience();
      topStageOverlay.append(viewModeBar, xrFullBtn);
      stageCard.appendChild(topStageOverlay);
    }

    // Floating Favorite & Share circles matching screenshot #3
    const stageSideActions = el('div', 'oyo-stage-side-actions');
    const favBtn = el(
      'button',
      `oyo-stage-circle-btn ${this.isFavoriteProd ? 'is-liked' : ''}`,
      this.isFavoriteProd ? '♥' : '♡'
    );
    favBtn.title = 'إضافة للمفضلة';
    favBtn.onclick = () => {
      this.isFavoriteProd = !this.isFavoriteProd;
      oyoStore.showToast(this.isFavoriteProd ? '❤️ تم حفظ المنتج في المفضلة' : 'تمت إزالة المنتج من المفضلة');
      this.render();
    };
    const shareBtn = el('button', 'oyo-stage-circle-btn', '↗');
    shareBtn.title = 'مشاركة رابط المنتج';
    shareBtn.onclick = () => void this.shareMobileLink();
    stageSideActions.append(favBtn, shareBtn);
    stageCard.appendChild(stageSideActions);

    const aiStageBtn = el(
      'button',
      'oyo-3d-ai-fab-pill',
      this.studioPreviewBusy || oyoStore.isAiPlacementBusy
        ? '⏳ جاري تجهيز المعاينة...'
        : '✨ توزيع ومعاينة فورية AI'
    );
    aiStageBtn.disabled = this.studioPreviewBusy || oyoStore.isAiPlacementBusy;
    aiStageBtn.onclick = () => void this.triggerStudioQuickPreview(true);
    stageCard.appendChild(aiStageBtn);

    mediaCol.appendChild(stageCard);

    // Stage Thumbnails Strip (المنتج 3D | معاينة AI | SVG | صور المنتج)
    const galleryStrip = el('div', 'oyo-pdp-gallery-strip');
    const mode3dBtn = el(
      'button',
      `oyo-pdp-gallery-item is-3d-btn ${this.pdpStageMode === '3d' ? 'is-active' : ''}`,
      '🧊 المنتج (3D)'
    );
    mode3dBtn.onclick = () => {
      this.pdpStageMode = '3d';
      this.pdpActivePhotoUrl = null;
      this.render();
    };
    const modeAiBtn = el(
      'button',
      `oyo-pdp-gallery-item is-3d-btn is-ai-thumb ${this.pdpStageMode === 'ai-preview' ? 'is-active' : ''}`,
      cust.aiStudioPreviewUrl ? '✨ معاينة AI' : '✨ توليد AI'
    );
    modeAiBtn.onclick = () => {
      if (cust.aiStudioPreviewUrl) {
        this.pdpStageMode = 'ai-preview';
        this.render();
      } else {
        void this.triggerStudioQuickPreview(true);
      }
    };
    const modeSvgBtn = el(
      'button',
      `oyo-pdp-gallery-item is-3d-btn ${this.pdpStageMode === 'flat-svg' ? 'is-active' : ''}`,
      '📐 المسطح SVG'
    );
    modeSvgBtn.onclick = () => {
      this.pdpStageMode = 'flat-svg';
      this.pdpActivePhotoUrl = null;
      this.render();
    };
    galleryStrip.append(mode3dBtn, modeAiBtn, modeSvgBtn);

    if (prod.galleryUrls && prod.galleryUrls.length > 0) {
      prod.galleryUrls.forEach((url, idx) => {
        const thumbBtn = el(
          'button',
          `oyo-pdp-gallery-item ${this.pdpStageMode === 'photo' && this.pdpActivePhotoUrl === url ? 'is-active' : ''}`
        );
        thumbBtn.title = `صورة ${idx + 1}`;
        thumbBtn.appendChild(this.createProductImageEl(prod, `${prod.nameAr} ${idx + 1}`, url));
        thumbBtn.onclick = () => {
          this.pdpStageMode = 'photo';
          this.pdpActivePhotoUrl = url;
          this.render();
        };
        galleryStrip.appendChild(thumbBtn);
      });
    }
    mediaCol.appendChild(galleryStrip);

    // Price, Rating & Title Card matching screenshot #2 & #3
    const infoCard = el('section', 'oyo-section-card oyo-pdp-title-card');
    const priceHeader = el('div', 'oyo-pdp-price-row');
    priceHeader.append(
      el('strong', 'oyo-pdp-price-big', oyoStore.formatPrice(unitPriceYer, pdpPrimaryCurr)),
      el('small', 'oyo-pdp-unit-slash', `/ ${unitLabel}`),
      el('span', 'oyo-sar-equiv-pill', `≈ ${oyoStore.formatPrice(unitPriceYer, pdpAltCurr)}`),
      el('span', 'oyo-red-disc-badge', prod.badgeAr)
    );

    const titleEl = el('h1', 'oyo-pdp-title', prod.nameAr);
    const metaRow = el('div', 'oyo-pdp-rating-stock');
    metaRow.append(
      el('span', 'oyo-pdp-star-line', `⭐ ${prod.rating.toFixed(1)} (${prod.reviewsCount} تقييم)`),
      el('span', 'oyo-free-ship-line', '🚚 شحن متاح لكل المحافظات')
    );
    const descEl = el('p', 'oyo-pdp-desc', prod.descriptionAr);
    infoCard.append(priceHeader, titleEl, metaRow, descEl);

    if (prod.dimensionsSpec || prod.executionTimeAr || prod.minOrderAr) {
      const specsBox = el('div', 'oyo-pdp-specs-box');
      if (prod.dimensionsSpec) {
        specsBox.appendChild(el('div', 'oyo-pdp-spec-chip', `📐 المقاس: ${prod.dimensionsSpec}`));
      }
      if (prod.executionTimeAr) {
        specsBox.appendChild(el('div', 'oyo-pdp-spec-chip', `⏱ مدة التنفيذ: ${prod.executionTimeAr}`));
      }
      if (prod.minOrderAr) {
        specsBox.appendChild(el('div', 'oyo-pdp-spec-chip', `📦 المواصفات: ${prod.minOrderAr}`));
      }
      infoCard.appendChild(specsBox);
    }
    mediaCol.appendChild(infoCard);

    // Quick Product Switcher Strip
    const prodPills = el('div', 'oyo-pdp-switch-strip');
    PRODUCTS.forEach((p) => {
      const shortName = p.nameAr.length > 24 ? `${p.nameAr.slice(0, 24)}…` : p.nameAr;
      const btn = el(
        'button',
        `oyo-pdp-switch-pill ${p.id === prod.id ? 'is-active' : ''}`,
        shortName
      );
      btn.onclick = () => this.openProductDetail(p.id);
      prodPills.appendChild(btn);
    });
    mediaCol.appendChild(prodPills);

    container.appendChild(mediaCol);

    // =========================================================================
    // COLUMN 2 (Left in RTL): Smart Cards 1-4 + Production & Routing + Trust
    // =========================================================================
    const controlsCol = el('div', 'oyo-pdp-controls-col');

    // -------------------------------------------------------------------------
    // CARD 1: الخيارات الذكية
    // -------------------------------------------------------------------------
    const smartOptionsCard = el('section', 'oyo-section-card oyo-smart-card');
    smartOptionsCard.appendChild(el('h3', 'oyo-sec-title', '🗂️ الخيارات الذكية'));

    // 1.1 Color Circles
    const selectedSwatch =
      prod.swatches.find((s) => s.hex.toLowerCase() === cust.colorHex.toLowerCase()) ?? prod.swatches[0];
    smartOptionsCard.append(
      el('div', 'oyo-opt-label-line', `اللون : ${selectedSwatch.nameAr}`)
    );
    const swatchRow = el('div', 'oyo-pdp-swatches');
    prod.swatches.forEach((sw) => {
      const swBtn = el('button', 'oyo-pdp-swatch-btn is-lg');
      swBtn.title = sw.nameAr;
      swBtn.ariaLabel = sw.nameAr;
      swBtn.style.backgroundColor = sw.hex;
      if (sw.hex.toLowerCase() === cust.colorHex.toLowerCase()) {
        swBtn.classList.add('is-active');
      }
      swBtn.onclick = () =>
        oyoStore.updateCustomization({ colorHex: sw.hex, accentHex: sw.accentHex });
      swatchRow.appendChild(swBtn);
    });
    smartOptionsCard.appendChild(swatchRow);

    // 1.2 Size Pills (صغير 20×30 | وسط 30×40 | كبير 40×50)
    const activeSize =
      DEFAULT_SIZE_OPTIONS.find((s) => s.id === cust.sizeOptionId) ?? DEFAULT_SIZE_OPTIONS[0];
    smartOptionsCard.append(el('div', 'oyo-opt-label-line', `المقاس : ${activeSize.labelAr}`));
    const sizePillsRow = el('div', 'oyo-pills-wrap');
    DEFAULT_SIZE_OPTIONS.forEach((sz) => {
      const isAct = activeSize.id === sz.id;
      const btn = el(
        'button',
        `oyo-pill-choice ${isAct ? 'is-active' : ''}`,
        sz.labelAr
      );
      btn.onclick = () =>
        oyoStore.updateCustomization({ sizeOptionId: sz.id, sizeLabelAr: sz.labelAr });
      sizePillsRow.appendChild(btn);
    });
    smartOptionsCard.appendChild(sizePillsRow);

    // 1.3 Weight / Thickness Pills (خفيف | متوسط | سميك فاخر)
    const activeThickness =
      DEFAULT_THICKNESS_OPTIONS.find((t) => t.id === cust.thicknessId) ?? DEFAULT_THICKNESS_OPTIONS[0];
    smartOptionsCard.append(
      el('div', 'oyo-opt-label-line', `الوزن / السماكة : ${activeThickness.labelAr}`)
    );
    const thickPillsRow = el('div', 'oyo-pills-wrap');
    DEFAULT_THICKNESS_OPTIONS.forEach((th) => {
      const isAct = activeThickness.id === th.id;
      const btn = el(
        'button',
        `oyo-pill-choice ${isAct ? 'is-active' : ''}`,
        th.labelAr
      );
      btn.onclick = () =>
        oyoStore.updateCustomization({ thicknessId: th.id, thicknessLabelAr: th.labelAr });
      thickPillsRow.appendChild(btn);
    });
    smartOptionsCard.appendChild(thickPillsRow);

    // 1.4 Quantity / Package Tiers (اختر الكمية / الباقة)
    smartOptionsCard.append(
      el('div', 'oyo-opt-label-line', `اختر الكمية / الباقة : ${cust.quantity} ${unitLabel}`)
    );
    const tierGrid = el('div', 'oyo-tiers-grid');
    prod.tiers.forEach((tier) => {
      const isSelected = cust.quantity === tier.quantity;
      const tBtn = el('button', `oyo-tier-card oyo-pkg-card ${isSelected ? 'is-selected' : ''}`);
      const discText =
        tier.discountPercent >= 20
          ? `🎁 وفر ${tier.discountPercent}%`
          : tier.discountPercent > 0
            ? `وفر ${tier.discountPercent}%`
            : 'السعر الأساسي';
      tBtn.append(
        el('div', 'oyo-tier-top', tier.labelAr),
        el('div', `oyo-pkg-save ${tier.discountPercent > 0 ? 'is-green' : ''}`, discText)
      );
      tBtn.onclick = () => oyoStore.updateCustomization({ quantity: tier.quantity });
      tierGrid.appendChild(tBtn);
    });
    smartOptionsCard.appendChild(tierGrid);
    controlsCol.appendChild(smartOptionsCard);

    // -------------------------------------------------------------------------
    // CARD 2: حاسبة الطباعة الذكية
    // -------------------------------------------------------------------------
    const activeInkHex = cust.inkColorHex ?? cust.accentHex ?? PRINT_INK_SWATCHES[1].hex;
    const activeInkName =
      cust.inkColorNameAr ??
      PRINT_INK_SWATCHES.find((i) => i.hex.toLowerCase() === activeInkHex.toLowerCase())?.labelAr ??
      'ذهبي';
    const sidesCount: 1 | 2 = cust.printSidesCount === 2 ? 2 : 1;
    const designColorsCount = Math.max(1, cust.designColorsCount ?? cust.colorsCount ?? 1);

    const calcCard = el('section', 'oyo-section-card oyo-smart-card');
    calcCard.append(el('h3', 'oyo-sec-title', '🎨 حاسبة الطباعة الذكية'));

    calcCard.append(
      el(
        'div',
        'oyo-opt-label-line',
        `عدد الأوجه : ${sidesCount === 2 ? 'وجهان (+16% + 500 تجهيز)' : 'وجه واحد (مجاني)'}`
      )
    );
    const sidesToggle = el('div', 'oyo-sides-toggle-grid');
    const oneSideBtn = el(
      'button',
      `oyo-side-opt-btn ${sidesCount === 1 ? 'is-active' : ''}`,
      'وجه واحد'
    );
    oneSideBtn.onclick = () =>
      oyoStore.updateCustomization({ printSidesCount: 1, activeSide: tpl.sides[0].id });
    const twoSidesBtn = el(
      'button',
      `oyo-side-opt-btn ${sidesCount === 2 ? 'is-active' : ''}`,
      'وجهان'
    );
    twoSidesBtn.onclick = () => oyoStore.updateCustomization({ printSidesCount: 2 });
    sidesToggle.append(oneSideBtn, twoSidesBtn);
    calcCard.appendChild(sidesToggle);

    // Print Ink Color
    calcCard.appendChild(el('div', 'oyo-opt-label-line', 'لون الطباعة'));

    const inkPillsRow = el('div', 'oyo-ink-pills-row');
    PRINT_INK_SWATCHES.forEach((ink) => {
      const isAct = activeInkHex.toLowerCase() === ink.hex.toLowerCase();
      const btn = el('button', `oyo-ink-pill ${isAct ? 'is-active' : ''}`);
      const dot = el('span', 'oyo-ink-dot');
      dot.style.backgroundColor = ink.hex;
      if (ink.hex.toLowerCase() === '#ffffff') {
        dot.style.border = '1px solid #cbd5e1';
      }
      btn.append(dot, el('span', '', ink.labelAr));
      btn.onclick = () =>
        oyoStore.updateCustomization({
          inkColorHex: ink.hex,
          accentHex: ink.hex,
          inkColorNameAr: ink.labelAr,
        });
      inkPillsRow.appendChild(btn);
    });
    calcCard.appendChild(inkPillsRow);

    // Active Face Chips (الوجه الأمامي / الوجه الخلفي)
    const faceChipsRow = el('div', 'oyo-face-chips-row');
    const frontChip = el('span', 'oyo-face-chip');
    const fDot = el('span', 'oyo-ink-dot');
    fDot.style.backgroundColor = activeInkHex;
    frontChip.append(fDot, el('span', '', 'الوجه الأمامي'));
    faceChipsRow.appendChild(frontChip);

    if (sidesCount === 2) {
      const backChip = el('span', 'oyo-face-chip');
      const bDot = el('span', 'oyo-ink-dot');
      bDot.style.backgroundColor = activeInkHex;
      backChip.append(bDot, el('span', '', 'الوجه الخلفي'));
      faceChipsRow.appendChild(backChip);
    }
    calcCard.appendChild(faceChipsRow);
    calcCard.appendChild(
      el(
        'small',
        'oyo-spec-note',
        `ⓘ يُطبع نفس اللون (${activeInkName}) على ${sidesCount === 2 ? 'الوجهين' : 'الوجه'}.`
      )
    );

    // Design Colors Stepper (+ 1 -)
    const colorsCountRow = el('div', 'oyo-colors-stepper-row');
    const colorsMeta = el('div', 'oyo-colors-meta');
    colorsMeta.append(
      el('strong', '', 'عدد ألوان التصميم'),
      el('small', '', 'اللون الأول مجاني — كل لون إضافي +800 ر.ي')
    );

    const stepperBox = el('div', 'oyo-design-stepper');
    const plusColorBtn = el('button', '', '+');
    plusColorBtn.onclick = () => {
      const next = Math.min(6, designColorsCount + 1);
      oyoStore.updateCustomization({
        designColorsCount: next,
        colorsCount: next >= 4 ? 4 : next >= 2 ? 2 : 1,
      });
    };
    const countNum = el('span', '', `${designColorsCount}`);
    const minusColorBtn = el('button', '', '−');
    minusColorBtn.onclick = () => {
      const next = Math.max(1, designColorsCount - 1);
      oyoStore.updateCustomization({
        designColorsCount: next,
        colorsCount: next >= 4 ? 4 : next >= 2 ? 2 : 1,
      });
    };
    stepperBox.append(plusColorBtn, countNum, minusColorBtn);
    colorsCountRow.append(colorsMeta, stepperBox);
    calcCard.appendChild(colorsCountRow);
    controlsCol.appendChild(calcCard);

    // -------------------------------------------------------------------------
    // CARD 3: صمّم واطبع شعارك (OYO AI Studio)
    // -------------------------------------------------------------------------
    const studioCard = el('section', 'oyo-section-card oyo-studio-nano-card');
    studioCard.appendChild(el('h3', 'oyo-sec-title', '✨ صمّم واطبع شعارك'));

    // Tabs: التصميم المرفوع | أضف نصاً
    const studioTabs = el('div', 'oyo-studio-tabs');
    const tabUpload = el(
      'button',
      `oyo-studio-tab-btn ${this.studioInputTab === 'upload' ? 'is-active' : ''}`,
      '🖼️ التصميم المرفوع'
    );
    tabUpload.onclick = () => {
      this.studioInputTab = 'upload';
      this.render();
    };
    const tabText = el(
      'button',
      `oyo-studio-tab-btn ${this.studioInputTab === 'text' ? 'is-active' : ''}`,
      'T أضف نصاً'
    );
    tabText.onclick = () => {
      this.studioInputTab = 'text';
      this.render();
    };
    studioTabs.append(tabUpload, tabText);
    studioCard.appendChild(studioTabs);

    if (this.studioInputTab === 'upload') {
      if (!cust.logoDataUrl) {
        const dropZone = el('label', 'oyo-studio-dropzone');
        dropZone.append(
          el('div', 'oyo-dropzone-ico', '⬆'),
          el(
            'strong',
            '',
            this.logoUploadBusy ? '⏳ جاري رفع وفحص الشعار...' : 'ارفع شعارك أو تصميمك'
          ),
          el('small', '', 'PDF · PNG · AI · PSD')
        );
        const fileInput = el('input', 'oyo-hidden-input') as HTMLInputElement;
        fileInput.id = 'oyo-logo-file-input';
        fileInput.type = 'file';
        fileInput.accept = '.png,.svg,.jpg,.jpeg,.webp,image/png,image/svg+xml,image/jpeg';
        fileInput.onchange = () => {
          const f = fileInput.files?.[0];
          if (f) this.handleLogoFile(f);
        };
        dropZone.appendChild(fileInput);
        studioCard.appendChild(dropZone);
      } else {
        const uploadedCard = el('div', 'oyo-uploaded-file-bar');
        const thumbImg = el('img', 'oyo-uploaded-thumb') as HTMLImageElement;
        thumbImg.src = cust.logoDataUrl;
        thumbImg.alt = cust.logoName || 'الشعار المرفوع';

        const meta = el('div', 'oyo-uploaded-meta');
        const dimsText =
          cust.logoNaturalWidth && cust.logoNaturalHeight
            ? `${cust.logoNaturalWidth}×${cust.logoNaturalHeight}`
            : 'جاهز';
        meta.append(
          el('strong', '', `✅ ${cust.logoName || 'logo.png'}`),
          el('small', '', `تم الرفع بنجاح • ${dimsText}`)
        );

        const removeBtn = el('button', 'oyo-uploaded-remove', '✕');
        removeBtn.title = 'حذف الشعار';
        removeBtn.onclick = () =>
          oyoStore.updateCustomization({
            logoDataUrl: null,
            originalLogoDataUrl: null,
            logoName: null,
            logoNaturalWidth: undefined,
            logoNaturalHeight: undefined,
            logoAnalysis: null,
            approveOpaqueLogoBg: false,
          });

        uploadedCard.append(thumbImg, meta, removeBtn);
        studioCard.appendChild(uploadedCard);

        const quickLogoBtns = el('div', 'oyo-logo-diag-actions');
        const changeLabel = el('label', 'oyo-btn-blue-outline-sm', '📤 تغيير الشعار');
        const changeInput = el('input', 'oyo-hidden-input') as HTMLInputElement;
        changeInput.id = 'oyo-logo-change-input';
        changeInput.type = 'file';
        changeInput.accept = '.png,.svg,.jpg,.jpeg,.webp,image/png,image/svg+xml,image/jpeg';
        changeInput.onchange = () => {
          const f = changeInput.files?.[0];
          if (f) this.handleLogoFile(f);
        };
        changeLabel.appendChild(changeInput);
        quickLogoBtns.appendChild(changeLabel);

        if (cust.logoAnalysis?.hasOpaqueBackground && !cust.logoAnalysis.isVectorSvg) {
          const rmBgBtn = el('button', 'oyo-btn-teal-sm', '✨ تفريغ الخلفية تلقائياً');
          rmBgBtn.disabled = this.logoUploadBusy;
          rmBgBtn.onclick = () => void this.handleRemoveLogoBackground();
          quickLogoBtns.appendChild(rmBgBtn);
        }
        studioCard.appendChild(quickLogoBtns);
      }

      if (this.logoUploadError) {
        studioCard.appendChild(el('div', 'oyo-error-light', this.logoUploadError));
      }
    } else {
      // Text Tab matching screenshot #6 ("ادمج بيانات متجرك في التصميم تلقائياً")
      const textWrap = el('div', 'oyo-studio-text-tab');
      textWrap.append(el('small', 'oyo-spec-note', 'ادمج بيانات متجرك في التصميم تلقائياً.'));

      const storeIn = el('input', 'oyo-input-light') as HTMLInputElement;
      storeIn.id = 'oyo-headline-input';
      storeIn.placeholder = 'اسم المتجر';
      storeIn.value = cust.storeName ?? cust.headline ?? '';
      storeIn.oninput = () =>
        oyoStore.updateCustomization({ storeName: storeIn.value, headline: storeIn.value });

      const phoneIn = el('input', 'oyo-input-light oyo-input-ltr') as HTMLInputElement;
      phoneIn.id = 'oyo-phone-input';
      phoneIn.dir = 'ltr';
      phoneIn.inputMode = 'tel';
      phoneIn.placeholder = 'رقم الهاتف (مثال: 777123456)';
      phoneIn.value = cust.phoneText ?? '';
      phoneIn.oninput = () => oyoStore.updateCustomization({ phoneText: phoneIn.value });

      const addrIn = el('input', 'oyo-input-light') as HTMLInputElement;
      addrIn.id = 'oyo-subtitle-input';
      addrIn.placeholder = 'العنوان';
      addrIn.value = cust.addressText ?? cust.subtitle ?? '';
      addrIn.oninput = () =>
        oyoStore.updateCustomization({ addressText: addrIn.value, subtitle: addrIn.value });

      const actIn = el('input', 'oyo-input-light') as HTMLInputElement;
      actIn.id = 'oyo-activity-input';
      actIn.placeholder = 'النشاط التجاري (مثال: ملابس، عبايات، عطور)';
      actIn.value = cust.businessActivityText ?? '';
      actIn.oninput = () =>
        oyoStore.updateCustomization({ businessActivityText: actIn.value });

      const promoIn = el('input', 'oyo-input-light') as HTMLInputElement;
      promoIn.id = 'oyo-promo-input';
      promoIn.placeholder = 'عبارة عرض اختيارية (مثال: توصيل مجاني)';
      promoIn.value = cust.promoText ?? '';
      promoIn.oninput = () => oyoStore.updateCustomization({ promoText: promoIn.value });

      const mergeBtn = el(
        'button',
        'oyo-merge-text-btn',
        this.studioPreviewBusy ? '⏳ جاري دمج النص وتحديث المعاينة...' : 'ادمج النص في التصميم'
      );
      mergeBtn.disabled = this.studioPreviewBusy;
      mergeBtn.onclick = () => void this.triggerStudioQuickPreview(true);

      const okCheck = el('div', 'oyo-text-ready-note', '✓ سيظهر النص في المعاينة المولّدة.');
      textWrap.append(storeIn, phoneIn, addrIn, actIn, promoIn, mergeBtn, okCheck);
      studioCard.appendChild(textWrap);
    }

    // Dual Preview Action Buttons matching screenshot #5 & #6
    const dualBtns = el('div', 'oyo-dual-preview-btns');

    const aiStudioBtn = el('button', 'oyo-ai-studio-btn');
    aiStudioBtn.disabled = this.studioPreviewBusy;
    aiStudioBtn.append(
      el('strong', '', this.studioPreviewBusy ? '⏳ جاري التوليد...' : '✨ معاينة استوديو AI'),
      el('small', '', `+${PREVIEW_FEE_YER} ر.ي للسلة · وكيل ذكي يضع الشعار تلقائياً`)
    );
    aiStudioBtn.onclick = () => void this.triggerStudioNanoAiPreview();

    const quickPrevBtn = el('button', 'oyo-quick-preview-btn');
    quickPrevBtn.disabled = this.studioPreviewBusy;
    quickPrevBtn.append(
      el('strong', '', '⚡ معاينة سريعة'),
      el('small', '', 'مجانية · فورية')
    );
    quickPrevBtn.onclick = () => void this.triggerStudioQuickPreview(true);

    dualBtns.append(aiStudioBtn, quickPrevBtn);
    studioCard.appendChild(dualBtns);

    // Google Drive Quick Actions inside Studio Card
    const driveStudioBar = el('div', 'oyo-drive-studio-bar');
    if (this.driveNeedsAuth) {
      driveStudioBar.append(
        el('small', 'oyo-spec-note', '☁️ استورد شعارك أو احفظ تصميمك مباشرة عبر Google Drive:'),
        this.createGoogleSignInButton(() => void this.handleDriveSignIn(true), this.driveAuthBusy)
      );
    } else {
      const driveImportBtn = el(
        'button',
        'oyo-btn-blue-outline-sm',
        '📁 استيراد شعار من Google Drive'
      );
      driveImportBtn.onclick = () => void this.openDriveModal(true);

      const driveSaveBtn = el(
        'button',
        'oyo-btn-teal-sm',
        this.driveBusy ? '⏳ جاري الحفظ...' : '☁️ حفظ في Google Drive'
      );
      driveSaveBtn.disabled = this.driveBusy;
      driveSaveBtn.onclick = () => void this.openDriveModal(false);

      driveStudioBar.append(driveImportBtn, driveSaveBtn);
    }
    studioCard.appendChild(driveStudioBar);

    studioCard.appendChild(
      el('div', 'oyo-preview-hint-up', 'تظهر المعاينة بالأعلى على صورة المنتج ↑')
    );
    if (cust.aiGeneratedNote) {
      studioCard.appendChild(
        el('div', 'oyo-text-ready-note', `✨ ${cust.aiGeneratedNote}`)
      );
    }

    // Suggested Alternative Designs (3 visual mockup cards)
    studioCard.append(el('div', 'oyo-alt-section-head', '🎁 تصاميم بديلة مقترحة'));
    const altCardsData =
      cust.aiAlternativePreviews && cust.aiAlternativePreviews.length > 0
        ? cust.aiAlternativePreviews
        : ([
            {
              id: 'top-badge' as AiAlternativePreviewId,
              titleAr: 'توزيع متوازن أعلى المنتج',
              subtitleAr: 'توزيع متوازن أعلى المنتج',
              badgeAr: 'توصية سريعة',
              previewDataUrl: '',
              designOptionId: 'classic-centered' as DesignOptionPresetId,
            },
            {
              id: 'center-hero' as AiAlternativePreviewId,
              titleAr: 'شعار كبير بالوسط',
              subtitleAr: 'إبراز مركزي عالي الوضوح',
              badgeAr: 'تباين عالٍ',
              previewDataUrl: '',
              designOptionId: 'modern-editorial' as DesignOptionPresetId,
            },
            {
              id: 'luxury-pattern' as AiAlternativePreviewId,
              titleAr: 'نمط متكرر فاخر',
              subtitleAr: 'ختم ذهبي مع تكرار العلامة',
              badgeAr: 'VIP فاخر',
              previewDataUrl: '',
              designOptionId: 'luxury-framed' as DesignOptionPresetId,
            },
          ] as const);

    const altGrid = el('div', 'oyo-alternatives-grid');
    altCardsData.forEach((alt) => {
      const isAct = cust.activeAlternativeId === alt.id;
      const card = el('button', `oyo-alt-card ${isAct ? 'is-selected' : ''}`);
      if (alt.previewDataUrl) {
        const img = el('img', 'oyo-alt-thumb') as HTMLImageElement;
        img.src = alt.previewDataUrl;
        img.alt = alt.titleAr;
        card.appendChild(img);
      } else {
        const placeholder = el('div', 'oyo-alt-placeholder', alt.id === 'luxury-pattern' ? '👑' : alt.id === 'center-hero' ? '🎯' : '🏷️');
        card.appendChild(placeholder);
      }
      card.append(el('span', 'oyo-alt-label', alt.titleAr));
      card.onclick = async () => {
        if (!cust.aiAlternativePreviews || cust.aiAlternativePreviews.length === 0) {
          oyoStore.updateCustomization({
            activeAlternativeId: alt.id,
            designOptionId: alt.designOptionId,
          });
          await this.triggerStudioQuickPreview(true);
        } else {
          oyoStore.selectAlternativePreview(alt.id);
          this.pdpStageMode = 'ai-preview';
          this.render();
        }
      };
      altGrid.appendChild(card);
    });
    studioCard.appendChild(altGrid);

    // Saved Design Versions & AI Copy Ideas
    const versionsBar = el('div', 'oyo-versions-bar');
    const saveVerBtn = el('button', 'oyo-btn-blue-outline-sm', '💾 حفظ نسخة التصميم');
    saveVerBtn.onclick = () => oyoStore.saveDesignVersion();
    const aiIdeasBtn = el('button', 'oyo-btn-blue-outline-sm', '💡 اقتراح عبارات AI');
    aiIdeasBtn.onclick = () => void this.requestAiDesignIdeas();
    versionsBar.append(saveVerBtn, aiIdeasBtn);

    if (oyoStore.savedDesignVersions.length > 0) {
      const chipsWrap = el('div', 'oyo-versions-chips');
      oyoStore.savedDesignVersions.slice(0, 4).forEach((ver) => {
        const chip = el('button', 'oyo-version-chip', `↩ #${ver.versionNumber}`);
        chip.title = ver.labelAr;
        chip.onclick = () => oyoStore.restoreDesignVersion(ver.id);
        chipsWrap.appendChild(chip);
      });
      versionsBar.appendChild(chipsWrap);
    }
    studioCard.appendChild(versionsBar);

    if (this.aiIdeas.length > 0) {
      const ideasWrap = el('div', 'oyo-ai-ideas-grid');
      this.aiIdeas.forEach((idea) => {
        const chip = el('button', 'oyo-ai-idea-card');
        chip.append(el('strong', '', idea.title), el('small', '', idea.headline));
        chip.onclick = () => {
          oyoStore.updateCustomization({
            storeName: idea.headline,
            headline: idea.headline,
            addressText: idea.subtitle,
            subtitle: idea.subtitle,
          });
          oyoStore.showToast(`تم تطبيق اقتراح العبارات: ${idea.title}`);
        };
        ideasWrap.appendChild(chip);
      });
      studioCard.appendChild(ideasWrap);
    }
    controlsCol.appendChild(studioCard);

    // -------------------------------------------------------------------------
    // CARD 4: عروض الكميات
    // -------------------------------------------------------------------------
    const qtyOffersCard = el('section', 'oyo-section-card oyo-smart-card');
    qtyOffersCard.appendChild(el('h3', 'oyo-sec-title', '📚 عروض الكميات'));

    const qtyTable = el('div', 'oyo-qty-offers-table');
    const tblHead = el('div', 'oyo-qty-row is-head');
    tblHead.append(el('span', '', 'الكمية'), el('span', '', `سعر الـ ${unitLabel}`));
    qtyTable.appendChild(tblHead);

    prod.tiers.forEach((tier, idx) => {
      const nextTier = prod.tiers[idx + 1];
      const rangeLabel = nextTier ? `${tier.quantity} - ${nextTier.quantity - 1}` : `${tier.quantity} فأكثر`;
      const tierUnitPrice = Math.round(
        unitPriceYer * ((1 - tier.discountPercent / 100) / Math.max(0.5, 1 - quote.quantityDiscountPercent / 100))
      );
      const isAct = cust.quantity === tier.quantity;
      const row = el('button', `oyo-qty-row ${isAct ? 'is-active' : ''}`);
      row.append(
        el('strong', '', rangeLabel),
        el('span', 'oyo-qty-price', oyoStore.formatPrice(tierUnitPrice, pdpPrimaryCurr))
      );
      row.onclick = () => oyoStore.updateCustomization({ quantity: tier.quantity });
      qtyTable.appendChild(row);
    });
    qtyOffersCard.appendChild(qtyTable);
    controlsCol.appendChild(qtyOffersCard);

    // -------------------------------------------------------------------------
    // CARD 5: Technical Print Specs, Preflight + SVG Export & Quote Breakdown
    // -------------------------------------------------------------------------
    const specCard = el('section', 'oyo-section-card');
    specCard.append(el('h3', 'oyo-sec-title', '⚙️ مواصفات الإنتاج وملف الطباعة'));
    const specGrid = el('div', 'oyo-spec-selects-grid');

    const matWrap = el('div', 'oyo-field-light');
    matWrap.append(el('label', 'oyo-label-sm', 'الخامة:'));
    const matSel = el('select', 'oyo-select-light') as HTMLSelectElement;
    tpl.materials.forEach((m) => {
      const opt = el('option', '', m.labelAr) as HTMLOptionElement;
      opt.value = m.id;
      opt.selected = (cust.materialId ?? tpl.materials[0].id) === m.id;
      matSel.appendChild(opt);
    });
    matSel.onchange = () => oyoStore.updateCustomization({ materialId: matSel.value });
    matWrap.appendChild(matSel);

    const methodWrap = el('div', 'oyo-field-light');
    methodWrap.append(el('label', 'oyo-label-sm', 'طريقة الطباعة:'));
    const methodSel = el('select', 'oyo-select-light') as HTMLSelectElement;
    tpl.methods.forEach((m) => {
      const opt = el('option', '', `${m.labelAr} • [${m.colorSpace}]`) as HTMLOptionElement;
      opt.value = m.id;
      opt.selected = (cust.methodId ?? tpl.methods[0].id) === m.id;
      methodSel.appendChild(opt);
    });
    methodSel.onchange = () =>
      oyoStore.updateCustomization({
        methodId: methodSel.value as NonNullable<typeof cust.methodId>,
      });
    methodWrap.appendChild(methodSel);

    const finishWrap = el('div', 'oyo-field-light');
    finishWrap.append(el('label', 'oyo-label-sm', 'الإنهاء والتغليف:'));
    const finishSel = el('select', 'oyo-select-light') as HTMLSelectElement;
    tpl.finishes.forEach((f) => {
      const opt = el('option', '', f.labelAr) as HTMLOptionElement;
      opt.value = f.id;
      opt.selected = (cust.finishId ?? tpl.finishes[0].id) === f.id;
      finishSel.appendChild(opt);
    });
    finishSel.onchange = () =>
      oyoStore.updateCustomization({
        finishId: finishSel.value as NonNullable<typeof cust.finishId>,
      });
    finishWrap.appendChild(finishSel);
    specGrid.append(matWrap, methodWrap, finishWrap);
    specCard.appendChild(specGrid);

    const pfHead = el('div', 'oyo-row-between-light');
    pfHead.append(
      el('strong', 'oyo-label-sm', `🛡️ فحص Preflight: ${preflight.summaryAr}`),
      el(
        'span',
        `oyo-pf-badge ${preflight.errorsCount > 0 ? 'is-err' : preflight.warningsCount > 0 ? 'is-warn' : 'is-ok'}`,
        preflight.errorsCount > 0
          ? `✗ ${preflight.errorsCount} خطأ`
          : `✓ ${preflight.estimatedOutputDpi} DPI`
      )
    );
    specCard.appendChild(pfHead);

    const svgDownloadBtn = el(
      'button',
      'oyo-btn-blue-outline-sm',
      '📐 معاينة وتحميل المسطح الإنتاجي (SVG)'
    );
    svgDownloadBtn.onclick = () => {
      this.pdpStageMode = 'flat-svg';
      this.downloadSvgFile(
        oyoStore.exportActiveFlatSvg(true),
        `${prod.id}-${activeSideSpec.id}.svg`
      );
      this.render();
    };
    specCard.append(svgDownloadBtn, el('small', 'oyo-spec-note', quote.formulaSummaryAr));
    controlsCol.appendChild(specCard);

    // Decentralized Print Distribution Component
    controlsCol.appendChild(
      buildDecentralizedRouterComponent({
        mode: 'compact',
        serviceProductIds: [prod.id],
      })
    );

    // 3 Trust Cards matching screenshot #1 & #5
    const trustStrip3 = el('div', 'oyo-trust-3-grid');
    [
      ['📷', 'معاينة قبل الطباعة'],
      ['🚚', 'شحن لكل اليمن'],
      ['🛡️', 'جودة مضمونة'],
    ].forEach(([icon, label]) => {
      const item = el('div', 'oyo-trust-3-card');
      item.append(el('span', 'oyo-trust-3-ico', icon), el('small', '', label));
      trustStrip3.appendChild(item);
    });
    controlsCol.appendChild(trustStrip3);

    container.appendChild(controlsCol);

    // -------------------------------------------------------------------------
    // STICKY BOTTOM BUY BAR (Full-width across grid on Desktop & Mobile)
    // -------------------------------------------------------------------------
    const stickyBar = el('div', 'oyo-pdp-sticky-bar is-screenshot-bar');
    const summaryBlock = el('div', 'oyo-pdp-sticky-total');
    const breakdownLine = `${cust.quantity} ${unitLabel} × ${oyoStore.formatPrice(unitPriceYer, pdpPrimaryCurr)}${
      quote.setupFeeYer > 0 ? ` + ${oyoStore.formatPrice(quote.setupFeeYer, pdpPrimaryCurr)} تجهيز` : ''
    }${quote.aiStudioFeeYer > 0 ? ` + ${PREVIEW_FEE_YER} ر.ي AI` : ''}`;
    summaryBlock.append(
      el('strong', 'oyo-sticky-big-price', oyoStore.formatPrice(subtotalYer, pdpPrimaryCurr)),
      el('small', '', breakdownLine)
    );

    const qtyChipBtn = el('button', 'oyo-sticky-qty-pill', `${cust.quantity} 📚`);
    qtyChipBtn.title = 'تغيير الكمية';
    qtyChipBtn.onclick = () => {
      const nextIdx = (prod.quantities.indexOf(cust.quantity) + 1) % prod.quantities.length;
      oyoStore.updateCustomization({ quantity: prod.quantities[nextIdx] ?? prod.defaultQuantity });
    };

    const addCartBtn = el('button', 'oyo-add-cart-btn is-primary-wide', '🛒 أضف إلى السلة');
    addCartBtn.onclick = () => oyoStore.addCurrentToCart();

    stickyBar.append(summaryBlock, addCartBtn, qtyChipBtn);
    container.appendChild(stickyBar);

    return container;
  }

  private buildCartAndCheckoutView(): HTMLElement {
    if (this.cartSubView === 'confirmed' && oyoStore.lastConfirmedOrder) {
      return this.buildOrderConfirmationView();
    }
    if (this.cartSubView === 'checkout' && oyoStore.cart.length > 0) {
      return this.buildCheckoutView();
    }
    return this.buildCartListView();
  }

  private buildCartListView(): HTMLElement {
    const wrap = el('div', 'oyo-cart-wrap');

    const head = el('div', 'oyo-page-subhead');
    head.append(
      el('h2', '', `سلة التسوق (${oyoStore.cart.length})`),
      el('small', '', 'منتجات مخصصة ومعتمدة جاهزة للتنفيذ والتوصيل عبر OYO AI')
    );
    wrap.appendChild(head);

    if (oyoStore.cart.length === 0) {
      const empty = el('div', 'oyo-empty-card');
      empty.append(
        el('div', 'oyo-empty-icon', '🛍️'),
        el('h3', '', 'حقيبة التسوق فارغة'),
        el('p', '', 'اختر منتجاً من المتجر وخصص اللون والشعار والاسم ثم أضفه هنا.')
      );
      const goShopBtn = el('button', 'oyo-btn-blue-full', 'تصفح المنتجات والعروض');
      goShopBtn.onclick = () => this.navigateTo('store');
      empty.appendChild(goShopBtn);
      wrap.appendChild(empty);
      return wrap;
    }

    // Cart Items
    const list = el('div', 'oyo-cart-items-col');
    oyoStore.cart.forEach((item) => {
      const prod = PRODUCTS.find((p) => p.id === item.productId) ?? PRODUCTS[0];
      const card = el('div', 'oyo-cart-item-card');

      const thumb = el('div', 'oyo-cart-thumb');
      const img = this.createProductImageEl(prod, item.productNameAr);
      const colorBadge = el('span', 'oyo-cart-color-tag');
      colorBadge.style.backgroundColor = item.colorHex;
      thumb.append(img, colorBadge);

      const info = el('div', 'oyo-cart-item-details');
      const specParts = [
        item.sizeLabelAr ? `المقاس: ${item.sizeLabelAr}` : null,
        item.thicknessLabelAr ? item.thicknessLabelAr : null,
        item.printSidesCount === 2 ? 'وجهان' : 'وجه واحد',
        item.inkColorNameAr ? `حبر ${item.inkColorNameAr}` : null,
        item.aiStudioPreviewIncluded ? '✨ استوديو AI (+100 ر.ي)' : null,
      ].filter(Boolean);
      info.append(
        el('strong', '', item.productNameAr),
        el('small', 'oyo-cart-custom-line', `النص: "${item.headline}" ${item.hasLogo ? '• 📎 شعار مرفوع' : ''}`),
        el('div', 'oyo-cart-qty-badge', `📐 الكمية: ${item.quantity}${specParts.length ? ` • ${specParts.join(' • ')}` : ''}`)
      );

      const controlsRow = el('div', 'oyo-cart-controls-row');
      const stepper = el('div', 'oyo-qty-stepper');
      const minusBtn = el('button', '', '−');
      minusBtn.onclick = () => oyoStore.updateCartItemQuantity(item.id, -1);
      const qtyLabel = el('span', '', `${item.quantity}`);
      const plusBtn = el('button', '', '+');
      plusBtn.onclick = () => oyoStore.updateCartItemQuantity(item.id, 1);
      stepper.append(minusBtn, qtyLabel, plusBtn);

      const priceCol = el('div', 'oyo-cart-item-price');
      priceCol.append(el('strong', '', oyoStore.formatPrice(item.subtotalYer)));
      const delBtn = el('button', 'oyo-cart-del-btn', '🗑️ حذف');
      delBtn.onclick = () => oyoStore.removeCartItem(item.id);

      controlsRow.append(stepper, priceCol, delBtn);
      info.appendChild(controlsRow);

      card.append(thumb, info);
      list.appendChild(card);
    });
    wrap.appendChild(list);

    // Order Summary Card (matching OYO screenshot 13)
    const summaryCard = el('div', 'oyo-section-card');
    summaryCard.append(el('h3', 'oyo-sec-title', 'ملخص الطلب'));

    const sub = oyoStore.getCartSubtotalYer();
    const previewFee = oyoStore.getUnsettledPreviewFeeYer();
    const previewRoute = routeOrderToNearestVendor(
      oyoStore.profile.cityId,
      oyoStore.cart,
      oyoStore.deliverySpeed,
      oyoStore.customCoords
    );

    const rows: Array<[string, string]> = [
      ['المجموع الفرعي للمنتجات', oyoStore.formatPrice(sub)],
      [
        `رسوم معاينات 3D (${oyoStore.profile.previewsUnsettledCount} × ${PREVIEW_FEE_YER} ر.ي)`,
        oyoStore.formatPrice(previewFee),
      ],
      [`التوصيل المقدر (${previewRoute.city.nameAr.split(' - ')[0]})`, oyoStore.formatPrice(previewRoute.deliveryFeeYer)],
    ];
    rows.forEach(([k, v]) => {
      const r = el('div', 'oyo-summary-line');
      r.append(el('span', '', k), el('strong', '', v));
      summaryCard.appendChild(r);
    });

    const totalLine = el('div', 'oyo-summary-line is-total');
    totalLine.append(
      el('strong', '', 'الإجمالي المقدر'),
      el('strong', 'oyo-price-red', oyoStore.formatPrice(sub + previewFee + previewRoute.deliveryFeeYer))
    );
    summaryCard.appendChild(totalLine);

    const proceedBtn = el('button', 'oyo-btn-teal-full', 'إتمام الطلب والدفع ←');
    proceedBtn.onclick = () => {
      this.cartSubView = 'checkout';
      this.render(true);
    };
    summaryCard.appendChild(proceedBtn);

    wrap.appendChild(summaryCard);
    return wrap;
  }

  private buildCheckoutView(): HTMLElement {
    const wrap = el('div', 'oyo-checkout-wrap');

    const topHead = el('div', 'oyo-checkout-top');
    const backBtn = el('button', 'oyo-back-pill', '→ تعديل السلة');
    backBtn.onclick = () => {
      this.cartSubView = 'cart';
      this.render(true);
    };
    topHead.append(backBtn, el('h2', '', 'تأكيد الطلب'));
    wrap.appendChild(topHead);

    // 1. Guest Contact & Delivery Address (Rule 2: collect customer details at checkout without blocking studio guest flow)
    const addrCard = el('section', 'oyo-section-card');
    addrCard.append(
      el('h3', 'oyo-sec-title', '📍 بيانات التواصل والتوصيل (لتأكيد الطلب والشحن)'),
      el(
        'small',
        'oyo-spec-note',
        oyoStore.profile.isGuest
          ? 'أنت تصمم الآن كضيف — أدخل اسمك ورقم الجوال/الواتساب لاستلام عرض السعر وتأكيد التنفيذ.'
          : 'بيانات التواصل المعتمدة لهذا الطلب:'
      )
    );

    const citySelect = el('select', 'oyo-select-light') as HTMLSelectElement;
    CITIES.forEach((c) => {
      const opt = el('option', '', `${c.nameAr} (${c.countryAr})`) as HTMLOptionElement;
      opt.value = c.id;
      opt.selected = oyoStore.profile.cityId === c.id;
      citySelect.appendChild(opt);
    });
    citySelect.onchange = () => oyoStore.updateProfile({ cityId: citySelect.value });

    const nameIn = el('input', 'oyo-input-light') as HTMLInputElement;
    nameIn.id = 'oyo-co-name';
    nameIn.placeholder = 'الاسم الكامل أو اسم المتجر *';
    nameIn.value = oyoStore.profile.name;
    nameIn.oninput = () => oyoStore.updateProfile({ name: nameIn.value });

    const phoneIn = el('input', 'oyo-input-light') as HTMLInputElement;
    phoneIn.id = 'oyo-co-phone';
    phoneIn.placeholder = 'رقم الجوال / الواتساب (مطلوب) *';
    phoneIn.value = oyoStore.profile.phone;
    phoneIn.oninput = () => oyoStore.updateProfile({ phone: phoneIn.value });

    const addrIn = el('input', 'oyo-input-light') as HTMLInputElement;
    addrIn.id = 'oyo-co-addr';
    addrIn.placeholder = 'العنوان التفصيلي (الشارع، الحي، أقرب معلم)';
    addrIn.value = oyoStore.profile.addressDetail;
    addrIn.oninput = () => oyoStore.updateProfile({ addressDetail: addrIn.value });

    const notesIn = el('input', 'oyo-input-light') as HTMLInputElement;
    notesIn.id = 'oyo-co-notes';
    notesIn.placeholder = 'ملاحظات التنفيذ أو التوصيل (اختياري)...';
    notesIn.value = oyoStore.orderNotes;
    notesIn.oninput = () => oyoStore.setOrderNotes(notesIn.value);

    addrCard.append(citySelect, nameIn, phoneIn, addrIn, notesIn);
    wrap.appendChild(addrCard);

    // 3. Order Execution Time (الآن | في وقت لاحق) matching OYO screenshot 17
    const timeCard = el('section', 'oyo-section-card');
    timeCard.append(el('h3', 'oyo-sec-title', '🕒 وقت تنفيذ الطلب'));
    const timeToggle = el('div', 'oyo-time-toggle');
    const nowBtn = el(
      'button',
      `oyo-time-opt ${oyoStore.deliveryTimeMode === 'now' ? 'is-active' : ''}`,
      oyoStore.deliveryTimeMode === 'now' ? 'الآن ✓' : 'الآن'
    );
    nowBtn.onclick = () => oyoStore.setDeliveryTimeMode('now');
    const laterBtn = el(
      'button',
      `oyo-time-opt ${oyoStore.deliveryTimeMode === 'later' ? 'is-active' : ''}`,
      oyoStore.deliveryTimeMode === 'later' ? 'في وقت لاحق ✓' : 'في وقت لاحق'
    );
    laterBtn.onclick = () => oyoStore.setDeliveryTimeMode('later');
    timeToggle.append(nowBtn, laterBtn);
    timeCard.appendChild(timeToggle);
    wrap.appendChild(timeCard);

    // 4. Collapsible Payment Methods (exact OYO screenshot 18 wallets!)
    const payCard = el('section', 'oyo-section-card');
    const selectedPay =
      PAYMENT_METHODS.find((p) => p.id === oyoStore.selectedPaymentMethod) ?? PAYMENT_METHODS[0];
    const payHead = el('button', 'oyo-accordion-head');
    payHead.append(
      el('span', '', `💳 طريقة الدفع: ${selectedPay.iconText} ${selectedPay.nameAr}`),
      el('span', '', this.showPaymentList ? '▲' : '▼')
    );
    payHead.onclick = () => {
      this.showPaymentList = !this.showPaymentList;
      this.render();
    };
    payCard.appendChild(payHead);

    if (this.showPaymentList) {
      const payList = el('div', 'oyo-payment-list');
      PAYMENT_METHODS.forEach((pm) => {
        const isSelected = oyoStore.selectedPaymentMethod === pm.id;
        const row = el('button', `oyo-payment-row ${isSelected ? 'is-selected' : ''}`);
        const textWrap = el('div', 'oyo-pay-text');
        textWrap.append(el('strong', '', `${pm.iconText} ${pm.nameAr}`));
        if (pm.subtitleAr) textWrap.append(el('small', '', pm.subtitleAr));
        row.append(textWrap, el('span', 'oyo-radio-dot', isSelected ? '●' : '○'));
        row.onclick = () => oyoStore.setPaymentMethod(pm.id);
        payList.appendChild(row);
      });
      payCard.appendChild(payList);
    }
    wrap.appendChild(payCard);

    // 5. Oyo Express Delivery Options (matching OYO screenshot 19!)
    const delivCard = el('section', 'oyo-section-card');
    delivCard.append(el('h3', 'oyo-sec-title', '🚚 خيارات التوصيل — Oyo Express'));
    const tiersList = el('div', 'oyo-delivery-tiers');
    DELIVERY_TIERS.forEach((tier) => {
      const isSelected = oyoStore.deliverySpeed === tier.id;
      const routeForTier = routeOrderToNearestVendor(
        oyoStore.profile.cityId,
        oyoStore.cart,
        tier.id,
        oyoStore.customCoords
      );
      const card = el('button', `oyo-delivery-tier ${isSelected ? 'is-selected' : ''}`);
      const rightSide = el('div', 'oyo-deliv-right');
      const titleRow = el('div', 'oyo-deliv-title-row');
      titleRow.append(el('strong', '', tier.titleAr));
      if (tier.recommended) {
        titleRow.append(el('span', 'oyo-recommended-pill', 'موصى بها'));
      }
      rightSide.append(
        titleRow,
        el('small', '', tier.descAr),
        el('small', 'oyo-eta-line', `⏱ الوصول خلال ${routeForTier.estimatedDeliveryHours} ساعة`)
      );
      const leftPrice = el('div', 'oyo-deliv-price', oyoStore.formatPrice(routeForTier.deliveryFeeYer));
      card.append(rightSide, leftPrice);
      card.onclick = () => oyoStore.setDeliverySpeed(tier.id);
      tiersList.appendChild(card);
    });
    delivCard.appendChild(tiersList);
    wrap.appendChild(delivCard);

    // 6. Delivery & Shipping Estimator
    const route = routeOrderToNearestVendor(
      oyoStore.profile.cityId,
      oyoStore.cart,
      oyoStore.deliverySpeed,
      oyoStore.customCoords
    );
    wrap.appendChild(
      buildDecentralizedRouterComponent({
        mode: 'checkout',
      })
    );

    // 7. Final Invoice Breakdown & Confirm Bar
    const sub = oyoStore.getCartSubtotalYer();
    const previewFee = oyoStore.getUnsettledPreviewFeeYer();
    const grandTotal = Math.max(0, sub + previewFee + route.deliveryFeeYer);

    const invoiceCard = el('section', 'oyo-section-card');
    invoiceCard.append(el('h3', 'oyo-sec-title', 'ملخص الفاتورة النهائية'));
    [
      ['إجمالي الإنتاج والتجهيز', oyoStore.formatPrice(sub)],
      [
        `رسوم معاينات 3D (${oyoStore.profile.previewsUnsettledCount} × ${PREVIEW_FEE_YER} ر.ي)`,
        oyoStore.formatPrice(previewFee),
      ],
      ['أجرة التوصيل المقدرة', oyoStore.formatPrice(route.deliveryFeeYer)],
    ].forEach(([k, v]) => {
      const r = el('div', 'oyo-summary-line');
      r.append(el('span', '', k), el('strong', '', v));
      invoiceCard.appendChild(r);
    });
    const grandRow = el('div', 'oyo-summary-line is-total');
    grandRow.append(
      el('strong', '', 'الإجمالي التقديري عند الاعتماد'),
      el('strong', 'oyo-price-red', oyoStore.formatPrice(grandTotal))
    );
    invoiceCard.appendChild(grandRow);
    invoiceCard.appendChild(
      el(
        'div',
        'oyo-demo-inline-note',
        '📋 يتم اعتماد الطلب ومراجعة العرض النهائي قبل السداد — تجربة طلب آمنة عبر OYO AI.'
      )
    );

    const actionFooter = el('div', 'oyo-checkout-footer');
    const placeBtn = el('button', 'oyo-btn-green-full', '✅ تأكيد وإرسال الطلب');
    placeBtn.onclick = () => {
      const created = oyoStore.placeOrder();
      if (created) {
        this.cartSubView = 'confirmed';
        this.render(true);
      }
    };
    const editBtn = el('button', 'oyo-btn-dark-sm', '🛒 السلة');
    editBtn.onclick = () => {
      this.cartSubView = 'cart';
      this.render(true);
    };
    actionFooter.append(placeBtn, editBtn);
    invoiceCard.appendChild(actionFooter);
    wrap.appendChild(invoiceCard);

    return wrap;
  }

  private buildOrderConfirmationView(): HTMLElement {
    const order = oyoStore.lastConfirmedOrder!;
    const wrap = el('div', 'oyo-confirm-wrap');

    const hero = el('div', 'oyo-confirm-hero');
    hero.append(
      el('div', 'oyo-confirm-check', '✓'),
      el('h2', '', 'تم استلام طلبك بنجاح'),
      el(
        'span',
        'oyo-confirm-num',
        `طلب #${order.orderNumber} • الحالة: ${order.productionStatus ?? 'Submitted'}`
      ),
      el('p', '', 'تم حفظ مواصفات التصميم وملف الإنتاج الهندسي SVG وجدولة التوصيل في OYO AI.')
    );
    wrap.appendChild(hero);

    const summary = el('section', 'oyo-section-card');
    summary.append(el('h3', 'oyo-sec-title', 'ملخص الطلب والتوجيه'));
    [
      ['العميل', `${order.customerName} (${order.customerPhone})`],
      ['العنوان', order.addressDetail],
      ['وسيلة السداد', order.paymentLabelAr],
      ['نطاق التوصيل', `${order.cityNameAr.split(' - ')[0]} (${order.vendorDistanceKm} كم)`],
      ['حالة دورة الإنتاج', order.productionStatus ?? 'Submitted'],
      ['الإجمالي التقديري', oyoStore.formatPrice(order.grandTotalYer)],
    ].forEach(([k, v]) => {
      const line = el('div', 'oyo-summary-line');
      line.append(el('span', '', k), el('strong', '', v));
      summary.appendChild(line);
    });

    if (order.flatSvgSnapshot) {
      const dlOrderSvgBtn = el('button', 'oyo-btn-blue-outline-sm', '📐 تحميل ملف SVG المحفوظ للطلب');
      dlOrderSvgBtn.onclick = () =>
        this.downloadSvgFile(order.flatSvgSnapshot!, `oyo-order-${order.orderNumber}.svg`);
      summary.appendChild(dlOrderSvgBtn);
    }

    const btnRow = el('div', 'oyo-confirm-actions');
    const trackBtn = el('button', 'oyo-btn-blue-full', '📦 تتبع حالة الطلب وسجل التدقيق');
    trackBtn.onclick = () => {
      this.accountPanel = 'orders';
      this.navigateTo('account');
    };
    const contBtn = el('button', 'oyo-btn-teal-outline', 'متابعة التسوق');
    contBtn.onclick = () => {
      this.cartSubView = 'cart';
      this.navigateTo('store');
    };
    btnRow.append(trackBtn, contBtn);
    summary.appendChild(btnRow);
    wrap.appendChild(summary);

    return wrap;
  }

  private buildAccountView(): HTMLElement {
    const wrap = el('div', 'oyo-account-wrap');
    const p = oyoStore.profile;
    const cityName = CITIES.find((c) => c.id === p.cityId)?.nameAr ?? p.cityId;

    // 1. Curved Blue OYO Header (Guest-safe)
    const displayName = p.name.trim() || 'زائر ضيف (بدون تسجيل)';
    const displayPhone = p.phone.trim() || 'يطلب عند إرسال الطلب';
    const blueHead = el('section', 'oyo-account-blue-head');
    const topRow = el('div', 'oyo-acc-top');
    const avatar = el('div', 'oyo-acc-avatar', (displayName[0] || 'ز'));
    const identity = el('div', 'oyo-acc-identity');
    identity.append(
      el('h2', '', displayName),
      el('small', '', `${displayPhone} • ${cityName}`),
      el('span', 'oyo-acc-segment-pill', `${p.segment} • لهجة: ${p.dialect}`)
    );
    topRow.append(avatar, identity);
    const resetAccBtn = el('button', 'oyo-acc-demo-reset', '↺ بدء جلسة ضيف جديدة');
    resetAccBtn.onclick = () => oyoStore.resetDemoData();
    blueHead.append(topRow, resetAccBtn);
    wrap.appendChild(blueHead);

    // 2. طلباتي 5-Status Bar
    const ordersStatusCard = el('section', 'oyo-section-card');
    const statusHead = el('div', 'oyo-row-between-light');
    statusHead.append(el('h3', 'oyo-sec-title', 'طلباتي'), el('small', '', `إجمالي الطلبات: ${oyoStore.orders.length}`));
    ordersStatusCard.appendChild(statusHead);

    const statusBar = el('div', 'oyo-acc-status-bar');
    const statusBuckets: Array<{ icon: string; label: string; count: number }> = [
      {
        icon: '💳',
        label: 'قيد المراجعة',
        count: oyoStore.orders.filter((o) => o.status === OrderStatus.Received).length,
      },
      {
        icon: '📦',
        label: 'تجهيز وإنتاج',
        count: oyoStore.orders.filter((o) => o.status === OrderStatus.RoutedToVendor || o.status === OrderStatus.Printing).length,
      },
      {
        icon: '🚚',
        label: 'شحن',
        count: oyoStore.orders.filter((o) => o.status === OrderStatus.OutForDelivery).length,
      },
      {
        icon: '✅',
        label: 'مكتمل',
        count: oyoStore.orders.filter((o) => o.status === OrderStatus.Delivered).length,
      },
      {
        icon: '↩️',
        label: 'مسترجع',
        count: 0,
      },
    ];
    statusBuckets.forEach((b) => {
      const tile = el('button', 'oyo-acc-status-tile');
      tile.append(
        el('span', 'oyo-acc-status-ico', b.icon),
        el('small', '', b.label),
        b.count > 0 ? el('span', 'oyo-acc-count-badge', `${b.count}`) : el('span', '', '')
      );
      tile.onclick = () => {
        this.accountPanel = 'orders';
        this.render();
      };
      statusBar.appendChild(tile);
    });
    ordersStatusCard.appendChild(statusBar);
    wrap.appendChild(ordersStatusCard);

    // 3. أدواتي 3x3 Grid (Fake coupons tool replaced by Production Studio shortcut)
    const toolsCard = el('section', 'oyo-section-card');
    toolsCard.append(el('h3', 'oyo-sec-title', 'أدواتي'));
    const toolsGrid = el('div', 'oyo-tools-3x3');
    const tools: Array<{ icon: string; label: string; onClick: () => void }> = [
      { icon: '👤', label: 'ملفي وعناويني', onClick: () => { this.accountPanel = 'profile'; this.render(); } },
      { icon: '🧾', label: 'طلباتي وفواتيري', onClick: () => { this.accountPanel = 'orders'; this.render(); } },
      { icon: '🚚', label: 'التوصيل والشحن', onClick: () => { this.accountPanel = 'orders'; this.render(); } },
      { icon: '📐', label: 'استوديو التصميم', onClick: () => this.navigateTo('customize') },
      { icon: '🤖', label: 'وكيل OYO AI', onClick: () => { this.showAiDrawer = true; this.render(); } },
      { icon: '🥽', label: 'معاينة XR', onClick: () => this.launchXrExperience() },
      { icon: '💬', label: 'دعم واتساب', onClick: () => { this.showSupportModal = true; this.render(); } },
      {
        icon: '📊',
        label: 'ذاكرة CRM',
        onClick: () => {
          this.showCrmInsights = !this.showCrmInsights;
          this.render();
        },
      },
      {
        icon: '📲',
        label: 'رابط الجوال',
        onClick: () => void this.shareMobileLink(),
      },
    ];
    tools.forEach((t) => {
      const btn = el('button', 'oyo-tool-cell');
      btn.append(el('span', 'oyo-tool-ico', t.icon), el('small', '', t.label));
      btn.onclick = t.onClick;
      toolsGrid.appendChild(btn);
    });
    toolsCard.appendChild(toolsGrid);
    wrap.appendChild(toolsCard);

    // 3b. Google Drive Cloud Workspace Card
    const driveAccCard = el('section', 'oyo-section-card oyo-drive-account-card');
    const driveHead = el('div', 'oyo-row-between-light');
    driveHead.append(
      el('h3', 'oyo-sec-title', '☁️ Google Drive — مكتبة الشعارات والتصاميم'),
      el(
        'span',
        `oyo-pf-badge ${this.driveNeedsAuth ? 'is-warn' : 'is-ok'}`,
        this.driveNeedsAuth ? 'غير متصل' : '✓ متصل'
      )
    );
    driveAccCard.appendChild(driveHead);
    if (this.driveNeedsAuth) {
      driveAccCard.append(
        el(
          'p',
          'oyo-muted-text',
          'سجّل الدخول بحساب Google للوصول إلى ملفاتك واستيراد الشعارات أو حفظ ملفات الطباعة SVG مباشرة في Google Drive.'
        ),
        this.createGoogleSignInButton(() => void this.handleDriveSignIn(false), this.driveAuthBusy)
      );
    } else {
      const userLine = el(
        'div',
        'oyo-support-meta-light',
        `الحساب المتصل: ${this.driveUser?.displayName || ''} (${this.driveUser?.email || 'Google Drive'})`
      );
      const driveAccActions = el('div', 'oyo-logo-diag-actions');
      const browseBtn = el('button', 'oyo-btn-blue-sm', '📂 تصفح ملفات Google Drive');
      browseBtn.onclick = () => void this.openDriveModal(false);
      const signOutBtn = el('button', 'oyo-btn-dark-sm', 'تسجيل الخروج');
      signOutBtn.onclick = () => void this.handleDriveLogout();
      driveAccActions.append(browseBtn, signOutBtn);
      driveAccCard.append(userLine, driveAccActions);
    }
    wrap.appendChild(driveAccCard);

    // 4. Contextual Account Sub-panel
    if (this.accountPanel === 'orders') {
      const ordersSec = el('section', 'oyo-section-card');
      ordersSec.append(el('h3', 'oyo-sec-title', 'سجل الطلبات ودورة الإنتاج (Audit Log)'));
      if (oyoStore.orders.length === 0) {
        ordersSec.append(el('p', 'oyo-muted-text', 'لا توجد طلبات حتى الآن. صمم منتجك وأرسله عند إتمام الطلب لتتبع حالته وسجل التدقيق.'));
      } else {
        oyoStore.orders.forEach((order) => {
          const card = el('div', 'oyo-order-track-card');
          const top = el('div', 'oyo-row-between-light');
          top.append(
            el('strong', '', `طلب #${order.orderNumber} (${order.productionStatus ?? order.invoiceHash})`),
            el('span', 'oyo-price-red', oyoStore.formatPrice(order.grandTotalYer))
          );
          const vendorLine = el(
            'div',
            'oyo-vendor-line',
            `🚚 توصيل OYO AI • ${order.cityNameAr.split(' - ')[0]} • ${order.vendorDistanceKm} كم • ${order.paymentLabelAr}`
          );
          const stepper = el('div', 'oyo-order-stepper');
          const currIdx = ORDER_STATUS_STEPS.findIndex((s) => s.status === order.status);
          ORDER_STATUS_STEPS.forEach((step, idx) => {
            stepper.append(
              el('div', `oyo-order-step ${idx <= currIdx ? 'is-done' : ''}`, `${step.icon} ${step.shortLabelAr}`)
            );
          });
          card.append(top, vendorLine, stepper);
          if (order.auditLog && order.auditLog.length > 0) {
            const logBox = el('div', 'oyo-audit-log-box');
            order.auditLog.slice(-3).forEach((entry) => {
              logBox.appendChild(
                el('div', 'oyo-audit-line', `• [${entry.toStatus}] ${entry.action} — ${entry.actorLabel}`)
              );
            });
            card.appendChild(logBox);
          }
          if (currIdx < ORDER_STATUS_STEPS.length - 1) {
            const advBtn = el('button', 'oyo-btn-blue-outline-sm', 'محاكاة تقدم المرحلة ←');
            advBtn.onclick = () => oyoStore.advanceOrderStatus(order.orderNumber);
            card.appendChild(advBtn);
          }
          ordersSec.appendChild(card);
        });
      }
      wrap.appendChild(ordersSec);
    } else if (this.accountPanel === 'profile' || this.accountPanel === 'addresses') {
      const editSec = el('section', 'oyo-section-card');
      editSec.append(el('h3', 'oyo-sec-title', 'بيانات العميل وعنوان التوصيل'));
      const nIn = el('input', 'oyo-input-light') as HTMLInputElement;
      nIn.id = 'oyo-prof-name';
      nIn.placeholder = 'الاسم الكامل';
      nIn.value = p.name;
      nIn.oninput = () => oyoStore.updateProfile({ name: nIn.value });

      const bIn = el('input', 'oyo-input-light') as HTMLInputElement;
      bIn.id = 'oyo-prof-biz';
      bIn.value = p.businessType;
      bIn.placeholder = 'نوع النشاط (أعراس، مطعم، كافيه، شركة...)';
      bIn.oninput = () => oyoStore.updateProfile({ businessType: bIn.value });

      const aIn = el('input', 'oyo-input-light') as HTMLInputElement;
      aIn.id = 'oyo-prof-addr';
      aIn.value = p.addressDetail;
      aIn.oninput = () => oyoStore.updateProfile({ addressDetail: aIn.value });

      editSec.append(nIn, bIn, aIn);
      wrap.appendChild(editSec);
    }

    // 5. Hidden AI CRM Intelligence + Global Benchmarks Expansion (collapsible)
    const crmToggleCard = el('section', 'oyo-section-card');
    const crmHead = el('button', 'oyo-accordion-head');
    crmHead.append(
      el('span', '', '🧠 لوحة وكيل AI المخفي + ذاكرة CRM وخارطة التوسع العالمية'),
      el('span', '', this.showCrmInsights ? '▲' : '▼')
    );
    crmHead.onclick = () => {
      this.showCrmInsights = !this.showCrmInsights;
      this.render();
    };
    crmToggleCard.appendChild(crmHead);

    if (this.showCrmInsights) {
      const crmGrid = el('div', 'oyo-crm-metrics-grid');
      [
        ['العميل المحفوظ', p.name],
        ['النشاط التجاري', p.businessType],
        ['المدينة والنطاق', cityName],
        ['اللهجة المحلية', p.dialect],
        ['المعاينات (100 ر.ي)', `${p.previewsBilledCount} (${p.previewsBilledCount * PREVIEW_FEE_YER} ر.ي)`],
        ['إجمالي الإنفاق', oyoStore.formatPrice(p.totalSpentYer)],
      ].forEach(([k, v]) => {
        const cell = el('div', 'oyo-crm-cell');
        cell.append(el('small', '', k), el('strong', '', v));
        crmGrid.appendChild(cell);
      });
      crmToggleCard.append(
        crmGrid,
        el('div', 'oyo-intent-pill', `تحليل النية الشرائية: ${p.intentSummary}`),
        el('h4', 'oyo-sub-h4', 'التحليل العالمي المُطبق في منصة OYO AI (اليمن ← الخليج):')
      );

      const benchList = el('div', 'oyo-bench-list');
      [
        ['🇨🇳 الصين (SHEIN / Alibaba C2M)', 'واجهة التسوق السريعة + تسعير الكميات المتدرج + وكيل المبيعات التفاعلي.'],
        ['🇯🇵 اليابان (Pixiv / Rakuten)', 'جودة معاينة 3D قبل الطباعة بـ 100 ر.ي لتقليل الأخطاء والمرتجعات.'],
        ['🇺🇸🇪🇺 أمريكا وأوروبا (Printify / Gelato)', 'تغطية إنتاج لا مركزية ذكية توفّر أسرع تنفيذ وأقل كلفة توصيل للعميل.'],
        ['🌍🇸🇦 أفريقيا والخليج (Jumia / Salla / Noon)', 'الدفع عند الاستلام أو التحويل البنكي بعد اعتماد عرض السعر + عملات اليمن والخليج.'],
      ].forEach(([title, desc]) => {
        const row = el('div', 'oyo-bench-row');
        row.append(el('strong', '', title), el('small', '', desc));
        benchList.appendChild(row);
      });
      crmToggleCard.appendChild(benchList);
    }
    wrap.appendChild(crmToggleCard);

    // 6. Discrete Executive Admin Control Portal (kept strictly off storefront)
    const adminDoor = el('section', 'oyo-admin-portal-door');
    const adminInfo = el('div', 'oyo-admin-door-text');
    adminInfo.append(
      el('strong', '', '🔐 بوابة إدارة المنصة (خلفية التشغيل الذكي)'),
      el('small', '', 'تشغيل وكيل جوجل والمنصات اليومي، خزنة البصمات البصرية، والتسعير الآلي ونشر الإصدارات الجديدة.')
    );
    const adminBtn = el('button', 'oyo-admin-door-btn', 'دخول لوحة الإدارة ←');
    adminBtn.onclick = () => this.navigateTo('admin');
    adminDoor.append(adminInfo, adminBtn);
    wrap.appendChild(adminDoor);

    return wrap;
  }

  private buildNewReleasesShowcase(releases: TrendScoutRecord[]): HTMLElement {
    const sec = el('section', 'oyo-new-releases-sec');
    const head = el('div', 'oyo-new-releases-head');
    const titleBox = el('div', 'oyo-nr-title-box');
    titleBox.append(
      el('span', 'oyo-nr-spark-badge', '✨ وصل حديثاً 2026'),
      el('h3', '', 'إصدارات جديدة — تصاميم عصرية بأقل سعر')
    );
    const countPill = el('span', 'oyo-nr-count-pill', `${releases.length} تصاميم حصرية`);
    head.append(titleBox, countPill);
    sec.appendChild(head);

    const rail = el('div', 'oyo-releases-rail');
    releases.forEach((rel) => {
      const card = el('article', 'oyo-release-card');
      card.onclick = () => this.openReleaseDetail(rel);

      const media = el('div', 'oyo-release-media');
      const img = el('img') as HTMLImageElement;
      img.src = renderTrendReleaseThumbnail(rel);
      img.alt = rel.productTitleAr;
      media.append(
        img,
        el('span', 'oyo-release-ribbon', rel.marketingTagAr || '✨ إصدار جديد'),
        el('span', 'oyo-release-disc-badge', `-${rel.savingsPercent}%`)
      );

      const body = el('div', 'oyo-release-body');
      const title = el('h4', 'oyo-release-title', rel.productTitleAr);
      const spec = el(
        'div',
        'oyo-release-spec',
        `📐 ${rel.fingerprint.dimensionsSpec} • ⚡ ${rel.estimatedSlaHours} ساعات`
      );
      const copy = el('p', 'oyo-release-copy', rel.marketingCopyAr);

      const swatches = el('div', 'oyo-release-swatches');
      rel.fingerprint.paletteHexes.slice(0, 4).forEach((hex) => {
        const dot = el('span', 'oyo-release-dot');
        dot.style.backgroundColor = hex;
        swatches.appendChild(dot);
      });

      const foot = el('div', 'oyo-release-foot');
      const prices = el('div', 'oyo-release-prices');
      prices.append(
        el('strong', 'oyo-price-red', oyoStore.formatPrice(rel.oyoPriceYer)),
        el('del', 'oyo-price-strike', oyoStore.formatPrice(rel.marketAvgPriceYer))
      );
      const cta = el('button', 'oyo-release-cta', 'تخصيص 3D');
      cta.onclick = (e) => {
        e.stopPropagation();
        this.openReleaseDetail(rel);
      };
      foot.append(prices, cta);

      body.append(title, spec, copy, swatches, foot);
      card.append(media, body);
      rail.appendChild(card);
    });

    sec.appendChild(rail);
    return sec;
  }

  private buildAdminView(): HTMLElement {
    return buildAdminControlPanel({
      selectedDept: this.adminSelectedDept,
      focusNote: this.adminFocusNote,
      selectedChannels: this.adminChannels,
      isRunning: this.adminRunning,
      pipelineStageLabel: this.adminPipelineStage,
      onStateChange: (patch) => {
        if (patch.selectedDept !== undefined) this.adminSelectedDept = patch.selectedDept;
        if (patch.focusNote !== undefined) this.adminFocusNote = patch.focusNote;
        if (patch.selectedChannels !== undefined) this.adminChannels = patch.selectedChannels;
        if (patch.isRunning !== undefined) this.adminRunning = patch.isRunning;
        if (patch.pipelineStageLabel !== undefined) this.adminPipelineStage = patch.pipelineStageLabel;
        this.render();
      },
      onPreviewReleaseIn3D: (release) => this.openReleaseDetail(release),
      onExitAdmin: () => this.navigateTo('store'),
    });
  }

  private buildBottomTabBar(): HTMLElement {
    const nav = el('nav', 'oyo-bottom-nav');
    const tabs: Array<{ id: MainTab; icon: string; label: string; badge?: number }> = [
      { id: 'store', icon: '🏪', label: 'متجر' },
      { id: 'categories', icon: '📑', label: 'الفئات' },
      { id: 'print', icon: '🖨️', label: 'الطباعة' },
      { id: 'cart', icon: '🛒', label: 'السلة', badge: oyoStore.cart.length },
      { id: 'account', icon: '👤', label: 'أنا' },
    ];
    tabs.forEach((t) => {
      const isAct =
        this.activeTab === t.id || (t.id === 'print' && this.activeTab === 'customize');
      const btn = el(
        'button',
        `oyo-nav-item ${isAct ? 'is-active' : ''}`
      );
      const icoWrap = el('span', 'oyo-nav-ico', t.icon);
      if (t.badge && t.badge > 0) {
        icoWrap.appendChild(el('span', 'oyo-nav-badge', `${t.badge}`));
      }
      btn.append(icoWrap, el('span', 'oyo-nav-label', t.label));
      btn.onclick = () => this.navigateTo(t.id);
      nav.appendChild(btn);
    });
    return nav;
  }

  private buildNavigationDrawer(): HTMLElement {
    const backdrop = el('div', 'oyo-drawer-backdrop');
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        this.showDrawerMenu = false;
        this.render();
      }
    };
    const drawer = el('aside', 'oyo-side-drawer');
    const head = el('div', 'oyo-drawer-head');
    head.append(el('strong', '', 'OYO AI'), el('button', 'oyo-icon-plain', '✕'));
    head.querySelector('button')!.addEventListener('click', () => {
      this.showDrawerMenu = false;
      this.render();
    });
    drawer.appendChild(head);

    [
      ['🏠 الرئيسية — المتجر', () => this.navigateTo('store')],
      ['📑 تصفح جميع الفئات', () => this.navigateTo('categories')],
      ['🖨️ مركز الطباعة المخصصة (أقسام AI)', () => this.navigateTo('print')],
      ['🎨 استوديو التخصيص 3D', () => this.navigateTo('customize')],
      ['🚚 طلباتي وتتبع التوصيل', () => { this.accountPanel = 'orders'; this.navigateTo('account'); }],
      ['🤖 وكيل المبيعات الذكي', () => { this.showDrawerMenu = false; this.showAiDrawer = true; this.render(); }],
      ['🥽 دخول الواقع المختلط XR', () => { this.showDrawerMenu = false; this.launchXrExperience(); }],
      ['👤 حسابي وطلباتي و CRM', () => { this.accountPanel = 'orders'; this.navigateTo('account'); }],
      ['📲 مشاركة رابط التجربة للهاتف', () => { this.showDrawerMenu = false; void this.shareMobileLink(); this.render(); }],
      ['🔐 لوحة تحكم الإدارة (خاص)', () => this.navigateTo('admin')],
    ].forEach(([label, fn]) => {
      const item = el('button', 'oyo-drawer-link', label as string);
      item.onclick = fn as () => void;
      drawer.appendChild(item);
    });

    backdrop.appendChild(drawer);
    return backdrop;
  }

  private buildAiAgentDrawer(): HTMLElement {
    const backdrop = el('div', 'oyo-drawer-backdrop');
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        this.showAiDrawer = false;
        this.render();
      }
    };

    const panel = el('section', 'oyo-ai-modal');
    const head = el('div', 'oyo-ai-modal-head');
    const titleWrap = el('div', '');
    titleWrap.append(
      el('strong', '', '🤖 مساعد OYO AI الذكي (رجل المبيعات والمصمم)'),
      el('small', '', `يحفظ العميل: ${oyoStore.profile.name} • ${oyoStore.profile.dialect}`)
    );
    const close = el('button', 'oyo-icon-plain', '✕');
    close.onclick = () => {
      this.showAiDrawer = false;
      this.render();
    };
    head.append(titleWrap, close);
    panel.appendChild(head);

    // Quick dialect prompt pills
    const dialects = el('div', 'oyo-dialect-chips');
    DIALECT_QUICK_PROMPTS.forEach((d) => {
      const chip = el('button', 'oyo-dialect-chip', d.labelAr);
      chip.onclick = () => void this.sendAiMessage(d.prompt);
      dialects.appendChild(chip);
    });
    panel.appendChild(dialects);

    // Chat messages
    const feed = el('div', 'oyo-ai-chat-feed');
    oyoStore.chatMessages.forEach((m) => {
      const bubble = el('div', `oyo-ai-bubble ${m.role === 'user' ? 'is-user' : 'is-bot'}`);
      if (m.dialectTag || m.demoMode) {
        const tagParts: string[] = [];
        if (m.dialectTag) tagParts.push(`لهجة: ${m.dialectTag}`);
        if (m.demoMode) tagParts.push('🧪 Demo AI');
        bubble.appendChild(el('span', 'oyo-bubble-tag', tagParts.join(' • ')));
      }
      bubble.appendChild(el('p', '', m.text));
      feed.appendChild(bubble);
    });
    if (this.aiBusy) {
      feed.appendChild(el('div', 'oyo-ai-bubble is-bot', 'جاري تحليل طلبك وتجهيز التصميم والترشيح...'));
    }
    if (this.aiError) {
      feed.appendChild(el('div', 'oyo-error-light', this.aiError));
    }
    panel.appendChild(feed);

    // Apply current AI suggestion shortcut
    if (oyoStore.customization.aiGeneratedNote) {
      const noteBar = el('div', 'oyo-ai-applied-note');
      noteBar.append(
        el('span', '', `✨ ${oyoStore.customization.aiGeneratedNote}`),
        el('button', 'oyo-btn-blue-sm', 'شاهد التصميم 3D')
      );
      noteBar.querySelector('button')!.addEventListener('click', () => {
        this.showAiDrawer = false;
        this.navigateTo('customize');
      });
      panel.appendChild(noteBar);
    }

    // Input bar
    const inputBar = el('div', 'oyo-ai-input-bar');
    const chatIn = el('input', 'oyo-input-light') as HTMLInputElement;
    chatIn.id = 'oyo-ai-drawer-input';
    chatIn.placeholder = 'تكلم بلهجتك (صنعاني، عدني، خليجي... مثلاً: اشتي دعوات عرس)';
    chatIn.value = this.chatDraft;
    chatIn.oninput = () => {
      this.chatDraft = chatIn.value;
    };
    chatIn.onkeydown = (e) => {
      if (e.key === 'Enter') void this.sendAiMessage(chatIn.value);
    };
    const sendBtn = el('button', 'oyo-btn-teal-sm', 'إرسال');
    sendBtn.disabled = this.aiBusy;
    sendBtn.onclick = () => void this.sendAiMessage(chatIn.value);
    inputBar.append(chatIn, sendBtn);
    panel.appendChild(inputBar);

    backdrop.appendChild(panel);
    return backdrop;
  }

  private buildWhatsAppSupportModal(): HTMLElement {
    const backdrop = el('div', 'oyo-drawer-backdrop');
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        this.showSupportModal = false;
        this.render();
      }
    };
    const card = el('div', 'oyo-support-modal-light');
    const head = el('div', 'oyo-row-between-light');
    head.append(el('strong', '', '💬 خدمة عملاء OYO AI'), el('button', 'oyo-icon-plain', '✕'));
    head.querySelector('button')!.addEventListener('click', () => {
      this.showSupportModal = false;
      this.render();
    });

    card.append(
      head,
      el('p', '', 'فريق التصميم وخدمة العملاء في OYO AI متاحون لمساعدتك في ضبط الألوان، الشعار، وحالة التوصيل.'),
      el('div', 'oyo-support-meta-light', '⚡ استجابة فورية عبر مساعد OYO AI الذكي على مدار الساعة')
    );
    const goAi = el('button', 'oyo-btn-teal-full', '🤖 تحدث مع المساعد الذكي الآن');
    goAi.onclick = () => {
      this.showSupportModal = false;
      this.showAiDrawer = true;
      this.render();
    };
    card.appendChild(goAi);
    backdrop.appendChild(card);
    return backdrop;
  }

  private buildGoogleDriveModal(): HTMLElement {
    const backdrop = el('div', 'oyo-drawer-backdrop');
    backdrop.onclick = (e) => {
      if (e.target === backdrop) {
        this.driveModalOpen = false;
        this.render();
      }
    };

    const modal = el('section', 'oyo-drive-modal');
    const head = el('div', 'oyo-ai-modal-head');
    const titleBox = el('div', '');
    titleBox.append(
      el('strong', '', '☁️ Google Drive — استيراد وحفظ التصاميم'),
      el(
        'small',
        '',
        this.driveNeedsAuth
          ? 'يلزم تسجيل الدخول بحساب Google للوصول إلى ملفات Drive'
          : `متصل: ${this.driveUser?.email || this.driveUser?.displayName || 'Google Drive'}`
      )
    );
    const closeBtn = el('button', 'oyo-icon-plain', '✕');
    closeBtn.onclick = () => {
      this.driveModalOpen = false;
      this.render();
    };
    head.append(titleBox, closeBtn);
    modal.appendChild(head);

    if (this.driveNeedsAuth) {
      const authBox = el('div', 'oyo-drive-auth-box');
      authBox.append(
        el(
          'p',
          'oyo-muted-text',
          'قم بتسجيل الدخول للسماح لتطبيق OYO AI باستعراض صور وشعارات Google Drive وحفظ ملفات الطباعة بموافقتك.'
        ),
        this.createGoogleSignInButton(() => void this.handleDriveSignIn(true), this.driveAuthBusy)
      );
      if (this.driveError) {
        authBox.appendChild(el('div', 'oyo-error-light', this.driveError));
      }
      modal.appendChild(authBox);
      backdrop.appendChild(modal);
      return backdrop;
    }

    // Save current design to Google Drive actions
    const saveBar = el('div', 'oyo-drive-save-bar');
    const saveSvgBtn = el(
      'button',
      'oyo-btn-teal-sm',
      this.driveBusy ? '⏳ جاري الحفظ...' : '📐 حفظ ملف الطباعة SVG في Drive'
    );
    saveSvgBtn.disabled = this.driveBusy;
    saveSvgBtn.onclick = () => void this.saveNewDesignToDrive('svg');

    const savePrevBtn = el(
      'button',
      'oyo-btn-blue-sm',
      this.driveBusy ? '⏳ جاري الحفظ...' : '🖼️ حفظ صورة المعاينة في Drive'
    );
    savePrevBtn.disabled = this.driveBusy;
    savePrevBtn.onclick = () => void this.saveNewDesignToDrive('preview');
    saveBar.append(saveSvgBtn, savePrevBtn);
    modal.appendChild(saveBar);

    // Search & filter bar
    const filterBar = el('div', 'oyo-drive-filter-bar');
    const searchIn = el('input', 'oyo-input-light') as HTMLInputElement;
    searchIn.id = 'oyo-drive-search-input';
    searchIn.placeholder = 'ابحث في ملفات Google Drive...';
    searchIn.value = this.driveSearchQuery;
    searchIn.oninput = () => {
      this.driveSearchQuery = searchIn.value;
    };
    searchIn.onkeydown = (e) => {
      if (e.key === 'Enter') void this.refreshDriveFiles();
    };

    const searchBtn = el('button', 'oyo-btn-blue-outline-sm', '🔍 بحث');
    searchBtn.onclick = () => void this.refreshDriveFiles();

    const toggleFilterBtn = el(
      'button',
      `oyo-pill-choice ${this.driveImagesOnly ? 'is-active' : ''}`,
      this.driveImagesOnly ? '🖼️ الصور والشعارات' : '📁 جميع الملفات'
    );
    toggleFilterBtn.onclick = () => {
      this.driveImagesOnly = !this.driveImagesOnly;
      void this.refreshDriveFiles();
    };

    filterBar.append(searchIn, searchBtn, toggleFilterBtn);
    modal.appendChild(filterBar);

    if (this.driveError) {
      modal.appendChild(el('div', 'oyo-error-light', this.driveError));
    }

    const listWrap = el('div', 'oyo-drive-files-list');
    if (this.driveLoading) {
      listWrap.appendChild(el('div', 'oyo-empty-state', '⏳ جاري تحميل ملفات Google Drive...'));
    } else if (this.driveFiles.length === 0) {
      listWrap.appendChild(
        el('div', 'oyo-empty-state', 'لا توجد ملفات مطابقة في Google Drive حالياً.')
      );
    } else {
      this.driveFiles.forEach((file) => {
        const row = el('div', 'oyo-drive-file-row');
        const info = el('div', 'oyo-drive-file-info');
        const isImg =
          file.mimeType.startsWith('image/') ||
          /\.(png|jpe?g|svg|webp)$/i.test(file.name);

        if (file.thumbnailLink) {
          const thumb = el('img', 'oyo-drive-file-thumb') as HTMLImageElement;
          thumb.src = file.thumbnailLink;
          thumb.alt = file.name;
          thumb.referrerPolicy = 'no-referrer';
          thumb.setAttribute('referrerpolicy', 'no-referrer');
          info.appendChild(thumb);
        } else {
          info.appendChild(el('span', 'oyo-drive-file-ico', isImg ? '🖼️' : '📄'));
        }

        const textCol = el('div', 'oyo-drive-file-meta');
        textCol.append(
          el('strong', '', file.name),
          el(
            'small',
            '',
            `${file.mimeType.replace('application/', '').replace('image/', '')}${
              file.modifiedTime
                ? ` • ${new Date(file.modifiedTime).toLocaleDateString('ar-YE')}`
                : ''
            }`
          )
        );
        info.appendChild(textCol);

        const actions = el('div', 'oyo-drive-file-actions');
        if (isImg) {
          const importBtn = el('button', 'oyo-btn-teal-sm', '📥 استيراد كشعار');
          importBtn.disabled = this.driveBusy;
          importBtn.onclick = () => void this.importLogoFromDriveFile(file);
          actions.appendChild(importBtn);
        }

        const updateBtn = el('button', 'oyo-btn-blue-outline-sm', '↻ تحديث');
        updateBtn.title = 'استبدال محتوى الملف بالتصميم الحالي (يتطلب تأكيد)';
        updateBtn.disabled = this.driveBusy;
        updateBtn.onclick = () => {
          this.driveConfirmAction = {
            type: 'overwrite',
            file,
            saveKind: file.mimeType.includes('png') ? 'preview' : 'svg',
          };
          this.render();
        };

        const delBtn = el('button', 'oyo-cart-del-btn', '🗑️ حذف');
        delBtn.disabled = this.driveBusy;
        delBtn.onclick = () => {
          this.driveConfirmAction = { type: 'delete', file };
          this.render();
        };

        actions.append(updateBtn, delBtn);
        row.append(info, actions);
        listWrap.appendChild(row);
      });
    }
    modal.appendChild(listWrap);

    const footer = el('div', 'oyo-row-between-light');
    const signOutBtn = el('button', 'oyo-btn-dark-sm', 'تسجيل الخروج من Google');
    signOutBtn.onclick = () => void this.handleDriveLogout();
    const refreshBtn = el('button', 'oyo-btn-blue-outline-sm', '🔄 تحديث القائمة');
    refreshBtn.onclick = () => void this.refreshDriveFiles();
    footer.append(refreshBtn, signOutBtn);
    modal.appendChild(footer);

    backdrop.appendChild(modal);
    return backdrop;
  }

  private buildDriveConfirmModal(): HTMLElement {
    const action = this.driveConfirmAction!;
    const backdrop = el('div', 'oyo-drawer-backdrop oyo-confirm-backdrop');
    const card = el('div', 'oyo-support-modal-light');

    const isDelete = action.type === 'delete';
    const title = isDelete
      ? '⚠️ تأكيد حذف ملف من Google Drive'
      : '⚠️ تأكيد تعديل واستبدال ملف في Google Drive';
    const message = isDelete
      ? `هل أنت متأكد من رغبتك في حذف الملف "${action.file.name}" نهائياً من Google Drive؟ لا يمكن التراجع عن هذا الإجراء.`
      : `سيتم استبدال محتوى الملف "${action.file.name}" على Google Drive بملف التصميم الحالي (${
          action.saveKind === 'preview' ? 'صورة المعاينة' : 'ملف الطباعة SVG'
        }). هل تريد المتابعة؟`;

    card.append(
      el('strong', '', title),
      el('p', '', message)
    );

    const btns = el('div', 'oyo-confirm-actions');
    const confirmBtn = el(
      'button',
      isDelete ? 'oyo-btn-danger-full' : 'oyo-btn-blue-full',
      this.driveBusy
        ? '⏳ جاري التنفيذ...'
        : isDelete
          ? 'تأكيد الحذف نهائياً'
          : 'تأكيد التحديث'
    );
    confirmBtn.disabled = this.driveBusy;
    confirmBtn.onclick = () => void this.executeConfirmedDriveAction();

    const cancelBtn = el('button', 'oyo-btn-dark-sm', 'إلغاء');
    cancelBtn.disabled = this.driveBusy;
    cancelBtn.onclick = () => {
      this.driveConfirmAction = null;
      this.render();
    };

    btns.append(confirmBtn, cancelBtn);
    card.appendChild(btns);
    backdrop.appendChild(card);
    return backdrop;
  }

  private buildVisualSearchModal(): HTMLElement {
    const backdrop = el('div', 'oyo-drawer-backdrop');
    backdrop.onclick = (e) => {
      if (e.target === backdrop && !this.visualSearchBusy) {
        this.closeVisualSearchModal();
      }
    };

    const modal = el('section', 'oyo-visual-modal');
    const head = el('div', 'oyo-ai-modal-head');
    const titleBox = el('div', '');
    titleBox.append(
      el('strong', '', '📷 البحث البصري بتصميم أو سكتش — OYO AI'),
      el('small', '', 'صوّر رسمك اليدوي أو شعارك بالكاميرا، وسيحدد الذكاء الاصطناعي القسم والمنتجات المطابقة فوراً')
    );
    const closeBtn = el('button', 'oyo-icon-plain', '✕') as HTMLButtonElement;
    closeBtn.disabled = this.visualSearchBusy;
    closeBtn.onclick = () => this.closeVisualSearchModal();
    head.append(titleBox, closeBtn);
    modal.appendChild(head);

    // Native hidden file inputs (camera capture + file upload)
    const camFileInput = document.createElement('input');
    camFileInput.type = 'file';
    camFileInput.accept = 'image/*';
    camFileInput.setAttribute('capture', 'environment');
    camFileInput.style.display = 'none';
    camFileInput.onchange = () => {
      const f = camFileInput.files?.[0];
      if (f) void this.handleVisualSearchFile(f);
    };

    const galleryFileInput = document.createElement('input');
    galleryFileInput.type = 'file';
    galleryFileInput.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/*';
    galleryFileInput.style.display = 'none';
    galleryFileInput.onchange = () => {
      const f = galleryFileInput.files?.[0];
      if (f) void this.handleVisualSearchFile(f);
    };

    if (this.visualCameraActive) {
      const camBox = el('div', 'oyo-visual-cam-box');
      const video = document.createElement('video');
      video.id = 'oyo-visual-cam-video';
      video.className = 'oyo-visual-cam-video';
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;

      const guide = el('div', 'oyo-visual-cam-guide', 'وجّه الكاميرا نحو السكتش أو التصميم');
      const camControls = el('div', 'oyo-visual-cam-controls');
      const snapBtn = el('button', 'oyo-btn-blue-full', '📸 التقاط الصورة وتحليلها بالذكاء الاصطناعي') as HTMLButtonElement;
      snapBtn.type = 'button';
      snapBtn.disabled = this.visualSearchBusy;
      snapBtn.onclick = () => void this.captureFromVisualCamera();

      const stopCamBtn = el('button', 'oyo-btn-dark-sm', 'إلغاء الكاميرا') as HTMLButtonElement;
      stopCamBtn.type = 'button';
      stopCamBtn.onclick = () => {
        this.stopVisualCamera();
        this.render();
      };

      camControls.append(snapBtn, stopCamBtn);
      camBox.append(video, guide, camControls);
      modal.appendChild(camBox);
    } else {
      const dropZone = el('div', 'oyo-visual-dropzone');
      dropZone.ondragover = (e) => {
        e.preventDefault();
        dropZone.classList.add('is-dragover');
      };
      dropZone.ondragleave = () => dropZone.classList.remove('is-dragover');
      dropZone.ondrop = (e) => {
        e.preventDefault();
        dropZone.classList.remove('is-dragover');
        const f = e.dataTransfer?.files?.[0];
        if (f) void this.handleVisualSearchFile(f);
      };

      if (this.visualSearchDraft) {
        const previewImg = el('img', 'oyo-visual-draft-img') as HTMLImageElement;
        previewImg.src = this.visualSearchDraft.originalPreviewUrl;
        previewImg.alt = 'معاينة التصميم المرفوع';
        dropZone.appendChild(previewImg);
      } else {
        dropZone.append(
          el('div', 'oyo-visual-drop-ico', '🎨'),
          el('strong', '', 'اسحب سكتشاً أو تصميماً إلى هنا، أو استخدم الكاميرا'),
          el('small', '', 'يدعم الرسومات اليدوية، شعارات المتاجر، تصاميم الأكياس والعلب (PNG / JPG / WEBP / SVG)')
        );
      }

      const btnRow = el('div', 'oyo-visual-btn-grid');
      const liveCamBtn = el('button', 'oyo-btn-blue-full', '🎥 فتح الكاميرا المباشرة') as HTMLButtonElement;
      liveCamBtn.type = 'button';
      liveCamBtn.disabled = this.visualSearchBusy;
      liveCamBtn.onclick = () => void this.startVisualCamera();

      const nativeCamBtn = el('button', 'oyo-btn-teal-sm', '📸 تصوير من كاميرا الجهاز') as HTMLButtonElement;
      nativeCamBtn.type = 'button';
      nativeCamBtn.disabled = this.visualSearchBusy;
      nativeCamBtn.onclick = () => camFileInput.click();

      const uploadBtn = el('button', 'oyo-btn-blue-outline-sm', '🖼️ اختيار صورة / سكتش') as HTMLButtonElement;
      uploadBtn.type = 'button';
      uploadBtn.disabled = this.visualSearchBusy;
      uploadBtn.onclick = () => galleryFileInput.click();

      btnRow.append(liveCamBtn, nativeCamBtn, uploadBtn);
      modal.append(dropZone, btnRow);
    }

    modal.append(camFileInput, galleryFileInput);

    // Optional context hint input
    const hintWrap = el('div', 'oyo-visual-hint-wrap');
    const hintInput = el('input', 'oyo-input-light') as HTMLInputElement;
    hintInput.id = 'oyo-visual-search-hint';
    hintInput.placeholder = 'ملاحظة اختيارية للذكاء الاصطناعي (مثلاً: هذا سكتش لكيس قهوة أو علبة عبايات)...';
    hintInput.value = this.visualSearchHint;
    hintInput.disabled = this.visualSearchBusy;
    hintInput.oninput = () => {
      this.visualSearchHint = hintInput.value;
    };
    hintInput.onkeydown = (e) => {
      if (e.key === 'Enter' && this.visualSearchDraft && !this.visualSearchBusy) {
        void this.runVisualDesignSearch();
      }
    };
    hintWrap.appendChild(hintInput);
    modal.appendChild(hintWrap);

    if (this.visualCameraError) {
      modal.appendChild(el('div', 'oyo-warning-light', this.visualCameraError));
    }

    if (this.visualSearchBusy) {
      modal.appendChild(
        el(
          'div',
          'oyo-visual-loading',
          '⏳ جاري تحليل التصميم والسكتش بالذكاء الاصطناعي وتحديد القسم والمنتجات المطابقة...'
        )
      );
    }

    if (this.visualSearchError) {
      modal.appendChild(el('div', 'oyo-error-light', this.visualSearchError));
    }

    if (this.visualSearchDraft && !this.visualCameraActive) {
      const analyzeBtn = el(
        'button',
        'oyo-btn-teal-full',
        this.visualSearchBusy ? '⏳ جاري التحليل...' : '✨ تحليل التصميم واقتراح المنتجات المطابقة'
      ) as HTMLButtonElement;
      analyzeBtn.type = 'button';
      analyzeBtn.disabled = this.visualSearchBusy;
      analyzeBtn.onclick = () => void this.runVisualDesignSearch();
      modal.appendChild(analyzeBtn);
    }

    backdrop.appendChild(modal);
    return backdrop;
  }

  public dispose() {
    this.stopVisualCamera();
    window.removeEventListener('oyo-xr-session', this.onXrEvent);
    window.removeEventListener('popstate', this.onPopState);
    this.inlinePreview?.dispose();
    this.inlinePreview = null;
    this.unsubscribe?.();
    this.unsubscribeDriveAuth?.();
    this.root.remove();
  }
}
