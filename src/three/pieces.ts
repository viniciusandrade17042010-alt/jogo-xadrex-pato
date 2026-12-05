import * as THREE from 'three';
import { PieceColor, PieceType } from '../types/chess';

export interface PieceMaterials {
  whiteBody: THREE.MeshStandardMaterial;
  blackBody: THREE.MeshStandardMaterial;
  whiteTrim: THREE.MeshStandardMaterial;
  blackTrim: THREE.MeshStandardMaterial;
  feltBase: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createPieceMaterials(): PieceMaterials {
  const whiteBody = new THREE.MeshStandardMaterial({
    color: 0xf4ede0,
    roughness: 0.28,
    metalness: 0.04,
  });

  const blackBody = new THREE.MeshStandardMaterial({
    color: 0x262322,
    roughness: 0.24,
    metalness: 0.08,
  });

  const whiteTrim = new THREE.MeshStandardMaterial({
    color: 0xd1a85c,
    roughness: 0.22,
    metalness: 0.82,
  });

  const blackTrim = new THREE.MeshStandardMaterial({
    color: 0xb58d46,
    roughness: 0.26,
    metalness: 0.84,
  });

  const feltBase = new THREE.MeshStandardMaterial({
    color: 0x275439,
    roughness: 0.92,
    metalness: 0.0,
  });

  return {
    whiteBody,
    blackBody,
    whiteTrim,
    blackTrim,
    feltBase,
    dispose: () => {
      whiteBody.dispose();
      blackBody.dispose();
      whiteTrim.dispose();
      blackTrim.dispose();
      feltBase.dispose();
    },
  };
}

function latheFromProfile(profile: [number, number][], segments = 24): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

export class PieceGeometryCache {
  private geos: THREE.BufferGeometry[] = [];
  private feltGeo: THREE.CylinderGeometry;
  private pawnBodyGeo: THREE.LatheGeometry;
  private pawnHeadGeo: THREE.SphereGeometry;
  private rookBodyGeo: THREE.LatheGeometry;
  private battlementGeo: THREE.BoxGeometry;
  private knightBaseGeo: THREE.LatheGeometry;
  private knightHeadGeo: THREE.ExtrudeGeometry;
  private knightManeGeo: THREE.BoxGeometry;
  private bishopBodyGeo: THREE.LatheGeometry;
  private bishopMitreGeo: THREE.SphereGeometry;
  private bishopFinialGeo: THREE.SphereGeometry;
  private queenBodyGeo: THREE.LatheGeometry;
  private queenSpikeGeo: THREE.ConeGeometry;
  private queenOrbGeo: THREE.SphereGeometry;
  private kingBodyGeo: THREE.LatheGeometry;
  private kingCrossVGeo: THREE.BoxGeometry;
  private kingCrossHGeo: THREE.BoxGeometry;
  private collarGeo: THREE.TorusGeometry;

  constructor() {
    this.feltGeo = new THREE.CylinderGeometry(0.32, 0.33, 0.035, 24);
    this.collarGeo = new THREE.TorusGeometry(0.18, 0.025, 10, 24);

    // Pawn
    this.pawnBodyGeo = latheFromProfile([
      [0.31, 0.035],
      [0.31, 0.085],
      [0.25, 0.13],
      [0.21, 0.16],
      [0.14, 0.32],
      [0.11, 0.44],
      [0.17, 0.47],
      [0.11, 0.5],
      [0, 0.51],
    ]);
    this.pawnHeadGeo = new THREE.SphereGeometry(0.145, 20, 16);

    // Rook
    this.rookBodyGeo = latheFromProfile([
      [0.33, 0.035],
      [0.33, 0.095],
      [0.27, 0.15],
      [0.22, 0.19],
      [0.19, 0.48],
      [0.24, 0.55],
      [0.25, 0.66],
      [0.17, 0.66],
      [0.17, 0.59],
      [0, 0.59],
    ]);
    this.battlementGeo = new THREE.BoxGeometry(0.095, 0.095, 0.085);

    // Knight
    this.knightBaseGeo = latheFromProfile([
      [0.33, 0.035],
      [0.33, 0.095],
      [0.27, 0.15],
      [0.23, 0.2],
      [0.2, 0.25],
      [0, 0.25],
    ]);

    const horseShape = new THREE.Shape();
    horseShape.moveTo(-0.15, 0.0);
    horseShape.lineTo(0.15, 0.0);
    horseShape.quadraticCurveTo(0.18, 0.18, 0.12, 0.34);
    horseShape.lineTo(0.24, 0.37); // snout bottom
    horseShape.quadraticCurveTo(0.27, 0.43, 0.2, 0.48); // muzzle tip
    horseShape.lineTo(0.07, 0.54); // bridge of nose
    horseShape.lineTo(0.05, 0.65); // ear tip
    horseShape.lineTo(-0.02, 0.57); // crown behind ear
    horseShape.quadraticCurveTo(-0.19, 0.47, -0.21, 0.24); // arched mane
    horseShape.lineTo(-0.15, 0.0);

    this.knightHeadGeo = new THREE.ExtrudeGeometry(horseShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    this.knightHeadGeo.translate(0, 0, -0.07);
    this.knightHeadGeo.computeVertexNormals();
    this.knightManeGeo = new THREE.BoxGeometry(0.06, 0.22, 0.07);

    // Bishop
    this.bishopBodyGeo = latheFromProfile([
      [0.32, 0.035],
      [0.32, 0.09],
      [0.26, 0.15],
      [0.2, 0.2],
      [0.14, 0.46],
      [0.18, 0.52],
      [0.13, 0.55],
      [0, 0.55],
    ]);
    this.bishopMitreGeo = new THREE.SphereGeometry(0.155, 20, 16);
    this.bishopMitreGeo.scale(0.88, 1.35, 0.88);
    this.bishopFinialGeo = new THREE.SphereGeometry(0.048, 14, 12);

    // Queen
    this.queenBodyGeo = latheFromProfile([
      [0.35, 0.035],
      [0.35, 0.095],
      [0.28, 0.16],
      [0.22, 0.22],
      [0.14, 0.56],
      [0.21, 0.65],
      [0.16, 0.69],
      [0.22, 0.81],
      [0.15, 0.81],
      [0, 0.76],
    ]);
    this.queenSpikeGeo = new THREE.ConeGeometry(0.036, 0.11, 8);
    this.queenOrbGeo = new THREE.SphereGeometry(0.068, 16, 14);

    // King
    this.kingBodyGeo = latheFromProfile([
      [0.36, 0.035],
      [0.36, 0.1],
      [0.29, 0.17],
      [0.23, 0.24],
      [0.15, 0.62],
      [0.22, 0.71],
      [0.17, 0.75],
      [0.23, 0.88],
      [0, 0.9],
    ]);
    this.kingCrossVGeo = new THREE.BoxGeometry(0.055, 0.19, 0.055);
    this.kingCrossHGeo = new THREE.BoxGeometry(0.15, 0.052, 0.055);

    this.geos.push(
      this.feltGeo,
      this.collarGeo,
      this.pawnBodyGeo,
      this.pawnHeadGeo,
      this.rookBodyGeo,
      this.battlementGeo,
      this.knightBaseGeo,
      this.knightHeadGeo,
      this.knightManeGeo,
      this.bishopBodyGeo,
      this.bishopMitreGeo,
      this.bishopFinialGeo,
      this.queenBodyGeo,
      this.queenSpikeGeo,
      this.queenOrbGeo,
      this.kingBodyGeo,
      this.kingCrossVGeo,
      this.kingCrossHGeo,
    );
  }

  public buildPieceMesh(
    type: PieceType,
    color: PieceColor,
    materials: PieceMaterials,
  ): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = color === 'w' ? materials.whiteBody : materials.blackBody;
    const trimMat = color === 'w' ? materials.whiteTrim : materials.blackTrim;

    // 1. Felt base pad (bottom-center pivot sits at y=0)
    const felt = new THREE.Mesh(this.feltGeo, materials.feltBase);
    felt.position.y = 0.0175;
    felt.castShadow = true;
    felt.receiveShadow = true;
    group.add(felt);

    if (type === 'p') {
      const body = new THREE.Mesh(this.pawnBodyGeo, bodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const head = new THREE.Mesh(this.pawnHeadGeo, bodyMat);
      head.position.y = 0.63;
      head.castShadow = true;
      group.add(head);
    } else if (type === 'r') {
      const body = new THREE.Mesh(this.rookBodyGeo, bodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // 4 battlements around parapet
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        const b = new THREE.Mesh(this.battlementGeo, bodyMat);
        b.position.set(Math.cos(angle) * 0.19, 0.705, Math.sin(angle) * 0.19);
        b.rotation.y = -angle;
        b.castShadow = true;
        group.add(b);
      }
    } else if (type === 'n') {
      const base = new THREE.Mesh(this.knightBaseGeo, bodyMat);
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const head = new THREE.Mesh(this.knightHeadGeo, bodyMat);
      head.position.y = 0.22;
      // Rotate so White knights face -Z (toward opponent) and Black knights face +Z (toward player)
      head.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;
      head.castShadow = true;
      head.receiveShadow = true;
      group.add(head);

      const collar = new THREE.Mesh(this.collarGeo, trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.24;
      collar.scale.setScalar(1.12);
      group.add(collar);
    } else if (type === 'b') {
      const body = new THREE.Mesh(this.bishopBodyGeo, bodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const mitre = new THREE.Mesh(this.bishopMitreGeo, bodyMat);
      mitre.position.y = 0.7;
      mitre.castShadow = true;
      group.add(mitre);

      const collar = new THREE.Mesh(this.collarGeo, trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.53;
      collar.scale.setScalar(0.95);
      group.add(collar);

      const finial = new THREE.Mesh(this.bishopFinialGeo, trimMat);
      finial.position.y = 0.92;
      finial.castShadow = true;
      group.add(finial);
    } else if (type === 'q') {
      const body = new THREE.Mesh(this.queenBodyGeo, bodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const collar = new THREE.Mesh(this.collarGeo, trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.67;
      collar.scale.setScalar(1.08);
      group.add(collar);

      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(this.queenSpikeGeo, trimMat);
        spike.position.set(Math.cos(angle) * 0.16, 0.86, Math.sin(angle) * 0.16);
        spike.castShadow = true;
        group.add(spike);
      }

      const orb = new THREE.Mesh(this.queenOrbGeo, bodyMat);
      orb.position.y = 0.87;
      orb.castShadow = true;
      group.add(orb);

      const topJewel = new THREE.Mesh(this.bishopFinialGeo, trimMat);
      topJewel.position.y = 0.96;
      topJewel.scale.setScalar(0.75);
      group.add(topJewel);
    } else if (type === 'k') {
      const body = new THREE.Mesh(this.kingBodyGeo, bodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const collar = new THREE.Mesh(this.collarGeo, trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.73;
      collar.scale.setScalar(1.14);
      group.add(collar);

      const crossV = new THREE.Mesh(this.kingCrossVGeo, trimMat);
      crossV.position.y = 0.99;
      crossV.castShadow = true;
      group.add(crossV);

      const crossH = new THREE.Mesh(this.kingCrossHGeo, trimMat);
      crossH.position.y = 1.02;
      crossH.castShadow = true;
      group.add(crossH);
    }

    return group;
  }

  public dispose(): void {
    this.geos.forEach((g) => g.dispose());
  }
}
