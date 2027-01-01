import * as THREE from 'three';

/**
 * Generates high-resolution striped Camp Nou football pitch texture with
 * authentic FIFA markings, lush mowed grass bands, and soft turf grain.
 */
export function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 1360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Outer lush pitch apron grass
  ctx.fillStyle = '#184b22';
  ctx.fillRect(0, 0, w, h);

  // Inner playable field inset
  const padX = 110;
  const padY = 92;
  const pw = w - padX * 2;
  const ph = h - padY * 2;

  // 18 rich alternating mowed grass stripes matching real Camp Nou turf
  const stripes = 18;
  const sw = pw / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f722c' : '#235c22';
    ctx.fillRect(padX + i * sw, padY, sw + 1, ph);
  }

  // Subtle cross-mow horizontal bands for rich stadium checkerboard depth
  const crossBands = 10;
  const ch = ph / crossBands;
  for (let j = 0; j < crossBands; j++) {
    if (j % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 220, 0.032)';
      ctx.fillRect(padX, padY + j * ch, pw, ch);
    } else {
      ctx.fillStyle = 'rgba(0, 20, 0, 0.032)';
      ctx.fillRect(padX, padY + j * ch, pw, ch);
    }
  }

  // Realistic organic turf variation speckles & blade strokes
  for (let i = 0; i < 11000; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    const bright = Math.random();
    if (bright > 0.62) {
      ctx.fillStyle = 'rgba(130, 195, 95, 0.06)';
    } else if (bright > 0.28) {
      ctx.fillStyle = 'rgba(18, 52, 16, 0.075)';
    } else {
      ctx.fillStyle = 'rgba(165, 185, 110, 0.045)';
    }
    ctx.fillRect(gx, gy, 2 + Math.random() * 2.5, 1.5 + Math.random() * 1.5);
  }

  // Subtle radial floodlight sheen without washing out grass saturation
  const glow = ctx.createRadialGradient(w / 2, h / 2, 140, w / 2, h / 2, w * 0.52);
  glow.addColorStop(0, 'rgba(205, 240, 175, 0.08)');
  glow.addColorStop(0.65, 'rgba(160, 210, 145, 0.02)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // FIFA White Markings (mapped proportionally to 105m x 68m field)
  const sx = pw / 105;
  const sy = ph / 68;
  const px = (m: number) => padX + m * sx;
  const py = (m: number) => padY + m * sy;

  // Authentic light worn turf patches inside 6-yard boxes, penalty spots, and center spot
  const drawWear = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const wg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    wg.addColorStop(0, `rgba(116, 108, 66, ${alpha})`);
    wg.addColorStop(0.6, `rgba(92, 112, 58, ${alpha * 0.45})`);
    wg.addColorStop(1, 'rgba(45, 92, 38, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawWear(px(2.4), py(34), 3.6 * sx, 6.2 * sy, 0.34);
  drawWear(px(102.6), py(34), 3.6 * sx, 6.2 * sy, 0.34);
  drawWear(px(11), py(34), 1.8 * sx, 1.8 * sy, 0.26);
  drawWear(px(94), py(34), 1.8 * sx, 1.8 * sy, 0.26);
  drawWear(px(52.5), py(34), 2.2 * sx, 2.2 * sy, 0.22);

  // Subtle mowed surround diagonal framing grass border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 42;
  ctx.strokeRect(padX - 24, padY - 24, pw + 48, ph + 48);

  ctx.strokeStyle = 'rgba(248, 250, 248, 0.94)';
  ctx.fillStyle = 'rgba(248, 250, 248, 0.94)';
  ctx.lineWidth = 5.5;

  // Touchlines & goal lines
  ctx.strokeRect(padX, padY, pw, ph);

  // Technical coaching area dashed boxes on Tribuna touchline (+Z = bottom)
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(248, 250, 248, 0.72)';
  ctx.strokeRect(px(30), padY + ph + 14, 16 * sx, 40);
  ctx.strokeRect(px(59), padY + ph + 14, 16 * sx, 40);
  ctx.restore();

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(px(52.5), py(0));
  ctx.lineTo(px(52.5), py(68));
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(px(52.5), py(34), 9.15 * sx, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(px(52.5), py(34), 0.52 * sx, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas (16.5m deep, 40.32m wide), 6-yard boxes (5.5m deep, 18.32m wide)
  const drawEnd = (isLeft: boolean) => {
    const boxW = 16.5 * sx;
    const boxH = 40.32 * sy;
    const boxX = isLeft ? padX : padX + pw - boxW;
    ctx.strokeRect(boxX, py(34 - 20.16), boxW, boxH);

    const sixW = 5.5 * sx;
    const sixH = 18.32 * sy;
    const sixX = isLeft ? padX : padX + pw - sixW;
    ctx.strokeRect(sixX, py(34 - 9.16), sixW, sixH);

    // Penalty spot (11m from goal line)
    const spotX = isLeft ? px(11) : px(105 - 11);
    ctx.beginPath();
    ctx.arc(spotX, py(34), 0.4 * sx, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arc (9.15m radius clipped outside penalty box)
    ctx.beginPath();
    if (isLeft) {
      ctx.arc(spotX, py(34), 9.15 * sx, -0.92, 0.92);
    } else {
      ctx.arc(spotX, py(34), 9.15 * sx, Math.PI - 0.92, Math.PI + 0.92);
    }
    ctx.stroke();
  };
  drawEnd(true);
  drawEnd(false);

  // Corner arcs
  const cr = 1.6 * sx;
  ctx.beginPath(); ctx.arc(padX, padY, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(padX + pw, padY, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(padX + pw, padY + ph, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(padX, padY + ph, cr, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates glowing FC Barcelona / Camp Nou LED fascia ribbon texture.
 */
export function createLedRibbonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich Blaugrana deep navy LED background
  ctx.fillStyle = '#07142b';
  ctx.fillRect(0, 0, w, h);

  // Subtle garnet/gold accent border lines
  ctx.fillStyle = '#a51b38';
  ctx.fillRect(0, 0, w, 6);
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(0, h - 6, w, 6);

  const messages = [
    'FC BARCELONA',
    'SPOTIFY CAMP NOU',
    'MÉS QUE UN CLUB',
    'EL CLÀSICO 21:00',
    'VISCA EL BARÇA',
  ];

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = '700 54px "Barlow Condensed", sans-serif';

  const slotW = w / messages.length;
  messages.forEach((msg, idx) => {
    const cx = (idx + 0.5) * slotW;
    ctx.save();
    ctx.shadowColor = idx % 2 === 0 ? '#f2b705' : '#4f86f7';
    ctx.shadowBlur = 14;
    ctx.fillStyle = idx % 2 === 0 ? '#f8d24e' : '#f4f7fb';
    ctx.fillText(msg, cx, h / 2 + 2);
    ctx.restore();

    // Blaugrana dot separator
    ctx.fillStyle = idx % 2 === 0 ? '#b81f3d' : '#1b5ec2';
    ctx.beginPath();
    ctx.arc(idx * slotW, h / 2, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  // LED pixel scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export const PERIMETER_AD_SLIDE_COUNT = 6;

/**
 * Generates a high-resolution vertically stacked digital LED perimeter ad reel
 * (6 vibrant sponsor slides). Decreasing texture.offset.y animates each ad smoothly
 * upward from the bottom edge just like real-life football broadcast boards!
 */
export function createPerimeterBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const slideH = 128;
  const h = slideH * PERIMETER_AD_SLIDE_COUNT;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const drawSpotifyIcon = (cx: number, cy: number, r: number, color: string, waveColor: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = waveColor;
    ctx.lineCap = 'round';
    ctx.translate(cx, cy);
    ctx.rotate(-0.12);
    const waves = [
      { y: -r * 0.28, w: r * 0.56, lw: r * 0.16, bend: -r * 0.18 },
      { y: r * 0.04, w: r * 0.48, lw: r * 0.145, bend: -r * 0.15 },
      { y: r * 0.34, w: r * 0.38, lw: r * 0.13, bend: -r * 0.12 },
    ];
    for (const wv of waves) {
      ctx.lineWidth = wv.lw;
      ctx.beginPath();
      ctx.moveTo(-wv.w, wv.y);
      ctx.quadraticCurveTo(0, wv.y + wv.bend, wv.w, wv.y);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Draw 6 distinct high-impact LED sponsor slides stacked top-to-bottom
  const drawSlide = (idx: number, drawContent: (y0: number) => void) => {
    const y0 = idx * slideH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y0, w, slideH);
    ctx.clip();
    drawContent(y0);

    // Subtle LED scanlines & pixel bezel frame for authentic stadium brightness
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = y0; y < y0 + slideH; y += 5) {
      ctx.fillRect(0, y, w, 1.5);
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let x = 0; x < w; x += 64) {
      ctx.fillRect(x, y0, 1, slideH);
    }
    // Thin top/bottom LED edge separator
    ctx.fillStyle = 'rgba(4, 10, 18, 0.55)';
    ctx.fillRect(0, y0, w, 4);
    ctx.fillRect(0, y0 + slideH - 4, w, 4);
    ctx.restore();
  };

  ctx.textBaseline = 'middle';

  // Slide 0: SPOTIFY (Electric green + obsidian black)
  drawSlide(0, (y0) => {
    const g = ctx.createLinearGradient(0, y0, w, y0);
    g.addColorStop(0, '#07140d');
    g.addColorStop(0.5, '#0b2618');
    g.addColorStop(1, '#07140d');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, slideH);

    // Green accent diagonal stripes
    ctx.fillStyle = '#1ed760';
    for (let x = 80; x < w; x += 512) {
      ctx.beginPath();
      ctx.moveTo(x - 160, y0 + slideH);
      ctx.lineTo(x - 125, y0);
      ctx.lineTo(x - 102, y0);
      ctx.lineTo(x - 137, y0 + slideH);
      ctx.closePath();
      ctx.fill();
    }

    // Repeated Spotify lockups
    ctx.font = '800 58px "Barlow Condensed", sans-serif';
    for (let i = 0; i < 4; i++) {
      const cx = (i + 0.5) * (w / 4);
      drawSpotifyIcon(cx - 108, y0 + slideH / 2, 32, '#1ed760', '#06140c');
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SPOTIFY', cx - 64, y0 + slideH / 2 + 3);
    }
  });

  // Slide 1: FC BARCELONA — MÉS QUE UN CLUB (Blaugrana navy & garnet)
  drawSlide(1, (y0) => {
    const g = ctx.createLinearGradient(0, y0, w, y0);
    g.addColorStop(0, '#091f4a');
    g.addColorStop(0.25, '#8e1630');
    g.addColorStop(0.5, '#091f4a');
    g.addColorStop(0.75, '#8e1630');
    g.addColorStop(1, '#091f4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, slideH);

    // Bright gold top/bottom highlight strips
    ctx.fillStyle = '#f7c924';
    ctx.fillRect(0, y0 + 4, w, 5);
    ctx.fillRect(0, y0 + slideH - 9, w, 5);

    ctx.textAlign = 'center';
    const items = ['FC BARCELONA', 'MÉS QUE UN CLUB', 'VISCA EL BARÇA'];
    items.forEach((txt, i) => {
      const cx = (i + 0.5) * (w / 3);
      ctx.font = '800 58px "Barlow Condensed", sans-serif';
      ctx.fillStyle = i === 1 ? '#f7c924' : '#ffffff';
      ctx.fillText(txt, cx, y0 + slideH / 2 + 3);
    });
  });

  // Slide 2: LALIGA EA SPORTS (Vibrant coral-red & deep charcoal)
  drawSlide(2, (y0) => {
    ctx.fillStyle = '#ff4b44';
    ctx.fillRect(0, y0, w, slideH);
    ctx.fillStyle = '#14171d';
    for (let i = 0; i < 4; i++) {
      const sx = i * 512;
      ctx.beginPath();
      ctx.moveTo(sx, y0);
      ctx.lineTo(sx + 160, y0);
      ctx.lineTo(sx + 115, y0 + slideH);
      ctx.lineTo(sx, y0 + slideH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.font = '800 60px "Barlow Condensed", sans-serif';
    for (let i = 0; i < 4; i++) {
      const cx = (i + 0.5) * (w / 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('LALIGA', cx + 18, y0 + slideH / 2 + 3);
      ctx.font = '700 28px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#ffd159';
      ctx.fillText('EA', cx - 84, y0 + slideH / 2 + 3);
      ctx.font = '800 60px "Barlow Condensed", sans-serif';
    }
  });

  // Slide 3: SPOTIFY CAMP NOU (Royal Barça Blue & Catalan Gold)
  drawSlide(3, (y0) => {
    const g = ctx.createLinearGradient(0, y0, w, y0);
    g.addColorStop(0, '#0b2d69');
    g.addColorStop(0.5, '#1347a3');
    g.addColorStop(1, '#0b2d69');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, slideH);

    // Subtle geometric chevron ribbons
    ctx.fillStyle = 'rgba(247, 201, 36, 0.22)';
    for (let x = 0; x < w; x += 256) {
      ctx.beginPath();
      ctx.moveTo(x, y0 + slideH);
      ctx.lineTo(x + 48, y0 + slideH / 2);
      ctx.lineTo(x, y0);
      ctx.lineTo(x + 34, y0);
      ctx.lineTo(x + 82, y0 + slideH / 2);
      ctx.lineTo(x + 34, y0 + slideH);
      ctx.closePath();
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.font = '800 58px "Barlow Condensed", sans-serif';
    for (let i = 0; i < 3; i++) {
      const cx = (i + 0.5) * (w / 3);
      ctx.fillStyle = '#f7c924';
      ctx.fillText('SPOTIFY CAMP NOU', cx, y0 + slideH / 2 + 3);
    }
  });

  // Slide 4: AMBILIGHT TV (Dark midnight with glowing neon multi-color accent bars)
  drawSlide(4, (y0) => {
    ctx.fillStyle = '#071121';
    ctx.fillRect(0, y0, w, slideH);

    const glowGrad = ctx.createLinearGradient(0, y0, w, y0);
    glowGrad.addColorStop(0, '#00c6ff');
    glowGrad.addColorStop(0.35, '#ff2d78');
    glowGrad.addColorStop(0.68, '#ffbe0b');
    glowGrad.addColorStop(1, '#00f5a0');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, y0 + 6, w, 9);
    ctx.fillRect(0, y0 + slideH - 15, w, 9);

    ctx.textAlign = 'center';
    ctx.font = '800 56px "Barlow Condensed", sans-serif';
    for (let i = 0; i < 3; i++) {
      const cx = (i + 0.5) * (w / 3);
      ctx.fillStyle = '#f2f7ff';
      ctx.fillText('AMBILIGHT TV', cx, y0 + slideH / 2 + 3);
    }
  });

  // Slide 5: OFFICIAL KIT — BARÇA 2026/27 (Crisp white & bold black speed blocks)
  drawSlide(5, (y0) => {
    ctx.fillStyle = '#f4f6fa';
    ctx.fillRect(0, y0, w, slideH);

    ctx.fillStyle = '#0f172a';
    for (let x = 0; x < w; x += 682) {
      ctx.fillRect(x, y0 + 4, 341, slideH - 8);
    }

    ctx.textAlign = 'center';
    ctx.font = '800 56px "Barlow Condensed", sans-serif';
    const labels = [
      { txt: 'BARÇA STORE', col: '#f7c924' },
      { txt: 'MATCHDAY LIVE', col: '#8e1630' },
      { txt: 'BARÇA STORE', col: '#f7c924' },
      { txt: 'MATCHDAY LIVE', col: '#0b2a5b' },
      { txt: 'BARÇA STORE', col: '#f7c924' },
      { txt: 'MATCHDAY LIVE', col: '#8e1630' },
    ];
    labels.forEach((lbl, i) => {
      const cx = (i + 0.5) * (w / 6);
      ctx.font = '800 44px "Barlow Condensed", sans-serif';
      ctx.fillStyle = lbl.col;
      ctx.fillText(lbl.txt, cx, y0 + slideH / 2 + 3);
    });
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1 / PERIMETER_AD_SLIDE_COUNT);
  // Start cleanly on Slide 0 (Spotify, top row of canvas => v near 1 - 1/N)
  tex.offset.set(0, 1 - 1 / PERIMETER_AD_SLIDE_COUNT);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates Camp Nou's iconic pale-concrete open-terrace exterior facade
 * with warm glowing golden concourse corridors behind vertical/ribbed colonnades.
 */
export function createFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Pale warm Mediterranean concrete shell
  ctx.fillStyle = '#383d4a';
  ctx.fillRect(0, 0, w, h);

  // 3 horizontal glowing stadium concourse galleries
  const bands = [
    { y: 46, hh: 92, c1: '#ffd996', c2: '#be8346' },
    { y: 184, hh: 112, c1: '#ffe2ad', c2: '#c98849' },
    { y: 342, hh: 108, c1: '#e6b877', c2: '#8e5e32' },
  ];

  for (const band of bands) {
    const g = ctx.createLinearGradient(0, band.y, 0, band.y + band.hh);
    g.addColorStop(0, band.c1);
    g.addColorStop(0.7, band.c2);
    g.addColorStop(1, '#2b2421');
    ctx.fillStyle = g;
    ctx.fillRect(0, band.y, w, band.hh);

    // Subtle concourse crowd / bay silhouettes
    for (let x = 0; x < w; x += 64) {
      if (Math.random() > 0.25) {
        ctx.fillStyle = `rgba(255, 240, 200, ${0.12 + Math.random() * 0.14})`;
        ctx.fillRect(x + 8, band.y + 8, 46, band.hh - 16);
      } else {
        ctx.fillStyle = 'rgba(18, 26, 40, 0.38)';
        ctx.fillRect(x, band.y, 64, band.hh);
      }
    }
  }

  // Signature pale concrete structural deck bands separating galleries
  ctx.fillStyle = '#5c6270';
  ctx.fillRect(0, 146, w, 30);
  ctx.fillRect(0, 304, w, 30);
  ctx.fillRect(0, 458, w, 54);
  ctx.fillRect(0, 0, w, 38);

  // Blaugrana subtle accent trim stripe along upper facade ring
  ctx.fillStyle = '#0e3168';
  ctx.fillRect(0, 12, w, 10);
  ctx.fillStyle = '#991b35';
  ctx.fillRect(0, 22, w, 8);

  // Architectural vertical piers
  for (let x = 0; x < w; x += 42) {
    ctx.fillStyle = '#4c5260';
    ctx.fillRect(x, 0, 8, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(7, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates warm nocturnal Barcelona Les Corts ground plaza texture around Camp Nou.
 */
export function createBarcelonaGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const s = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#09101d';
  ctx.fillRect(0, 0, s, s);

  // Warm ambient city plaza glow around Camp Nou fading smoothly into deep night outer terrain
  const g = ctx.createRadialGradient(s / 2, s / 2, 110, s / 2, s / 2, s * 0.49);
  g.addColorStop(0, '#252b38');
  g.addColorStop(0.32, '#181e2d');
  g.addColorStop(0.56, '#101726');
  g.addColorStop(0.8, '#0b1220');
  g.addColorStop(1, '#080e1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Subtle paved promenade radial joints
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 175, 0.04)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(s / 2 + Math.cos(a) * 160, s / 2 + Math.sin(a) * 160);
    ctx.lineTo(s / 2 + Math.cos(a) * 300, s / 2 + Math.sin(a) * 300);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a linear radial alpha dissolve map so the outer Barcelona ground disc
 * melts invisibly into the sky horizon with zero visible circular cutoff.
 */
export function createGroundAlphaTexture(): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, s, s);

  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.24, s / 2, s / 2, s * 0.485);
  g.addColorStop(0.0, '#ffffff');
  g.addColorStop(0.28, '#ffffff');
  g.addColorStop(0.50, '#d2d2d2');
  g.addColorStop(0.70, '#787878');
  g.addColorStop(0.86, '#222222');
  g.addColorStop(0.96, '#040404');
  g.addColorStop(1.0, '#000000');

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates warm lit Barcelona apartment building facade window grid for Les Corts backdrop.
 */
export function createCityWindowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#101520';
  ctx.fillRect(0, 0, w, h);

  for (let y = 14; y < h - 14; y += 22) {
    for (let x = 10; x < w - 10; x += 18) {
      const lit = Math.random();
      if (lit > 0.68) {
        ctx.fillStyle = lit > 0.86 ? '#e6be7e' : '#8f6b41';
        ctx.fillRect(x, y, 9, 10);
      } else {
        ctx.fillStyle = '#171f2e';
        ctx.fillRect(x, y, 9, 10);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Radial soft amber light pool beneath Barcelona avenue streetlamps.
 */
export function createLightPoolTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255, 224, 165, 0.55)');
  g.addColorStop(0.38, 'rgba(235, 178, 102, 0.18)');
  g.addColorStop(1, 'rgba(235, 178, 102, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates linear grass roughness/bump texture so stadium floodlights catch
 * alternating mowed grass stripes physically at shallow seat-view angles.
 */
export function createPitchRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 680;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, w, h);

  const padX = 55;
  const padY = 46;
  const pw = w - padX * 2;
  const ph = h - padY * 2;
  const stripes = 18;
  const sw = pw / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#bdbdbd' : '#dedede';
    ctx.fillRect(padX + i * sw, padY, sw + 1, ph);
  }

  // Fine blade grain
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(60,60,60,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp woven white football goal net texture with transparent openings.
 */
export function createGoalNetTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(244, 248, 252, 0.85)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = 0; i <= s; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the iconic renovated Spotify Camp Nou outer ribbed solar roof deck texture:
 * deep slate-navy photovoltaic bays, metallic radial tension seams, scalloped structural ribs,
 * and subtle Blaugrana crimson-to-blue perimeter night lighting wash.
 */
export function createRoofOuterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base metallic navy-slate solar canopy gradient (v=0 inner edge -> v=1 outer rim)
  // Remember Canvas y=0 maps to UV v=1 (outer rim), y=h maps to UV v=0 (inner mid seam)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#162442');
  baseGrad.addColorStop(0.16, '#1b2c4e');
  baseGrad.addColorStop(0.65, '#1d2b49');
  baseGrad.addColorStop(1.0, '#2a3b5c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Iconic Blaugrana architectural night illumination washing across the outer roof bays
  const blauGrad = ctx.createLinearGradient(0, 0, w, 0);
  blauGrad.addColorStop(0.0, 'rgba(175, 24, 58, 0.34)');
  blauGrad.addColorStop(0.24, 'rgba(195, 28, 66, 0.42)');
  blauGrad.addColorStop(0.45, 'rgba(30, 88, 224, 0.36)');
  blauGrad.addColorStop(0.72, 'rgba(26, 98, 242, 0.44)');
  blauGrad.addColorStop(0.9, 'rgba(182, 24, 62, 0.38)');
  blauGrad.addColorStop(1.0, 'rgba(175, 24, 58, 0.34)');
  ctx.fillStyle = blauGrad;
  ctx.fillRect(0, 0, w, h);

  // 48 scalloped architectural roof bays with radial structural ribs & solar panel cells
  const bays = 48;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bayW;

    // Curved pillow shading across each bay (bright center crown, shadowed valleys at ribs)
    const bayGrad = ctx.createLinearGradient(x0, 0, x0 + bayW, 0);
    bayGrad.addColorStop(0.0, 'rgba(5, 10, 22, 0.62)');
    bayGrad.addColorStop(0.12, 'rgba(190, 215, 255, 0.14)');
    bayGrad.addColorStop(0.5, 'rgba(230, 240, 255, 0.22)');
    bayGrad.addColorStop(0.88, 'rgba(190, 215, 255, 0.14)');
    bayGrad.addColorStop(1.0, 'rgba(5, 10, 22, 0.62)');
    ctx.fillStyle = bayGrad;
    ctx.fillRect(x0, 0, bayW, h);

    // Fine photovoltaic solar-cell grid inside each bay
    ctx.strokeStyle = 'rgba(165, 198, 245, 0.13)';
    ctx.lineWidth = 1;
    for (let sx = x0 + 6; sx < x0 + bayW - 4; sx += 10) {
      ctx.beginPath();
      ctx.moveTo(sx, 26);
      ctx.lineTo(sx, h - 14);
      ctx.stroke();
    }

    // Bright structural radial steel truss seam
    ctx.fillStyle = 'rgba(220, 232, 248, 0.56)';
    ctx.fillRect(x0 - 1.5, 0, 3, h);
  }

  // Concentric purlin ring seams running around the stadium
  ctx.strokeStyle = 'rgba(205, 220, 242, 0.22)';
  ctx.lineWidth = 2;
  for (let row = 1; row <= 10; row++) {
    const ry = (row / 11) * h;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }

  // Sleek crisp metallic outer cornice border (top of canvas = outer rim)
  ctx.fillStyle = '#33486e';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = 'rgba(230, 240, 255, 0.42)';
  ctx.fillRect(0, 22, w, 4);

  // Inner transition ring seam meeting the translucent inner canopy
  ctx.fillStyle = 'rgba(235, 244, 255, 0.65)';
  ctx.fillRect(0, h - 10, w, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the iconic translucent pleated white PTFE / glass inner membrane ring
 * of Spotify Camp Nou, with crisp radial steel cables and glowing frosted sails so
 * the stadium bowl & green pitch shine dramatically through the closed roof!
 */
export function createRoofInnerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Soft translucent white-ice architectural membrane (y=0 outer seam -> y=h inner oculus edge)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, 'rgba(222, 232, 246, 0.88)');
  baseGrad.addColorStop(0.45, 'rgba(236, 242, 250, 0.72)');
  baseGrad.addColorStop(0.85, 'rgba(244, 248, 255, 0.62)');
  baseGrad.addColorStop(1.0, 'rgba(250, 252, 255, 0.92)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 48 pleated radial membrane sails with crisp tension-cable ribs (matching reference photos)
  const bays = 48;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bayW;
    // Pleated ridge & valley shading for architectural 3D tensioned fabric depth
    const pleat = ctx.createLinearGradient(x0, 0, x0 + bayW, 0);
    pleat.addColorStop(0.0, 'rgba(42, 58, 92, 0.55)');
    pleat.addColorStop(0.14, 'rgba(255, 255, 255, 0.42)');
    pleat.addColorStop(0.5, 'rgba(180, 200, 228, 0.16)');
    pleat.addColorStop(0.86, 'rgba(255, 255, 255, 0.42)');
    pleat.addColorStop(1.0, 'rgba(42, 58, 92, 0.55)');
    ctx.fillStyle = pleat;
    ctx.fillRect(x0, 0, bayW, h);

    // Subtle secondary tension wire down bay center
    ctx.fillStyle = 'rgba(120, 142, 178, 0.34)';
    ctx.fillRect(x0 + bayW * 0.5 - 0.75, 0, 1.5, h);

    // Bold bright primary radial tension cable rib
    ctx.fillStyle = 'rgba(245, 250, 255, 0.92)';
    ctx.fillRect(x0 - 2, 0, 4, h);
  }

  // Concentric glass-panel mullions
  ctx.strokeStyle = 'rgba(110, 134, 170, 0.34)';
  ctx.lineWidth = 2;
  for (let row = 1; row <= 5; row++) {
    const ry = (row / 6) * h;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }

  // Sleek compression ring trim at inner oculus edge
  ctx.fillStyle = 'rgba(225, 234, 248, 0.96)';
  ctx.fillRect(0, h - 18, w, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Glowing Blaugrana crimson-and-royal-blue perimeter facade/cornice accent ribbon.
 */
export function createBlaugranaRimTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, '#d91e49');
  g.addColorStop(0.28, '#ff2658');
  g.addColorStop(0.48, '#266eff');
  g.addColorStop(0.76, '#1458ff');
  g.addColorStop(0.92, '#d91e49');
  g.addColorStop(1.0, '#d91e49');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Bright central LED core strip
  const v = ctx.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0.0, 'rgba(0,0,0,0.55)');
  v.addColorStop(0.32, 'rgba(255,255,255,0.28)');
  v.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  v.addColorStop(0.68, 'rgba(255,255,255,0.22)');
  v.addColorStop(1.0, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}
