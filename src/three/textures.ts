import * as THREE from 'three';

function createWoodCanvas(
  baseHex: string,
  grainHex: string,
  size = 256,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic wood grain streaks
  ctx.strokeStyle = grainHex;
  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * size;
    ctx.globalAlpha = 0.08 + ((i * 17) % 10) * 0.012;
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      const wave = Math.sin(x * 0.03 + i * 0.7) * 4;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

export function createWoodTexture(
  baseHex: string,
  grainHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = createWoodCanvas(baseHex, grainHex, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBoardCoordinateTexture(
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich dark walnut frame base
  ctx.fillStyle = '#4A2E1B';
  ctx.fillRect(0, 0, size, size);

  // Subtle wood grain lines across frame
  ctx.strokeStyle = '#331E10';
  for (let i = 0; i < 64; i++) {
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 2;
    const y = (i / 64) * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + Math.sin(i) * 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Inner brass inlay border around the 8x8 area
  const boardPx = size * 0.85;
  const margin = (size - boardPx) / 2;
  ctx.strokeStyle = '#C9A25D';
  ctx.lineWidth = 4;
  ctx.strokeRect(margin - 6, margin - 6, boardPx + 12, boardPx + 12);

  // Crisp coordinate labels (Files A-H on bottom/top, Ranks 1-8 on left/right)
  ctx.fillStyle = '#E7D5B8';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const sq = boardPx / 8;
  const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

  for (let i = 0; i < 8; i++) {
    const x = margin + sq * (i + 0.5);
    ctx.fillText(files[i], x, size - margin * 0.45);
    ctx.fillText(files[i], x, margin * 0.45);

    const y = margin + sq * (i + 0.5);
    ctx.fillText(ranks[i], margin * 0.45, y);
    ctx.fillText(ranks[i], size - margin * 0.45, y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(20, 14, 10, 0.52)');
  grad.addColorStop(0.55, 'rgba(20, 14, 10, 0.22)');
  grad.addColorStop(1, 'rgba(20, 14, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
