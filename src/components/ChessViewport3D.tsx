import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Chess, Move, Square } from 'chess.js';
import { DuckColor, DuckMood, PieceColor, PieceType } from '../types/chess';
import {
  createBoardCoordinateTexture,
  createContactShadowTexture,
  createWoodTexture,
} from '../three/textures';
import { createPieceMaterials, PieceGeometryCache } from '../three/pieces';
import { DuckOpponent } from '../three/duck';
import { buildBarEnvironment } from '../three/barEnvironment';

interface ChessViewport3DProps {
  fen: string;
  turn: PieceColor;
  isGameOver: boolean;
  isAiThinking: boolean;
  isPaused: boolean;
  isBoardFlipped: boolean;
  flipSignal: number;
  isDuckDead: boolean;
  isArrested: boolean;
  duckColor: DuckColor;
  duckMood: DuckMood;
  duckQuackSignal: number;
  lastMove: { from: Square; to: Square } | null;
  checkedKingSquare: Square | null;
  legalMovesFromSquare: (square: Square) => Move[];
  onMoveAttempt: (from: Square, to: Square) => void;
  onBlockedMoveAttempt?: (from: Square, to: Square) => void;
  onDuckTap?: () => void;
}

const SQUARE_SIZE = 1.0;
const BOARD_TOP_Y = 0.22;

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function squareToWorld(square: Square): { x: number; z: number } {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = parseInt(square[1], 10) - 1; // 0..7 where rank 1 is index 0
  const x = (fileIdx - 3.5) * SQUARE_SIZE;
  const z = (3.5 - rankIdx) * SQUARE_SIZE; // rank 1 at +3.5 (player side), rank 8 at -3.5 (duck side)
  return { x, z };
}

function worldToSquare(x: number, z: number): Square | null {
  const fileIdx = Math.round(x / SQUARE_SIZE + 3.5);
  const rankIdx = Math.round(3.5 - z / SQUARE_SIZE);
  if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return null;
  return `${FILES[fileIdx]}${rankIdx + 1}` as Square;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface ActivePieceObj {
  id: string;
  square: Square;
  type: PieceType;
  color: PieceColor;
  group: THREE.Group;
  targetX: number;
  targetZ: number;
  animStartX: number;
  animStartZ: number;
  animProgress: number; // 0..1, 1 = settled
  knocked: boolean;
  vx: number;
  vy: number;
  vz: number;
  rvx: number;
  rvy: number;
  rvz: number;
}

// Reusable scratch math objects (zero GC in render loop)
const _pointerNdc = new THREE.Vector2();
const _rayOriginHit = new THREE.Vector3();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BOARD_TOP_Y + 0.4));
const _boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_TOP_Y);

export const ChessViewport3D: React.FC<ChessViewport3DProps> = ({
  fen,
  turn,
  isGameOver,
  isAiThinking,
  isPaused,
  isBoardFlipped,
  flipSignal,
  isDuckDead,
  isArrested,
  duckColor,
  duckMood,
  duckQuackSignal,
  lastMove,
  checkedKingSquare,
  legalMovesFromSquare,
  onMoveAttempt,
  onBlockedMoveAttempt,
  onDuckTap,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Refs synced with React props so WebGL lifecycle never tears down
  const propsRef = useRef({
    fen,
    turn,
    isGameOver,
    isAiThinking,
    isPaused,
    isBoardFlipped,
    isDuckDead,
    isArrested,
    duckColor,
    duckMood,
    lastMove,
    checkedKingSquare,
    legalMovesFromSquare,
    onMoveAttempt,
    onBlockedMoveAttempt,
    onDuckTap,
  });
  propsRef.current = {
    fen,
    turn,
    isGameOver,
    isAiThinking,
    isPaused,
    isBoardFlipped,
    isDuckDead,
    isArrested,
    duckColor,
    duckMood,
    lastMove,
    checkedKingSquare,
    legalMovesFromSquare,
    onMoveAttempt,
    onBlockedMoveAttempt,
    onDuckTap,
  };

  const sceneApiRef = useRef<{
    syncBoardFromFen: (newFen: string, animateLastMove: { from: Square; to: Square } | null) => void;
    updateHighlights: () => void;
    setDuckColor: (c: DuckColor) => void;
    setDuckMood: (m: DuckMood) => void;
    setDuckDead: (dead: boolean) => void;
    setArrested: (arrested: boolean) => void;
    triggerDuckQuack: () => void;
    triggerBoardFlip: () => void;
    resetBoardFlip: () => void;
  } | null>(null);

  const selectedSquareRef = useRef<Square | null>(null);
  const castlingPairSquaresRef = useRef<Set<Square>>(new Set());
  const legalTargetsRef = useRef<Map<Square, Move>>(new Map());
  const prevFenRef = useRef<string>(fen);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const bgHex = 0x253829;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    scene.add(camera);
    const baseCamPos = new THREE.Vector3();
    const baseCamTarget = new THREE.Vector3(0, 0.35, -0.75);
    let cameraShakeTimer = 0;
    let cameraShakeMax = 0.4;
    let cameraShakeAmp = 0;

    const triggerCameraShake = (duration: number, amp: number) => {
      cameraShakeMax = Math.max(duration, 0.05);
      cameraShakeTimer = Math.max(cameraShakeTimer, duration);
      cameraShakeAmp = Math.max(cameraShakeAmp, amp);
    };

    const updateCameraFraming = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      camera.aspect = aspect;
      // Centered front-facing top-angled player view, pulled back cleanly on narrow portrait screens
      const portraitPull = aspect < 1 ? Math.min(1.68, 1.05 / Math.max(0.54, aspect)) : 1;
      baseCamPos.set(0, 8.6 * portraitPull, 9.1 * portraitPull);
      camera.position.copy(baseCamPos);
      camera.lookAt(baseCamTarget);
      camera.updateProjectionMatrix();
    };
    updateCameraFraming(width, height);

    // Mandatory studio reflection environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Calm, warm afternoon-study lighting rig in green & brown tones
    const hemiLight = new THREE.HemisphereLight(0xd5e3d6, 0x2b1f16, 0.56);
    hemiLight.position.set(0, 15, 0);
    scene.add(hemiLight);

    // Warm lamp spotlight over the chessboard & pieces
    const boardSpot = new THREE.SpotLight(0xffeacc, 54, 28, Math.PI / 4.2, 0.62, 1.2);
    boardSpot.position.set(2.4, 11.2, 4.2);
    boardSpot.target.position.set(0, 0.2, 0);
    boardSpot.castShadow = !isSoftwareGl;
    boardSpot.shadow.mapSize.set(1024, 1024);
    boardSpot.shadow.camera.near = 2;
    boardSpot.shadow.camera.far = 26;
    boardSpot.shadow.bias = -0.0004;
    boardSpot.shadow.normalBias = 0.02;
    scene.add(boardSpot);
    scene.add(boardSpot.target);

    // Dedicated warm spotlight illuminating the 3D duck companion
    const duckSpot = new THREE.SpotLight(0xffeed4, 34, 20, Math.PI / 5.0, 0.68, 1.2);
    duckSpot.position.set(1.2, 7.6, -1.2);
    duckSpot.target.position.set(0, 1.1, -5.85);
    duckSpot.castShadow = !isSoftwareGl;
    duckSpot.shadow.mapSize.set(512, 512);
    duckSpot.shadow.camera.near = 1;
    duckSpot.shadow.camera.far = 18;
    duckSpot.shadow.bias = -0.0005;
    duckSpot.shadow.normalBias = 0.02;
    scene.add(duckSpot);
    scene.add(duckSpot.target);

    // Gentle sage-green rim light to define silhouettes comfortably
    const rimLight = new THREE.DirectionalLight(0xd8ead9, 0.62);
    rimLight.position.set(-5.5, 6.5, -9);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Warm dark walnut wooden study tabletop beneath board and duck
    const tableWoodTex = createWoodTexture('#3F2D21', '#2B1D14', maxAniso);
    tableWoodTex.repeat.set(10, 10);
    const tableGeo = new THREE.PlaneGeometry(80, 80);
    const tableMat = new THREE.MeshStandardMaterial({
      map: tableWoodTex,
      roughness: 0.78,
      metalness: 0.02,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.rotation.x = -Math.PI / 2;
    tableMesh.position.y = -0.02;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    // Classic Casual Bar Environment (counter, bottles, banker lamp, mugs)
    const barEnv = buildBarEnvironment(maxAniso, isSoftwareGl);
    scene.add(barEnv.group);

    // Chessboard Frame & Squares
    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const frameTex = createBoardCoordinateTexture(maxAniso);
    const frameGeo = new THREE.BoxGeometry(9.4, BOARD_TOP_Y, 9.4);
    const frameSideMat = new THREE.MeshStandardMaterial({
      color: 0x3b2314,
      roughness: 0.45,
      metalness: 0.05,
    });
    const frameTopMat = new THREE.MeshStandardMaterial({
      map: frameTex,
      roughness: 0.38,
      metalness: 0.05,
    });
    const frameMesh = new THREE.Mesh(frameGeo, [
      frameSideMat,
      frameSideMat,
      frameTopMat,
      frameSideMat,
      frameSideMat,
      frameSideMat,
    ]);
    frameMesh.position.y = BOARD_TOP_Y / 2 - 0.005;
    frameMesh.receiveShadow = true;
    frameMesh.castShadow = true;
    boardGroup.add(frameMesh);

    // Classic green tournament felt underside so the flipped board looks solid & intact
    const feltBottomGeo = new THREE.BoxGeometry(8.1, 0.014, 8.1);
    const feltBottomMat = new THREE.MeshStandardMaterial({
      color: 0x24422e,
      roughness: 0.92,
      metalness: 0.0,
    });
    const feltBottomMesh = new THREE.Mesh(feltBottomGeo, feltBottomMat);
    feltBottomMesh.position.y = -0.008;
    feltBottomMesh.receiveShadow = true;
    boardGroup.add(feltBottomMesh);

    // Soft contact shadow under the board frame
    const contactShadowTex = createContactShadowTexture();
    const boardShadowGeo = new THREE.PlaneGeometry(10.8, 10.8);
    const boardShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const boardShadow = new THREE.Mesh(boardShadowGeo, boardShadowMat);
    boardShadow.rotation.x = -Math.PI / 2;
    boardShadow.position.y = 0.0;
    scene.add(boardShadow);

    // 64 Board tiles
    const lightWoodTex = createWoodTexture('#ECDCC6', '#D4BD9C', maxAniso);
    const darkWoodTex = createWoodTexture('#7A5035', '#52321E', maxAniso);

    const lightTileMat = new THREE.MeshStandardMaterial({
      map: lightWoodTex,
      roughness: 0.34,
      metalness: 0.03,
    });
    const darkTileMat = new THREE.MeshStandardMaterial({
      map: darkWoodTex,
      roughness: 0.36,
      metalness: 0.04,
    });

    const tileGeo = new THREE.BoxGeometry(SQUARE_SIZE, 0.03, SQUARE_SIZE);
    const tileMeshes = new Map<Square, THREE.Mesh>();
    const clickableTiles: THREE.Mesh[] = [];

    for (let rank = 1; rank <= 8; rank++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${rank}` as Square;
        const isLight = (f + rank) % 2 === 1;
        const tile = new THREE.Mesh(tileGeo, isLight ? lightTileMat : darkTileMat);
        const { x, z } = squareToWorld(sq);
        tile.position.set(x, BOARD_TOP_Y - 0.01, z);
        tile.receiveShadow = true;
        tile.userData.square = sq;
        boardGroup.add(tile);
        tileMeshes.set(sq, tile);
        clickableTiles.push(tile);
      }
    }

    // Visual overlays on board (Selection, Last Move, Check, Legal Moves, Drag Hover)
    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    const flatHighlightGeo = new THREE.PlaneGeometry(SQUARE_SIZE * 0.94, SQUARE_SIZE * 0.94);

    const makeSquareOverlay = (colorHex: number, opacity: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(flatHighlightGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = BOARD_TOP_Y + 0.006;
      mesh.visible = false;
      overlayGroup.add(mesh);
      return mesh;
    };

    const selectOverlay = makeSquareOverlay(0xf59e0b, 0.42);
    const lastMoveFromOverlay = makeSquareOverlay(0xfbbf24, 0.26);
    const lastMoveToOverlay = makeSquareOverlay(0xfbbf24, 0.32);
    const checkOverlay = makeSquareOverlay(0xef4444, 0.52);
    const hoverOverlay = makeSquareOverlay(0x10b981, 0.36);

    // Legal move marker pool (up to 28 markers)
    const moveDotGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.025, 20);
    const moveDotMat = new THREE.MeshBasicMaterial({
      color: 0x059669,
      transparent: true,
      opacity: 0.78,
    });
    const captureRingGeo = new THREE.RingGeometry(0.32, 0.43, 28);
    const captureRingMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    const moveMarkers: THREE.Mesh[] = [];
    const captureMarkers: THREE.Mesh[] = [];
    for (let i = 0; i < 28; i++) {
      const dot = new THREE.Mesh(moveDotGeo, moveDotMat);
      dot.position.y = BOARD_TOP_Y + 0.02;
      dot.visible = false;
      overlayGroup.add(dot);
      moveMarkers.push(dot);

      const ring = new THREE.Mesh(captureRingGeo, captureRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = BOARD_TOP_Y + 0.015;
      ring.visible = false;
      overlayGroup.add(ring);
      captureMarkers.push(ring);
    }

    // 3D Duck Opponent behind Rank 8 (centered directly in front of player)
    const duck = new DuckOpponent(propsRef.current.duckColor);
    duck.group.position.set(0, 0, -5.85);
    duck.group.scale.setScalar(1.05);
    duck.group.traverse((obj) => {
      obj.userData.isDuck = true;
    });
    scene.add(duck.group);

    // Duck contact shadow
    const duckShadowGeo = new THREE.PlaneGeometry(2.8, 2.8);
    const duckShadow = new THREE.Mesh(duckShadowGeo, boardShadowMat);
    duckShadow.rotation.x = -Math.PI / 2;
    duckShadow.position.set(0, 0.002, -5.85);
    scene.add(duckShadow);

    // Pieces state
    const pieceMaterials = createPieceMaterials();
    const pieceCache = new PieceGeometryCache();
    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    const activePieces = new Map<Square, ActivePieceObj>();
    const dyingPieces: { group: THREE.Group; timer: number }[] = [];

    const syncBoardFromFen = (
      newFen: string,
      animateMove: { from: Square; to: Square } | null,
    ) => {
      const chess = new Chess(newFen);
      const board = chess.board();

      // Build desired map
      const desired = new Map<Square, { type: PieceType; color: PieceColor }>();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = board[r][c];
          if (cell) {
            const sq = `${FILES[c]}${8 - r}` as Square;
            desired.set(sq, { type: cell.type, color: cell.color });
          }
        }
      }

      // Check if we can smoothly animate from->to
      let movedPieceObj: ActivePieceObj | undefined;
      let castlingRookObj: ActivePieceObj | undefined;
      let castlingRookDestination: Square | null = null;
      if (animateMove && activePieces.has(animateMove.from)) {
        const candidate = activePieces.get(animateMove.from)!;
        const destTarget = desired.get(animateMove.to);
        if (destTarget && destTarget.color === candidate.color) {
          movedPieceObj = candidate;
          activePieces.delete(animateMove.from);

          // If there was an enemy piece at destination, retire it cleanly
          const capturedObj = activePieces.get(animateMove.to);
          if (capturedObj) {
            activePieces.delete(animateMove.to);
            dyingPieces.push({ group: capturedObj.group, timer: 0 });
          }
        }
      }

      if (
        animateMove &&
        (animateMove.from === 'e1' || animateMove.from === 'e8') &&
        (animateMove.to === 'g1' || animateMove.to === 'c1' ||
          animateMove.to === 'g8' || animateMove.to === 'c8')
      ) {
        const rank = animateMove.from[1];
        const kingSide = animateMove.to[0] === 'g';
        const rookFrom = `${kingSide ? 'h' : 'a'}${rank}` as Square;
        castlingRookDestination = `${kingSide ? 'f' : 'd'}${rank}` as Square;
        const rook = activePieces.get(rookFrom);
        const rookTarget = desired.get(castlingRookDestination);
        if (
          rook &&
          rook.type === 'r' &&
          rookTarget?.type === 'r' &&
          rookTarget.color === rook.color
        ) {
          castlingRookObj = rook;
          activePieces.delete(rookFrom);
        } else {
          castlingRookDestination = null;
        }
      }

      // Helper to tag all child meshes of a piece group with its current square
      const tagPieceSquare = (grp: THREE.Group, sq: Square) => {
        grp.userData.pieceSquare = sq;
        grp.traverse((child) => {
          child.userData.pieceSquare = sq;
        });
      };

      // Dispose/retire any pieces no longer matching
      const nextActive = new Map<Square, ActivePieceObj>();
      if (movedPieceObj && animateMove) {
        const destDesired = desired.get(animateMove.to)!;
        // Handle pawn promotion swap seamlessly
        if (destDesired.type !== movedPieceObj.type) {
          piecesGroup.remove(movedPieceObj.group);
          const promotedGroup = pieceCache.buildPieceMesh(
            destDesired.type,
            destDesired.color,
            pieceMaterials,
          );
          promotedGroup.position.copy(movedPieceObj.group.position);
          piecesGroup.add(promotedGroup);
          movedPieceObj = {
            ...movedPieceObj,
            type: destDesired.type,
            group: promotedGroup,
          };
        }
        const { x, z } = squareToWorld(animateMove.to);
        movedPieceObj.square = animateMove.to;
        movedPieceObj.animStartX = movedPieceObj.group.position.x;
        movedPieceObj.animStartZ = movedPieceObj.group.position.z;
        movedPieceObj.targetX = x;
        movedPieceObj.targetZ = z;
        movedPieceObj.animProgress = 0;
        tagPieceSquare(movedPieceObj.group, animateMove.to);
        nextActive.set(animateMove.to, movedPieceObj);
      }

      if (castlingRookObj && castlingRookDestination) {
        const { x, z } = squareToWorld(castlingRookDestination);
        castlingRookObj.square = castlingRookDestination;
        castlingRookObj.animStartX = castlingRookObj.group.position.x;
        castlingRookObj.animStartZ = castlingRookObj.group.position.z;
        castlingRookObj.targetX = x;
        castlingRookObj.targetZ = z;
        castlingRookObj.animProgress = 0;
        tagPieceSquare(castlingRookObj.group, castlingRookDestination);
        nextActive.set(castlingRookDestination, castlingRookObj);
      }

      // Reuse unchanged pieces, remove stale ones
      activePieces.forEach((obj, sq) => {
        const d = desired.get(sq);
        if (d && d.type === obj.type && d.color === obj.color && !nextActive.has(sq)) {
          tagPieceSquare(obj.group, sq);
          nextActive.set(sq, obj);
        } else {
          piecesGroup.remove(obj.group);
        }
      });

      // Spawn any remaining pieces (initial board, castling rook, undo, etc.)
      desired.forEach((info, sq) => {
        if (!nextActive.has(sq)) {
          const group = pieceCache.buildPieceMesh(info.type, info.color, pieceMaterials);
          const { x, z } = squareToWorld(sq);
          group.position.set(x, BOARD_TOP_Y, z);
          tagPieceSquare(group, sq);
          piecesGroup.add(group);
          nextActive.set(sq, {
            id: `${info.color}-${info.type}-${sq}`,
            square: sq,
            type: info.type,
            color: info.color,
            group,
            targetX: x,
            targetZ: z,
            animStartX: x,
            animStartZ: z,
            animProgress: 1,
            knocked: false,
            vx: 0,
            vy: 0,
            vz: 0,
            rvx: 0,
            rvy: 0,
            rvz: 0,
          });
        }
      });

      activePieces.clear();
      nextActive.forEach((v, k) => activePieces.set(k, v));
    };

    const updateHighlights = () => {
      const { lastMove: lm, checkedKingSquare: chk } = propsRef.current;

      if (lm) {
        const f = squareToWorld(lm.from);
        const t = squareToWorld(lm.to);
        lastMoveFromOverlay.position.set(f.x, BOARD_TOP_Y + 0.005, f.z);
        lastMoveFromOverlay.visible = true;
        lastMoveToOverlay.position.set(t.x, BOARD_TOP_Y + 0.005, t.z);
        lastMoveToOverlay.visible = true;
      } else {
        lastMoveFromOverlay.visible = false;
        lastMoveToOverlay.visible = false;
      }

      if (chk) {
        const c = squareToWorld(chk);
        checkOverlay.position.set(c.x, BOARD_TOP_Y + 0.007, c.z);
        checkOverlay.visible = true;
      } else {
        checkOverlay.visible = false;
      }

      const sel = selectedSquareRef.current;
      if (sel) {
        const s = squareToWorld(sel);
        selectOverlay.position.set(s.x, BOARD_TOP_Y + 0.008, s.z);
        selectOverlay.visible = true;
      } else {
        selectOverlay.visible = false;
      }

      moveMarkers.forEach((m) => (m.visible = false));
      captureMarkers.forEach((m) => (m.visible = false));

      let dotIdx = 0;
      let capIdx = 0;
      legalTargetsRef.current.forEach((move, targetSq) => {
        const { x, z } = squareToWorld(targetSq);
        if (move.captured) {
          if (capIdx < captureMarkers.length) {
            captureMarkers[capIdx].position.set(x, BOARD_TOP_Y + 0.015, z);
            captureMarkers[capIdx].visible = true;
            capIdx++;
          }
        } else {
          if (dotIdx < moveMarkers.length) {
            moveMarkers[dotIdx].position.set(x, BOARD_TOP_Y + 0.02, z);
            moveMarkers[dotIdx].visible = true;
            dotIdx++;
          }
        }
      });
    };

    syncBoardFromFen(propsRef.current.fen, null);
    updateHighlights();

    // 3D Player Arm for "Virar Tabuleiro" sweep animation
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0.9, 5.4);
    armPivot.visible = false;
    scene.add(armPivot);

    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x3b4f3d,
      roughness: 0.85,
      metalness: 0.02,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x5c412c,
      roughness: 0.8,
      metalness: 0.02,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xd9a782,
      roughness: 0.65,
      metalness: 0.02,
    });

    const upperArmGeo = new THREE.CylinderGeometry(0.32, 0.28, 3.0, 16);
    upperArmGeo.rotateX(Math.PI / 2);
    const upperArm = new THREE.Mesh(upperArmGeo, sleeveMat);
    upperArm.position.set(0, 0.1, -1.5);
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const cuffGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.24, 16);
    cuffGeo.rotateX(Math.PI / 2);
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(0, 0.06, -3.05);
    cuff.castShadow = true;
    armPivot.add(cuff);

    const forearmGeo = new THREE.CylinderGeometry(0.24, 0.2, 2.7, 16);
    forearmGeo.rotateX(Math.PI / 2);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.set(0, -0.05, -4.45);
    forearm.castShadow = true;
    armPivot.add(forearm);

    const handGeo = new THREE.SphereGeometry(0.32, 16, 14);
    handGeo.scale(1.15, 0.72, 1.35);
    const handMesh = new THREE.Mesh(handGeo, skinMat);
    handMesh.position.set(0, -0.1, -5.95);
    handMesh.castShadow = true;
    armPivot.add(handMesh);

    let armSweepProgress = -1; // -1 inactive, 0..1.25 sweeping
    let boardFlipElapsed = -1; // -1 inactive, >=0 flipping/flipped
    let boardFlipImpactPlayed = false;
    let boardLandedShake = false;

    // 3D Slapping Hand + Impact Shockwave Ring for hitting the Duck
    const duckSlapPivot = new THREE.Group();
    duckSlapPivot.position.set(0, 1.55, -5.6);
    duckSlapPivot.visible = false;
    scene.add(duckSlapPivot);

    const slapArmGeo = new THREE.CylinderGeometry(0.18, 0.15, 2.1, 14);
    slapArmGeo.rotateZ(Math.PI / 2);
    const slapArmMesh = new THREE.Mesh(slapArmGeo, skinMat);
    slapArmMesh.position.set(1.4, 0, 0);
    slapArmMesh.castShadow = true;
    duckSlapPivot.add(slapArmMesh);

    const slapPalmGeo = new THREE.BoxGeometry(0.56, 0.46, 0.16);
    const slapPalmMesh = new THREE.Mesh(slapPalmGeo, skinMat);
    slapPalmMesh.position.set(2.55, 0, 0);
    slapPalmMesh.castShadow = true;
    duckSlapPivot.add(slapPalmMesh);

    const slapRingGeo = new THREE.RingGeometry(0.18, 0.36, 24);
    const slapRingMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slapRing = new THREE.Mesh(slapRingGeo, slapRingMat);
    slapRing.position.set(0, 1.55, -5.2);
    slapRing.visible = false;
    scene.add(slapRing);

    let duckSlapAnim = -1;
    let duckSlapDir = 1;

    // 3D Iron Prison Cell Bars (attached to camera so they slam across any viewport ratio) + Police Lights
    const prisonBarsGroup = new THREE.Group();
    prisonBarsGroup.position.set(0, 2.5, -2.75);
    prisonBarsGroup.visible = false;
    camera.add(prisonBarsGroup);

    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1e242b,
      metalness: 0.78,
      roughness: 0.34,
    });
    const jailBarGeo = new THREE.CylinderGeometry(0.036, 0.036, 2.75, 12);
    for (let i = -5; i <= 5; i++) {
      const bar = new THREE.Mesh(jailBarGeo, ironMat);
      bar.position.set(i * 0.42, 0, 0);
      prisonBarsGroup.add(bar);
    }
    const jailCrossGeo = new THREE.BoxGeometry(4.8, 0.075, 0.08);
    [-0.56, 0.56].forEach((cy) => {
      const cross = new THREE.Mesh(jailCrossGeo, ironMat);
      cross.position.set(0, cy, 0.01);
      prisonBarsGroup.add(cross);
    });

    const policeRedLight = new THREE.PointLight(0xff1e2d, 0, 22, 1.5);
    policeRedLight.position.set(-5.5, 4.8, 2.5);
    scene.add(policeRedLight);

    const policeBlueLight = new THREE.PointLight(0x2563eb, 0, 22, 1.5);
    policeBlueLight.position.set(5.5, 4.8, 2.5);
    scene.add(policeBlueLight);

    let prisonDropElapsed = -1;
    let isPrisonActive = false;

    sceneApiRef.current = {
      syncBoardFromFen,
      updateHighlights,
      setDuckColor: (c: DuckColor) => duck.setColor(c),
      setDuckMood: (m: DuckMood) => duck.setMood(m),
      setDuckDead: (dead: boolean) => {
        duck.setDead(dead);
        if (dead) {
          triggerCameraShake(0.55, 0.46);
        }
      },
      setArrested: (arrested: boolean) => {
        isPrisonActive = arrested;
        if (arrested) {
          prisonBarsGroup.visible = true;
          prisonDropElapsed = 0;
          triggerCameraShake(0.45, 0.42);
        } else {
          prisonBarsGroup.visible = false;
          prisonBarsGroup.position.y = 2.5;
          prisonDropElapsed = -1;
          policeRedLight.intensity = 0;
          policeBlueLight.intensity = 0;
        }
      },
      triggerDuckQuack: () => duck.triggerQuack(0.42),
      triggerBoardFlip: () => {
        selectedSquareRef.current = null;
        castlingPairSquaresRef.current.clear();
        legalTargetsRef.current.clear();
        updateHighlights();
        overlayGroup.visible = false;
        armSweepProgress = 0;
        boardFlipElapsed = 0;
        boardFlipImpactPlayed = false;
        boardLandedShake = false;
        armPivot.visible = true;
        armPivot.rotation.y = 1.25;
        triggerCameraShake(0.62, 0.54);
      },
      resetBoardFlip: () => {
        armSweepProgress = -1;
        boardFlipElapsed = -1;
        boardFlipImpactPlayed = false;
        boardLandedShake = false;
        armPivot.visible = false;
        overlayGroup.visible = true;
        boardGroup.rotation.set(0, 0, 0);
        boardGroup.position.set(0, 0, 0);
        boardShadow.position.set(0, 0, 0);
        boardShadow.visible = true;
        cameraShakeTimer = 0;
        cameraShakeAmp = 0;
        activePieces.forEach((p) => {
          p.knocked = false;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
          p.rvx = 0;
          p.rvy = 0;
          p.rvz = 0;
          p.group.rotation.set(0, 0, 0);
          p.group.position.set(p.targetX, BOARD_TOP_Y, p.targetZ);
        });
      },
    };

    // Touch & Pointer Interaction (Tap-to-Move + Drag-and-Drop + Duck Slap)
    const raycaster = new THREE.Raycaster();
    let pointerDownSquare: Square | null = null;
    let lastCastlingTap: { square: Square; time: number } | null = null;
    let isDragging = false;
    let dragPiece: ActivePieceObj | null = null;
    let downClientX = 0;
    let downClientY = 0;
    let activePointerId: number | null = null;

    const hitTestDuck = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointerNdc, camera);
      const duckHits = raycaster.intersectObject(duck.group, true);
      if (duckHits.length === 0) return null;
      return duckHits[0].point.x;
    };

    const getPointerSquare = (clientX: number, clientY: number, preferPieces = true): Square | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointerNdc, camera);

      // 1. Check 3D piece meshes first (so tapping the upper half of a tall piece hits its actual square!)
      if (preferPieces) {
        const pieceHits = raycaster.intersectObjects(piecesGroup.children, true);
        if (pieceHits.length > 0) {
          const sq = pieceHits[0].object.userData.pieceSquare as Square | undefined;
          if (sq) return sq;
        }
      }

      // 2. Fall back to board plane intersection
      const hit = raycaster.ray.intersectPlane(_boardPlane, _rayOriginHit);
      if (hit) {
        const sq = worldToSquare(hit.x, hit.z);
        if (sq) return sq;
      }

      const intersects = raycaster.intersectObjects(clickableTiles, false);
      if (intersects.length > 0) {
        return intersects[0].object.userData.square as Square;
      }
      return null;
    };

    const getCastlingMovesForSquare = (sq: Square): Move[] => {
      const castleMoves = propsRef.current
        .legalMovesFromSquare('e1')
        .filter((move) => move.flags.includes('k') || move.flags.includes('q'));
      if (sq === 'e1') {
        const kingSide = castleMoves.find((move) => move.flags.includes('k'));
        const queenSide = castleMoves.find((move) => move.flags.includes('q'));
        return kingSide ? [kingSide] : queenSide ? [queenSide] : [];
      }
      return castleMoves.filter((move) => sq === (move.flags.includes('k') ? 'h1' : 'a1'));
    };

    const selectSquare = (sq: Square | null) => {
      selectedSquareRef.current = sq;
      castlingPairSquaresRef.current.clear();
      legalTargetsRef.current.clear();
      if (sq) {
        const moves = propsRef.current.legalMovesFromSquare(sq);
        moves.forEach((m) => legalTargetsRef.current.set(m.to as Square, m));
        const castle = getCastlingMovesForSquare(sq)[0];
        if (castle) {
          castlingPairSquaresRef.current.add('e1');
          castlingPairSquaresRef.current.add(castle.flags.includes('k') ? 'h1' : 'a1');
        }
      }
      updateHighlights();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;

      const {
        turn: curTurn,
        isGameOver: over,
        isAiThinking: thinking,
        isPaused: paused,
        isBoardFlipped: flipped,
        isDuckDead: duckDead,
        isArrested: arrested,
      } = propsRef.current;
      if (paused) return;

      // Allow violently slapping/tapping the 3D duck until knocked out!
      if (!duckDead && !arrested) {
        const duckHitX = hitTestDuck(e.clientX, e.clientY);
        if (duckHitX !== null) {
          duck.triggerSlap(duckHitX, 1.32);
          duckSlapDir = duckHitX >= 0 ? -1 : 1;
          duckSlapAnim = 0;
          duckSlapPivot.visible = true;
          duckSlapPivot.position.set(-duckSlapDir * 2.55, 1.62, -5.25);
          duckSlapPivot.scale.x = duckSlapDir;
          slapRing.visible = true;
          slapRing.position.set(duckHitX * 0.45, 1.65, -5.25);
          slapRing.scale.setScalar(0.4);
          slapRingMat.opacity = 0.95;
          triggerCameraShake(0.32, 0.25);
          propsRef.current.onDuckTap?.();
          return;
        }
      }

      if (arrested || flipped || over || thinking || curTurn !== 'w') return;

      const sq = getPointerSquare(e.clientX, e.clientY, true);
      if (!sq) {
        selectSquare(null);
        return;
      }

      activePointerId = e.pointerId;
      downClientX = e.clientX;
      downClientY = e.clientY;
      pointerDownSquare = sq;
      isDragging = false;

      const pieceOnSq = activePieces.get(sq);

      // If tapping a friendly piece, prepare selection / drag
      if (pieceOnSq && pieceOnSq.color === 'w') {
        if (selectedSquareRef.current !== sq) {
          selectSquare(sq);
        }
        dragPiece = pieceOnSq;
        renderer.domElement.setPointerCapture?.(e.pointerId);
      } else {
        dragPiece = null;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activePointerId !== e.pointerId) return;
      if (!dragPiece) return;

      const dist = Math.hypot(e.clientX - downClientX, e.clientY - downClientY);
      if (!isDragging && dist > 10) {
        isDragging = true;
      }

      if (isDragging) {
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_pointerNdc, camera);

        const hit = raycaster.ray.intersectPlane(_dragPlane, _rayOriginHit);
        if (hit) {
          dragPiece.group.position.set(
            THREE.MathUtils.clamp(hit.x, -4.3, 4.3),
            BOARD_TOP_Y + 0.55,
            THREE.MathUtils.clamp(hit.z, -4.3, 4.3),
          );
          const hoverSq = worldToSquare(hit.x, hit.z);
          if (hoverSq && legalTargetsRef.current.has(hoverSq)) {
            const p = squareToWorld(hoverSq);
            hoverOverlay.position.set(p.x, BOARD_TOP_Y + 0.01, p.z);
            hoverOverlay.visible = true;
          } else {
            hoverOverlay.visible = false;
          }
        }
      }
    };

    const finishPointer = (e: PointerEvent) => {
      if (activePointerId !== e.pointerId) return;
      activePointerId = null;
      hoverOverlay.visible = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);

      const {
        turn: curTurn,
        isGameOver: over,
        isAiThinking: thinking,
        onMoveAttempt: emitMove,
        onBlockedMoveAttempt: emitBlocked,
      } = propsRef.current;

      if (over || thinking || curTurn !== 'w') {
        if (dragPiece) {
          const { x, z } = squareToWorld(dragPiece.square);
          dragPiece.group.position.set(x, BOARD_TOP_Y, z);
        }
        dragPiece = null;
        isDragging = false;
        return;
      }

      // While dragging, use the board plane so the dragged piece itself doesn't block raycast
      const dropSq = getPointerSquare(e.clientX, e.clientY, !isDragging);

      if (isDragging && dragPiece) {
        lastCastlingTap = null;
        const originSq = dragPiece.square;
        isDragging = false;
        dragPiece = null;

        if (dropSq && dropSq !== originSq && legalTargetsRef.current.has(dropSq)) {
          selectedSquareRef.current = null;
          castlingPairSquaresRef.current.clear();
          legalTargetsRef.current.clear();
          updateHighlights();
          emitMove(originSq, dropSq);
        } else {
          if (dropSq && dropSq !== originSq) {
            emitBlocked?.(originSq, dropSq);
          }
          // Snap back smoothly
          const p = activePieces.get(originSq);
          if (p) {
            p.animStartX = p.group.position.x;
            p.animStartZ = p.group.position.z;
            p.animProgress = 0.25;
          }
        }
        return;
      }

      dragPiece = null;
      isDragging = false;

      // Tap / Click behavior
      if (!dropSq) {
        selectSquare(null);
        return;
      }

      const currentSel = selectedSquareRef.current;
      const castleMoves = getCastlingMovesForSquare(dropSq);
      const now = performance.now();
      if (
        castleMoves.length > 0 &&
        lastCastlingTap?.square === dropSq &&
        now - lastCastlingTap.time <= 400
      ) {
        const castle = castleMoves[0];
        lastCastlingTap = null;
        selectedSquareRef.current = null;
        castlingPairSquaresRef.current.clear();
        legalTargetsRef.current.clear();
        updateHighlights();
        emitMove(castle.from as Square, castle.to as Square);
        return;
      }
      lastCastlingTap = castleMoves.length > 0 ? { square: dropSq, time: now } : null;

      if (currentSel && legalTargetsRef.current.has(dropSq)) {
        selectedSquareRef.current = null;
        castlingPairSquaresRef.current.clear();
        legalTargetsRef.current.clear();
        updateHighlights();
        emitMove(currentSel, dropSq);
        return;
      }

      const tappedPiece = activePieces.get(dropSq);
      if (tappedPiece && tappedPiece.color === 'w') {
        if (currentSel === dropSq && pointerDownSquare === dropSq) {
          return;
        }
        selectSquare(dropSq);
      } else {
        if (currentSel && currentSel !== dropSq) {
          emitBlocked?.(currentSel, dropSq);
        }
        selectSquare(null);
      }
    };

    const canvasEl = renderer.domElement;
    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', finishPointer);
    canvasEl.addEventListener('pointercancel', finishPointer);

    // Resize observer
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      updateCameraFraming(w, h);
      renderer.setSize(w, h);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    };
    window.addEventListener('resize', onResize);

    // Pre-compile shaders on hardware WebGL
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation & Render Loop (with afterDraw software-WebGL pacing)
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.08);
      const elapsed = clock.getElapsedTime();

      // Update duck animations
      duck.update(dt, elapsed);

      // Update prison bars drop & alternating police lights
      if (isPrisonActive) {
        if (prisonDropElapsed >= 0) {
          prisonDropElapsed += dt;
          const dropDur = 0.26;
          if (prisonDropElapsed <= dropDur) {
            const t = prisonDropElapsed / dropDur;
            prisonBarsGroup.position.y = THREE.MathUtils.lerp(2.5, 0, t * t);
          } else {
            const after = prisonDropElapsed - dropDur;
            const bounce =
              after < 0.22
                ? Math.abs(Math.sin((after / 0.22) * Math.PI)) * 0.14 * (1 - after / 0.22)
                : 0;
            prisonBarsGroup.position.y = bounce;
          }
        }
        const flashPhase = Math.sin(elapsed * 11);
        policeRedLight.intensity = flashPhase > 0 ? 34 * flashPhase : 2;
        policeBlueLight.intensity = flashPhase < 0 ? 34 * -flashPhase : 2;
      }

      // Update duck slap hand whip & impact shockwave ring
      if (duckSlapAnim >= 0) {
        duckSlapAnim += dt * 5.2;
        if (duckSlapAnim <= 1.0) {
          const swing = Math.sin(duckSlapAnim * Math.PI);
          duckSlapPivot.rotation.y = duckSlapDir * THREE.MathUtils.lerp(1.35, -1.45, duckSlapAnim);
          duckSlapPivot.position.y = 1.62 + swing * 0.15;
          slapRing.scale.setScalar(0.5 + duckSlapAnim * 2.4);
          slapRingMat.opacity = Math.max(0, 0.95 * (1 - duckSlapAnim));
        } else {
          duckSlapAnim = -1;
          duckSlapPivot.visible = false;
          slapRing.visible = false;
        }
      }

      // Update 3D arm smash animation ("Virar Tabuleiro")
      let sweepFrontX = -999;
      if (armSweepProgress >= 0) {
        armSweepProgress += dt * 3.85;
        const t = Math.min(1, armSweepProgress);
        const angle = THREE.MathUtils.lerp(1.28, -1.35, t);
        armPivot.rotation.y = angle;
        armPivot.rotation.z = Math.sin(t * Math.PI) * -0.28;
        armPivot.position.y = 0.85 + Math.sin(t * Math.PI) * 0.55;
        sweepFrontX = THREE.MathUtils.lerp(-5.4, 5.8, t);
        if (armSweepProgress >= 1.2) {
          armSweepProgress = -1;
          armPivot.visible = false;
        }
      }

      // Exact rigid-body 180-degree board flip: never clips through the table, duck, or mugs!
      const computeBoardClearanceY = (rotZ: number): number => {
        const halfW = 4.7;
        const minLocalY = -0.015;
        const maxLocalY = BOARD_TOP_Y + 0.005;
        const c = Math.cos(rotZ);
        const s = Math.abs(Math.sin(rotZ));
        const minCornerY = -halfW * s + (c >= 0 ? minLocalY * c : maxLocalY * c);
        return -minCornerY + 0.005;
      };

      if (boardFlipElapsed >= 0) {
        boardFlipElapsed += dt;
        const flipDur = 0.62;
        if (!boardFlipImpactPlayed && boardFlipElapsed >= 0.16) {
          boardFlipImpactPlayed = true;
          duck.triggerSlap(0.55, 1.15);
        }

        if (boardFlipElapsed <= flipDur) {
          const p = boardFlipElapsed / flipDur;
          // Smoothly accelerate lift & spin, slam cleanly down at p = 1
          const easeAngle = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          const rotZ = -Math.PI * easeAngle;
          const minY = computeBoardClearanceY(rotZ);
          const hop = Math.sin(p * Math.PI) * 0.35;

          boardGroup.rotation.set(0, 0, rotZ);
          boardGroup.position.set(0, minY + hop, 0.25 * p);
          boardShadow.visible = false;
        } else {
          if (!boardLandedShake) {
            boardLandedShake = true;
            triggerCameraShake(0.38, 0.45);
          }
          const after = boardFlipElapsed - flipDur;
          const bounceDur = 0.24;
          let bounceHop = 0;
          let rockAngle = 0;
          if (after < bounceDur) {
            const b = after / bounceDur;
            bounceHop = Math.abs(Math.sin(b * Math.PI)) * 0.22 * (1 - b);
            rockAngle = Math.sin(b * Math.PI * 2) * 0.03 * (1 - b);
          }
          const rotZ = -Math.PI + rockAngle;
          const minY = computeBoardClearanceY(rotZ);
          boardGroup.rotation.set(0, 0, rotZ);
          boardGroup.position.set(0, minY + bounceHop, 0.25);
          boardShadow.visible = true;
          boardShadow.position.set(0, 0, 0.25);
        }
      } else {
        boardGroup.rotation.z = THREE.MathUtils.damp(boardGroup.rotation.z, 0, 10, dt);
        boardGroup.rotation.x = THREE.MathUtils.damp(boardGroup.rotation.x, 0, 10, dt);
        boardGroup.rotation.y = THREE.MathUtils.damp(boardGroup.rotation.y, 0, 10, dt);
        boardGroup.position.x = THREE.MathUtils.damp(boardGroup.position.x, 0, 10, dt);
        boardGroup.position.y = THREE.MathUtils.damp(boardGroup.position.y, 0, 10, dt);
        boardGroup.position.z = THREE.MathUtils.damp(boardGroup.position.z, 0, 10, dt);
      }

      // Camera trauma shake
      if (cameraShakeTimer > 0) {
        cameraShakeTimer = Math.max(0, cameraShakeTimer - dt);
        const k = cameraShakeTimer / cameraShakeMax;
        const mag = cameraShakeAmp * k * k;
        camera.position.set(
          baseCamPos.x + Math.sin(elapsed * 62) * mag,
          baseCamPos.y + Math.cos(elapsed * 73) * mag * 0.85,
          baseCamPos.z + Math.sin(elapsed * 51) * mag * 0.65,
        );
        camera.lookAt(
          baseCamTarget.x + Math.cos(elapsed * 57) * mag * 0.35,
          baseCamTarget.y + Math.sin(elapsed * 66) * mag * 0.35,
          baseCamTarget.z,
        );
        if (cameraShakeTimer === 0) {
          cameraShakeAmp = 0;
          camera.position.copy(baseCamPos);
          camera.lookAt(baseCamTarget);
        }
      }

      // Animate pieces: explosive knocked physics OR normal chess move / hover
      const selSq = selectedSquareRef.current;
      activePieces.forEach((piece) => {
        if (!piece.knocked && armSweepProgress >= 0 && piece.group.position.x <= sweepFrontX) {
          piece.knocked = true;
          piece.vx = 6.5 + Math.random() * 8.5;
          piece.vy = 7.5 + Math.random() * 6.5;
          piece.vz = (Math.random() - 0.5) * 12.0;
          piece.rvx = (Math.random() - 0.5) * 26;
          piece.rvy = (Math.random() - 0.5) * 20;
          piece.rvz = -(9 + Math.random() * 17);
        }

        if (piece.knocked) {
          piece.vy -= 26 * dt;
          piece.group.position.x += piece.vx * dt;
          piece.group.position.y += piece.vy * dt;
          piece.group.position.z += piece.vz * dt;
          piece.group.rotation.x += piece.rvx * dt;
          piece.group.rotation.y += piece.rvy * dt;
          piece.group.rotation.z += piece.rvz * dt;

          // Keep pieces clear of duck pedestal, mugs, and back bar counter
          if (piece.group.position.z < -4.2) {
            piece.group.position.z = -4.2;
            piece.vz = Math.abs(piece.vz) * 0.55;
          } else if (piece.group.position.z > 7.2) {
            piece.group.position.z = 7.2;
            piece.vz = -Math.abs(piece.vz) * 0.45;
          }
          if (piece.group.position.x > 9.5) {
            piece.group.position.x = 9.5;
            piece.vx = -Math.abs(piece.vx) * 0.45;
          } else if (piece.group.position.x < -9.5) {
            piece.group.position.x = -9.5;
            piece.vx = Math.abs(piece.vx) * 0.45;
          }

          // Repel from bar tabletop mugs/lamp if low
          if (piece.group.position.y < 1.2) {
            const obstacles: [number, number, number][] = [
              [-5.75, -0.65, 0.85],
              [5.85, -2.1, 0.85],
              [-6.1, -3.8, 1.0],
            ];
            for (const [ox, oz, rad] of obstacles) {
              const dx = piece.group.position.x - ox;
              const dz = piece.group.position.z - oz;
              const dist = Math.hypot(dx, dz);
              if (dist > 0.001 && dist < rad) {
                const nx = dx / dist;
                const nz = dz / dist;
                piece.group.position.x = ox + nx * rad;
                piece.group.position.z = oz + nz * rad;
                const dot = piece.vx * nx + piece.vz * nz;
                if (dot < 0) {
                  piece.vx -= 1.6 * dot * nx;
                  piece.vz -= 1.6 * dot * nz;
                }
              }
            }
          }

          const boardOffsetZ = boardFlipElapsed >= 0 ? 0.25 : 0;
          const boardTopWorldY =
            boardFlipElapsed >= 0.62 ? 0.24 : boardFlipElapsed >= 0 ? 0.12 : BOARD_TOP_Y;
          const onBoard =
            Math.abs(piece.group.position.x) < 4.7 &&
            Math.abs(piece.group.position.z - boardOffsetZ) < 4.7;
          const floorY = onBoard ? boardTopWorldY + 0.14 : 0.12;
          if (piece.group.position.y <= floorY) {
            piece.group.position.y = floorY;
            if (Math.abs(piece.vy) > 1.3) {
              piece.vy = -piece.vy * 0.42;
            } else {
              piece.vy = 0;
            }
            piece.vx *= Math.max(0, 1 - dt * 3.8);
            piece.vz *= Math.max(0, 1 - dt * 3.8);
            piece.rvx *= Math.max(0, 1 - dt * 4.5);
            piece.rvy *= Math.max(0, 1 - dt * 4.5);
            piece.rvz *= Math.max(0, 1 - dt * 4.5);
          }
          return;
        }

        if (isDragging && dragPiece === piece) return;

        if (piece.animProgress < 1) {
          piece.animProgress = Math.min(1, piece.animProgress + dt * 3.6);
          const t = piece.animProgress;
          const ease = 1 - Math.pow(1 - t, 3);
          const x = THREE.MathUtils.lerp(piece.animStartX, piece.targetX, ease);
          const z = THREE.MathUtils.lerp(piece.animStartZ, piece.targetZ, ease);
          const arcY = Math.sin(t * Math.PI) * 0.62;
          piece.group.position.set(x, BOARD_TOP_Y + arcY, z);
        } else {
          const targetHoverY =
            selSq === piece.square || castlingPairSquaresRef.current.has(piece.square)
              ? BOARD_TOP_Y + 0.16 + Math.sin(elapsed * 4.5) * 0.025
              : BOARD_TOP_Y;
          piece.group.position.x = piece.targetX;
          piece.group.position.z = piece.targetZ;
          piece.group.position.y = THREE.MathUtils.damp(
            piece.group.position.y,
            targetHoverY,
            14,
            dt,
          );
        }
      });

      // Animate retired captured pieces shrinking away
      for (let i = dyingPieces.length - 1; i >= 0; i--) {
        const dp = dyingPieces[i];
        dp.timer += dt * 4.2;
        const s = Math.max(0.001, 1 - dp.timer);
        dp.group.scale.setScalar(s);
        dp.group.position.y += dt * 1.4;
        if (dp.timer >= 1) {
          piecesGroup.remove(dp.group);
          dyingPieces.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      canvasEl.removeEventListener('pointerdown', onPointerDown);
      canvasEl.removeEventListener('pointermove', onPointerMove);
      canvasEl.removeEventListener('pointerup', finishPointer);
      canvasEl.removeEventListener('pointercancel', finishPointer);
      canvasEl.removeEventListener('webglcontextlost', onContextLost);
      canvasEl.removeEventListener('webglcontextrestored', onContextRestored);

      sceneApiRef.current = null;
      pieceCache.dispose();
      pieceMaterials.dispose();
      duck.dispose();
      barEnv.dispose();
      envTex.dispose();
      frameTex.dispose();
      lightWoodTex.dispose();
      darkWoodTex.dispose();
      tableWoodTex.dispose();
      contactShadowTex.dispose();
      tableGeo.dispose();
      tableMat.dispose();
      frameGeo.dispose();
      frameSideMat.dispose();
      frameTopMat.dispose();
      feltBottomGeo.dispose();
      feltBottomMat.dispose();
      boardShadowGeo.dispose();
      boardShadowMat.dispose();
      duckShadowGeo.dispose();
      tileGeo.dispose();
      lightTileMat.dispose();
      darkTileMat.dispose();
      flatHighlightGeo.dispose();
      moveDotGeo.dispose();
      moveDotMat.dispose();
      captureRingGeo.dispose();
      captureRingMat.dispose();
      upperArmGeo.dispose();
      cuffGeo.dispose();
      forearmGeo.dispose();
      handGeo.dispose();
      slapArmGeo.dispose();
      slapPalmGeo.dispose();
      slapRingGeo.dispose();
      slapRingMat.dispose();
      jailBarGeo.dispose();
      jailCrossGeo.dispose();
      ironMat.dispose();
      sleeveMat.dispose();
      cuffMat.dispose();
      skinMat.dispose();

      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  // Sync FEN & move animation
  useEffect(() => {
    if (prevFenRef.current !== fen) {
      prevFenRef.current = fen;
      selectedSquareRef.current = null;
      castlingPairSquaresRef.current.clear();
      legalTargetsRef.current.clear();
      sceneApiRef.current?.resetBoardFlip();
      sceneApiRef.current?.syncBoardFromFen(fen, lastMove);
    }
    sceneApiRef.current?.updateHighlights();
  }, [fen, lastMove, checkedKingSquare]);

  useEffect(() => {
    sceneApiRef.current?.setDuckColor(duckColor);
  }, [duckColor]);

  useEffect(() => {
    sceneApiRef.current?.setDuckMood(duckMood);
  }, [duckMood]);

  useEffect(() => {
    if (duckQuackSignal > 0) {
      sceneApiRef.current?.triggerDuckQuack();
    }
  }, [duckQuackSignal]);

  useEffect(() => {
    if (flipSignal > 0) {
      sceneApiRef.current?.triggerBoardFlip();
    } else {
      sceneApiRef.current?.resetBoardFlip();
    }
  }, [flipSignal]);

  useEffect(() => {
    sceneApiRef.current?.setDuckDead(isDuckDead);
  }, [isDuckDead]);

  useEffect(() => {
    sceneApiRef.current?.setArrested(isArrested);
  }, [isArrested]);

  if (webglUnavailable) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#253829] text-[#F2ECE1] p-6 text-center">
        <h2 className="font-display text-2xl font-semibold mb-2">
          Visualização 3D Indisponível
        </h2>
        <p className="text-sm text-[#D6D3D1] max-w-md">
          Não foi possível inicializar o contexto WebGL neste navegador. Tente recarregar a página ou habilitar a aceleração de hardware.
        </p>
      </div>
    );
  }

  return <div ref={mountRef} className="w-full h-full relative" />;
};
