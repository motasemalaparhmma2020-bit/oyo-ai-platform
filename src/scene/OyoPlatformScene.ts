import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';

import { PREVIEW_FEE_YER, PRODUCTS } from '../constants.ts';
import { routeOrderToNearestVendor } from '../services/printRouter.ts';
import { oyoStore } from '../services/store.ts';
import { ProductId } from '../types.ts';
import { buildCompositeProductMesh } from './Product3DBuilder.ts';
import { ProductTextureFactory } from './ProductTextureFactory.ts';

export class OyoPlatformScene extends xb.Script {
  private textureFactory!: ProductTextureFactory;
  private productGroup = new THREE.Group();
  private turntableGroup = new THREE.Group();
  private pedestalMesh!: THREE.Mesh;
  private contactShadow!: THREE.Mesh;
  private envTexture: THREE.Texture | null = null;
  private unsubscribeStore: (() => void) | null = null;
  private lastBuiltKey = '';
  private spinPaused = false;
  private hoverPhase = 0;

  // Spatial UI references (retained elements updated directly)
  private catalogCard!: xb.UICard;
  private customizerCard!: xb.UICard;
  private productButtons = new Map<ProductId, xb.UIButton>();
  private swatchButtons: xb.UIButton[] = [];
  private qtyButtons: xb.UIButton[] = [];

  private titleText!: xb.UIText;
  private priceRatingText!: xb.UIText;
  private descText!: xb.UIText;
  private headlineInput!: xb.UITextInput;
  private previewBadgeText!: xb.UIText;
  private previewButton!: xb.UIButton;
  private addToCartButton!: xb.UIButton;
  private cartStatusText!: xb.UIText;
  private crmBadgeText!: xb.UIText;

  init() {
    this.setupStudioLighting();

    const maxAniso =
      xb.core.renderer instanceof THREE.WebGLRenderer
        ? Math.min(8, xb.core.renderer.capabilities.getMaxAnisotropy())
        : 4;
    this.textureFactory = new ProductTextureFactory(maxAniso);

    this.buildProductStage();
    this.buildSpatialCatalogCard();
    this.buildSpatialCustomizerCard();
    this.buildXrExitOverlay();

    this.syncFromStore();
    this.unsubscribeStore = oyoStore.subscribe(() => this.syncFromStore());
  }

  private setupStudioLighting() {
    const hemi = new THREE.HemisphereLight(0xfff7ed, 0x1e293b, 1.8);
    this.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.8);
    keyLight.position.set(1.8, 3.2, 2.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.4);
    rimLight.position.set(-2.0, 2.0, -1.6);
    this.add(rimLight);

    if (xb.core.renderer instanceof THREE.WebGLRenderer) {
      const pmrem = new THREE.PMREMGenerator(xb.core.renderer);
      const roomEnv = new RoomEnvironment();
      this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
      xb.core.scene.environment = this.envTexture;
      roomEnv.dispose();
      pmrem.dispose();
    }
  }

  private buildProductStage() {
    // Grounded architectural turntable pedestal at eye-comfort distance
    this.turntableGroup.position.set(0, 1.32, -1.05);
    this.turntableGroup.xb = {
      manipulation: {
        actions: {
          rotate: { axis: 'y', space: 'world' },
          scale: { minScale: 0.65, maxScale: 1.75 },
        },
      },
    };

    const pedestalGeo = new THREE.CylinderGeometry(0.28, 0.31, 0.045, 48);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.72,
      roughness: 0.28,
    });
    this.pedestalMesh = new THREE.Mesh(pedestalGeo, pedestalMat);
    this.pedestalMesh.position.set(0, -0.32, 0);
    this.pedestalMesh.receiveShadow = true;

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.285, 0.005, 12, 64),
      new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.9,
        roughness: 0.2,
      })
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.set(0, -0.296, 0);

    // Radial soft contact shadow plane directly above pedestal
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(0,0,0,0.55)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.46),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0, -0.295, 0);
    this.contactShadow.xb = { pointerEvents: 'none' };

    this.productGroup.position.set(0, -0.02, 0);
    this.turntableGroup.add(this.pedestalMesh, goldRing, this.contactShadow, this.productGroup);
    this.add(this.turntableGroup);
  }

  private buildSpatialCatalogCard() {
    const productRows = PRODUCTS.map((prod) => {
      const btn = new xb.UIButton({
        label: `${prod.nameAr} • -${prod.discountPercent}%`,
        style: {
          width: '100%',
          justifyContent: 'flex-start',
          fontSize: 13,
          paddingTop: 7,
          paddingBottom: 7,
        },
        onClick: () => {
          oyoStore.selectProduct(prod.id);
        },
      });
      this.productButtons.set(prod.id, btn);
      return btn;
    });

    this.crmBadgeText = new xb.UIText({
      text: 'العميل: زائرنا الكريم • صنعاء',
      style: {
        fontSize: 14,
        color: '#FDE68A',
        textAlign: 'center',
      },
    });

    this.catalogCard = new xb.UICard({
      size: { width: 0.56, height: 0.64 },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 10,
        padding: 18,
      },
      children: [
        new xb.UIText({
          text: 'OYO AI',
          style: { fontSize: 24, fontWeight: 'bold', textAlign: 'center' },
        }),
        this.crmBadgeText,
        new xb.UIScrollView({
          ariaLabel: 'قائمة منتجات OYO AI',
          style: {
            width: '100%',
            flexGrow: 1,
            flexBasis: 0,
            minHeight: 220,
            gap: 8,
          },
          children: productRows,
        }),
      ],
    });
    this.catalogCard.name = 'OYO Spatial Catalog';
    this.catalogCard.position.set(-0.74, 1.46, -1.12);
    this.catalogCard.rotation.y = 0.28;
    this.add(this.catalogCard);
  }

  private buildSpatialCustomizerCard() {
    this.titleText = new xb.UIText({
      text: '',
      style: { fontSize: 22, fontWeight: 'bold', textAlign: 'right' },
    });
    this.priceRatingText = new xb.UIText({
      text: '',
      style: { fontSize: 17, color: '#FBBF24', textAlign: 'right' },
    });
    this.descText = new xb.UIText({
      text: '',
      style: { fontSize: 14, opacity: 0.8, lineHeight: 1.35, textAlign: 'right' },
    });

    this.swatchButtons = Array.from({ length: 5 }, (_, idx) => {
      return new xb.UIButton({
        ariaLabel: `Color swatch ${idx + 1}`,
        label: '●',
        style: {
          flexGrow: 1,
          minWidth: 44,
          padding: 8,
          fontSize: 18,
        },
        onClick: () => {
          const prod = oyoStore.getActiveProduct();
          const sw = prod.swatches[idx];
          if (sw) {
            oyoStore.updateCustomization({
              colorHex: sw.hex,
              accentHex: sw.accentHex,
            });
          }
        },
      });
    });

    this.headlineInput = new xb.UITextInput({
      ariaLabel: 'النص المخصص على المنتج',
      placeholder: 'اكتب الاسم أو العبارة...',
      value: oyoStore.customization.headline,
      style: {
        width: '100%',
        fontSize: 16,
      },
      onInput: (value) => {
        oyoStore.updateCustomization({ headline: value });
      },
    });

    this.qtyButtons = Array.from({ length: 4 }, (_, idx) => {
      return new xb.UIButton({
        label: '100',
        style: { flexGrow: 1, fontSize: 15, padding: 8 },
        onClick: () => {
          const prod = oyoStore.getActiveProduct();
          const qty = prod.quantities[idx];
          if (qty) {
            oyoStore.updateCustomization({ quantity: qty });
          }
        },
      });
    });

    this.previewBadgeText = new xb.UIText({
      text: `معاينات الفاتورة: 0 × ${PREVIEW_FEE_YER} ر.ي`,
      style: { fontSize: 14, color: '#93C5FD', textAlign: 'center' },
    });

    this.previewButton = new xb.UIButton({
      label: `اعتماد معاينة 3D (${PREVIEW_FEE_YER} ر.ي)`,
      icon: 'visibility',
      style: { flexGrow: 1, fontSize: 15 },
      onClick: () => {
        oyoStore.requestPaidPreview();
      },
    });

    this.addToCartButton = new xb.UIButton({
      label: 'أضف للسلة',
      icon: 'shopping_cart',
      style: { flexGrow: 1, fontSize: 15 },
      onClick: () => {
        oyoStore.addCurrentToCart();
      },
    });

    this.cartStatusText = new xb.UIText({
      text: 'السلة: 0 صنف',
      style: { fontSize: 15, opacity: 0.85, textAlign: 'center' },
    });

    this.customizerCard = new xb.UICard({
      size: { width: 0.62, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 12,
        padding: 18,
      },
      children: [
        this.titleText,
        this.priceRatingText,
        this.descText,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 8 },
          children: this.swatchButtons,
        }),
        this.headlineInput,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 8 },
          children: this.qtyButtons,
        }),
        this.previewBadgeText,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 10 },
          children: [this.previewButton, this.addToCartButton],
        }),
        this.cartStatusText,
      ],
    });
    this.customizerCard.name = 'OYO Spatial Customizer';
    this.customizerCard.position.set(0.76, 1.46, -1.12);
    this.customizerCard.rotation.y = -0.28;
    this.add(this.customizerCard);
  }

  private buildXrExitOverlay() {
    const overlay = new xb.UIOverlay({
      appearance: 'none',
      style: {
        position: 'absolute',
        top: 16,
        right: 16,
      },
      children: [new xb.UIExitButton()],
    });
    overlay.name = 'XR Exit Overlay';
    this.add(overlay);
  }

  private syncFromStore() {
    const prod = oyoStore.getActiveProduct();
    const cust = oyoStore.customization;

    this.textureFactory.update(cust);

    // Rebuild 3D geometry only if product type or primary mesh color changed
    const buildKey = `${cust.productId}|${cust.colorHex}|${cust.accentHex}`;
    if (buildKey !== this.lastBuiltKey) {
      buildCompositeProductMesh(this.productGroup, cust, this.textureFactory.texture);
      this.lastBuiltKey = buildKey;
    }

    // Update Spatial Catalog highlights
    for (const [pid, btn] of this.productButtons.entries()) {
      const active = pid === prod.id;
      btn.style.backgroundColor = active ? 'rgba(234, 179, 8, 0.28)' : 'rgba(255, 255, 255, 0.08)';
      btn.style.borderColor = active ? '#FACC15' : 'transparent';
      btn.style.borderWidth = active ? 2 : 0;
    }

    this.crmBadgeText.text = `العميل: ${oyoStore.profile.name} • ${oyoStore.profile.businessType}`;

    // Update Spatial Customizer texts
    this.titleText.text = prod.nameAr;
    const unitPriceStr = oyoStore.formatPrice(oyoStore.getCurrentUnitPriceYer());
    const subtotalStr = oyoStore.formatPrice(oyoStore.getCurrentSubtotalYer());
    const unitLabel = prod.unitLabelAr || 'قطعة';
    this.priceRatingText.text = `★ ${prod.rating} (${prod.reviewsCount}) • ${unitPriceStr}/${unitLabel} • الإجمالي: ${subtotalStr}`;
    this.descText.text = prod.descriptionAr;

    if (this.headlineInput.value !== cust.headline && !this.headlineInput.focused) {
      this.headlineInput.value = cust.headline;
    }

    // Update swatch buttons
    this.swatchButtons.forEach((btn, idx) => {
      const sw = prod.swatches[idx];
      if (!sw) {
        btn.visible = false;
        return;
      }
      btn.visible = true;
      btn.style.backgroundColor = sw.hex;
      const isSelected = sw.hex.toLowerCase() === cust.colorHex.toLowerCase();
      btn.style.borderColor = isSelected ? '#FACC15' : '#94A3B8';
      btn.style.borderWidth = isSelected ? 3 : 1;
      btn.style.color = sw.accentHex;
    });

    // Update quantity buttons
    this.qtyButtons.forEach((btn, idx) => {
      const q = prod.quantities[idx];
      if (!q) {
        btn.visible = false;
        return;
      }
      btn.visible = true;
      btn.label = `${q}`;
      const isSelected = q === cust.quantity;
      btn.style.backgroundColor = isSelected
        ? 'rgba(234, 179, 8, 0.35)'
        : 'rgba(255, 255, 255, 0.1)';
    });

    const route = routeOrderToNearestVendor(
      oyoStore.profile.cityId,
      oyoStore.cart.length > 0 ? oyoStore.cart : [prod.id],
      oyoStore.deliverySpeed,
      oyoStore.customCoords
    );
    this.previewBadgeText.text = `معاينات الفاتورة الحالية: ${oyoStore.profile.previewsUnsettledCount} × ${PREVIEW_FEE_YER} ر.ي = ${oyoStore.formatPrice(oyoStore.getUnsettledPreviewFeeYer())}`;
    this.cartStatusText.text = `السلة: ${oyoStore.cart.length} صنف (${oyoStore.formatPrice(oyoStore.getCartSubtotalYer())}) • التوصيل: ${route.city.nameAr.split(' - ')[0]} (${route.distanceKm} كم / ${route.estimatedDeliveryHours}س)`;
  }

  onXRSessionStarted() {
    window.dispatchEvent(new CustomEvent('oyo-xr-session', { detail: { active: true } }));
  }

  onSimulatorStarted() {
    window.dispatchEvent(new CustomEvent('oyo-xr-session', { detail: { active: true } }));
  }

  onXRSessionEnded() {
    window.dispatchEvent(new CustomEvent('oyo-xr-session', { detail: { active: false } }));
  }

  onObjectManipulate(event: xb.ManipulationEvent) {
    if (event.owner === this.turntableGroup) {
      this.spinPaused = event.phase === 'start' || event.phase === 'update';
    }
  }

  update() {
    const dt = xb.getDeltaTime();
    if (!this.spinPaused) {
      this.productGroup.rotation.y += dt * 0.35;
      this.hoverPhase += dt * 1.4;
      const targetY = Math.sin(this.hoverPhase) * 0.012 - 0.02;
      this.productGroup.position.y = THREE.MathUtils.damp(
        this.productGroup.position.y,
        targetY,
        6,
        dt
      );
    }
  }

  dispose() {
    this.unsubscribeStore?.();
    this.textureFactory?.dispose();
    this.envTexture?.dispose();
    this.pedestalMesh?.geometry?.dispose();
    (this.pedestalMesh?.material as THREE.Material | undefined)?.dispose();
    this.contactShadow?.geometry?.dispose();
    (this.contactShadow?.material as THREE.Material | undefined)?.dispose();
  }
}
