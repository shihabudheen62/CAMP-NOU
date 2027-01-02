import * as THREE from 'three';

export interface OvalSample {
  x: number;
  z: number;
  nx: number;
  nz: number;
}

export type SampleOvalFn = (rx: number, rz: number, s: number) => OvalSample;

/**
 * Generates an offset ribbon polygon along a 2D polyline centerline — guarantees
 * smooth, uniform-stroke curved letters (like 'S') with zero self-intersection.
 */
function shapeFromStrokeCenterline(
  pts: Array<[number, number]>,
  halfWidth: number
): THREE.Shape {
  const n = pts.length;
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];

  for (let i = 0; i < n; i++) {
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(n - 1, i + 1)];
    let dx = pNext[0] - pPrev[0];
    let dy = pNext[1] - pPrev[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy;
    const ny = dx;
    left.push([pts[i][0] + nx * halfWidth, pts[i][1] + ny * halfWidth]);
    right.push([pts[i][0] - nx * halfWidth, pts[i][1] - ny * halfWidth]);
  }

  const shape = new THREE.Shape();
  shape.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < n; i++) {
    shape.lineTo(left[i][0], left[i][1]);
  }
  for (let i = n - 1; i >= 0; i--) {
    shape.lineTo(right[i][0], right[i][1]);
  }
  shape.closePath();
  return shape;
}

/**
 * Architectural geometric sans-serif 2D glyph shapes (height = 1.0, y in [0, 1])
 * crafted for true 3D extruded stadium channel lettering: S P O T I F Y C A M N U.
 */
function createArchitecturalGlyph(char: string): { shape: THREE.Shape; width: number } {
  const t = 0.215; // crisp architectural stroke thickness
  const shape = new THREE.Shape();

  switch (char) {
    case 'I': {
      const w = 0.23;
      shape.moveTo(0, 0);
      shape.lineTo(w, 0);
      shape.lineTo(w, 1);
      shape.lineTo(0, 1);
      shape.closePath();
      return { shape, width: w };
    }

    case 'T': {
      const w = 0.78;
      const sx0 = (w - t) * 0.5;
      const sx1 = (w + t) * 0.5;
      shape.moveTo(sx0, 0);
      shape.lineTo(sx1, 0);
      shape.lineTo(sx1, 1 - t);
      shape.lineTo(w, 1 - t);
      shape.lineTo(w, 1);
      shape.lineTo(0, 1);
      shape.lineTo(0, 1 - t);
      shape.lineTo(sx0, 1 - t);
      shape.closePath();
      return { shape, width: w };
    }

    case 'F': {
      const w = 0.66;
      const midY0 = 0.43;
      const midY1 = midY0 + t * 0.92;
      shape.moveTo(0, 0);
      shape.lineTo(t, 0);
      shape.lineTo(t, midY0);
      shape.lineTo(w * 0.86, midY0);
      shape.lineTo(w * 0.86, midY1);
      shape.lineTo(t, midY1);
      shape.lineTo(t, 1 - t);
      shape.lineTo(w, 1 - t);
      shape.lineTo(w, 1);
      shape.lineTo(0, 1);
      shape.closePath();
      return { shape, width: w };
    }

    case 'Y': {
      const w = 0.82;
      const cx = w * 0.5;
      const forkY = 0.43;
      shape.moveTo(cx - t * 0.5, 0);
      shape.lineTo(cx + t * 0.5, 0);
      shape.lineTo(cx + t * 0.5, forkY);
      shape.lineTo(w, 1);
      shape.lineTo(w - t * 1.12, 1);
      shape.lineTo(cx, forkY + t * 0.72);
      shape.lineTo(t * 1.12, 1);
      shape.lineTo(0, 1);
      shape.lineTo(cx - t * 0.5, forkY);
      shape.closePath();
      return { shape, width: w };
    }

    case 'N': {
      const w = 0.8;
      shape.moveTo(0, 0);
      shape.lineTo(t, 0);
      shape.lineTo(t, 0.66);
      shape.lineTo(w - t, 0);
      shape.lineTo(w, 0);
      shape.lineTo(w, 1);
      shape.lineTo(w - t, 1);
      shape.lineTo(w - t, 0.34);
      shape.lineTo(t, 1);
      shape.lineTo(0, 1);
      shape.closePath();
      return { shape, width: w };
    }

    case 'M': {
      const w = 0.98;
      const cx = w * 0.5;
      shape.moveTo(0, 0);
      shape.lineTo(t * 0.95, 0);
      shape.lineTo(t * 0.95, 0.64);
      shape.lineTo(cx - 0.055, 0.17);
      shape.lineTo(cx + 0.055, 0.17);
      shape.lineTo(w - t * 0.95, 0.64);
      shape.lineTo(w - t * 0.95, 0);
      shape.lineTo(w, 0);
      shape.lineTo(w, 1);
      shape.lineTo(w - t * 1.05, 1);
      shape.lineTo(cx, 0.45);
      shape.lineTo(t * 1.05, 1);
      shape.lineTo(0, 1);
      shape.closePath();
      return { shape, width: w };
    }

    case 'A': {
      const w = 0.86;
      const cx = w * 0.5;
      const topHalf = 0.12;
      const barY0 = 0.21;
      const barY1 = 0.39;
      shape.moveTo(0, 0);
      shape.lineTo(t * 1.04, 0);
      shape.lineTo(t * 1.04 + barY0 * 0.3, barY0);
      shape.lineTo(w - t * 1.04 - barY0 * 0.3, barY0);
      shape.lineTo(w - t * 1.04, 0);
      shape.lineTo(w, 0);
      shape.lineTo(cx + topHalf, 1);
      shape.lineTo(cx - topHalf, 1);
      shape.closePath();

      const hole = new THREE.Path();
      hole.moveTo(cx, 0.77);
      hole.lineTo(cx + 0.155, barY1);
      hole.lineTo(cx - 0.155, barY1);
      hole.closePath();
      shape.holes.push(hole);
      return { shape, width: w };
    }

    case 'U': {
      const w = 0.8;
      const rOut = w * 0.5;
      const rIn = rOut - t;
      const cy = rOut;
      const segs = 22;

      shape.moveTo(0, 1);
      shape.lineTo(0, cy);
      for (let i = 1; i <= segs; i++) {
        const a = Math.PI + (i / segs) * Math.PI;
        shape.lineTo(rOut + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      }
      shape.lineTo(w, 1);
      shape.lineTo(w - t, 1);
      shape.lineTo(w - t, cy);
      for (let i = 1; i <= segs; i++) {
        const a = Math.PI * 2 - (i / segs) * Math.PI;
        shape.lineTo(rOut + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      }
      shape.lineTo(t, 1);
      shape.closePath();
      return { shape, width: w };
    }

    case 'O': {
      const w = 0.86;
      const cx = w * 0.5;
      const cy = 0.5;
      const rx = w * 0.5;
      const ry = 0.5;
      const rxIn = rx - t;
      const ryIn = ry - t * 0.96;
      const segs = 36;

      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const x = cx + Math.cos(a) * rx;
        const y = cy + Math.sin(a) * ry;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();

      const hole = new THREE.Path();
      for (let i = 0; i < segs; i++) {
        const a = -(i / segs) * Math.PI * 2;
        const x = cx + Math.cos(a) * rxIn;
        const y = cy + Math.sin(a) * ryIn;
        if (i === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      }
      hole.closePath();
      shape.holes.push(hole);
      return { shape, width: w };
    }

    case 'C': {
      const w = 0.8;
      const cx = w * 0.54;
      const cy = 0.5;
      const rx = w * 0.54;
      const ry = 0.5;
      const rxIn = rx - t;
      const ryIn = ry - t * 0.95;
      const startA = 0.68; // ~39 deg
      const endA = Math.PI * 2 - 0.68;
      const segs = 32;

      for (let i = 0; i <= segs; i++) {
        const a = startA + (i / segs) * (endA - startA);
        const x = cx + Math.cos(a) * rx;
        const y = cy + Math.sin(a) * ry;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const a = startA + (i / segs) * (endA - startA);
        shape.lineTo(cx + Math.cos(a) * rxIn, cy + Math.sin(a) * ryIn);
      }
      shape.closePath();
      return { shape, width: w };
    }

    case 'P': {
      const w = 0.74;
      const bowlCy = 0.68;
      const rOut = 0.32;
      const bowlCx = w - rOut;
      const rIn = rOut - t * 0.88;
      const segs = 20;

      shape.moveTo(0, 0);
      shape.lineTo(t, 0);
      shape.lineTo(t, bowlCy - rOut);
      shape.lineTo(bowlCx, bowlCy - rOut);
      for (let i = 1; i <= segs; i++) {
        const a = -Math.PI * 0.5 + (i / segs) * Math.PI;
        shape.lineTo(bowlCx + Math.cos(a) * rOut, bowlCy + Math.sin(a) * rOut);
      }
      shape.lineTo(0, 1);
      shape.closePath();

      const hole = new THREE.Path();
      hole.moveTo(t, bowlCy + rIn);
      hole.lineTo(bowlCx, bowlCy + rIn);
      for (let i = 1; i <= segs; i++) {
        const a = Math.PI * 0.5 - (i / segs) * Math.PI;
        hole.lineTo(bowlCx + Math.cos(a) * rIn, bowlCy + Math.sin(a) * rIn);
      }
      hole.lineTo(t, bowlCy - rIn);
      hole.closePath();
      shape.holes.push(hole);
      return { shape, width: w };
    }

    case 'S': {
      const w = 0.74;
      // Smooth architectural S centerline built from two tangent cubic Beziers
      const c1 = new THREE.CubicBezierCurve(
        new THREE.Vector2(w * 0.86, 0.80),
        new THREE.Vector2(w * 0.68, 0.96),
        new THREE.Vector2(w * 0.14, 0.93),
        new THREE.Vector2(w * 0.15, 0.72)
      );
      const c2 = new THREE.CubicBezierCurve(
        new THREE.Vector2(w * 0.15, 0.72),
        new THREE.Vector2(w * 0.16, 0.51),
        new THREE.Vector2(w * 0.86, 0.52),
        new THREE.Vector2(w * 0.85, 0.28)
      );
      const c3 = new THREE.CubicBezierCurve(
        new THREE.Vector2(w * 0.85, 0.28),
        new THREE.Vector2(w * 0.84, 0.05),
        new THREE.Vector2(w * 0.28, 0.04),
        new THREE.Vector2(w * 0.10, 0.22)
      );
      const sampled: Array<[number, number]> = [];
      const pushCurve = (c: THREE.CubicBezierCurve, segs: number, skipFirst: boolean) => {
        const pts = c.getPoints(segs);
        for (let i = skipFirst ? 1 : 0; i < pts.length; i++) {
          sampled.push([pts[i].x, pts[i].y]);
        }
      };
      pushCurve(c1, 14, false);
      pushCurve(c2, 16, true);
      pushCurve(c3, 14, true);

      return {
        shape: shapeFromStrokeCenterline(sampled, t * 0.485),
        width: w,
      };
    }

    default:
      return { shape, width: 0.4 };
  }
}

/**
 * Clean 3D FC Barcelona crest silhouette shape (normalized to height ~1.0, centered at 0,0)
 * used for the solid sculpted gold metallic backing behind the transparent official crest face.
 */
function createBarcaShieldShape(scale: number): THREE.Shape {
  const hw = scale * 0.44;
  const hh = scale * 0.48;
  const s = new THREE.Shape();
  s.moveTo(-hw * 0.82, hh * 0.90);
  s.quadraticCurveTo(0, hh * 1.03, hw * 0.82, hh * 0.90);
  s.lineTo(hw, hh * 0.50);
  s.quadraticCurveTo(hw * 0.95, -hh * 0.46, 0, -hh);
  s.quadraticCurveTo(-hw * 0.95, -hh * 0.46, -hw, hh * 0.50);
  s.closePath();
  return s;
}

/**
 * Transparent-background FC Barcelona crest texture (NO rectangular box — pure crest silhouette).
 * Immediately renders a crisp vector shield and seamlessly upgrades to the official PNG on load.
 */
function createCutoutBarcaCrestTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const drawFallback = () => {
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    const hw = size * 0.42;
    const hh = size * 0.46;

    ctx.beginPath();
    ctx.moveTo(-hw * 0.82, -hh * 0.90);
    ctx.quadraticCurveTo(0, -hh * 1.02, hw * 0.82, -hh * 0.90);
    ctx.lineTo(hw, -hh * 0.50);
    ctx.quadraticCurveTo(hw * 0.95, hh * 0.46, 0, hh);
    ctx.quadraticCurveTo(-hw * 0.95, hh * 0.46, -hw, -hh * 0.50);
    ctx.closePath();

    ctx.fillStyle = '#edb82b';
    ctx.fill();
    ctx.save();
    ctx.clip();

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-hw, -hh, hw, hh * 0.92);
    ctx.fillStyle = '#c8102e';
    ctx.fillRect(-hw * 0.62, -hh, hw * 0.24, hh * 0.92);
    ctx.fillRect(-hw, -hh * 0.62, hw, hh * 0.22);

    ctx.fillStyle = '#f4c430';
    ctx.fillRect(0, -hh, hw, hh * 0.92);
    ctx.fillStyle = '#c8102e';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(hw * (0.12 + i * 0.22), -hh, hw * 0.11, hh * 0.92);
    }

    ctx.fillStyle = '#004d98';
    ctx.fillRect(-hw, hh * 0.08, hw * 2, hh);
    ctx.fillStyle = '#a50044';
    for (let i = -2; i <= 2; i += 2) {
      ctx.fillRect(i * hw * 0.28 - hw * 0.14, hh * 0.08, hw * 0.28, hh);
    }

    ctx.fillStyle = '#edb82b';
    ctx.fillRect(-hw, -hh * 0.14, hw * 2, hh * 0.26);
    ctx.fillStyle = '#0c162b';
    ctx.font = '900 76px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FCB', 0, -hh * 0.01);

    ctx.beginPath();
    ctx.arc(0, hh * 0.48, 56, 0, Math.PI * 2);
    ctx.fillStyle = '#f2c335';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#3b2404';
    ctx.stroke();

    ctx.restore();
    ctx.lineWidth = 15;
    ctx.strokeStyle = '#f5ca45';
    ctx.stroke();
    ctx.restore();
  };

  drawFallback();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.clearRect(0, 0, size, size);
    const pad = 14;
    const avail = size - pad * 2;
    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
    let dw = avail;
    let dh = avail;
    if (aspect > 1) dh = avail / aspect;
    else dw = avail * aspect;
    ctx.drawImage(img, (size - dw) * 0.5, (size - dh) * 0.5, dw, dh);
    tex.needsUpdate = true;
  };
  img.src = '/assets/aistudio/image_91764afd.png';

  return tex;
}

/**
 * Pure circular Spotify soundwave emblem texture for the 3D circular medallion cap
 * (no background card — renders cleanly on a 3D circular cylinder face).
 */
function createSpotifyDiscTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.49;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#2ae86d');
  grad.addColorStop(1, '#16b44d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#07172b';
  ctx.lineCap = 'round';
  const waves = [
    { yOff: -0.25, span: 0.54, bend: -0.15, lw: 0.135 },
    { yOff: 0.04, span: 0.45, bend: -0.12, lw: 0.115 },
    { yOff: 0.30, span: 0.35, bend: -0.09, lw: 0.095 },
  ];
  for (const w of waves) {
    ctx.lineWidth = r * w.lw;
    ctx.beginPath();
    ctx.moveTo(cx - r * w.span, cy + r * w.yOff);
    ctx.quadraticCurveTo(
      cx + r * 0.04,
      cy + r * (w.yOff + w.bend),
      cx + r * w.span,
      cy + r * (w.yOff + 0.09)
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pre-samples a curve arc centered at sCenter sweeping Left-to-Right (from sCenter + halfS down to sCenter - halfS)
 * and provides exact arc-length meter lookup relative to sCenter (0 = center, <0 = left, >0 = right).
 */
function createArcMeterSampler(
  sampleOval: SampleOvalFn,
  rx: number,
  rz: number,
  sCenter: number,
  halfS = 0.08,
  steps = 160
) {
  const samples: Array<{ s: number; x: number; z: number; nx: number; nz: number; dist: number }> = [];
  let accum = 0;

  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const s = sCenter + halfS - frac * 2 * halfS;
    const p = sampleOval(rx, rz, s);
    if (i > 0) {
      accum += Math.hypot(p.x - samples[i - 1].x, p.z - samples[i - 1].z);
    }
    samples.push({ s, x: p.x, z: p.z, nx: p.nx, nz: p.nz, dist: accum });
  }

  const centerDist = samples[Math.floor(steps / 2)].dist;
  for (const pt of samples) pt.dist -= centerDist;

  return (offsetMeters: number) => {
    if (offsetMeters <= samples[0].dist) return samples[0];
    if (offsetMeters >= samples[samples.length - 1].dist) return samples[samples.length - 1];
    let lo = 0;
    let hi = samples.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].dist <= offsetMeters) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[hi];
    const f = (offsetMeters - a.dist) / Math.max(0.0001, b.dist - a.dist);
    const nx = a.nx + (b.nx - a.nx) * f;
    const nz = a.nz + (b.nz - a.nz) * f;
    const nLen = Math.hypot(nx, nz) || 1;
    return {
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      nx: nx / nLen,
      nz: nz / nLen,
    };
  };
}

export interface ExteriorSkySignageHandles {
  updateTimeOfDay: (df: number, nf: number) => void;
}

/**
 * Builds clean, background-free 3D architectural exterior signage mounted directly
 * along the Second Floor cantilevered fascia on BOTH long sides of the stadium
 * (South Tribuna & North Lateral):
 *     [3D Official FC Barcelona Crest]  [3D Spotify Medallion]  SPOTIFY  CAMP NOU
 * Zero billboard boxes or background panels — individual beveled 3D letters & cut-out emblems.
 */
export function buildExteriorSkySignage(params: {
  root: THREE.Group;
  track: <T extends { dispose: () => void }>(res: T) => T;
  sampleOval: SampleOvalFn;
  tierRx: number;
  tierRz: number;
  tierY: number;
  maxAnisotropy: number;
}): ExteriorSkySignageHandles {
  const { root, track, sampleOval, tierRx, tierRz, tierY, maxAnisotropy } = params;

  // 1. Shared architectural materials (Luminous Front Face + Deep Metallic 3D Side Returns)
  const letterFaceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xf2f7ff),
      emissiveIntensity: 1.18,
      roughness: 0.22,
      metalness: 0.14,
    })
  );
  const letterSideMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x102244,
      emissive: new THREE.Color(0x09162e),
      emissiveIntensity: 0.18,
      roughness: 0.3,
      metalness: 0.82,
    })
  );
  const spotifyWordFaceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4fff8,
      emissive: new THREE.Color(0xdcffea),
      emissiveIntensity: 1.08,
      roughness: 0.22,
      metalness: 0.14,
    })
  );
  const goldRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe8b931,
      emissive: new THREE.Color(0x7a5910),
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.82,
    })
  );
  const emeraldRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x18b44e,
      emissive: new THREE.Color(0x0d6b2c),
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.55,
    })
  );
  const pinSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b2940,
      roughness: 0.38,
      metalness: 0.8,
    })
  );

  const crestTex = track(createCutoutBarcaCrestTexture(maxAnisotropy));
  const crestFaceMat = track(
    new THREE.MeshStandardMaterial({
      map: crestTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: crestTex,
      emissiveIntensity: 0.88,
      alphaTest: 0.35,
      roughness: 0.28,
      metalness: 0.14,
      side: THREE.DoubleSide,
    })
  );

  const spotifyDiscTex = track(createSpotifyDiscTexture(maxAnisotropy));
  const spotifyDiscFaceMat = track(
    new THREE.MeshStandardMaterial({
      map: spotifyDiscTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: spotifyDiscTex,
      emissiveIntensity: 0.86,
      roughness: 0.26,
      metalness: 0.12,
    })
  );

  // 2. Cache extruded 3D letter geometries (normalized height = 1.0, scaled cleanly per placement)
  const glyphCache = new Map<string, { geo: THREE.ExtrudeGeometry; width: number }>();
  const getGlyph = (ch: string) => {
    let entry = glyphCache.get(ch);
    if (!entry) {
      const { shape, width } = createArchitecturalGlyph(ch);
      const geo = track(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.135,
          bevelEnabled: true,
          bevelThickness: 0.02,
          bevelSize: 0.015,
          bevelSegments: 2,
          curveSegments: 14,
        })
      );
      // Center X horizontally & center Z thickness around 0 so letter rotates cleanly around its middle
      geo.translate(-width * 0.5, 0, -0.0675);
      geo.computeVertexNormals();
      entry = { geo, width };
      glyphCache.set(ch, entry);
    }
    return entry;
  };

  // Shared 3D gold Barça crest shield backing geometry (unit scale = 1.0)
  const shieldBackGeo = track(
    new THREE.ExtrudeGeometry(createBarcaShieldShape(1.0), {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
  );
  shieldBackGeo.translate(0, 0, -0.0475);
  shieldBackGeo.computeVertexNormals();
  const crestPlaneGeo = track(new THREE.PlaneGeometry(1.0, 1.0));

  // Shared 3D circular Spotify medallion geometry (unit radius = 0.5)
  const spotifyBodyGeo = track(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 44));
  spotifyBodyGeo.rotateX(Math.PI * 0.5);
  const spotifyCapGeo = track(new THREE.CircleGeometry(0.495, 44));

  // Horizontal rear standoff bracket tying letters cleanly back into the Second Floor fascia
  const standoffPinGeo = track(new THREE.CylinderGeometry(0.055, 0.065, 0.72, 8));
  standoffPinGeo.rotateX(Math.PI * 0.5);

  const placeSecondFloorLockup = (sCenter: number) => {
    const letterHeight = 3.45;
    const crestSize = 4.5;
    const spotifySize = 3.3;

    // Stand slightly proud of the Second Floor fascia & glass balustrade (zero clipping)
    const rx = tierRx + 0.56;
    const rz = tierRz + 0.56;
    const baseY = tierY - 0.62; // sits cleanly along the Second Floor fascia (15.88 -> 19.33)
    const sampleAtMeters = createArcMeterSampler(sampleOval, rx, rz, sCenter, 0.075, 160);
    const sampleRailAtMeters = createArcMeterSampler(
      sampleOval,
      tierRx + 0.2,
      tierRz + 0.2,
      sCenter,
      0.075,
      160
    );

    type Item =
      | { kind: 'crest'; w: number; size: number }
      | { kind: 'spotify'; w: number; size: number }
      | { kind: 'char'; ch: string; w: number; h: number; spotifyTint: boolean }
      | { kind: 'gap'; w: number };

    const items: Item[] = [];
    const letterGap = letterHeight * 0.145;
    const wordGap = letterHeight * 0.62;

    const pushWord = (word: string, h: number, spotifyTint: boolean) => {
      for (let i = 0; i < word.length; i++) {
        const g = getGlyph(word[i]);
        items.push({ kind: 'char', ch: word[i], w: g.width * h, h, spotifyTint });
        if (i < word.length - 1) items.push({ kind: 'gap', w: letterGap });
      }
    };

    // Clean architectural order: [FC Barcelona Crest]  [Spotify Icon] SPOTIFY   CAMP NOU
    items.push({ kind: 'crest', w: crestSize * 0.94, size: crestSize });
    items.push({ kind: 'gap', w: letterHeight * 0.72 });
    items.push({ kind: 'spotify', w: spotifySize, size: spotifySize });
    items.push({ kind: 'gap', w: letterHeight * 0.34 });
    pushWord('SPOTIFY', letterHeight * 0.88, true);
    items.push({ kind: 'gap', w: wordGap * 1.15 });
    pushWord('CAMP', letterHeight, false);
    items.push({ kind: 'gap', w: wordGap * 0.85 });
    pushWord('NOU', letterHeight, false);

    let totalWidth = 0;
    for (const it of items) totalWidth += it.w;

    let cursor = -totalWidth * 0.5;
    const pinOffsets: number[] = [];

    for (const it of items) {
      const mid = cursor + it.w * 0.5;
      cursor += it.w;
      if (it.kind === 'gap') continue;

      const p = sampleAtMeters(mid);
      const yaw = Math.atan2(p.nx, p.nz);
      pinOffsets.push(mid);

      if (it.kind === 'char') {
        const g = getGlyph(it.ch);
        const mesh = new THREE.Mesh(g.geo, [
          it.spotifyTint ? spotifyWordFaceMat : letterFaceMat,
          letterSideMat,
        ]);
        mesh.scale.set(it.h, it.h, it.h);
        mesh.position.set(p.x, baseY, p.z);
        mesh.rotation.y = yaw;
        root.add(mesh);
      } else if (it.kind === 'crest') {
        const crestGroup = new THREE.Group();
        crestGroup.position.set(p.x, baseY + it.size * 0.45, p.z);
        crestGroup.rotation.y = yaw;

        // 3D beveled gold metallic shield body
        const shieldMesh = new THREE.Mesh(shieldBackGeo, goldRimMat);
        shieldMesh.scale.set(it.size, it.size, it.size);
        crestGroup.add(shieldMesh);

        // Crisp cut-out official FC Barcelona crest on front & back faces (zero box)
        const frontCrest = new THREE.Mesh(crestPlaneGeo, crestFaceMat);
        frontCrest.scale.set(it.size * 0.96, it.size * 0.96, 1);
        frontCrest.position.z = it.size * 0.068;
        crestGroup.add(frontCrest);

        const backCrest = new THREE.Mesh(crestPlaneGeo, crestFaceMat);
        backCrest.scale.set(it.size * 0.96, it.size * 0.96, 1);
        backCrest.position.z = -it.size * 0.068;
        backCrest.rotation.y = Math.PI;
        crestGroup.add(backCrest);

        root.add(crestGroup);
      } else if (it.kind === 'spotify') {
        const spotGroup = new THREE.Group();
        spotGroup.position.set(p.x, baseY + it.size * 0.48, p.z);
        spotGroup.rotation.y = yaw;

        const body = new THREE.Mesh(spotifyBodyGeo, emeraldRimMat);
        body.scale.set(it.size, it.size, it.size);
        spotGroup.add(body);

        const frontCap = new THREE.Mesh(spotifyCapGeo, spotifyDiscFaceMat);
        frontCap.scale.set(it.size, it.size, 1);
        frontCap.position.z = it.size * 0.052;
        spotGroup.add(frontCap);

        const backCap = new THREE.Mesh(spotifyCapGeo, spotifyDiscFaceMat);
        backCap.scale.set(it.size, it.size, 1);
        backCap.position.z = -it.size * 0.052;
        backCap.rotation.y = Math.PI;
        spotGroup.add(backCap);

        root.add(spotGroup);
      }
    }

    // Sleek horizontal rear standoff brackets anchoring every letter & crest cleanly into the Second Floor fascia
    for (const off of pinOffsets) {
      const p = sampleRailAtMeters(off);
      const yaw = Math.atan2(p.nx, p.nz);
      const pin = new THREE.Mesh(standoffPinGeo, pinSteelMat);
      pin.position.set(p.x, tierY - 0.12, p.z);
      pin.rotation.y = yaw;
      root.add(pin);
    }

    // Ultra-slim curved steel tie-bar tucked neatly behind the base of the letters along the Second Floor edge
    const railSegs = 28;
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= railSegs; i++) {
      const off = -totalWidth * 0.51 + (i / railSegs) * totalWidth * 1.02;
      const p = sampleRailAtMeters(off);
      railPts.push(new THREE.Vector3(p.x, tierY - 0.12, p.z));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const railGeo = track(new THREE.TubeGeometry(railCurve, 32, 0.068, 6, false));
    root.add(new THREE.Mesh(railGeo, pinSteelMat));
  };

  // ONLY TWO SIDES: South Tribuna (+Z) & North Lateral (-Z) on the Second Floor facade
  placeSecondFloorLockup(0.5); // South Tribuna (+Z)
  placeSecondFloorLockup(0.0); // North Lateral (-Z)

  return {
    updateTimeOfDay: (df: number, nf: number) => {
      letterFaceMat.emissiveIntensity = 1.2 * nf + 0.16 * df;
      spotifyWordFaceMat.emissiveIntensity = 1.1 * nf + 0.16 * df;
      letterSideMat.emissiveIntensity = 0.2 * nf + 0.03 * df;
      crestFaceMat.emissiveIntensity = 0.9 * nf + 0.16 * df;
      spotifyDiscFaceMat.emissiveIntensity = 0.88 * nf + 0.16 * df;
      goldRimMat.emissiveIntensity = 0.38 * nf + 0.06 * df;
      emeraldRimMat.emissiveIntensity = 0.42 * nf + 0.06 * df;
    },
  };
}

