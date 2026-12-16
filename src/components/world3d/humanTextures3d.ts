import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for texture generation');
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Generates realistic skin albedo texture with subtle pore micro-variation and natural subsurface warmth.
 */
export function createHumanSkinTexture(
  baseHex: string,
  shadowHex: string
): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.6, baseHex);
  grad.addColorStop(1, shadowHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle subsurface warmth glow
  const blush = ctx.createRadialGradient(size * 0.5, size * 0.45, 8, size * 0.5, size * 0.45, size * 0.48);
  blush.addColorStop(0, 'rgba(220, 120, 105, 0.08)');
  blush.addColorStop(1, 'rgba(220, 120, 105, 0)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, size, size);

  // Fine pore & natural skin micro-grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = (hash2d(x * 0.7, y * 0.7) - 0.5) * 7;
      const idx = (y * size + x) * 4;
      d[idx] = Math.max(0, Math.min(255, d[idx] + n));
      d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + n * 0.9));
      d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + n * 0.8));
    }
  }
  ctx.putImageData(img, 0, 0);

  return finalizeTexture(canvas, true, 1, 1);
}

/**
 * Generates a realistic eye texture centered on UV (0.5, 0.5) for front-facing eye sphere.
 */
export function createHumanEyeTexture(irisHex: string): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  // Sclera base with subtle warm corner tint
  const scleraGrad = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
  scleraGrad.addColorStop(0, '#F7F8FA');
  scleraGrad.addColorStop(0.7, '#ECEFF3');
  scleraGrad.addColorStop(1, '#D6DCE3');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const irisRadius = size * 0.19;

  // Limbal ring
  ctx.beginPath();
  ctx.arc(cx, cy, irisRadius + 2, 0, Math.PI * 2);
  ctx.fillStyle = '#151B24';
  ctx.fill();

  // Iris base
  const irisGrad = ctx.createRadialGradient(cx, cy, irisRadius * 0.25, cx, cy, irisRadius);
  irisGrad.addColorStop(0, irisHex);
  irisGrad.addColorStop(0.75, irisHex);
  irisGrad.addColorStop(1, '#18202B');
  ctx.beginPath();
  ctx.arc(cx, cy, irisRadius, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Radial iris fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * irisRadius * 0.36, Math.sin(a) * irisRadius * 0.36);
    ctx.lineTo(Math.cos(a) * irisRadius * 0.94, Math.sin(a) * irisRadius * 0.94);
    ctx.stroke();
  }
  ctx.restore();

  // Pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisRadius * 0.44, 0, Math.PI * 2);
  ctx.fillStyle = '#07090D';
  ctx.fill();

  // Crisp studio catchlight
  ctx.beginPath();
  ctx.arc(cx - irisRadius * 0.28, cy - irisRadius * 0.28, irisRadius * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();

  return finalizeTexture(canvas, true, 1, 1);
}

/**
 * Generates modern athletic fabric knit/fleece/ripstop texture with subtle micro-weave.
 */
export function createAthleticFabricTexture(
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  style: 'knit' | 'fleece' | 'ripstop' | 'mesh' = 'knit'
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const [albedo, actx] = makeCanvas(size, size);
  const [bump, bctx] = makeCanvas(size, size);

  const grad = actx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(1, secondaryHex);
  actx.fillStyle = grad;
  actx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (style === 'mesh' || style === 'knit') {
    const step = style === 'mesh' ? 8 : 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const offset = (y / step) % 2 === 0 ? 0 : step / 2;
        actx.fillStyle = style === 'mesh' ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.03)';
        actx.fillRect((x + offset) % size, y, step * 0.45, step * 0.45);
        bctx.fillStyle = style === 'mesh' ? '#585858' : '#969696';
        bctx.fillRect((x + offset) % size, y, step * 0.45, step * 0.45);
      }
    }
  } else if (style === 'ripstop') {
    actx.strokeStyle = 'rgba(255,255,255,0.04)';
    actx.lineWidth = 1;
    bctx.strokeStyle = '#999999';
    bctx.lineWidth = 1;
    for (let p = 0; p < size; p += 16) {
      actx.beginPath();
      actx.moveTo(p, 0);
      actx.lineTo(p, size);
      actx.moveTo(0, p);
      actx.lineTo(size, p);
      actx.stroke();
      bctx.beginPath();
      bctx.moveTo(p, 0);
      bctx.lineTo(p, size);
      bctx.moveTo(0, p);
      bctx.lineTo(size, p);
      bctx.stroke();
    }
  } else {
    // Soft fleece micro-grain
    for (let i = 0; i < 1800; i++) {
      const rx = hash2d(i, 1) * size;
      const ry = hash2d(1, i) * size;
      actx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
      actx.fillRect(rx, ry, 2, 2);
      bctx.fillStyle = i % 2 === 0 ? '#8c8c8c' : '#737373';
      bctx.fillRect(rx, ry, 2, 2);
    }
  }

  // Subtle woven seam accent line
  actx.strokeStyle = accentHex;
  actx.globalAlpha = 0.08;
  actx.lineWidth = 2;
  actx.beginPath();
  actx.moveTo(0, size * 0.5);
  actx.lineTo(size, size * 0.5);
  actx.stroke();
  actx.globalAlpha = 1;

  return {
    map: finalizeTexture(albedo, true, 2, 2),
    bumpMap: finalizeTexture(bump, false, 2, 2),
  };
}

/**
 * Generates a soft studio floor contact shadow with subtle cyan performance ring.
 */
export function createStudioFloorShadowTexture(accentHex = '#00E5FF'): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, cx);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(0.85, 'rgba(0, 0, 0, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  return finalizeTexture(canvas, true, 1, 1);
}
