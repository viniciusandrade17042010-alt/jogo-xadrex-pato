import * as THREE from 'three';
import { DuckColor, DuckMood } from '../types/chess';

const DUCK_PALETTE: Record<
  DuckColor,
  { body: number; wing: number; brow: number; cheek: number }
> = {
  yellow: {
    body: 0xfacc15,
    wing: 0xeab308,
    brow: 0x713f12,
    cheek: 0xfb7185,
  },
  white: {
    body: 0xf7f4ee,
    wing: 0xe7e2d8,
    brow: 0x57534e,
    cheek: 0xfda4af,
  },
  black: {
    body: 0x262930,
    wing: 0x353944,
    brow: 0x9ca3af,
    cheek: 0x52525b,
  },
};

export class DuckOpponent {
  public readonly group = new THREE.Group();

  private bodyPivot = new THREE.Group();
  private headPivot = new THREE.Group();
  private leftWingPivot = new THREE.Group();
  private rightWingPivot = new THREE.Group();
  private upperBillPivot = new THREE.Group();
  private lowerBillPivot = new THREE.Group();
  private leftEyeGroup = new THREE.Group();
  private rightEyeGroup = new THREE.Group();
  private leftPupil: THREE.Mesh;
  private rightPupil: THREE.Mesh;
  private leftEyelid: THREE.Mesh;
  private rightEyelid: THREE.Mesh;
  private leftBrow: THREE.Mesh;
  private rightBrow: THREE.Mesh;
  private sweatDrop: THREE.Mesh;
  private leftCheek: THREE.Mesh;
  private rightCheek: THREE.Mesh;
  private leftXEye = new THREE.Group();
  private rightXEye = new THREE.Group();
  private tongueMesh: THREE.Mesh;

  private bodyMat: THREE.MeshStandardMaterial;
  private wingMat: THREE.MeshStandardMaterial;
  private browMat: THREE.MeshStandardMaterial;
  private cheekMat: THREE.MeshStandardMaterial;
  private billMat: THREE.MeshStandardMaterial;
  private eyeWhiteMat: THREE.MeshStandardMaterial;
  private pupilMat: THREE.MeshStandardMaterial;
  private cushionMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private sweatMat: THREE.MeshStandardMaterial;
  private starMat: THREE.MeshStandardMaterial;
  private tongueMat: THREE.MeshStandardMaterial;

  private geos: THREE.BufferGeometry[] = [];
  private currentMood: DuckMood = 'neutral';
  private quackTimer = 0;

  // Slap / bonk recoil, dizzy stars, KO & feather burst state
  private dead = false;
  private slapTimer = 0;
  private slapDuration = 0.92;
  private slapSide = 0; // -1..+1 based on where player hit
  private slapPower = 1.0;
  private dizzyTimer = 0;
  private dizzyHalo = new THREE.Group();
  private feathers: {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    spin: number;
    life: number;
    maxLife: number;
  }[] = [];

  constructor(initialColor: DuckColor = 'yellow') {
    const pal = DUCK_PALETTE[initialColor];

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: pal.body,
      roughness: 0.58,
      metalness: 0.04,
    });
    this.wingMat = new THREE.MeshStandardMaterial({
      color: pal.wing,
      roughness: 0.65,
      metalness: 0.04,
    });
    this.browMat = new THREE.MeshStandardMaterial({
      color: pal.brow,
      roughness: 0.5,
      metalness: 0.05,
    });
    this.cheekMat = new THREE.MeshStandardMaterial({
      color: pal.cheek,
      roughness: 0.7,
      transparent: true,
      opacity: 0.45,
    });
    this.billMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.32,
      metalness: 0.06,
    });
    this.eyeWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.15,
    });
    this.pupilMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      roughness: 0.1,
    });
    this.cushionMat = new THREE.MeshStandardMaterial({
      color: 0x465c47,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.woodMat = new THREE.MeshStandardMaterial({
      color: 0x4b3322,
      roughness: 0.48,
      metalness: 0.04,
    });
    this.sweatMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.15,
      transparent: true,
      opacity: 0.9,
    });
    this.starMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    this.tongueMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.45,
    });

    // 1. Grounded Pedestal (wooden tray + plush green cushion)
    const baseTrayGeo = new THREE.CylinderGeometry(1.18, 1.25, 0.14, 32);
    const cushionGeo = new THREE.CylinderGeometry(1.06, 1.1, 0.16, 32);
    this.geos.push(baseTrayGeo, cushionGeo);

    const baseTray = new THREE.Mesh(baseTrayGeo, this.woodMat);
    baseTray.position.y = 0.07;
    baseTray.receiveShadow = true;
    baseTray.castShadow = true;
    this.group.add(baseTray);

    const cushion = new THREE.Mesh(cushionGeo, this.cushionMat);
    cushion.position.y = 0.2;
    cushion.receiveShadow = true;
    cushion.castShadow = true;
    this.group.add(cushion);

    // 2. Webbed Feet resting on cushion (y = 0.28)
    const footGeo = new THREE.BoxGeometry(0.32, 0.07, 0.44);
    this.geos.push(footGeo);
    const leftFoot = new THREE.Mesh(footGeo, this.billMat);
    leftFoot.position.set(-0.32, 0.31, 0.25);
    leftFoot.rotation.y = 0.15;
    leftFoot.castShadow = true;
    this.group.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, this.billMat);
    rightFoot.position.set(0.32, 0.31, 0.25);
    rightFoot.rotation.y = -0.15;
    rightFoot.castShadow = true;
    this.group.add(rightFoot);

    // 3. Body Pivot (anchored above cushion)
    this.bodyPivot.position.set(0, 0.34, 0);
    this.group.add(this.bodyPivot);

    const torsoGeo = new THREE.SphereGeometry(0.76, 28, 22);
    torsoGeo.scale(1.02, 0.88, 1.18);
    this.geos.push(torsoGeo);
    const torso = new THREE.Mesh(torsoGeo, this.bodyMat);
    torso.position.set(0, 0.56, -0.05);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyPivot.add(torso);

    // Tail feathers
    const tailGeo = new THREE.ConeGeometry(0.26, 0.54, 14);
    this.geos.push(tailGeo);
    const tailMain = new THREE.Mesh(tailGeo, this.wingMat);
    tailMain.position.set(0, 0.74, -0.94);
    tailMain.rotation.x = -Math.PI * 0.34;
    tailMain.castShadow = true;
    this.bodyPivot.add(tailMain);

    const tailTip = new THREE.Mesh(tailGeo, this.bodyMat);
    tailTip.scale.set(0.75, 0.8, 0.75);
    tailTip.position.set(0, 0.84, -0.84);
    tailTip.rotation.x = -Math.PI * 0.25;
    this.bodyPivot.add(tailTip);

    // 4. Articulated Wings
    const wingGeo = new THREE.SphereGeometry(0.46, 20, 16);
    wingGeo.scale(0.38, 0.78, 1.15);
    this.geos.push(wingGeo);

    this.leftWingPivot.position.set(-0.74, 0.66, -0.02);
    const leftWingMesh = new THREE.Mesh(wingGeo, this.wingMat);
    leftWingMesh.position.set(-0.08, -0.12, -0.06);
    leftWingMesh.castShadow = true;
    this.leftWingPivot.add(leftWingMesh);
    this.bodyPivot.add(this.leftWingPivot);

    this.rightWingPivot.position.set(0.74, 0.66, -0.02);
    const rightWingMesh = new THREE.Mesh(wingGeo, this.wingMat);
    rightWingMesh.position.set(0.08, -0.12, -0.06);
    rightWingMesh.castShadow = true;
    this.rightWingPivot.add(rightWingMesh);
    this.bodyPivot.add(this.rightWingPivot);

    // 5. Neck & Head Pivot
    const neckGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.42, 20);
    this.geos.push(neckGeo);
    const neck = new THREE.Mesh(neckGeo, this.bodyMat);
    neck.position.set(0, 1.12, 0.16);
    neck.castShadow = true;
    this.bodyPivot.add(neck);

    this.headPivot.position.set(0, 1.32, 0.18);
    this.bodyPivot.add(this.headPivot);

    const headGeo = new THREE.SphereGeometry(0.54, 28, 22);
    headGeo.scale(1.04, 0.96, 1.02);
    this.geos.push(headGeo);
    const headMesh = new THREE.Mesh(headGeo, this.bodyMat);
    headMesh.position.set(0, 0.34, 0);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headPivot.add(headMesh);

    // Cute crown tuft feathers
    const tuftGeo = new THREE.ConeGeometry(0.08, 0.25, 10);
    this.geos.push(tuftGeo);
    const tuft1 = new THREE.Mesh(tuftGeo, this.wingMat);
    tuft1.position.set(0, 0.88, -0.04);
    tuft1.rotation.x = -0.25;
    this.headPivot.add(tuft1);

    const tuft2 = new THREE.Mesh(tuftGeo, this.bodyMat);
    tuft2.scale.setScalar(0.8);
    tuft2.position.set(-0.08, 0.84, -0.08);
    tuft2.rotation.set(-0.35, 0, 0.25);
    this.headPivot.add(tuft2);

    // 6. Articulated Bill (Upper + Lower jaw)
    const upperBillGeo = new THREE.SphereGeometry(0.28, 20, 14);
    upperBillGeo.scale(1.22, 0.38, 1.35);
    const lowerBillGeo = new THREE.SphereGeometry(0.25, 18, 12);
    lowerBillGeo.scale(1.12, 0.28, 1.2);
    this.geos.push(upperBillGeo, lowerBillGeo);

    this.upperBillPivot.position.set(0, 0.26, 0.44);
    const upperBill = new THREE.Mesh(upperBillGeo, this.billMat);
    upperBill.position.set(0, 0, 0.18);
    upperBill.castShadow = true;
    this.upperBillPivot.add(upperBill);
    this.headPivot.add(this.upperBillPivot);

    this.lowerBillPivot.position.set(0, 0.19, 0.43);
    const lowerBill = new THREE.Mesh(lowerBillGeo, this.billMat);
    lowerBill.position.set(0, 0, 0.16);
    lowerBill.castShadow = true;
    this.lowerBillPivot.add(lowerBill);
    this.headPivot.add(this.lowerBillPivot);

    // 7. Expressive Eyes, Pupils, Eyelids & Eyebrows
    const eyeWhiteGeo = new THREE.SphereGeometry(0.115, 16, 14);
    eyeWhiteGeo.scale(1, 1.12, 0.72);
    const pupilGeo = new THREE.SphereGeometry(0.068, 14, 12);
    const catchlightGeo = new THREE.SphereGeometry(0.022, 8, 8);
    const eyelidGeo = new THREE.SphereGeometry(
      0.122,
      16,
      12,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.5,
    );
    const browGeo = new THREE.BoxGeometry(0.2, 0.042, 0.06);
    this.geos.push(eyeWhiteGeo, pupilGeo, catchlightGeo, eyelidGeo, browGeo);

    const buildEye = (side: -1 | 1) => {
      const eyeGrp = new THREE.Group();
      eyeGrp.position.set(side * 0.25, 0.42, 0.43);
      eyeGrp.rotation.y = side * 0.26;

      const sclera = new THREE.Mesh(eyeWhiteGeo, this.eyeWhiteMat);
      eyeGrp.add(sclera);

      const pupil = new THREE.Mesh(pupilGeo, this.pupilMat);
      pupil.position.set(0, 0, 0.055);
      eyeGrp.add(pupil);

      const glint = new THREE.Mesh(catchlightGeo, this.eyeWhiteMat);
      glint.position.set(side * 0.025, 0.03, 0.112);
      eyeGrp.add(glint);

      const lid = new THREE.Mesh(eyelidGeo, this.bodyMat);
      lid.scale.set(1.04, 1.15, 0.8);
      lid.rotation.x = -Math.PI * 0.45;
      eyeGrp.add(lid);

      const xBarGeo = new THREE.BoxGeometry(0.14, 0.026, 0.024);
      this.geos.push(xBarGeo);
      const xGrp = new THREE.Group();
      xGrp.position.set(0, 0, 0.088);
      xGrp.visible = false;
      const bar1 = new THREE.Mesh(xBarGeo, this.pupilMat);
      bar1.rotation.z = Math.PI / 4;
      const bar2 = new THREE.Mesh(xBarGeo, this.pupilMat);
      bar2.rotation.z = -Math.PI / 4;
      xGrp.add(bar1, bar2);
      eyeGrp.add(xGrp);

      this.headPivot.add(eyeGrp);
      return { eyeGrp, pupil, lid, xGrp };
    };

    const leftEye = buildEye(-1);
    const rightEye = buildEye(1);
    this.leftEyeGroup = leftEye.eyeGrp;
    this.rightEyeGroup = rightEye.eyeGrp;
    this.leftPupil = leftEye.pupil;
    this.rightPupil = rightEye.pupil;
    this.leftEyelid = leftEye.lid;
    this.rightEyelid = rightEye.lid;
    this.leftXEye = leftEye.xGrp;
    this.rightXEye = rightEye.xGrp;

    this.leftBrow = new THREE.Mesh(browGeo, this.browMat);
    this.leftBrow.position.set(-0.26, 0.58, 0.44);
    this.leftBrow.rotation.y = -0.25;
    this.headPivot.add(this.leftBrow);

    this.rightBrow = new THREE.Mesh(browGeo, this.browMat);
    this.rightBrow.position.set(0.26, 0.58, 0.44);
    this.rightBrow.rotation.y = 0.25;
    this.headPivot.add(this.rightBrow);

    // 8. Cheek blushes & Scared Sweat Drop
    const cheekGeo = new THREE.SphereGeometry(0.085, 12, 10);
    cheekGeo.scale(1.2, 0.75, 0.4);
    this.geos.push(cheekGeo);

    this.leftCheek = new THREE.Mesh(cheekGeo, this.cheekMat);
    this.leftCheek.position.set(-0.36, 0.26, 0.37);
    this.leftCheek.rotation.y = -0.5;
    this.headPivot.add(this.leftCheek);

    this.rightCheek = new THREE.Mesh(cheekGeo, this.cheekMat);
    this.rightCheek.position.set(0.36, 0.26, 0.37);
    this.rightCheek.rotation.y = 0.5;
    this.headPivot.add(this.rightCheek);

    const sweatGeo = new THREE.ConeGeometry(0.06, 0.16, 12);
    this.geos.push(sweatGeo);
    this.sweatDrop = new THREE.Mesh(sweatGeo, this.sweatMat);
    this.sweatDrop.position.set(0.47, 0.62, 0.24);
    this.sweatDrop.rotation.z = -0.25;
    this.sweatDrop.visible = false;
    this.headPivot.add(this.sweatDrop);

    // Limp cartoon tongue for KO state
    const tongueGeo = new THREE.SphereGeometry(0.1, 14, 12);
    tongueGeo.scale(0.85, 0.35, 1.45);
    this.geos.push(tongueGeo);
    this.tongueMesh = new THREE.Mesh(tongueGeo, this.tongueMat);
    this.tongueMesh.position.set(0.12, 0.14, 0.62);
    this.tongueMesh.rotation.set(0.35, 0.25, -0.3);
    this.tongueMesh.visible = false;
    this.headPivot.add(this.tongueMesh);

    // 9. Orbiting cartoon dizzy stars above head
    const starGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.geos.push(starGeo);
    this.dizzyHalo.position.set(0, 1.02, 0.05);
    this.dizzyHalo.visible = false;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(starGeo, this.starMat);
      star.position.set(Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52);
      this.dizzyHalo.add(star);
    }
    this.headPivot.add(this.dizzyHalo);

    // 10. Pre-allocated 16 feather burst particles for violent slap impact
    const featherGeo = new THREE.PlaneGeometry(0.18, 0.09);
    this.geos.push(featherGeo);
    for (let i = 0; i < 16; i++) {
      const fMesh = new THREE.Mesh(featherGeo, i % 3 === 0 ? this.wingMat : this.bodyMat);
      fMesh.visible = false;
      this.group.add(fMesh);
      this.feathers.push({
        mesh: fMesh,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 0,
        life: 0,
        maxLife: 1.15,
      });
    }
  }

  public setColor(color: DuckColor): void {
    const pal = DUCK_PALETTE[color];
    this.bodyMat.color.setHex(pal.body);
    this.wingMat.color.setHex(pal.wing);
    this.browMat.color.setHex(pal.brow);
    this.cheekMat.color.setHex(pal.cheek);
  }

  public setMood(mood: DuckMood): void {
    if (mood !== this.currentMood) {
      this.currentMood = mood;
      if (mood === 'happy' || mood === 'scared' || mood === 'sad' || mood === 'confident') {
        this.quackTimer = 0.45;
      }
    }
  }

  public triggerQuack(duration = 0.38): void {
    this.quackTimer = Math.max(this.quackTimer, duration);
  }

  public triggerSlap(hitSide = 0, intensity = 1.2): void {
    this.slapDuration = 0.92;
    this.slapTimer = this.slapDuration;
    this.dizzyTimer = 2.2;
    this.slapPower = Math.min(1.65, intensity + (this.slapTimer > 0.3 ? 0.2 : 0));
    this.slapSide = THREE.MathUtils.clamp(hitSide, -1, 1);
    if (Math.abs(this.slapSide) < 0.15) {
      this.slapSide = Math.random() < 0.5 ? -0.8 : 0.8;
    }
    this.quackTimer = 0.72;

    // Launch 16 feather particles violently outward
    this.feathers.forEach((f, idx) => {
      const angle = (idx / this.feathers.length) * Math.PI * 2 + Math.random() * 0.45;
      f.mesh.visible = true;
      f.mesh.position.set((Math.random() - 0.5) * 0.4, 1.35 + Math.random() * 0.3, 0.15);
      f.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const speed = (2.2 + Math.random() * 2.4) * intensity;
      f.vx = Math.cos(angle) * speed - this.slapSide * 1.2;
      f.vy = (2.6 + Math.random() * 2.3) * intensity;
      f.vz = Math.sin(angle) * speed - 0.8;
      f.spin = (Math.random() - 0.5) * 18;
      f.maxLife = 1.05 + Math.random() * 0.35;
      f.life = f.maxLife;
    });
  }

  public setDead(dead: boolean): void {
    if (this.dead === dead) return;
    this.dead = dead;
    this.leftPupil.visible = !dead;
    this.rightPupil.visible = !dead;
    this.leftXEye.visible = dead;
    this.rightXEye.visible = dead;
    this.tongueMesh.visible = dead;

    if (dead) {
      this.slapTimer = 0;
      this.dizzyTimer = 0;
      this.quackTimer = 0;
      this.dizzyHalo.visible = false;
      this.sweatDrop.visible = false;
      // Huge final feather explosion
      this.feathers.forEach((f, idx) => {
        const angle = (idx / this.feathers.length) * Math.PI * 2;
        f.mesh.visible = true;
        f.mesh.position.set(0, 1.3, 0.1);
        const speed = 3.2 + Math.random() * 2.6;
        f.vx = Math.cos(angle) * speed;
        f.vy = 3.4 + Math.random() * 2.5;
        f.vz = Math.sin(angle) * speed;
        f.spin = (Math.random() - 0.5) * 22;
        f.maxLife = 1.4;
        f.life = 1.4;
      });
    } else {
      this.slapTimer = 0;
      this.dizzyTimer = 0;
      this.quackTimer = 0;
      this.bodyPivot.position.set(0, 0.34, 0);
      this.bodyPivot.rotation.set(0, 0, 0);
      this.bodyPivot.scale.set(1, 1, 1);
      this.headPivot.rotation.set(0, 0, 0);
    }
  }

  public update(dt: number, elapsed: number): void {
    const dampSpeed = 9.0;
    const mood = this.currentMood;

    if (this.quackTimer > 0) {
      this.quackTimer = Math.max(0, this.quackTimer - dt);
    }
    if (this.slapTimer > 0) {
      this.slapTimer = Math.max(0, this.slapTimer - dt);
    }
    if (this.dizzyTimer > 0) {
      this.dizzyTimer = Math.max(0, this.dizzyTimer - dt);
    }

    this.dizzyHalo.visible = this.dizzyTimer > 0;
    if (this.dizzyHalo.visible) {
      this.dizzyHalo.rotation.y += dt * 7.5;
      this.dizzyHalo.position.y = 1.04 + Math.sin(elapsed * 8) * 0.04;
      const haloScale = Math.min(1, this.dizzyTimer * 2);
      this.dizzyHalo.scale.setScalar(haloScale);
    }

    // Update flying feather burst
    this.feathers.forEach((f) => {
      if (f.life <= 0) {
        f.mesh.visible = false;
        return;
      }
      f.life -= dt;
      f.vy -= 4.4 * dt;
      f.vx *= 1 - dt * 1.35;
      f.vz *= 1 - dt * 1.35;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y = Math.max(0.24, f.mesh.position.y + f.vy * dt);
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.spin * dt;
      f.mesh.rotation.z += f.spin * 0.8 * dt;
      const s = Math.max(0.01, f.life / f.maxLife);
      f.mesh.scale.setScalar(s);
    });

    // Target pose parameters per emotion
    let targetBodyY = 0.34 + Math.sin(elapsed * 2.1) * 0.015;
    let targetBodyRotX = 0;
    let targetBodyRotZ = 0;
    let targetHeadRotX = 0;
    let targetHeadRotY = Math.sin(elapsed * 0.9) * 0.06;
    let targetHeadRotZ = 0;
    let targetWingZ = 0.12;
    let targetWingX = 0;
    let targetPupilScale = 1.0;
    let targetLidRotX = -Math.PI * 0.46; // open
    let targetBrowY = 0.58;
    let targetBrowTilt = 0; // positive = angry/confident V, negative = sad/worried
    let targetJawOpen = 0.03;

    if (mood === 'happy') {
      const bounce = Math.abs(Math.sin(elapsed * 7.5));
      targetBodyY = 0.34 + bounce * 0.14;
      targetBodyRotX = -0.06;
      targetHeadRotX = -0.1 + Math.sin(elapsed * 7.5) * 0.08;
      targetHeadRotZ = Math.sin(elapsed * 5.2) * 0.12;
      targetWingZ = 0.48 + Math.sin(elapsed * 14) * 0.42;
      targetWingX = -0.2;
      targetBrowY = 0.62;
      targetBrowTilt = -0.14;
      targetLidRotX = -Math.PI * 0.34; // cheerful squint
      targetJawOpen = 0.24 + Math.abs(Math.sin(elapsed * 11)) * 0.18;
    } else if (mood === 'sad') {
      targetBodyY = 0.29;
      targetBodyRotX = 0.14;
      targetHeadRotX = 0.34 + Math.sin(elapsed * 1.6) * 0.04;
      targetHeadRotZ = Math.sin(elapsed * 1.1) * 0.08;
      targetWingZ = -0.08; // drooped tight
      targetWingX = 0.24;
      targetBrowY = 0.56;
      targetBrowTilt = -0.36; // sad puppy brows
      targetLidRotX = -Math.PI * 0.24; // droopy eyes
      targetPupilScale = 0.9;
    } else if (mood === 'scared') {
      // Shivering!
      const shiver = Math.sin(elapsed * 38) * 0.05;
      targetBodyY = 0.3 + Math.abs(Math.sin(elapsed * 18)) * 0.025;
      targetBodyRotZ = shiver;
      targetHeadRotX = -0.16;
      targetHeadRotY = Math.sin(elapsed * 14) * 0.14;
      targetHeadRotZ = shiver * 1.4;
      targetWingZ = -0.05; // tucked defensively
      targetWingX = -0.35;
      targetPupilScale = 0.52; // pinprick startled pupils
      targetLidRotX = -Math.PI * 0.55; // wide open eyes
      targetBrowY = 0.67;
      targetBrowTilt = -0.28;
      targetJawOpen = 0.26 + Math.sin(elapsed * 26) * 0.08;
    } else if (mood === 'confident') {
      targetBodyY = 0.38 + Math.sin(elapsed * 2.6) * 0.02;
      targetBodyRotX = -0.12; // puffed chest
      targetHeadRotX = -0.14;
      targetHeadRotZ = 0.1; // smug tilt
      targetHeadRotY = Math.sin(elapsed * 1.5) * 0.12;
      targetWingZ = 0.32; // proud stance
      targetWingX = 0.15;
      targetLidRotX = -Math.PI * 0.21; // smug half-lidded
      targetBrowY = 0.57;
      targetBrowTilt = 0.28; // confident V brow
      targetJawOpen = 0.06;
    } else if (mood === 'thinking') {
      targetHeadRotX = 0.12;
      targetHeadRotZ = 0.18;
      targetHeadRotY = Math.sin(elapsed * 2.2) * 0.16;
      targetLidRotX = -Math.PI * 0.32;
      targetBrowY = 0.6;
      targetBrowTilt = 0.12;
    }

    if (this.quackTimer > 0 && mood !== 'scared') {
      targetJawOpen = Math.max(targetJawOpen, Math.abs(Math.sin(elapsed * 18)) * 0.32);
    }

    // Override with brutal comedic knockback & whiplash recoil when slapped!
    let targetScaleY = 1.0;
    let targetScaleXZ = 1.0;
    let targetBodyX = 0;
    let targetBodyZ = 0;
    if (this.slapTimer > 0) {
      const k = this.slapTimer / this.slapDuration; // 1 -> 0
      const pwr = this.slapPower;
      const whip = Math.sin((1 - k) * Math.PI * 6.5) * k;
      const launchArc = Math.sin(Math.min(1, (1 - k) * 2.2) * Math.PI);

      // Duck gets blasted back & upward off its cushion before slamming back down
      targetBodyY = 0.34 + Math.max(0, launchArc) * 0.44 * pwr;
      targetBodyZ = -0.58 * k * pwr;
      targetBodyX = -this.slapSide * 0.28 * k * pwr;

      targetBodyRotX = -0.88 * Math.pow(k, 0.75) * pwr + whip * 0.25;
      targetBodyRotZ = this.slapSide * 0.78 * k * pwr + whip * 0.35;

      targetHeadRotZ = -this.slapSide * 0.92 * k * pwr + whip * 0.58;
      targetHeadRotY = -this.slapSide * 0.85 * k + whip * 0.85;
      targetHeadRotX = -0.56 * k * pwr;

      targetWingZ = 1.25 * k + Math.abs(whip) * 0.45; // wings violently flared
      targetLidRotX = -Math.PI * 0.08; // squeezed shut from impact
      targetPupilScale = 0.45;
      targetBrowY = 0.71;
      targetBrowTilt = -0.45;
      targetJawOpen = 0.48 * k + Math.abs(Math.sin(elapsed * 26)) * 0.2;

      // Extreme cartoon squash on impact followed by rebound stretch
      const impactSquash = k > 0.78 ? (k - 0.78) / 0.22 : 0;
      targetScaleY = 1 - 0.42 * impactSquash + 0.16 * Math.sin(k * Math.PI * 2);
      targetScaleXZ = 1 + 0.34 * impactSquash - 0.1 * Math.sin(k * Math.PI * 2);
    }

    // Periodic natural blink
    const blinkCycle = elapsed % 4.2;
    if (!this.dead && blinkCycle > 4.02 && mood !== 'scared' && this.slapTimer <= 0) {
      targetLidRotX = 0.05;
    }

    // Override everything with lifeless side-collapsed KO pose when dead
    if (this.dead) {
      targetBodyX = 0.42;
      targetBodyY = 0.72;
      targetBodyZ = -0.35;
      targetBodyRotX = -0.25;
      targetBodyRotZ = -Math.PI * 0.48;
      targetHeadRotX = 0.22;
      targetHeadRotY = 0.35;
      targetHeadRotZ = -0.32;
      targetWingZ = 0.85;
      targetWingX = 0.35;
      targetLidRotX = -Math.PI * 0.52;
      targetBrowY = 0.56;
      targetBrowTilt = -0.2;
      targetJawOpen = 0.28;
      targetScaleY = 0.94;
      targetScaleXZ = 1.05;
    }

    const curSy = THREE.MathUtils.damp(this.bodyPivot.scale.y, targetScaleY, 24, dt);
    const curSxz = THREE.MathUtils.damp(this.bodyPivot.scale.x, targetScaleXZ, 24, dt);
    this.bodyPivot.scale.set(curSxz, curSy, curSxz);

    // Smoothly damp transforms (much snappier response during slap impact)
    const slapSpeedMul = this.slapTimer > 0 ? 2.4 : 1;
    this.bodyPivot.position.x = THREE.MathUtils.damp(
      this.bodyPivot.position.x,
      targetBodyX,
      dampSpeed * slapSpeedMul,
      dt,
    );
    this.bodyPivot.position.y = THREE.MathUtils.damp(
      this.bodyPivot.position.y,
      targetBodyY,
      dampSpeed * slapSpeedMul,
      dt,
    );
    this.bodyPivot.position.z = THREE.MathUtils.damp(
      this.bodyPivot.position.z,
      targetBodyZ,
      dampSpeed * slapSpeedMul,
      dt,
    );
    this.bodyPivot.rotation.x = THREE.MathUtils.damp(
      this.bodyPivot.rotation.x,
      targetBodyRotX,
      dampSpeed * slapSpeedMul,
      dt,
    );
    this.bodyPivot.rotation.z = THREE.MathUtils.damp(
      this.bodyPivot.rotation.z,
      targetBodyRotZ,
      dampSpeed * slapSpeedMul,
      dt,
    );

    this.headPivot.rotation.x = THREE.MathUtils.damp(
      this.headPivot.rotation.x,
      targetHeadRotX,
      dampSpeed,
      dt,
    );
    this.headPivot.rotation.y = THREE.MathUtils.damp(
      this.headPivot.rotation.y,
      targetHeadRotY,
      dampSpeed,
      dt,
    );
    this.headPivot.rotation.z = THREE.MathUtils.damp(
      this.headPivot.rotation.z,
      targetHeadRotZ,
      dampSpeed,
      dt,
    );

    this.leftWingPivot.rotation.z = THREE.MathUtils.damp(
      this.leftWingPivot.rotation.z,
      -targetWingZ,
      dampSpeed * 1.4,
      dt,
    );
    this.rightWingPivot.rotation.z = THREE.MathUtils.damp(
      this.rightWingPivot.rotation.z,
      targetWingZ,
      dampSpeed * 1.4,
      dt,
    );
    this.leftWingPivot.rotation.x = THREE.MathUtils.damp(
      this.leftWingPivot.rotation.x,
      targetWingX,
      dampSpeed,
      dt,
    );
    this.rightWingPivot.rotation.x = THREE.MathUtils.damp(
      this.rightWingPivot.rotation.x,
      targetWingX,
      dampSpeed,
      dt,
    );

    this.lowerBillPivot.rotation.x = THREE.MathUtils.damp(
      this.lowerBillPivot.rotation.x,
      targetJawOpen,
      16,
      dt,
    );
    this.upperBillPivot.rotation.x = THREE.MathUtils.damp(
      this.upperBillPivot.rotation.x,
      -targetJawOpen * 0.25,
      16,
      dt,
    );

    const curPupil = THREE.MathUtils.damp(
      this.leftPupil.scale.x,
      targetPupilScale,
      12,
      dt,
    );
    this.leftPupil.scale.setScalar(curPupil);
    this.rightPupil.scale.setScalar(curPupil);

    this.leftEyelid.rotation.x = THREE.MathUtils.damp(
      this.leftEyelid.rotation.x,
      targetLidRotX,
      16,
      dt,
    );
    this.rightEyelid.rotation.x = THREE.MathUtils.damp(
      this.rightEyelid.rotation.x,
      targetLidRotX,
      16,
      dt,
    );

    this.leftBrow.position.y = THREE.MathUtils.damp(
      this.leftBrow.position.y,
      targetBrowY,
      10,
      dt,
    );
    this.rightBrow.position.y = THREE.MathUtils.damp(
      this.rightBrow.position.y,
      targetBrowY,
      10,
      dt,
    );
    this.leftBrow.rotation.z = THREE.MathUtils.damp(
      this.leftBrow.rotation.z,
      -targetBrowTilt,
      10,
      dt,
    );
    this.rightBrow.rotation.z = THREE.MathUtils.damp(
      this.rightBrow.rotation.z,
      targetBrowTilt,
      10,
      dt,
    );

    this.sweatDrop.visible = !this.dead && mood === 'scared';
    if (this.sweatDrop.visible) {
      this.sweatDrop.position.y = 0.62 - ((elapsed * 1.8) % 0.16);
    }

    const cheekOp = this.dead ? 0.05 : mood === 'happy' ? 0.72 : mood === 'sad' ? 0.15 : 0.4;
    this.cheekMat.opacity = THREE.MathUtils.damp(this.cheekMat.opacity, cheekOp, 8, dt);
    void this.leftEyeGroup;
    void this.rightEyeGroup;
  }

  public dispose(): void {
    this.geos.forEach((g) => g.dispose());
    this.bodyMat.dispose();
    this.wingMat.dispose();
    this.browMat.dispose();
    this.cheekMat.dispose();
    this.billMat.dispose();
    this.eyeWhiteMat.dispose();
    this.pupilMat.dispose();
    this.cushionMat.dispose();
    this.woodMat.dispose();
    this.sweatMat.dispose();
    this.starMat.dispose();
    this.tongueMat.dispose();
  }
}
