import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { CustomizationState } from '../types.ts';
import { buildCompositeProductMesh } from './Product3DBuilder.ts';
import { ProductTextureFactory } from './ProductTextureFactory.ts';

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class InlineProductPreview {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textureFactory: ProductTextureFactory;
  private turntableGroup = new THREE.Group();
  private productGroup = new THREE.Group();
  private envTexture: THREE.Texture;
  private pedestalMesh: THREE.Mesh;
  private contactShadow: THREE.Mesh;
  private resizeObserver: ResizeObserver;

  private lastBuiltKey = '';
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();

  private isDragging = false;
  private dragLastX = 0;
  private dragLastY = 0;
  private targetRotY = -0.25;
  private targetRotX = 0.08;
  private currentRotY = -0.25;
  private currentRotX = 0.08;
  private autoSpinPausedUntil = 0;
  private spinEnabled = true;

  constructor(container: HTMLElement, initialState: CustomizationState) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'oyo-inline-3d-canvas';

    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xffffff);

    const width = Math.max(240, this.container.clientWidth || 360);
    const height = Math.max(220, this.container.clientHeight || 280);
    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 20);
    this.camera.position.set(0, 0.16, 1.05);
    this.camera.lookAt(0, 0, 0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envTexture;
    roomEnv.dispose();
    pmrem.dispose();

    // Balanced 3-point pure-white studio lighting rig (keeps white products crisp on #FFFFFF)
    const hemi = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.45);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(1.6, 2.6, 2.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcbd5e1, 1.35);
    rimLight.position.set(-1.8, 1.5, -1.6);
    this.scene.add(rimLight);

    // Subtle matte studio pedestal & soft contact shadow on pure white backdrop
    const pedGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.024, 48);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.45,
      metalness: 0.05,
    });
    this.pedestalMesh = new THREE.Mesh(pedGeo, pedMat);
    this.pedestalMesh.position.set(0, -0.27, 0);
    this.pedestalMesh.receiveShadow = true;

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.25)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0, -0.255, 0);

    this.turntableGroup.add(this.pedestalMesh, this.contactShadow, this.productGroup);
    this.scene.add(this.turntableGroup);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textureFactory = new ProductTextureFactory(maxAniso);
    this.update(initialState);

    this.renderer.setSize(width, height, false);
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.scheduleNextTick();
  }

  public setViewMode(mode: 'front' | 'back' | '360'): void {
    if (this.disposed) return;
    if (mode === 'front') {
      this.spinEnabled = false;
      this.targetRotY = 0;
      this.targetRotX = 0.05;
    } else if (mode === 'back') {
      this.spinEnabled = false;
      this.targetRotY = Math.PI;
      this.targetRotX = 0.05;
    } else {
      this.spinEnabled = true;
      this.autoSpinPausedUntil = 0;
    }
  }

  public update(state: CustomizationState): void {
    if (this.disposed) return;
    this.textureFactory.update(state);

    const buildKey = `${state.productId}|${state.colorHex}|${state.accentHex}`;
    if (buildKey !== this.lastBuiltKey) {
      buildCompositeProductMesh(this.productGroup, state, this.textureFactory.texture);
      this.lastBuiltKey = buildKey;
    }
  }

  private bindPointerEvents() {
    const canvas = this.renderer.domElement;

    canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.autoSpinPausedUntil = performance.now() + 2500;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.targetRotY += dx * 0.012;
      this.targetRotX = THREE.MathUtils.clamp(this.targetRotX + dy * 0.008, -0.45, 0.55);
      this.autoSpinPausedUntil = performance.now() + 2500;
    });

    const stopDrag = () => {
      this.isDragging = false;
    };
    canvas.addEventListener('pointerup', stopDrag);
    canvas.addEventListener('pointercancel', stopDrag);
  }

  private handleResize() {
    if (this.disposed) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.spinEnabled && !this.isDragging && now > this.autoSpinPausedUntil) {
      this.targetRotY += dt * 0.42;
    }

    this.currentRotY = THREE.MathUtils.damp(this.currentRotY, this.targetRotY, 8, dt);
    this.currentRotX = THREE.MathUtils.damp(this.currentRotX, this.targetRotX, 8, dt);

    this.productGroup.rotation.y = this.currentRotY;
    this.turntableGroup.rotation.x = this.currentRotX;

    // Skip rendering if host element is currently detached / hidden
    if (this.container.isConnected && this.container.clientWidth > 0) {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.scheduleNextTick());
    } else {
      this.scheduleNextTick();
    }
  };

  private scheduleNextTick() {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.tick);
  }

  private afterDraw(cb: () => void) {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.textureFactory.dispose();
    this.envTexture.dispose();
    this.pedestalMesh.geometry.dispose();
    (this.pedestalMesh.material as THREE.Material).dispose();
    this.contactShadow.geometry.dispose();
    (this.contactShadow.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
