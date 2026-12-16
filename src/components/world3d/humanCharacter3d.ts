import * as THREE from 'three';
import type {
  HumanAnimationState,
  HumanAvatarConfig,
  HumanFacePresetId,
  HumanHairStyleId,
} from '../../types/game';
import {
  clampHumanProportions,
  getFacePresetMeta,
  getModernEquipmentById,
  getSkinToneSwatch,
} from '../../data/humanCharacterData';
import {
  createAthleticFabricTexture,
  createHumanEyeTexture,
  createHumanSkinTexture,
  createStudioFloorShadowTexture,
} from './humanTextures3d';

export interface HumanCharacter3DRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  chest: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  hairSwingPivot: THREE.Group;
  shoulderL: THREE.Group;
  elbowL: THREE.Group;
  shoulderR: THREE.Group;
  elbowR: THREE.Group;
  hipL: THREE.Group;
  kneeL: THREE.Group;
  hipR: THREE.Group;
  kneeR: THREE.Group;
  groundShadow?: THREE.Mesh;
}

export interface HumanCharacter3DInstance {
  root: THREE.Group;
  rig: HumanCharacter3DRig;
  updateConfig: (config: HumanAvatarConfig) => void;
  setAnimation: (state: HumanAnimationState) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function createSculptedCraniumGeometry(
  faceId: HumanFacePresetId,
  gender: HumanAvatarConfig['genderPresentation']
): THREE.BufferGeometry {
  const face = getFacePresetMeta(faceId);
  const geom = new THREE.SphereGeometry(0.106, 28, 24);
  const pos = geom.attributes.position;
  const gJawFactor = gender === 'masculine' ? 1.04 : gender === 'feminine' ? 0.91 : 0.97;
  const jawScale = face.jawWidth * gJawFactor;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Subtle cranial elongation vertically & depth front-to-back
    y *= 1.19;
    z *= 1.07;

    // Forehead & upper skull slightly narrower toward crown
    if (y > 0.03) {
      const t = Math.min(1, (y - 0.03) / 0.09);
      x *= 1 - t * 0.07;
    }

    // Cheekbones sculpting around middle-front
    if (y > -0.025 && y < 0.03 && z > 0.02) {
      x *= 0.96 + 0.04 * face.cheekProminence;
      z += 0.005 * face.cheekProminence;
    }

    // Lower jaw & chin taper
    if (y < -0.01) {
      const t = Math.min(1, Math.abs(y + 0.01) / 0.11);
      const widthTaper = 1 - t * (0.38 - (jawScale - 0.95) * 0.18);
      x *= Math.max(0.54, widthTaper);
      if (z > 0) {
        // Gentle chin projection
        z += Math.sin(t * Math.PI * 0.65) * 0.012;
      } else {
        // Taper back of jaw smoothly into neck/occiput
        z *= 1 - t * 0.18;
      }
      y -= t * 0.012;
    }

    // Slight facial plane flattening around eyes & brow
    if (z > 0.07 && y > -0.015 && y < 0.045 && Math.abs(x) < 0.055) {
      z = 0.07 + (z - 0.07) * 0.72;
    }

    pos.setXYZ(i, x, y, z);
  }
  geom.computeVertexNormals();
  return geom;
}

function createContouredLimbGeometry(
  topR: number,
  midR: number,
  botR: number,
  length: number,
  segments = 16
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(topR * 0.85, 0),
    new THREE.Vector2(topR, -length * 0.14),
    new THREE.Vector2(midR, -length * 0.45),
    new THREE.Vector2(midR * 0.92, -length * 0.72),
    new THREE.Vector2(botR, -length * 0.95),
    new THREE.Vector2(botR * 0.82, -length),
  ];
  const geom = new THREE.LatheGeometry(pts, segments);
  geom.computeVertexNormals();
  return geom;
}

function createTorsoSculptGeometry(
  chestW: number,
  chestD: number,
  waistW: number,
  waistD: number,
  hipW: number,
  hipD: number,
  height: number
): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(1, 1, height, 24, 14, false);
  geom.translate(0, height / 2, 0);
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, y / height));

    let rx: number;
    let rz: number;
    if (t < 0.36) {
      // Hips -> Waist
      const k = t / 0.36;
      const smooth = k * k * (3 - 2 * k);
      rx = THREE.MathUtils.lerp(hipW, waistW, smooth);
      rz = THREE.MathUtils.lerp(hipD, waistD, smooth);
    } else if (t < 0.86) {
      // Waist -> Chest / Upper Torso
      const k = (t - 0.36) / 0.5;
      const smooth = k * k * (3 - 2 * k);
      rx = THREE.MathUtils.lerp(waistW, chestW, smooth);
      rz = THREE.MathUtils.lerp(waistD, chestD, smooth);
    } else {
      // Shoulder taper cleanly into clavicle/neck
      const k = (t - 0.86) / 0.14;
      rx = THREE.MathUtils.lerp(chestW, chestW * 0.52, k);
      rz = THREE.MathUtils.lerp(chestD, chestD * 0.65, k);
    }

    // Subtle chest pectoral / lumbar curve offset on front (+Z) vs back (-Z)
    const frontFactor = z > 0 && t > 0.5 && t < 0.85 ? 1.07 : 1.0;
    pos.setXYZ(i, x * rx, y, z * rz * frontFactor);
  }
  geom.computeVertexNormals();
  return geom;
}

function addHairStyleMeshes(
  hairRoot: THREE.Group,
  swingPivot: THREE.Group,
  style: HumanHairStyleId,
  hairMat: THREE.Material,
  bandMat: THREE.Material,
  track: <T extends { dispose: () => void }>(item: T) => T
) {
  // Base cranial hair cap shared across styles for seamless scalp coverage
  const scalpGeom = track(new THREE.SphereGeometry(0.111, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.62));
  scalpGeom.scale(1.01, 1.14, 1.08);
  const scalp = new THREE.Mesh(scalpGeom, hairMat);
  scalp.position.set(0, 0.015, -0.008);
  scalp.castShadow = true;
  hairRoot.add(scalp);

  if (style === 'buzz_clean') {
    scalp.scale.set(0.995, 1.11, 1.055);
    return;
  }

  if (style === 'fade_short') {
    const topGeom = track(new THREE.BoxGeometry(0.15, 0.045, 0.165, 4, 2, 4));
    const topMesh = new THREE.Mesh(topGeom, hairMat);
    topMesh.position.set(0, 0.112, 0.004);
    topMesh.rotation.x = 0.08;
    // Softly round vertices
    const p = topGeom.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vz = p.getZ(i);
      p.setY(i, p.getY(i) - (vx * vx + vz * vz) * 2.2);
    }
    topGeom.computeVertexNormals();
    hairRoot.add(topMesh);
    return;
  }

  if (style === 'textured_quiff') {
    const waveGeom = track(new THREE.SphereGeometry(0.068, 16, 14));
    waveGeom.scale(1.12, 0.66, 1.38);
    const wave = new THREE.Mesh(waveGeom, hairMat);
    wave.position.set(0, 0.118, 0.036);
    wave.rotation.x = -0.24;
    hairRoot.add(wave);

    const crestGeom = track(new THREE.SphereGeometry(0.052, 14, 12));
    crestGeom.scale(0.95, 0.6, 1.15);
    const crest = new THREE.Mesh(crestGeom, hairMat);
    crest.position.set(0.015, 0.125, -0.005);
    hairRoot.add(crest);
    return;
  }

  if (style === 'sleek_bob') {
    const sideGeom = track(new THREE.CapsuleGeometry(0.032, 0.145, 8, 12));
    for (const dir of [-1, 1]) {
      const side = new THREE.Mesh(sideGeom, hairMat);
      side.position.set(dir * 0.095, -0.015, 0.004);
      side.rotation.z = dir * -0.14;
      side.rotation.x = -0.06;
      hairRoot.add(side);
    }
    const backGeom = track(new THREE.CylinderGeometry(0.102, 0.112, 0.16, 16, 1, false, Math.PI * 0.65, Math.PI * 0.7));
    const back = new THREE.Mesh(backGeom, hairMat);
    back.position.set(0, -0.015, -0.015);
    hairRoot.add(back);
    return;
  }

  if (style === 'high_ponytail') {
    const tie = new THREE.Mesh(track(new THREE.TorusGeometry(0.025, 0.007, 8, 18)), bandMat);
    tie.position.set(0, 0.088, -0.102);
    tie.rotation.x = 0.8;
    hairRoot.add(tie);

    swingPivot.position.set(0, 0.088, -0.105);
    const tailGeom = track(createContouredLimbGeometry(0.026, 0.035, 0.012, 0.24, 14));
    const tail = new THREE.Mesh(tailGeom, hairMat);
    tail.rotation.x = 0.34;
    swingPivot.add(tail);
    return;
  }

  if (style === 'athletic_bun') {
    const bun = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 16, 14)), hairMat);
    bun.position.set(0, 0.132, -0.055);
    hairRoot.add(bun);
    const tie = new THREE.Mesh(track(new THREE.TorusGeometry(0.044, 0.006, 8, 20)), bandMat);
    tie.position.set(0, 0.118, -0.048);
    tie.rotation.x = Math.PI * 0.42;
    hairRoot.add(tie);
    return;
  }

  if (style === 'wavy_medium') {
    const lockGeom = track(new THREE.CapsuleGeometry(0.028, 0.13, 6, 10));
    const offsets = [
      [-0.085, 0.01, 0.02, -0.22],
      [0.085, 0.01, 0.02, 0.22],
      [-0.068, -0.015, -0.065, -0.12],
      [0.068, -0.015, -0.065, 0.12],
      [0, -0.02, -0.095, 0],
    ];
    for (const [ox, oy, oz, rz] of offsets) {
      const m = new THREE.Mesh(lockGeom, hairMat);
      m.position.set(ox, oy, oz);
      m.rotation.z = rz;
      hairRoot.add(m);
    }
    const frontWave = new THREE.Mesh(track(new THREE.SphereGeometry(0.052, 14, 12)), hairMat);
    frontWave.scale.set(1.4, 0.55, 0.9);
    frontWave.position.set(0, 0.114, 0.042);
    hairRoot.add(frontWave);
    return;
  }

  // braided_locs
  swingPivot.position.set(0, 0.04, -0.05);
  const locGeom = track(new THREE.CapsuleGeometry(0.013, 0.19, 5, 8));
  for (let i = -3; i <= 3; i++) {
    const angle = i * 0.26;
    const loc = new THREE.Mesh(locGeom, hairMat);
    loc.position.set(Math.sin(angle) * 0.086, -0.065 - Math.abs(i) * 0.005, -Math.cos(angle) * 0.052);
    loc.rotation.z = -i * 0.06;
    loc.rotation.x = 0.16;
    swingPivot.add(loc);
  }
}

export function buildHumanCharacter3D(initialConfig: HumanAvatarConfig): HumanCharacter3DInstance {
  let activeConfig = { ...initialConfig, proportions: clampHumanProportions(initialConfig.proportions) };
  let animState: HumanAnimationState = 'idle';

  const root = new THREE.Group();
  root.name = 'ModernHumanAvatar';

  const hips = new THREE.Group();
  const torso = new THREE.Group();
  const chest = new THREE.Group();
  const neckGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  const hairRoot = new THREE.Group();
  const hairSwingPivot = new THREE.Group();

  const shoulderL = new THREE.Group();
  const elbowL = new THREE.Group();
  const shoulderR = new THREE.Group();
  const elbowR = new THREE.Group();

  const hipL = new THREE.Group();
  const kneeL = new THREE.Group();
  const hipR = new THREE.Group();
  const kneeR = new THREE.Group();

  hips.add(torso, hipL, hipR);
  torso.add(chest);
  chest.add(neckGroup, shoulderL, shoulderR);
  neckGroup.add(headGroup);
  headGroup.add(hairRoot, hairSwingPivot);
  shoulderL.add(elbowL);
  shoulderR.add(elbowR);
  hipL.add(kneeL);
  hipR.add(kneeR);
  root.add(hips);

  let dynamicDisposables: Array<{ dispose: () => void }> = [];
  const disposeDynamic = () => {
    for (const d of dynamicDisposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    dynamicDisposables = [];
  };

  const clearGroupChildren = (g: THREE.Group, preserve: THREE.Object3D[] = []) => {
    const toRemove = g.children.filter(c => !preserve.includes(c));
    for (const c of toRemove) g.remove(c);
  };

  const assembleGeometry = (cfg: HumanAvatarConfig) => {
    disposeDynamic();
    const track = <T extends { dispose: () => void }>(item: T): T => {
      dynamicDisposables.push(item);
      return item;
    };

    clearGroupChildren(hips, [torso, hipL, hipR]);
    clearGroupChildren(torso, [chest]);
    clearGroupChildren(chest, [neckGroup, shoulderL, shoulderR]);
    clearGroupChildren(neckGroup, [headGroup]);
    clearGroupChildren(headGroup, [hairRoot, hairSwingPivot]);
    clearGroupChildren(hairRoot);
    clearGroupChildren(hairSwingPivot);
    clearGroupChildren(shoulderL, [elbowL]);
    clearGroupChildren(elbowL);
    clearGroupChildren(shoulderR, [elbowR]);
    clearGroupChildren(elbowR);
    clearGroupChildren(hipL, [kneeL]);
    clearGroupChildren(kneeL);
    clearGroupChildren(hipR, [kneeR]);
    clearGroupChildren(kneeR);

    const props = clampHumanProportions(cfg.proportions);
    const skin = getSkinToneSwatch(cfg.skinToneId);
    const face = getFacePresetMeta(cfg.facePresetId);

    const topItem = getModernEquipmentById(cfg.topId, 'top') || getModernEquipmentById('top_perf_tee', 'top')!;
    const jacketItem = cfg.jacketId && cfg.jacketId !== 'jacket_none' ? getModernEquipmentById(cfg.jacketId, 'jacket') : undefined;
    const bottomItem = getModernEquipmentById(cfg.bottomId, 'bottom') || getModernEquipmentById('bottom_joggers_slate', 'bottom')!;
    const shoesItem = getModernEquipmentById(cfg.shoesId, 'shoes') || getModernEquipmentById('shoes_carbon_runner', 'shoes')!;
    const glovesItem = cfg.glovesId && cfg.glovesId !== 'gloves_none' ? getModernEquipmentById(cfg.glovesId, 'gloves') : undefined;

    const gMasc = cfg.genderPresentation === 'masculine' ? 1 : cfg.genderPresentation === 'feminine' ? 0 : 0.5;
    const shoulderHalf = THREE.MathUtils.lerp(0.168, 0.205, gMasc) * props.buildScale;
    const chestW = THREE.MathUtils.lerp(0.138, 0.168, gMasc) * props.buildScale;
    const chestD = THREE.MathUtils.lerp(0.098, 0.11, gMasc) * (0.96 + (props.athleticismScale - 1) * 0.35);
    const waistW = THREE.MathUtils.lerp(0.105, 0.128, gMasc) * (0.94 + (props.buildScale - 1) * 0.45);
    const waistD = THREE.MathUtils.lerp(0.082, 0.094, gMasc);
    const hipW = THREE.MathUtils.lerp(0.152, 0.142, gMasc) * (0.95 + (props.buildScale - 1) * 0.4);
    const hipD = THREE.MathUtils.lerp(0.105, 0.098, gMasc);

    const torsoH = 0.46 * props.heightScale;
    const legUpperL = 0.41 * props.heightScale;
    const legLowerL = 0.39 * props.heightScale;
    const armUpperL = 0.275 * props.heightScale;
    const armLowerL = 0.255 * props.heightScale;
    const hipY = legUpperL + legLowerL + 0.068;

    hips.position.set(0, hipY, 0);
    torso.position.set(0, 0.015, 0);
    chest.position.set(0, torsoH * 0.62, 0);
    neckGroup.position.set(0, torsoH * 0.38, 0);
    headGroup.position.set(0, 0.125, 0.008);

    // Textures & PBR Materials
    const skinTex = track(createHumanSkinTexture(skin.baseHex, skin.shadowHex));
    const skinMat = track(
      new THREE.MeshPhysicalMaterial({
        map: skinTex,
        roughness: 0.56,
        metalness: 0.0,
        clearcoat: 0.08,
        clearcoatRoughness: 0.65,
        sheen: 0.28,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color(skin.shadowHex),
      })
    );

    const lipMat = track(
      new THREE.MeshPhysicalMaterial({
        color: skin.lipHex,
        roughness: 0.42,
        clearcoat: 0.18,
      })
    );

    const eyeTex = track(createHumanEyeTexture(cfg.eyeColorHex || '#38251A'));
    const eyeMat = track(
      new THREE.MeshPhysicalMaterial({
        map: eyeTex,
        roughness: 0.12,
        metalness: 0,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
      })
    );

    const hairMat = track(
      new THREE.MeshPhysicalMaterial({
        color: cfg.hairColorHex || '#17191F',
        roughness: 0.58,
        metalness: 0.05,
        sheen: 0.45,
        sheenRoughness: 0.48,
        sheenColor: new THREE.Color('#ffffff'),
      })
    );

    const topTex = createAthleticFabricTexture(
      topItem.primaryHex,
      topItem.secondaryHex,
      topItem.accentHex,
      topItem.meshStyle === 'hoodie' ? 'fleece' : topItem.meshStyle === 'tank' ? 'mesh' : 'knit'
    );
    track(topTex.map);
    track(topTex.bumpMap);
    const topMat = track(
      new THREE.MeshStandardMaterial({
        map: topTex.map,
        bumpMap: topTex.bumpMap,
        bumpScale: 0.004,
        roughness: 0.78,
        metalness: 0.04,
      })
    );

    const topAccentMat = track(
      new THREE.MeshStandardMaterial({
        color: topItem.accentHex,
        emissive: topItem.accentHex,
        emissiveIntensity: 0.28,
        roughness: 0.35,
        metalness: 0.4,
      })
    );

    const bottomTex = createAthleticFabricTexture(
      bottomItem.primaryHex,
      bottomItem.secondaryHex,
      bottomItem.accentHex,
      bottomItem.meshStyle === 'track_pants' ? 'ripstop' : 'knit'
    );
    track(bottomTex.map);
    track(bottomTex.bumpMap);
    const bottomMat = track(
      new THREE.MeshStandardMaterial({
        map: bottomTex.map,
        bumpMap: bottomTex.bumpMap,
        bumpScale: 0.004,
        roughness: 0.8,
        metalness: 0.04,
      })
    );

    const bottomAccentMat = track(
      new THREE.MeshStandardMaterial({
        color: bottomItem.accentHex,
        emissive: bottomItem.accentHex,
        emissiveIntensity: 0.22,
        roughness: 0.4,
      })
    );

    const jacketTex = jacketItem
      ? createAthleticFabricTexture(jacketItem.primaryHex, jacketItem.secondaryHex, jacketItem.accentHex, 'ripstop')
      : null;
    if (jacketTex) {
      track(jacketTex.map);
      track(jacketTex.bumpMap);
    }
    const jacketMat = jacketItem && jacketTex
      ? track(
          new THREE.MeshStandardMaterial({
            map: jacketTex.map,
            bumpMap: jacketTex.bumpMap,
            bumpScale: 0.004,
            roughness: 0.62,
            metalness: 0.1,
          })
        )
      : null;
    const jacketAccentMat = jacketItem
      ? track(
          new THREE.MeshStandardMaterial({
            color: jacketItem.accentHex,
            emissive: jacketItem.accentHex,
            emissiveIntensity: 0.35,
            roughness: 0.3,
            metalness: 0.45,
          })
        )
      : null;

    const shoeUpperMat = track(
      new THREE.MeshStandardMaterial({
        color: shoesItem.primaryHex,
        roughness: 0.68,
        metalness: 0.06,
      })
    );
    const shoeSoleMat = track(
      new THREE.MeshStandardMaterial({
        color: shoesItem.secondaryHex,
        roughness: 0.45,
        metalness: 0.05,
      })
    );
    const shoeAccentMat = track(
      new THREE.MeshStandardMaterial({
        color: shoesItem.accentHex,
        emissive: shoesItem.accentHex,
        emissiveIntensity: 0.32,
        roughness: 0.35,
      })
    );

    // 1. TORSO & APPAREL SHELL
    const topExpand = topItem.meshStyle === 'hoodie' ? 1.08 : 1.035;
    const torsoMesh = new THREE.Mesh(
      track(
        createTorsoSculptGeometry(
          chestW * topExpand,
          chestD * topExpand,
          waistW * topExpand,
          waistD * topExpand,
          hipW * 1.02,
          hipD * 1.02,
          torsoH
        )
      ),
      topMat
    );
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    torso.add(torsoMesh);

    // Collar + chest seam accent
    const collarRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.064, 0.01, 10, 24)),
      topItem.meshStyle === 'hoodie' ? topMat : topAccentMat
    );
    collarRing.position.set(0, torsoH - 0.004, 0.01);
    collarRing.rotation.x = Math.PI * 0.46;
    torso.add(collarRing);

    if (topItem.meshStyle === 'hoodie') {
      const hoodRest = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.085, 0.025, 10, 20, Math.PI * 1.25)),
        topMat
      );
      hoodRest.position.set(0, torsoH + 0.005, -0.022);
      hoodRest.rotation.set(Math.PI * 0.68, 0, Math.PI * 0.875);
      torso.add(hoodRest);
      // Drawstrings
      const strGeom = track(new THREE.CylinderGeometry(0.0035, 0.0035, 0.09, 6));
      for (const s of [-0.022, 0.022]) {
        const str = new THREE.Mesh(strGeom, topAccentMat);
        str.position.set(s, torsoH - 0.06, chestD + 0.01);
        torso.add(str);
      }
    } else {
      // Subtle athletic chest bar
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(chestW * 0.55, 0.008, 0.008)), topAccentMat);
      bar.position.set(0, torsoH * 0.72, chestD * topExpand + 0.005);
      torso.add(bar);
    }

    // Optional outer Jacket shell
    if (jacketItem && jacketMat && jacketAccentMat) {
      const jExpand = topExpand + 0.065;
      const jacketShell = new THREE.Mesh(
        track(
          createTorsoSculptGeometry(
            chestW * jExpand,
            chestD * jExpand,
            waistW * jExpand,
            waistD * jExpand,
            hipW * 1.07,
            hipD * 1.07,
            torsoH * 0.96
          )
        ),
        jacketMat
      );
      jacketShell.position.y = 0.01;
      jacketShell.castShadow = true;
      torso.add(jacketShell);

      // High athletic jacket collar
      const jCollar = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.072, 0.076, 0.048, 20, 1, true)),
        jacketMat
      );
      jCollar.position.set(0, torsoH + 0.008, 0);
      torso.add(jCollar);

      // Front zipper track + luminous trim
      const zip = new THREE.Mesh(track(new THREE.BoxGeometry(0.01, torsoH * 0.9, 0.012)), jacketAccentMat);
      zip.position.set(0, torsoH * 0.49, chestD * jExpand + 0.002);
      torso.add(zip);
    }

    // 2. PELVIS / SHORTS OR JOGGERS HIPS
    const pelvis = new THREE.Mesh(
      track(createContouredLimbGeometry(hipW * 1.02, hipW * 1.04, hipW * 0.88, 0.13, 20)),
      bottomMat
    );
    pelvis.scale.set(1, 1, hipD / hipW);
    pelvis.position.set(0, 0.045, 0);
    hips.add(pelvis);

    // 3. NECK & DETAILED HUMAN HEAD
    const neckMesh = new THREE.Mesh(
      track(createContouredLimbGeometry(0.048, 0.045, 0.052, 0.105, 16)),
      skinMat
    );
    neckMesh.position.set(0, 0.085, 0);
    neckGroup.add(neckMesh);

    const cranium = new THREE.Mesh(
      track(createSculptedCraniumGeometry(cfg.facePresetId, cfg.genderPresentation)),
      skinMat
    );
    cranium.castShadow = true;
    cranium.receiveShadow = true;
    headGroup.add(cranium);

    // Ears
    const earGeom = track(new THREE.SphereGeometry(0.02, 10, 10));
    earGeom.scale(0.45, 1.15, 0.72);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeom, skinMat);
      ear.position.set(side * 0.103, 0.002, -0.006);
      ear.rotation.z = side * -0.1;
      headGroup.add(ear);
    }

    // Nose bridge & tip
    const noseBridge = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.008, 0.026, 4, 8)), skinMat);
    noseBridge.position.set(0, -0.003, 0.095);
    noseBridge.rotation.x = -0.22;
    headGroup.add(noseBridge);
    const noseTip = new THREE.Mesh(track(new THREE.SphereGeometry(0.011, 10, 10)), skinMat);
    noseTip.scale.set(1.15, 0.85, 1.0);
    noseTip.position.set(0, -0.016, 0.104);
    headGroup.add(noseTip);

    // Eyes + Eyelids + Brows
    const eyeRadius = 0.0125 * face.eyeScale;
    const eyeGeom = track(new THREE.SphereGeometry(eyeRadius, 14, 12));
    const lidGeom = track(new THREE.SphereGeometry(eyeRadius * 1.08, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42));
    const browGeom = track(new THREE.CapsuleGeometry(0.0038 * face.browStrength, 0.026, 4, 6));
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeom, eyeMat);
      eye.position.set(side * 0.032, 0.013, 0.087);
      // Orient UV center of SphereGeometry (+X -> +Z or -pi/2 on Y) so iris points forward (+Z)
      eye.rotation.y = -Math.PI / 2;
      headGroup.add(eye);

      const lid = new THREE.Mesh(lidGeom, skinMat);
      lid.position.set(side * 0.032, 0.015, 0.087);
      lid.rotation.x = -0.18;
      headGroup.add(lid);

      const brow = new THREE.Mesh(browGeom, hairMat);
      brow.position.set(side * 0.033, 0.033, 0.092);
      brow.rotation.z = Math.PI / 2 + side * -0.08;
      headGroup.add(brow);
    }

    // Lips / Mouth
    const upperLip = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.0045 * face.lipFullness, 0.024, 4, 8)),
      lipMat
    );
    upperLip.position.set(0, -0.041, 0.09);
    upperLip.rotation.z = Math.PI / 2;
    headGroup.add(upperLip);
    const lowerLip = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.0048 * face.lipFullness, 0.018, 4, 8)),
      lipMat
    );
    lowerLip.position.set(0, -0.047, 0.088);
    lowerLip.rotation.z = Math.PI / 2;
    headGroup.add(lowerLip);

    // Hairstyle
    addHairStyleMeshes(hairRoot, hairSwingPivot, cfg.hairStyleId, hairMat, topAccentMat, track);

    // 4. ARMS, SLEEVES, GLOVES & WRIST ACCESSORIES
    const hasLongSleeves =
      Boolean(jacketItem) ||
      topItem.meshStyle === 'hoodie' ||
      topItem.meshStyle === 'compression';
    const isShortSleeve = !hasLongSleeves && topItem.meshStyle === 'tee';
    const armThick = (0.044 + (props.athleticismScale - 1) * 0.022) * props.buildScale;

    for (const isLeft of [true, false]) {
      const sign = isLeft ? -1 : 1;
      const shGroup = isLeft ? shoulderL : shoulderR;
      const elGroup = isLeft ? elbowL : elbowR;

      shGroup.position.set(sign * (shoulderHalf + 0.015), torsoH * 0.28, 0);
      elGroup.position.set(0, -armUpperL, 0);

      // Deltoid cap
      const deltoidMat = jacketMat || (topItem.meshStyle === 'tank' ? skinMat : topMat);
      const deltoid = new THREE.Mesh(track(new THREE.SphereGeometry(armThick * 1.15, 14, 12)), deltoidMat);
      shGroup.add(deltoid);

      // Upper arm
      const upperArmMat =
        jacketMat || (hasLongSleeves ? topMat : isShortSleeve ? topMat : skinMat);
      const upperArm = new THREE.Mesh(
        track(createContouredLimbGeometry(armThick * 1.06, armThick * 0.96, armThick * 0.84, armUpperL, 14)),
        upperArmMat
      );
      upperArm.castShadow = true;
      shGroup.add(upperArm);

      if (isShortSleeve && !jacketItem) {
        // Expose lower half of bicep as skin under t-shirt sleeve
        const sleeveEnd = new THREE.Mesh(
          track(createContouredLimbGeometry(armThick * 0.96, armThick * 0.88, armThick * 0.83, armUpperL * 0.45, 14)),
          skinMat
        );
        sleeveEnd.position.y = -armUpperL * 0.55;
        shGroup.add(sleeveEnd);
      }

      // Forearm
      const forearmMat = jacketMat || (topItem.meshStyle === 'hoodie' ? topMat : skinMat);
      const forearm = new THREE.Mesh(
        track(createContouredLimbGeometry(armThick * 0.84, armThick * 0.78, armThick * 0.62, armLowerL, 14)),
        forearmMat
      );
      forearm.castShadow = true;
      elGroup.add(forearm);

      // Hand + Thumb silhouette
      const handMat = glovesItem?.meshStyle === 'full' ? topMat : skinMat;
      const palm = new THREE.Mesh(track(new THREE.BoxGeometry(0.038, 0.072, 0.052)), handMat);
      palm.position.set(0, -armLowerL - 0.036, 0.004);
      elGroup.add(palm);
      const thumb = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.009, 0.025, 4, 6)), handMat);
      thumb.position.set(sign * -0.02, -armLowerL - 0.025, 0.024);
      thumb.rotation.x = 0.45;
      elGroup.add(thumb);

      if (glovesItem) {
        const gMat = track(
          new THREE.MeshStandardMaterial({
            color: glovesItem.primaryHex,
            roughness: 0.55,
            metalness: 0.08,
          })
        );
        const gAcc = track(
          new THREE.MeshStandardMaterial({
            color: glovesItem.accentHex,
            emissive: glovesItem.accentHex,
            emissiveIntensity: 0.25,
          })
        );
        const wrap = new THREE.Mesh(track(new THREE.BoxGeometry(0.043, 0.048, 0.057)), gMat);
        wrap.position.set(0, -armLowerL - 0.022, 0.004);
        elGroup.add(wrap);
        const strap = new THREE.Mesh(track(new THREE.TorusGeometry(armThick * 0.68, 0.006, 6, 16)), gAcc);
        strap.position.set(0, -armLowerL + 0.008, 0);
        strap.rotation.x = Math.PI / 2;
        elGroup.add(strap);
      }
    }

    // 5. LEGS, BOTTOMS & MODERN ATHLETIC SNEAKERS
    const thighThick = (0.074 + (props.athleticismScale - 1) * 0.024) * props.buildScale;
    const calfThick = (0.052 + (props.athleticismScale - 1) * 0.018) * props.buildScale;
    const isShorts = bottomItem.meshStyle === 'shorts';
    const isTrackPants = bottomItem.meshStyle === 'track_pants';

    for (const isLeft of [true, false]) {
      const sign = isLeft ? -1 : 1;
      const hGroup = isLeft ? hipL : hipR;
      const kGroup = isLeft ? kneeL : kneeR;

      hGroup.position.set(sign * (hipW * 0.52), -0.02, 0);
      kGroup.position.set(0, -legUpperL, 0);

      // Thigh
      const thigh = new THREE.Mesh(
        track(createContouredLimbGeometry(thighThick, thighThick * 0.88, calfThick * 1.02, legUpperL, 16)),
        bottomMat
      );
      thigh.castShadow = true;
      hGroup.add(thigh);

      if (isShorts) {
        // Expose lower half of thigh/knee as skin
        const skinKnee = new THREE.Mesh(
          track(createContouredLimbGeometry(thighThick * 0.82, calfThick * 1.02, calfThick * 0.96, legUpperL * 0.42, 14)),
          skinMat
        );
        skinKnee.position.y = -legUpperL * 0.58;
        hGroup.add(skinKnee);
      }

      // Calf / Lower leg
      const calfMat = isShorts ? skinMat : bottomMat;
      const calf = new THREE.Mesh(
        track(createContouredLimbGeometry(calfThick * 0.96, calfThick * 0.98, 0.036, legLowerL, 16)),
        calfMat
      );
      calf.castShadow = true;
      kGroup.add(calf);

      if (!isShorts) {
        // Jogger / Track cuff
        const cuff = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.04, 0.038, 0.032, 14)),
          bottomAccentMat
        );
        cuff.position.y = -legLowerL + 0.018;
        kGroup.add(cuff);
      }

      if (isTrackPants) {
        const stripe = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.008, legUpperL * 0.94, 0.012)),
          bottomAccentMat
        );
        stripe.position.set(sign * thighThick * 0.92, -legUpperL * 0.48, 0);
        hGroup.add(stripe);
        const stripeLow = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.008, legLowerL * 0.92, 0.012)),
          bottomAccentMat
        );
        stripeLow.position.set(sign * calfThick * 0.92, -legLowerL * 0.48, 0);
        kGroup.add(stripeLow);
      }

      // Modern Sneaker Assembly
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -legLowerL, 0.025);
      kGroup.add(shoeGroup);

      // Midsole wedge
      const midsole = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.088, 0.032, 0.215)),
        shoeSoleMat
      );
      midsole.position.set(0, -0.044, 0.022);
      midsole.castShadow = true;
      shoeGroup.add(midsole);

      // Knit sneaker upper
      const upper = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.082, 0.056, 0.185)),
        shoeUpperMat
      );
      upper.position.set(0, -0.012, 0.012);
      upper.castShadow = true;
      shoeGroup.add(upper);

      // Toe cap bevel
      const toe = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.041, 12, 10)),
        shoeUpperMat
      );
      toe.scale.set(1.0, 0.62, 1.35);
      toe.position.set(0, -0.022, 0.095);
      shoeGroup.add(toe);

      // High-top collar when applicable + Heel accent pod
      if (shoesItem.meshStyle === 'hightop') {
        const collar = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.046, 0.046, 0.055, 14)),
          shoeUpperMat
        );
        collar.position.set(0, 0.026, -0.022);
        shoeGroup.add(collar);
      }

      const heelAccent = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.086, 0.014, 0.048)),
        shoeAccentMat
      );
      heelAccent.position.set(0, -0.032, -0.055);
      shoeGroup.add(heelAccent);
    }

    // 6. MODERN ACCESSORIES
    const accSet = new Set(cfg.accessoryIds || []);
    const techDarkMat = track(
      new THREE.MeshStandardMaterial({ color: '#141B24', roughness: 0.35, metalness: 0.6 })
    );

    if (accSet.has('acc_smartwatch_cyan')) {
      const band = new THREE.Mesh(track(new THREE.TorusGeometry(armThick * 0.66, 0.006, 8, 18)), techDarkMat);
      band.position.set(0, -armLowerL + 0.028, 0);
      band.rotation.x = Math.PI / 2;
      elbowL.add(band);
      const faceMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.024, 0.01, 0.03)),
        track(
          new THREE.MeshStandardMaterial({
            color: '#050609',
            emissive: '#00E5FF',
            emissiveIntensity: 0.85,
            roughness: 0.15,
          })
        )
      );
      faceMesh.position.set(-armThick * 0.68, -armLowerL + 0.028, 0);
      faceMesh.rotation.z = Math.PI / 2;
      elbowL.add(faceMesh);
    }

    if (accSet.has('acc_wristband_neon')) {
      const wb = new THREE.Mesh(
        track(new THREE.CylinderGeometry(armThick * 0.69, armThick * 0.67, 0.038, 16)),
        track(new THREE.MeshStandardMaterial({ color: '#A3FF12', roughness: 0.78 }))
      );
      wb.position.set(0, -armLowerL + 0.032, 0);
      elbowR.add(wb);
    }

    if (accSet.has('acc_headphones_studio')) {
      const arch = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.114, 0.011, 10, 26, Math.PI)),
        techDarkMat
      );
      arch.position.set(0, 0.036, -0.004);
      headGroup.add(arch);
      const earCupGeom = track(new THREE.CylinderGeometry(0.034, 0.034, 0.024, 16));
      earCupGeom.rotateZ(Math.PI / 2);
      const glowRingMat = track(
        new THREE.MeshStandardMaterial({
          color: '#00E5FF',
          emissive: '#00E5FF',
          emissiveIntensity: 0.55,
        })
      );
      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(earCupGeom, techDarkMat);
        cup.position.set(side * 0.116, 0.008, -0.004);
        headGroup.add(cup);
        const led = new THREE.Mesh(track(new THREE.TorusGeometry(0.024, 0.003, 6, 16)), glowRingMat);
        led.position.set(side * 0.128, 0.008, -0.004);
        led.rotation.y = Math.PI / 2;
        headGroup.add(led);
      }
    }

    if (accSet.has('acc_visor_shades')) {
      const lensMat = track(
        new THREE.MeshPhysicalMaterial({
          color: '#061520',
          emissive: '#00E5FF',
          emissiveIntensity: 0.14,
          roughness: 0.1,
          metalness: 0.35,
          transparent: true,
          opacity: 0.85,
          clearcoat: 1.0,
        })
      );
      const lens = new THREE.Mesh(track(new THREE.BoxGeometry(0.116, 0.028, 0.018)), lensMat);
      lens.position.set(0, 0.014, 0.104);
      headGroup.add(lens);
      const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.122, 0.006, 0.02)), techDarkMat);
      bridge.position.set(0, 0.027, 0.105);
      headGroup.add(bridge);
    }

    if (accSet.has('acc_headband_pro')) {
      const hb = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.105, 0.012, 8, 28)),
        track(new THREE.MeshStandardMaterial({ color: '#FFB547', roughness: 0.68 }))
      );
      hb.position.set(0, 0.052, 0.002);
      hb.rotation.x = Math.PI * 0.52;
      hb.scale.set(0.98, 1.06, 1);
      headGroup.add(hb);
    }
  };

  assembleGeometry(activeConfig);

  // Studio Ground Contact Shadow (persistent, lightweight)
  const floorShadowTex = createStudioFloorShadowTexture(activeConfig.accentHex || '#00E5FF');
  const floorMat = new THREE.MeshBasicMaterial({
    map: floorShadowTex,
    transparent: true,
    depthWrite: false,
  });
  const floorGeo = new THREE.PlaneGeometry(1.15, 1.15);
  const groundShadow = new THREE.Mesh(floorGeo, floorMat);
  groundShadow.rotation.x = -Math.PI / 2;
  groundShadow.position.y = 0.004;
  root.add(groundShadow);

  const updateConfig = (nextConfig: HumanAvatarConfig) => {
    activeConfig = { ...nextConfig, proportions: clampHumanProportions(nextConfig.proportions) };
    assembleGeometry(activeConfig);
  };

  const setAnimation = (nextState: HumanAnimationState) => {
    animState = nextState;
  };

  // Precomputed zero-allocation animation variables
  let baseHipY = hips.position.y;

  const update = (dt: number, elapsed: number) => {
    const safeDt = Math.min(dt, 0.06);
    const props = activeConfig.proportions;
    baseHipY = (0.41 + 0.39) * props.heightScale + 0.068;

    let tHipY = baseHipY;
    let tHipRx = 0;
    let tHipRy = 0;
    let tTorsoRx = 0;
    let tTorsoRy = 0;
    let tHeadRx = 0;
    let tHeadRy = 0;
    let tShLRx = 0.05;
    let tShLRz = 0.08;
    let tShRRx = 0.05;
    let tShRRz = -0.08;
    let tElLRx = -0.14;
    let tElRRx = -0.14;
    let tHipLRx = 0;
    let tKneeLRx = 0.04;
    let tHipRRx = 0;
    let tKneeRRx = 0.04;
    let tHairRx = 0;

    if (animState === 'idle') {
      const breath = Math.sin(elapsed * 1.9);
      const sway = Math.sin(elapsed * 0.9);
      tHipY = baseHipY + breath * 0.004;
      tHipRy = sway * 0.035;
      tTorsoRx = breath * 0.018;
      tHeadRy = Math.sin(elapsed * 0.55) * 0.05;
      tHeadRx = breath * 0.012;
      tShLRz = 0.085 + breath * 0.012;
      tShRRz = -0.085 - breath * 0.012;
      tElLRx = -0.16 + breath * 0.02;
      tElRRx = -0.16 + breath * 0.02;
    } else if (animState === 'stand') {
      const breath = Math.sin(elapsed * 1.6);
      tHipY = baseHipY + breath * 0.002;
      tTorsoRx = -0.02 + breath * 0.01;
      tShLRz = 0.07;
      tShRRz = -0.07;
      tElLRx = -0.1;
      tElRRx = -0.1;
    } else if (animState === 'walk') {
      const phase = elapsed * 5.2;
      const swing = Math.sin(phase);
      tHipY = baseHipY + Math.abs(Math.cos(phase)) * 0.024 - 0.01;
      tHipRy = swing * 0.06;
      tTorsoRy = -swing * 0.07;
      tTorsoRx = 0.04;
      tHipLRx = swing * 0.44;
      tHipRRx = -swing * 0.44;
      tKneeLRx = Math.max(0.05, -Math.cos(phase) * 0.52 + 0.15);
      tKneeRRx = Math.max(0.05, Math.cos(phase) * 0.52 + 0.15);
      tShLRx = -swing * 0.36;
      tShRRx = swing * 0.36;
      tElLRx = -0.32 - Math.max(0, swing) * 0.25;
      tElRRx = -0.32 - Math.max(0, -swing) * 0.25;
      tHairRx = Math.sin(phase * 2) * 0.08 + 0.08;
    } else if (animState === 'run') {
      const phase = elapsed * 9.2;
      const swing = Math.sin(phase);
      tHipY = baseHipY + Math.abs(Math.cos(phase)) * 0.048 - 0.035;
      tHipRy = swing * 0.09;
      tTorsoRx = 0.14;
      tTorsoRy = -swing * 0.11;
      tHeadRx = -0.08;
      tHipLRx = swing * 0.72;
      tHipRRx = -swing * 0.72;
      tKneeLRx = Math.max(0.1, -Math.cos(phase) * 0.85 + 0.25);
      tKneeRRx = Math.max(0.1, Math.cos(phase) * 0.85 + 0.25);
      tShLRx = -swing * 0.68;
      tShRRx = swing * 0.68;
      tElLRx = -1.25;
      tElRRx = -1.25;
      tHairRx = Math.sin(phase * 2) * 0.16 + 0.22;
    } else if (animState === 'workout') {
      // Dynamic shadow-boxing + squat pulse cadence
      const phase = elapsed * 4.4;
      const squat = (Math.sin(phase * 0.5) + 1) * 0.5;
      const jab = Math.sin(phase);
      tHipY = baseHipY - squat * 0.11;
      tHipRx = squat * 0.12;
      tHipLRx = -squat * 0.42;
      tHipRRx = -squat * 0.42;
      tKneeLRx = squat * 0.78 + 0.08;
      tKneeRRx = squat * 0.78 + 0.08;
      tTorsoRy = jab * 0.22;
      tTorsoRx = 0.08;
      tShLRx = jab > 0 ? -1.35 * jab : -0.65;
      tElLRx = jab > 0 ? -0.18 : -1.5;
      tShRRx = jab < 0 ? 1.35 * jab : -0.65;
      tElRRx = jab < 0 ? -0.18 : -1.5;
      tShLRz = 0.18;
      tShRRz = -0.18;
      tHairRx = squat * 0.12;
    } else if (animState === 'victory') {
      const pulse = Math.sin(elapsed * 4.0);
      tHipY = baseHipY + Math.abs(pulse) * 0.025;
      tTorsoRx = -0.06;
      tHeadRx = -0.1;
      tShLRx = -2.45 + pulse * 0.12;
      tShLRz = 0.28;
      tShRRx = -2.45 - pulse * 0.12;
      tShRRz = -0.28;
      tElLRx = -0.35;
      tElRRx = -0.35;
    }

    const k = 10;
    hips.position.y = THREE.MathUtils.damp(hips.position.y, tHipY, k, safeDt);
    hips.rotation.x = THREE.MathUtils.damp(hips.rotation.x, tHipRx, k, safeDt);
    hips.rotation.y = THREE.MathUtils.damp(hips.rotation.y, tHipRy, k, safeDt);
    torso.rotation.x = THREE.MathUtils.damp(torso.rotation.x, tTorsoRx, k, safeDt);
    torso.rotation.y = THREE.MathUtils.damp(torso.rotation.y, tTorsoRy, k, safeDt);
    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, tHeadRx, k, safeDt);
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, tHeadRy, k, safeDt);
    shoulderL.rotation.x = THREE.MathUtils.damp(shoulderL.rotation.x, tShLRx, k, safeDt);
    shoulderL.rotation.z = THREE.MathUtils.damp(shoulderL.rotation.z, tShLRz, k, safeDt);
    shoulderR.rotation.x = THREE.MathUtils.damp(shoulderR.rotation.x, tShRRx, k, safeDt);
    shoulderR.rotation.z = THREE.MathUtils.damp(shoulderR.rotation.z, tShRRz, k, safeDt);
    elbowL.rotation.x = THREE.MathUtils.damp(elbowL.rotation.x, tElLRx, k, safeDt);
    elbowR.rotation.x = THREE.MathUtils.damp(elbowR.rotation.x, tElRRx, k, safeDt);
    hipL.rotation.x = THREE.MathUtils.damp(hipL.rotation.x, tHipLRx, k, safeDt);
    hipR.rotation.x = THREE.MathUtils.damp(hipR.rotation.x, tHipRRx, k, safeDt);
    kneeL.rotation.x = THREE.MathUtils.damp(kneeL.rotation.x, tKneeLRx, k, safeDt);
    kneeR.rotation.x = THREE.MathUtils.damp(kneeR.rotation.x, tKneeRRx, k, safeDt);
    hairSwingPivot.rotation.x = THREE.MathUtils.damp(hairSwingPivot.rotation.x, tHairRx, k, safeDt);
  };

  const dispose = () => {
    disposeDynamic();
    floorShadowTex.dispose();
    floorMat.dispose();
    floorGeo.dispose();
  };

  return {
    root,
    rig: {
      root,
      hips,
      torso,
      chest,
      neckGroup,
      headGroup,
      hairSwingPivot,
      shoulderL,
      elbowL,
      shoulderR,
      elbowR,
      hipL,
      kneeL,
      hipR,
      kneeR,
      groundShadow,
    },
    updateConfig,
    setAnimation,
    update,
    dispose,
  };
}
