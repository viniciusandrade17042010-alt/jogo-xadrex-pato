import * as THREE from 'three';
import { createWoodTexture } from './textures';

export interface BarEnvironmentHandle {
  group: THREE.Group;
  dispose: () => void;
}

export function buildBarEnvironment(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): BarEnvironmentHandle {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Shared classic pub materials (warm walnut, olive paneling, brass, glass)
  const darkWoodTex = createWoodTexture('#3A281C', '#24170F', maxAnisotropy);
  darkWoodTex.repeat.set(4, 2);
  texs.push(darkWoodTex);

  const wallPanelTex = createWoodTexture('#283C2D', '#1D2D21', maxAnisotropy);
  wallPanelTex.repeat.set(6, 2);
  texs.push(wallPanelTex);

  const walnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: darkWoodTex,
      roughness: 0.56,
      metalness: 0.04,
    }),
  );

  const trimWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4c3423,
      roughness: 0.45,
      metalness: 0.05,
    }),
  );

  const oliveWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallPanelTex,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc89d54,
      roughness: 0.25,
      metalness: 0.85,
    }),
  );

  const corkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f6b47,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const ceramicMugMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6dccb,
      roughness: 0.35,
      metalness: 0.05,
    }),
  );

  const amberGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.86,
    }),
  );

  const greenGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f5e3b,
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
    }),
  );

  const darkBottleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2316,
      roughness: 0.18,
      metalness: 0.1,
    }),
  );

  const aleLiquidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.12,
      metalness: 0.05,
    }),
  );

  const foamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7efe2,
      roughness: 0.85,
      metalness: 0.0,
    }),
  );

  const lampShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f5a3a,
      roughness: 0.38,
      metalness: 0.08,
      emissive: 0x16331e,
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
    }),
  );

  const warmBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffd280,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  const mirrorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x314536,
      roughness: 0.18,
      metalness: 0.72,
    }),
  );

  // 1. Classic Pub Back Wall & Wainscoting (far behind duck at z = -14.5)
  const backWallGeo = trackGeo(new THREE.BoxGeometry(38, 14, 0.5));
  const backWall = new THREE.Mesh(backWallGeo, oliveWallMat);
  backWall.position.set(0, 5.2, -14.8);
  backWall.receiveShadow = true;
  group.add(backWall);

  const wainscotGeo = trackGeo(new THREE.BoxGeometry(38, 3.6, 0.65));
  const wainscot = new THREE.Mesh(wainscotGeo, walnutMat);
  wainscot.position.set(0, 0.3, -14.65);
  group.add(wainscot);

  // Side wooden beams framing the pub booth
  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.9, 13, 0.9));
  [-11.5, 11.5].forEach((px) => {
    const pillar = new THREE.Mesh(pillarGeo, trimWoodMat);
    pillar.position.set(px, 5.0, -14.3);
    group.add(pillar);
  });

  // 2. Back Bar Counter & Shelving
  const counterGeo = trackGeo(new THREE.BoxGeometry(20, 2.2, 1.8));
  const counter = new THREE.Mesh(counterGeo, walnutMat);
  counter.position.set(0, -0.5, -13.2);
  counter.receiveShadow = true;
  group.add(counter);

  const counterTopGeo = trackGeo(new THREE.BoxGeometry(20.4, 0.18, 2.1));
  const counterTop = new THREE.Mesh(counterTopGeo, trimWoodMat);
  counterTop.position.set(0, 0.65, -13.2);
  group.add(counterTop);

  // Two back-bar shelves with warm wood brackets
  const shelfGeo = trackGeo(new THREE.BoxGeometry(15, 0.16, 1.0));
  [2.5, 4.4].forEach((sy) => {
    const shelf = new THREE.Mesh(shelfGeo, trimWoodMat);
    shelf.position.set(0, sy, -14.0);
    group.add(shelf);
  });

  // Framed vintage pub mirror in the center above bar
  const mirrorFrameGeo = trackGeo(new THREE.BoxGeometry(4.4, 2.6, 0.14));
  const mirrorFrame = new THREE.Mesh(mirrorFrameGeo, brassMat);
  mirrorFrame.position.set(0, 6.2, -14.48);
  group.add(mirrorFrame);

  const mirrorGlassGeo = trackGeo(new THREE.PlaneGeometry(4.0, 2.2));
  const mirrorGlass = new THREE.Mesh(mirrorGlassGeo, mirrorMat);
  mirrorGlass.position.set(0, 6.2, -14.4);
  group.add(mirrorGlass);

  // 3. Bottles & Glasses on the Back Bar Shelves
  const bottlePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.24, 0.72),
    new THREE.Vector2(0.09, 0.96),
    new THREE.Vector2(0.08, 1.24),
    new THREE.Vector2(0.11, 1.28),
    new THREE.Vector2(0, 1.28),
  ];
  const bottleGeo = trackGeo(new THREE.LatheGeometry(bottlePts, 16));
  const corkGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.06, 0.12, 12));

  const bottleMatChoices = [amberGlassMat, greenGlassMat, darkBottleMat];
  const shelfPositions: [number, number][] = [
    [-5.8, 2.58],
    [-5.0, 2.58],
    [-4.1, 2.58],
    [-2.8, 2.58],
    [-1.9, 2.58],
    [2.1, 2.58],
    [3.0, 2.58],
    [4.2, 2.58],
    [5.1, 2.58],
    [5.9, 2.58],
    [-5.2, 4.48],
    [-4.3, 4.48],
    [-3.3, 4.48],
    [3.4, 4.48],
    [4.4, 4.48],
    [5.3, 4.48],
  ];

  shelfPositions.forEach(([bx, by], idx) => {
    const bMat = bottleMatChoices[idx % bottleMatChoices.length];
    const bottle = new THREE.Mesh(bottleGeo, bMat);
    const s = 0.85 + (idx % 3) * 0.14;
    bottle.scale.set(s, s, s);
    bottle.position.set(bx, by, -13.95 + (idx % 2) * 0.14);
    group.add(bottle);

    const cork = new THREE.Mesh(corkGeo, corkMat);
    cork.position.set(bx, by + 1.3 * s, bottle.position.z);
    group.add(cork);
  });

  // 4. Tabletop Props (Classic Banker/Tavern Lamp on Left + Cozy Mugs on Coasters)
  // Left Lamp (x = -6.1, z = -3.8)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-6.1, 0, -3.8);
  group.add(lampGroup);

  const lampBaseGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.72, 0.16, 24));
  const lampBase = new THREE.Mesh(lampBaseGeo, brassMat);
  lampBase.position.y = 0.08;
  lampBase.castShadow = true;
  lampGroup.add(lampBase);

  const lampStemGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.095, 2.1, 16));
  const lampStem = new THREE.Mesh(lampStemGeo, brassMat);
  lampStem.position.y = 1.15;
  lampStem.castShadow = true;
  lampGroup.add(lampStem);

  const lampArmGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 12));
  const lampArm = new THREE.Mesh(lampArmGeo, brassMat);
  lampArm.position.set(0.28, 2.18, 0);
  lampArm.rotation.z = -Math.PI / 2.6;
  lampGroup.add(lampArm);

  const shadeGeo = trackGeo(new THREE.ConeGeometry(0.75, 0.62, 24, 1, true));
  const shade = new THREE.Mesh(shadeGeo, lampShadeMat);
  shade.position.set(0.55, 2.12, 0);
  shade.rotation.z = -0.22;
  lampGroup.add(shade);

  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.16, 14, 12));
  const bulb = new THREE.Mesh(bulbGeo, warmBulbMat);
  bulb.position.set(0.55, 1.96, 0);
  lampGroup.add(bulb);

  if (!isSoftwareGl) {
    const lampGlow = new THREE.PointLight(0xffcf87, 7.5, 9, 1.6);
    lampGlow.position.set(0.55, 1.82, 0);
    lampGroup.add(lampGlow);
  }

  // Left-side pub coaster & glass ale mug (x = -5.7, z = -0.7)
  const coasterGeo = trackGeo(new THREE.CylinderGeometry(0.58, 0.6, 0.06, 24));
  const leftCoaster = new THREE.Mesh(coasterGeo, corkMat);
  leftCoaster.position.set(-5.75, 0.03, -0.65);
  leftCoaster.receiveShadow = true;
  group.add(leftCoaster);

  const glassGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.31, 0.92, 20, 1, true));
  const glassBottomGeo = trackGeo(new THREE.CylinderGeometry(0.31, 0.31, 0.08, 20));
  const aleGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.28, 0.66, 20));
  const foamGeo = trackGeo(new THREE.CylinderGeometry(0.33, 0.32, 0.14, 20));
  const handleGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.055, 10, 18, Math.PI));

  const pintGroup = new THREE.Group();
  pintGroup.position.set(-5.75, 0.06, -0.65);
  group.add(pintGroup);

  const pintBottom = new THREE.Mesh(glassBottomGeo, amberGlassMat);
  pintBottom.position.y = 0.04;
  pintGroup.add(pintBottom);

  const aleMesh = new THREE.Mesh(aleGeo, aleLiquidMat);
  aleMesh.position.y = 0.4;
  pintGroup.add(aleMesh);

  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  foamMesh.position.y = 0.78;
  pintGroup.add(foamMesh);

  const glassOuter = new THREE.Mesh(glassGeo, amberGlassMat);
  glassOuter.position.y = 0.48;
  glassOuter.castShadow = true;
  pintGroup.add(glassOuter);

  const pintHandle = new THREE.Mesh(handleGeo, amberGlassMat);
  pintHandle.position.set(-0.34, 0.48, 0);
  pintHandle.rotation.z = Math.PI / 2;
  pintGroup.add(pintHandle);

  // Right-side coaster & warm ceramic mug (x = 5.85, z = -2.1)
  const rightCoaster = new THREE.Mesh(coasterGeo, corkMat);
  rightCoaster.position.set(5.85, 0.03, -2.1);
  rightCoaster.receiveShadow = true;
  group.add(rightCoaster);

  const mugGroup = new THREE.Group();
  mugGroup.position.set(5.85, 0.06, -2.1);
  group.add(mugGroup);

  const mugBodyGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.33, 0.68, 22));
  const mugBody = new THREE.Mesh(mugBodyGeo, ceramicMugMat);
  mugBody.position.y = 0.34;
  mugBody.castShadow = true;
  mugGroup.add(mugBody);

  const mugHandle = new THREE.Mesh(handleGeo, ceramicMugMat);
  mugHandle.scale.setScalar(0.85);
  mugHandle.position.set(0.32, 0.35, 0);
  mugHandle.rotation.z = -Math.PI / 2;
  mugGroup.add(mugHandle);

  const coffeeTopGeo = trackGeo(new THREE.CircleGeometry(0.3, 20));
  const coffeeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.2 }),
  );
  const coffeeTop = new THREE.Mesh(coffeeTopGeo, coffeeMat);
  coffeeTop.rotation.x = -Math.PI / 2;
  coffeeTop.position.y = 0.685;
  mugGroup.add(coffeeTop);

  // Subtle warm shelf light at back bar
  if (!isSoftwareGl) {
    const barLight = new THREE.PointLight(0xffcc88, 9, 14, 1.4);
    barLight.position.set(0, 4.2, -12.6);
    group.add(barLight);
  }

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
