import * as THREE from 'three';
import { PRODUCTS } from '../constants.ts';
import { CustomizationState, ProductId, ProductShape3D } from '../types.ts';

function disposeGroupContents(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
  group.clear();
}

export function buildCompositeProductMesh(
  targetGroup: THREE.Group,
  state: CustomizationState,
  printTexture: THREE.Texture
): void {
  disposeGroupContents(targetGroup);

  const primaryColor = new THREE.Color(state.colorHex);
  const accentColor = new THREE.Color(state.accentHex);

  const goldOrAccentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.82,
    roughness: 0.22,
  });

  const prod = PRODUCTS.find((p) => p.id === state.productId);
  const shape: ProductShape3D | ProductId = prod?.shape3d ?? state.productId;

  switch (shape) {
    case ProductId.WeddingBag: {
      // 1. Glossy gusseted bag body
      const bagMat = new THREE.MeshPhysicalMaterial({
        color: primaryColor,
        roughness: 0.28,
        metalness: 0.05,
        clearcoat: 0.65,
      });
      const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.09), bagMat);
      bagBody.castShadow = true;

      // 2. White side gusset accents
      const gussetMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.6,
      });
      const leftGusset = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.415, 0.088), gussetMat);
      leftGusset.position.x = -0.158;
      const rightGusset = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.415, 0.088), gussetMat);
      rightGusset.position.x = 0.158;

      // 3. Die-cut reinforced handle frame at top
      const handleCut = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.036, 0.095),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
      );
      handleCut.position.set(0, 0.165, 0);

      // 4. Front high-res printed graphic face
      const frontPrint = new THREE.Mesh(
        new THREE.PlaneGeometry(0.295, 0.36),
        new THREE.MeshPhysicalMaterial({
          map: printTexture,
          roughness: 0.26,
          clearcoat: 0.6,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      frontPrint.position.set(0, -0.015, 0.047);

      const backPrint = frontPrint.clone();
      backPrint.position.set(0, -0.015, -0.047);
      backPrint.rotation.y = Math.PI;

      targetGroup.add(bagBody, leftGusset, rightGusset, handleCut, frontPrint, backPrint);
      break;
    }

    case ProductId.FabricBag: {
      // Matte organic cotton canvas tote bag with twin woven straps & bottom gusset
      const canvasMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.92,
        metalness: 0.02,
      });
      const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.39, 0.11), canvasMat);
      bagBody.castShadow = true;

      const stitchTrimMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.85,
        metalness: 0.05,
      });
      const topCuff = new THREE.Mesh(new THREE.BoxGeometry(0.344, 0.024, 0.114), stitchTrimMat);
      topCuff.position.set(0, 0.184, 0);

      // Front & Back twin woven cotton shoulder straps
      for (const zOffset of [0.042, -0.042]) {
        const strapCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.085, 0.18, zOffset),
          new THREE.Vector3(-0.075, 0.28, zOffset),
          new THREE.Vector3(0, 0.315, zOffset),
          new THREE.Vector3(0.075, 0.28, zOffset),
          new THREE.Vector3(0.085, 0.18, zOffset),
        ]);
        const strap = new THREE.Mesh(
          new THREE.TubeGeometry(strapCurve, 24, 0.011, 10, false),
          canvasMat
        );
        strap.castShadow = true;
        targetGroup.add(strap);
      }

      const frontPrint = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.31),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.78,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      frontPrint.position.set(0, -0.015, 0.057);

      const backPrint = frontPrint.clone();
      backPrint.position.set(0, -0.015, -0.057);
      backPrint.rotation.y = Math.PI;

      targetGroup.add(bagBody, topCuff, frontPrint, backPrint);
      break;
    }

    case ProductId.WeddingCard: {
      const cardMat = new THREE.MeshStandardMaterial({
        map: printTexture,
        roughness: 0.72,
        metalness: 0.05,
      });
      const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.008), cardMat);
      cardMesh.position.set(0, 0.02, 0.015);
      cardMesh.castShadow = true;

      const frameMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.332, 0.452, 0.004),
        goldOrAccentMat
      );
      frameMesh.position.set(0, 0.02, 0.01);
      frameMesh.castShadow = true;

      const envMat = new THREE.MeshStandardMaterial({
        color: primaryColor.clone().offsetHSL(0, 0, -0.08),
        roughness: 0.85,
        metalness: 0.02,
      });
      const envelope = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.42, 0.01), envMat);
      envelope.position.set(-0.07, -0.02, -0.025);
      envelope.rotation.z = 0.08;
      envelope.castShadow = true;

      const seal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.034, 0.012, 24),
        goldOrAccentMat
      );
      seal.rotation.x = Math.PI / 2;
      seal.position.set(-0.14, -0.11, -0.016);

      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.354, 0.024, 0.014),
        goldOrAccentMat
      );
      ribbon.position.set(-0.07, -0.11, -0.025);
      ribbon.rotation.z = 0.08;

      targetGroup.add(envelope, ribbon, seal, frameMesh, cardMesh);
      break;
    }

    case ProductId.TShirt: {
      const fabricMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.88,
        metalness: 0.02,
      });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.09), fabricMat);
      torso.castShadow = true;

      const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.17, 18), fabricMat);
      leftSleeve.rotation.z = 0.85;
      leftSleeve.position.set(-0.21, 0.13, 0);
      leftSleeve.castShadow = true;

      const rightSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.048, 0.17, 18),
        fabricMat
      );
      rightSleeve.rotation.z = -0.85;
      rightSleeve.position.set(0.21, 0.13, 0);
      rightSleeve.castShadow = true;

      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.068, 0.014, 12, 28),
        new THREE.MeshStandardMaterial({
          color: accentColor,
          roughness: 0.75,
          metalness: 0.05,
        })
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.22, 0.005);

      const printMat = new THREE.MeshStandardMaterial({
        map: printTexture,
        roughness: 0.45,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const printPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.26), printMat);
      printPlane.position.set(0, 0.03, 0.047);

      const backPrintPlane = printPlane.clone();
      backPrintPlane.position.set(0, 0.03, -0.047);
      backPrintPlane.rotation.y = Math.PI;

      targetGroup.add(torso, leftSleeve, rightSleeve, collar, printPlane, backPrintPlane);
      break;
    }

    case ProductId.Mug: {
      const ceramicMat = new THREE.MeshPhysicalMaterial({
        color: primaryColor,
        roughness: 0.14,
        metalness: 0.05,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
      });

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.26, 40), ceramicMat);
      body.castShadow = true;

      const coffee = new THREE.Mesh(
        new THREE.CylinderGeometry(0.102, 0.102, 0.01, 32),
        new THREE.MeshStandardMaterial({ color: 0x2c1810, roughness: 0.2, metalness: 0.1 })
      );
      coffee.position.y = 0.122;

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.008, 12, 40), goldOrAccentMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.13;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.11, 0.08, 0),
        new THREE.Vector3(0.19, 0.075, 0),
        new THREE.Vector3(0.2, 0.0, 0),
        new THREE.Vector3(0.19, -0.075, 0),
        new THREE.Vector3(0.108, -0.08, 0),
      ]);
      const handle = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.016, 12, false), ceramicMat);
      handle.castShadow = true;

      const wrapMat = new THREE.MeshPhysicalMaterial({
        map: printTexture,
        roughness: 0.18,
        clearcoat: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const wrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1165, 0.1115, 0.21, 40, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
        wrapMat
      );
      wrap.rotation.y = Math.PI / 2;

      targetGroup.add(body, coffee, rim, handle, wrap);
      break;
    }

    case ProductId.Sticker: {
      const sheet = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.38, 0.006),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9, metalness: 0.0 })
      );
      sheet.castShadow = true;

      const stickerDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.008, 48),
        new THREE.MeshPhysicalMaterial({
          map: printTexture,
          roughness: 0.18,
          metalness: 0.08,
          clearcoat: 0.9,
        })
      );
      stickerDisc.rotation.x = Math.PI / 2;
      stickerDisc.position.set(0, 0, 0.008);

      const miniBadge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.008, 32),
        goldOrAccentMat
      );
      miniBadge.rotation.x = Math.PI / 2;
      miniBadge.position.set(0.125, 0.125, 0.008);

      targetGroup.add(sheet, stickerDisc, miniBadge);
      break;
    }

    case ProductId.BusinessCard: {
      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.04, 0.25),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 })
      );
      tray.position.set(0, -0.11, 0);
      tray.castShadow = true;

      const stackMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.55,
        metalness: 0.1,
      });
      for (let i = 0; i < 4; i++) {
        const layer = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.006, 0.19), stackMat);
        layer.position.set(0, -0.08 + i * 0.008, 0);
        layer.rotation.y = (i - 1.5) * 0.04;
        targetGroup.add(layer);
      }

      const frontCard = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.21, 0.006),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.4,
          metalness: 0.15,
        })
      );
      frontCard.position.set(0, 0.04, 0.04);
      frontCard.rotation.x = -0.18;
      frontCard.castShadow = true;

      const edgeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.368, 0.218, 0.003), goldOrAccentMat);
      edgeTrim.position.set(0, 0.04, 0.036);
      edgeTrim.rotation.x = -0.18;

      targetGroup.add(tray, edgeTrim, frontCard);
      break;
    }

    case ProductId.InvoiceBook: {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.42, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 })
      );
      pad.castShadow = true;

      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.324, 0.045, 0.046), goldOrAccentMat);
      spine.position.set(0, 0.195, 0);

      const topSheet = new THREE.Mesh(
        new THREE.PlaneGeometry(0.31, 0.38),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.7,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      topSheet.position.set(0, -0.015, 0.022);

      for (const sx of [-0.1, 0, 0.1]) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.014, 0.004, 8, 16),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 })
        );
        ring.position.set(sx, 0.215, 0.01);
        targetGroup.add(ring);
      }

      targetGroup.add(pad, spine, topSheet);
      break;
    }

    case 'abaya-box': {
      // Luxury flat apparel box (angled nicely to display top lid + ribbon + beveled base)
      const baseMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.52,
        metalness: 0.04,
      });
      const baseBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.29), baseMat);
      baseBox.castShadow = true;

      const lidLip = new THREE.Mesh(
        new THREE.BoxGeometry(0.412, 0.032, 0.302),
        new THREE.MeshPhysicalMaterial({
          color: primaryColor,
          roughness: 0.35,
          clearcoat: 0.45,
        })
      );
      lidLip.position.set(0, 0.042, 0);
      lidLip.castShadow = true;

      const ribbonBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.106, 0.308),
        goldOrAccentMat
      );
      ribbonBand.position.set(-0.12, 0.008, 0);

      const lidPrint = new THREE.Mesh(
        new THREE.PlaneGeometry(0.39, 0.28),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.36,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      lidPrint.rotation.x = -Math.PI / 2;
      lidPrint.position.set(0, 0.059, 0);

      const boxWrap = new THREE.Group();
      boxWrap.add(baseBox, lidLip, ribbonBand, lidPrint);
      boxWrap.rotation.x = 0.48;
      boxWrap.position.y = -0.02;
      targetGroup.add(boxWrap);
      break;
    }

    case 'shipping-carton': {
      // Sturdy corrugated white e-commerce shipping box with lid crease, corner trim, and print face
      const cartonMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.72,
        metalness: 0.02,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.24), cartonMat);
      body.castShadow = true;

      const lidSeam = new THREE.Mesh(
        new THREE.BoxGeometry(0.366, 0.02, 0.246),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 })
      );
      lidSeam.position.set(0, 0.115, 0);

      const tapeStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.246, 0.246),
        goldOrAccentMat
      );
      tapeStrip.position.set(0, 0.004, 0);

      const frontFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.33, 0.21),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.65,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      frontFace.position.set(0, -0.005, 0.121);

      const topLabel = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.2),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.65,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      topLabel.rotation.x = -Math.PI / 2;
      topLabel.position.set(0, 0.127, 0);

      const cartonWrap = new THREE.Group();
      cartonWrap.add(body, lidSeam, tapeStrip, frontFace, topLabel);
      cartonWrap.rotation.x = 0.22;
      targetGroup.add(cartonWrap);
      break;
    }

    case 'paper-bag': {
      // Luxury cardboard retail bag with folded side gussets, reinforced cuff & twin twisted cord handles
      const paperMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.55,
        metalness: 0.04,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.13), paperMat);
      body.castShadow = true;

      const gussetMat = new THREE.MeshStandardMaterial({
        color: primaryColor.clone().offsetHSL(0, 0, -0.08),
        roughness: 0.7,
      });
      const leftFold = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.355, 0.08), gussetMat);
      leftFold.position.set(-0.168, 0, 0);
      const rightFold = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.355, 0.08), gussetMat);
      rightFold.position.set(0.168, 0, 0);

      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.344, 0.022, 0.134), goldOrAccentMat);
      cuff.position.set(0, 0.172, 0);

      for (const zOff of [0.042, -0.042]) {
        const cordCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.075, 0.175, zOff),
          new THREE.Vector3(-0.068, 0.265, zOff),
          new THREE.Vector3(0, 0.295, zOff),
          new THREE.Vector3(0.068, 0.265, zOff),
          new THREE.Vector3(0.075, 0.175, zOff),
        ]);
        const cord = new THREE.Mesh(
          new THREE.TubeGeometry(cordCurve, 22, 0.0085, 10, false),
          goldOrAccentMat
        );
        cord.castShadow = true;
        targetGroup.add(cord);
      }

      const frontPrint = new THREE.Mesh(
        new THREE.PlaneGeometry(0.305, 0.31),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.45,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      frontPrint.position.set(0, -0.012, 0.067);

      const backPrint = frontPrint.clone();
      backPrint.position.set(0, -0.012, -0.067);
      backPrint.rotation.y = Math.PI;

      targetGroup.add(body, leftFold, rightFold, cuff, frontPrint, backPrint);
      break;
    }

    case 'dress-cover': {
      // Hanging garment protector bag (160x70 proportion) with metal hanger hook & center zip
      const fabricMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.82,
        metalness: 0.03,
      });
      const garmentBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.46, 0.045), fabricMat);
      garmentBody.position.set(0, -0.02, 0);
      garmentBody.castShadow = true;

      const shoulderBar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 0.25, 16),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.22 })
      );
      shoulderBar.rotation.z = Math.PI / 2;
      shoulderBar.position.set(0, 0.215, 0);

      const hook = new THREE.Mesh(
        new THREE.TorusGeometry(0.025, 0.005, 10, 24, Math.PI * 1.45),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.18 })
      );
      hook.position.set(0, 0.252, 0);

      const zipperTrack = new THREE.Mesh(
        new THREE.BoxGeometry(0.009, 0.455, 0.049),
        goldOrAccentMat
      );
      zipperTrack.position.set(0, -0.02, 0);

      const printBadge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.34),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.72,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      printBadge.position.set(0, 0.0, 0.025);

      targetGroup.add(garmentBody, shoulderBar, hook, zipperTrack, printBadge);
      break;
    }

    case 'oud-box': {
      // Luxury oud & misbah drawer presentation box with inner velvet sponge tray & glossy lid
      const outerTray = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.095, 0.26),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 })
      );
      outerTray.position.set(0, -0.03, 0);
      outerTray.castShadow = true;

      const velvetInsert = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.075, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95 })
      );
      velvetInsert.position.set(0.035, -0.015, 0);

      const oudBottleCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.026, 0.055, 24),
        goldOrAccentMat
      );
      oudBottleCap.position.set(0.08, 0.03, 0);

      const lidSleeve = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.105, 0.265),
        new THREE.MeshPhysicalMaterial({
          color: primaryColor,
          roughness: 0.2,
          clearcoat: 0.85,
        })
      );
      lidSleeve.position.set(-0.04, 0.01, 0);
      lidSleeve.castShadow = true;

      const lidArt = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.24),
        new THREE.MeshPhysicalMaterial({
          map: printTexture,
          roughness: 0.2,
          clearcoat: 0.8,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      lidArt.rotation.x = -Math.PI / 2;
      lidArt.position.set(-0.04, 0.064, 0);

      const oudWrap = new THREE.Group();
      oudWrap.add(outerTray, velvetInsert, oudBottleCap, lidSleeve, lidArt);
      oudWrap.rotation.x = 0.52;
      targetGroup.add(oudWrap);
      break;
    }

    case 'woven-label': {
      // Folded woven satin fabric garment label with stitched hem ends
      const fabricMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.88,
        metalness: 0.02,
      });
      const labelStrip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.014), fabricMat);
      labelStrip.castShadow = true;

      const leftFold = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.024), goldOrAccentMat);
      leftFold.position.set(-0.19, 0, -0.004);
      const rightFold = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.024), goldOrAccentMat);
      rightFold.position.set(0.19, 0, -0.004);

      const frontWeave = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.145),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.8,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      frontWeave.position.set(0, 0, 0.008);

      targetGroup.add(labelStrip, leftFold, rightFold, frontWeave);
      break;
    }

    case 'leather-logo': {
      // Stitched leather abaya patch with metallic corner rivets & embossed graphic face
      const leatherMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.65,
        metalness: 0.08,
      });
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.022), leatherMat);
      patch.castShadow = true;

      const stitchFrame = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.19, 0.012), goldOrAccentMat);
      stitchFrame.position.set(0, 0, -0.002);

      for (const [rx, ry] of [
        [-0.155, 0.065],
        [0.155, 0.065],
        [-0.155, -0.065],
        [0.155, -0.065],
      ]) {
        const rivet = new THREE.Mesh(
          new THREE.CylinderGeometry(0.009, 0.009, 0.026, 16),
          goldOrAccentMat
        );
        rivet.rotation.x = Math.PI / 2;
        rivet.position.set(rx, ry, 0.002);
        targetGroup.add(rivet);
      }

      const patchFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.33, 0.16),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          roughness: 0.55,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      patchFace.position.set(0, 0, 0.012);

      targetGroup.add(stitchFrame, patch, patchFace);
      break;
    }

    case 'metal-logo': {
      // Brushed cast-metal abaya plaque with polished bevel edge & engraved top face
      const metalFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.17, 0.024),
        new THREE.MeshStandardMaterial({
          color: accentColor,
          metalness: 0.92,
          roughness: 0.18,
        })
      );
      metalFrame.castShadow = true;

      for (const sx of [-0.15, 0.15]) {
        const pin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.01, 0.01, 0.028, 16),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 })
        );
        pin.rotation.x = Math.PI / 2;
        pin.position.set(sx, 0, 0.003);
        targetGroup.add(pin);
      }

      const facePlate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.335, 0.15),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          metalness: 0.82,
          roughness: 0.22,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      );
      facePlate.position.set(0, 0, 0.013);

      targetGroup.add(metalFrame, facePlate);
      break;
    }

    case 'ribbon-roll': {
      // Wound satin/fabric ribbon spool (15m roll) + unfurling printed ribbon tail
      const spoolMat = new THREE.MeshPhysicalMaterial({
        color: primaryColor,
        roughness: 0.3,
        clearcoat: 0.65,
      });
      const spoolOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.075, 40), spoolMat);
      spoolOuter.rotation.z = Math.PI / 2;
      spoolOuter.position.set(-0.04, 0.02, 0);
      spoolOuter.castShadow = true;

      const coreTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.062, 0.062, 0.082, 32),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 })
      );
      coreTube.rotation.z = Math.PI / 2;
      coreTube.position.set(-0.04, 0.02, 0);

      const trimRing = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.005, 10, 40), goldOrAccentMat);
      trimRing.rotation.y = Math.PI / 2;
      trimRing.position.set(-0.002, 0.02, 0);

      const ribbonTail = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.075, 0.005),
        new THREE.MeshPhysicalMaterial({
          map: printTexture,
          roughness: 0.28,
          clearcoat: 0.6,
        })
      );
      ribbonTail.position.set(0.08, -0.1, 0.04);
      ribbonTail.rotation.y = -0.25;
      ribbonTail.rotation.x = -0.2;
      ribbonTail.castShadow = true;

      targetGroup.add(spoolOuter, coreTube, trimRing, ribbonTail);
      break;
    }

    case ProductId.Billboard:
    default: {
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.88,
        roughness: 0.26,
      });

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.035, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.05 })
      );
      plinth.position.set(0, -0.22, 0);

      for (const px of [-0.16, 0.16]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 16), steelMat);
        post.position.set(px, -0.05, -0.02);
        targetGroup.add(post);
      }

      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.29, 0.04), steelMat);
      cabinet.position.set(0, 0.11, 0);
      cabinet.castShadow = true;

      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(0.51, 0.26),
        new THREE.MeshStandardMaterial({
          map: printTexture,
          emissiveMap: printTexture,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.35,
          roughness: 0.25,
        })
      );
      face.position.set(0, 0.11, 0.022);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.016, 0.06), goldOrAccentMat);
      hood.position.set(0, 0.265, 0.03);

      targetGroup.add(plinth, cabinet, face, hood);
      break;
    }
  }
}
