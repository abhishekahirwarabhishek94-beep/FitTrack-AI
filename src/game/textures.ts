import * as THREE from 'three';

export interface ArenaTextureSet {
  trackAlbedo: THREE.CanvasTexture;
  trackRoughness: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates procedural PBR CanvasTextures for FitTrack Arena 3D.
 * Zero external asset dependencies.
 */
export function createArenaTextures(maxAnisotropy: number): ArenaTextureSet {
  // 1. Track Albedo (3 running lanes with obsidian rubber texture & emerald lane strips)
  const trackCanvas = document.createElement('canvas');
  trackCanvas.width = 512;
  trackCanvas.height = 512;
  const ctx = trackCanvas.getContext('2d')!;

  ctx.fillStyle = '#0f1614';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle athletic rubber grain & lane sheen variation
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 14 + Math.floor(Math.random() * 14);
    ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 4})`;
    ctx.fillRect(x, y, 2, 3);
  }

  // Subtle dark chevron stride markers in each of the 3 lanes
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.lineWidth = 4;
  const laneCenters = [85, 256, 427];
  for (const cx of laneCenters) {
    for (let y = 32; y < 512; y += 128) {
      ctx.beginPath();
      ctx.moveTo(cx - 24, y + 18);
      ctx.lineTo(cx, y);
      ctx.lineTo(cx + 24, y + 18);
      ctx.stroke();
    }
  }

  // Crisp lane separator stripes (emerald dashed + solid outer border rails)
  ctx.fillStyle = '#10b981';
  ctx.fillRect(4, 0, 10, 512);
  ctx.fillRect(498, 0, 10, 512);

  ctx.fillStyle = 'rgba(52, 211, 153, 0.72)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(168, y + 8, 6, 36);
    ctx.fillRect(338, y + 8, 6, 36);
  }

  // Cross distance ticks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fillRect(14, 0, 484, 3);
  ctx.fillRect(14, 256, 484, 3);

  const trackAlbedo = new THREE.CanvasTexture(trackCanvas);
  trackAlbedo.colorSpace = THREE.SRGBColorSpace;
  trackAlbedo.wrapS = THREE.RepeatWrapping;
  trackAlbedo.wrapT = THREE.RepeatWrapping;
  trackAlbedo.repeat.set(1, 14);
  trackAlbedo.anisotropy = Math.min(8, maxAnisotropy);

  // 2. Track Roughness map (matte rubber lanes, slightly glossier painted lines)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#c8c8c8'; // ~0.78 roughness
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 180 + Math.floor(Math.random() * 45);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 4);
  }
  rctx.fillStyle = '#5a5a5a'; // smoother stripe paint
  rctx.fillRect(2, 0, 6, 256);
  rctx.fillRect(248, 0, 6, 256);
  rctx.fillRect(84, 0, 4, 256);
  rctx.fillRect(168, 0, 4, 256);

  const trackRoughness = new THREE.CanvasTexture(roughCanvas);
  trackRoughness.wrapS = THREE.RepeatWrapping;
  trackRoughness.wrapT = THREE.RepeatWrapping;
  trackRoughness.repeat.set(1, 14);
  trackRoughness.anisotropy = Math.min(4, maxAnisotropy);

  // 3. Brushed Carbon/Metal texture for athlete & stadium trusses
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mctx = metalCanvas.getContext('2d')!;
  mctx.fillStyle = '#1b2421';
  mctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const alpha = 0.03 + Math.random() * 0.06;
    mctx.fillStyle = `rgba(210, 245, 230, ${alpha})`;
    mctx.fillRect(0, y, 256, 1);
  }
  const brushedMetal = new THREE.CanvasTexture(metalCanvas);
  brushedMetal.colorSpace = THREE.SRGBColorSpace;
  brushedMetal.wrapS = THREE.RepeatWrapping;
  brushedMetal.wrapT = THREE.RepeatWrapping;

  // 4. Radial soft contact shadow disc texture
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    trackAlbedo,
    trackRoughness,
    brushedMetal,
    contactShadow,
    dispose: () => {
      trackAlbedo.dispose();
      trackRoughness.dispose();
      brushedMetal.dispose();
      contactShadow.dispose();
    },
  };
}
