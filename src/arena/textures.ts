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
 * Generates the renovated Spotify Camp Nou recessed architectural open-air concourse wall
 * behind the 3 cantilevered horizontal terrace rings (sleek smoked glass + warm crimson/amber night gallery glow).
 */
export function createFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Sleek dark architectural smoked-glass facade base
  ctx.fillStyle = '#0a0f1a';
  ctx.fillRect(0, 0, w, h);

  // Deterministic pseudo-random helper so lit rooms look organic and non-repetitive
  const rand = (seed: number) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // 3 recessed horizontal smoked-glass galleries between the cantilevered decks
  const galleries = [
    { y: 34, hh: 114, id: 1 },
    { y: 194, hh: 114, id: 2 },
    { y: 354, hh: 118, id: 3 },
  ];

  const paneW = 24;
  const cols = Math.floor(w / paneW);

  for (const gal of galleries) {
    // Deep smoked-glass base gradient
    const g = ctx.createLinearGradient(0, gal.y, 0, gal.y + gal.hh);
    g.addColorStop(0.0, '#070b14');
    g.addColorStop(0.35, '#0f1728');
    g.addColorStop(0.85, '#0c1322');
    g.addColorStop(1.0, '#060a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, gal.y, w, gal.hh);

    // Random illuminated interior rooms, VIP lounges & concourse bays behind the smoked glass
    let col = 0;
    while (col < cols) {
      const rRoll = rand(gal.id * 919 + col * 37);
      const span = rRoll > 0.84 ? 3 : rRoll > 0.66 ? 2 : 1;
      const litRoll = rand(gal.id * 431 + col * 73 + 11);

      if (litRoll > 0.56) {
        // Choose realistic architectural night light temperature
        const tempRoll = rand(gal.id * 173 + col * 59 + 5);
        const brightness = 0.58 + rand(gal.id * 293 + col * 41) * 0.42;

        let topCol = '#fff6dc';
        let midCol = '#ffca6b';
        let botCol = '#8a521f';
        if (tempRoll < 0.48) {
          // Warm golden-amber VIP lounge / concourse light
          topCol = '#fff4d4';
          midCol = '#ffc766';
          botCol = '#7a491c';
        } else if (tempRoll < 0.78) {
          // Warm ivory interior gallery light
          topCol = '#ffffff';
          midCol = '#f2e0be';
          botCol = '#6e5c45';
        } else if (tempRoll < 0.91) {
          // Crisp modern cool-white LED glass bay
          topCol = '#ffffff';
          midCol = '#cfe7ff';
          botCol = '#40608a';
        } else if (tempRoll < 0.96) {
          // Subtle FC Barcelona crimson hospitality glow
          topCol = '#ffd6e4';
          midCol = '#f05482';
          botCol = '#5c1834';
        } else {
          // Subtle FC Barcelona electric-blue hospitality glow
          topCol = '#d6e9ff';
          midCol = '#4c94ff';
          botCol = '#18366e';
        }

        const x0 = col * paneW + 3;
        const bw = span * paneW - 6;
        const wy = gal.y + 14;
        const wh = gal.hh - 26;

        ctx.save();
        ctx.globalAlpha = brightness;
        const lg = ctx.createLinearGradient(0, wy, 0, wy + wh);
        lg.addColorStop(0.0, topCol);
        lg.addColorStop(0.24, midCol);
        lg.addColorStop(0.76, botCol);
        lg.addColorStop(1.0, '#101622');
        ctx.fillStyle = lg;
        ctx.fillRect(x0, wy, bw, wh);

        // Bright recessed interior ceiling light bar
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.fillRect(x0 + 2, wy + 2, Math.max(2, bw - 4), 5);

        // Subtle dark interior furniture / railing silhouette near lower third
        if (rand(gal.id * 613 + col * 19) > 0.35) {
          ctx.fillStyle = 'rgba(10, 14, 24, 0.42)';
          ctx.fillRect(x0, wy + wh * 0.68, bw, wh * 0.32);
        }
        ctx.restore();
      } else if (litRoll > 0.38) {
        // Dim ambiently lit smoked glass bay (subtle depth so dark bays aren't flat black)
        const x0 = col * paneW + 3;
        const bw = span * paneW - 6;
        ctx.fillStyle = 'rgba(150, 185, 235, 0.10)';
        ctx.fillRect(x0, gal.y + 16, bw, gal.hh - 30);
      }

      col += span;
    }

    // Crisp vertical smoked-glass curtain-wall mullions over every pane
    for (let x = 0; x < w; x += paneW) {
      ctx.fillStyle = 'rgba(6, 9, 16, 0.88)';
      ctx.fillRect(x, gal.y, 3, gal.hh);
    }

    // Subtle horizontal transom bar across glass panels
    ctx.fillStyle = 'rgba(8, 12, 22, 0.65)';
    ctx.fillRect(0, gal.y + gal.hh * 0.62, w, 3);

    // Thin illuminated concourse floor strip
    ctx.fillStyle = 'rgba(242, 236, 232, 0.22)';
    ctx.fillRect(0, gal.y + gal.hh - 4, w, 4);
  }

  // Warm Barcelona architectural stone off-white spandrel slabs dividing the 3 levels
  ctx.fillStyle = '#b8b0a3';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillRect(0, 156, w, 28);
  ctx.fillRect(0, 316, w, 28);
  ctx.fillRect(0, 480, w, 32);

  // Clean shadow reveals beneath each deck slab
  ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
  ctx.fillRect(0, 24, w, 10);
  ctx.fillRect(0, 184, w, 10);
  ctx.fillRect(0, 344, w, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates Spotify Camp Nou's iconic cantilevered terrace undersides:
 * dense radial architectural slats glowing with Blaugrana crimson-rose & warm-ivory night uplight.
 */
export function createCampNouSoffitTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181424';
  ctx.fillRect(0, 0, w, h);

  const slatCount = 192;
  const slatStep = w / slatCount;

  for (let i = 0; i < slatCount; i++) {
    const x = i * slatStep;
    const wave = Math.sin((i / slatCount) * Math.PI * 8);
    // Warm glowing crimson-rose & Blaugrana blue-violet architectural slat wash matching FUTUR CAMP NOU night photo
    let innerHex = '#e66c8a';
    if (wave > 0.35 && i % 2 === 0) {
      innerHex = '#3c72d8';
    } else if (i % 3 === 0) {
      innerHex = '#e2cfd0';
    } else if (wave < -0.2) {
      innerHex = '#d93c66';
    }

    // y=0 -> UV v=1 (outer warm off-white stone rim), y=h -> UV v=0 (inner recessed gallery)
    const slatGrad = ctx.createLinearGradient(0, 0, 0, h);
    slatGrad.addColorStop(0.0, '#d8d0c4');
    slatGrad.addColorStop(0.22, '#cfafb6');
    slatGrad.addColorStop(0.50, innerHex);
    slatGrad.addColorStop(0.88, '#9e264c');
    slatGrad.addColorStop(1.0, '#1e1528');

    ctx.fillStyle = slatGrad;
    ctx.fillRect(x + 1.4, 0, slatStep - 3.0, h);

    ctx.fillStyle = 'rgba(255, 245, 248, 0.25)';
    ctx.fillRect(x + 1.4, 0, 1.3, h * 0.85);
  }

  ctx.fillStyle = 'rgba(255, 242, 246, 0.24)';
  ctx.fillRect(0, 0, w, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp radiating cool ice-blue/white architectural plaza uplight beams
 * fanning outward around the base of FUTUR CAMP NOU onto the night esplanade.
 */
export function createPlazaRaysTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Soft luminous base wash fading smoothly outward (y=h inner stadium base -> y=0 outer plaza)
  const base = ctx.createLinearGradient(0, h, 0, 0);
  base.addColorStop(0.0, 'rgba(195, 224, 255, 0.42)');
  base.addColorStop(0.35, 'rgba(130, 185, 255, 0.18)');
  base.addColorStop(0.75, 'rgba(95, 145, 235, 0.05)');
  base.addColorStop(1.0, 'rgba(95, 145, 235, 0.0)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Fine radial architectural paving/light streaks like the FUTUR CAMP NOU night aerial
  const rays = 144;
  const step = w / rays;
  for (let i = 0; i < rays; i++) {
    const x = i * step;
    const strength = 0.14 + ((i * 37) % 10) * 0.025;
    const rg = ctx.createLinearGradient(0, h, 0, 0);
    rg.addColorStop(0.0, `rgba(225, 240, 255, ${strength})`);
    rg.addColorStop(0.55, `rgba(150, 200, 255, ${strength * 0.45})`);
    rg.addColorStop(1.0, 'rgba(120, 175, 255, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x, 0, step * 0.48, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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

  ctx.fillStyle = '#080e1a';
  ctx.fillRect(0, 0, s, s);

  // Warm ambient city glow around Camp Nou extending deep across Les Corts & Eixample
  const g = ctx.createRadialGradient(s / 2, s / 2, 48, s / 2, s / 2, s * 0.495);
  g.addColorStop(0.0, '#262d3c');
  g.addColorStop(0.16, '#1a2232');
  g.addColorStop(0.36, '#131b2b');
  g.addColorStop(0.62, '#0e1625');
  g.addColorStop(0.84, '#0a111f');
  g.addColorStop(1.0, '#080e1a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Outer Barcelona Eixample / Les Corts illuminated city street grid (faint warm urban arteries)
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.rotate(0.28);
  const step = 30;
  for (let x = -s * 0.48; x <= s * 0.48; x += step) {
    const distNorm = Math.abs(x) / (s * 0.48);
    ctx.strokeStyle = `rgba(210, 165, 102, ${(0.085 * (1 - distNorm * 0.55)).toFixed(3)})`;
    ctx.lineWidth = Math.abs(x) % (step * 3) < 1 ? 2.6 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, -s * 0.48);
    ctx.lineTo(x, s * 0.48);
    ctx.stroke();
  }
  for (let y = -s * 0.48; y <= s * 0.48; y += step) {
    const distNorm = Math.abs(y) / (s * 0.48);
    ctx.strokeStyle = `rgba(210, 165, 102, ${(0.085 * (1 - distNorm * 0.55)).toFixed(3)})`;
    ctx.lineWidth = Math.abs(y) % (step * 3) < 1 ? 2.6 : 1.2;
    ctx.beginPath();
    ctx.moveTo(-s * 0.48, y);
    ctx.lineTo(s * 0.48, y);
    ctx.stroke();
  }
  // Subtle warm intersection amber pools across outer neighborhoods
  for (let x = -s * 0.42; x <= s * 0.42; x += step) {
    for (let y = -s * 0.42; y <= s * 0.42; y += step) {
      const r = Math.hypot(x, y);
      if (r < 72 || r > s * 0.44) continue;
      const fade = Math.max(0, 1 - (r - 72) / (s * 0.39));
      ctx.fillStyle = `rgba(255, 198, 118, ${(0.16 * fade).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Clean dark stone Camp Nou inner esplanade mask so the stadium plaza stays crisp
  ctx.save();
  const plazaGrad = ctx.createRadialGradient(s / 2, s / 2, 34, s / 2, s / 2, 86);
  plazaGrad.addColorStop(0.0, '#272f3f');
  plazaGrad.addColorStop(0.75, '#1d2434');
  plazaGrad.addColorStop(1.0, 'rgba(20, 26, 38, 0)');
  ctx.fillStyle = plazaGrad;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 86, 0, Math.PI * 2);
  ctx.fill();

  // Subtle paved promenade radial joints around Camp Nou
  ctx.strokeStyle = 'rgba(255, 224, 175, 0.05)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(s / 2 + Math.cos(a) * 44, s / 2 + Math.sin(a) * 44);
    ctx.lineTo(s / 2 + Math.cos(a) * 82, s / 2 + Math.sin(a) * 82);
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
 * stays solid across the entire 600m cityscape and melts invisibly into the sky horizon.
 */
export function createGroundAlphaTexture(): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, s, s);

  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.30, s / 2, s / 2, s * 0.49);
  g.addColorStop(0.0, '#ffffff');
  g.addColorStop(0.56, '#ffffff');
  g.addColorStop(0.74, '#cccccc');
  g.addColorStop(0.87, '#585858');
  g.addColorStop(0.95, '#121212');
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
 * Generates crisp woven white Barclays Premier League football goal net texture with transparent openings.
 */
export function createGoalNetTexture(): THREE.CanvasTexture {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, s, s);
  const step = 32;

  // Fine crisp white woven twine mesh
  ctx.strokeStyle = 'rgba(246, 250, 255, 0.90)';
  ctx.lineWidth = 3.2;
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

  // Subtle twine knot highlights at grid intersections
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  for (let x = 0; x <= s; x += step) {
    for (let y = 0; y <= s; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, Math.PI * 2);
      ctx.fill();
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
 * Generates the iconic renovated Spotify Camp Nou / FUTUR CAMP NOU outer roof canopy texture:
 * luminous FC Barcelona electric-blue scalloped radial photovoltaic bays, subtle Blaugrana
 * rose-crimson inner transition, and bold arched "FUTUR CAMP NOU" typography on both long sides!
 */
export function createRoofOuterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 4096;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich, vibrant FC Barcelona royal/electric blue outer canopy band (y=0 outer rim -> y=h inner seam)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#0a2666');
  baseGrad.addColorStop(0.14, '#1141a8');
  baseGrad.addColorStop(0.48, '#1b5fd4');
  baseGrad.addColorStop(0.80, '#144cb8');
  baseGrad.addColorStop(0.95, '#0f3c96');
  baseGrad.addColorStop(1.0, '#0c307a');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural sheen along the 360° blue canopy ring
  const sheenGrad = ctx.createLinearGradient(0, 0, w, 0);
  sheenGrad.addColorStop(0.0, 'rgba(72, 148, 255, 0.16)');
  sheenGrad.addColorStop(0.25, 'rgba(20, 62, 160, 0.12)');
  sheenGrad.addColorStop(0.50, 'rgba(84, 160, 255, 0.22)');
  sheenGrad.addColorStop(0.75, 'rgba(20, 62, 160, 0.12)');
  sheenGrad.addColorStop(1.0, 'rgba(72, 148, 255, 0.16)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, w, h);

  // 52 sculpted radial scalloped membrane/solar bays matching the iconic ribbed Camp Nou canopy
  const bays = 52;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bayW;
    const bayGrad = ctx.createLinearGradient(x0, 0, x0 + bayW, 0);
    bayGrad.addColorStop(0.0, 'rgba(4, 14, 42, 0.34)');
    bayGrad.addColorStop(0.18, 'rgba(130, 190, 255, 0.14)');
    bayGrad.addColorStop(0.5, 'rgba(165, 212, 255, 0.20)');
    bayGrad.addColorStop(0.82, 'rgba(130, 190, 255, 0.12)');
    bayGrad.addColorStop(1.0, 'rgba(4, 14, 42, 0.34)');
    ctx.fillStyle = bayGrad;
    ctx.fillRect(x0, 0, bayW, h);

    // Fine radial truss rib line
    ctx.fillStyle = 'rgba(195, 224, 255, 0.36)';
    ctx.fillRect(x0 - 1.5, 0, 3, h);
  }

  // Subtle concentric purlin rings
  ctx.strokeStyle = 'rgba(185, 218, 255, 0.20)';
  ctx.lineWidth = 2;
  for (let row = 1; row <= 5; row++) {
    const ry = (row / 6) * h;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }

  // Crisp metallic outer roof coping rim (y=0 -> outer rim)
  ctx.fillStyle = '#071d52';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = 'rgba(185, 220, 255, 0.68)';
  ctx.fillRect(0, 23, w, 5);

  // Clean bright-white inner seam separating the blue outer layer from the pleated inner canopy
  ctx.fillStyle = 'rgba(245, 250, 255, 0.88)';
  ctx.fillRect(0, h - 10, w, 10);

  // Crisp white Spotify soundwave emblem flanking the West end of the canopy
  const drawSpotifyCrest = (cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = 'rgba(4, 14, 46, 0.72)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.strokeStyle = '#1246b2';
    ctx.lineCap = 'round';
    ctx.rotate(-0.12);
    const waves = [
      { y: -r * 0.28, w: r * 0.56, lw: r * 0.16, bend: -r * 0.19 },
      { y: r * 0.04, w: r * 0.48, lw: r * 0.145, bend: -r * 0.16 },
      { y: r * 0.34, w: r * 0.38, lw: r * 0.13, bend: -r * 0.13 },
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

  // 4-QUADRANT CANOPY BRANDING (aspect-compensated for the 4096x512 ring UV ratio -> zero stretching & ZERO overlap!):
  // - South (u=0.50) & North (u=0/1) long sides: bold crisp pure-white "FUTUR CAMP NOU"
  // - East short end (u=0.25): official FC Barcelona PNG Crest
  // - West short end (u=0.75): large crisp white Spotify Logo
  const drawCanopyTitleOnly = (centerX: number) => {
    ctx.save();
    ctx.translate(centerX, h * 0.50);
    ctx.rotate(Math.PI);
    ctx.scale(0.46, 1.0);

    const title = 'FUTUR  CAMP  NOU';
    ctx.font = '900 220px "Arial Black", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(4, 14, 46, 0.72)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title, 0, 4);
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.strokeText(title, 0, 4);
    ctx.restore();
  };

  const drawCanopySpotifyEnd = (centerX: number) => {
    ctx.save();
    ctx.translate(centerX, h * 0.50);
    ctx.rotate(Math.PI);
    ctx.scale(0.42, 1.0);
    drawSpotifyCrest(0, 0, 145);
    ctx.restore();
  };

  // South & North long sidelines: FUTUR CAMP NOU text
  drawCanopyTitleOnly(w * 0.5);
  drawCanopyTitleOnly(0);
  drawCanopyTitleOnly(w);

  // West short end: Spotify logo
  drawCanopySpotifyEnd(w * 0.75);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;

  // East short end: Official FC Barcelona PNG crest composited cleanly as soon as image decodes
  let drawn = false;
  const drawCanopyBarcaImage = (img: HTMLImageElement) => {
    if (drawn) return;
    drawn = true;
    ctx.save();
    ctx.translate(w * 0.25, h * 0.50);
    ctx.rotate(Math.PI);
    ctx.scale(0.42, 1.0);
    ctx.shadowColor = 'rgba(4, 14, 46, 0.72)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    const logoH = 340;
    const aspect =
      img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 960 / 974;
    const logoW = logoH * aspect;
    ctx.drawImage(img, -logoW / 2, -logoH / 2, logoW, logoH);
    ctx.restore();
    tex.needsUpdate = true;
  };

  const crestImg = new Image();
  crestImg.decoding = 'async';
  crestImg.onload = () => drawCanopyBarcaImage(crestImg);
  crestImg.src = '/assets/aistudio/image_91764afd.png';
  if (crestImg.complete && crestImg.naturalWidth > 0) {
    drawCanopyBarcaImage(crestImg);
  }

  return tex;
}

/**
 * Generates the glowing radial pleated translucent PTFE inner canopy ring of FUTUR CAMP NOU:
 * luminous pearl-white & Blaugrana rose-crimson folded sails surrounding the center oculus.
 */
export function createRoofInnerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm architectural champagne off-white & translucent Blaugrana rose inner canopy gradient
  // y=0 outer seam -> y=h inner oculus edge
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, 'rgba(218, 122, 148, 0.94)');
  baseGrad.addColorStop(0.32, 'rgba(226, 152, 170, 0.88)');
  baseGrad.addColorStop(0.68, 'rgba(228, 208, 210, 0.86)');
  baseGrad.addColorStop(0.92, 'rgba(232, 224, 216, 0.92)');
  baseGrad.addColorStop(1.0, 'rgba(234, 228, 220, 0.96)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 52 sculpted radial pleated membrane sails matching both reference photos
  const bays = 52;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bayW;
    const pleat = ctx.createLinearGradient(x0, 0, x0 + bayW, 0);
    pleat.addColorStop(0.0, 'rgba(84, 34, 58, 0.42)');
    pleat.addColorStop(0.18, 'rgba(242, 234, 228, 0.50)');
    pleat.addColorStop(0.50, 'rgba(238, 214, 218, 0.24)');
    pleat.addColorStop(0.80, 'rgba(128, 52, 82, 0.30)');
    pleat.addColorStop(1.0, 'rgba(84, 34, 58, 0.42)');
    ctx.fillStyle = pleat;
    ctx.fillRect(x0, 0, bayW, h);

    // Secondary tension seam
    ctx.fillStyle = 'rgba(148, 92, 118, 0.28)';
    ctx.fillRect(x0 + bayW * 0.5 - 0.75, 0, 1.5, h);

    // Warm off-white radial ridge rib
    ctx.fillStyle = 'rgba(238, 232, 224, 0.86)';
    ctx.fillRect(x0 - 1.5, 0, 3, h);
  }

  // Subtle concentric cable rings
  ctx.strokeStyle = 'rgba(236, 224, 222, 0.32)';
  ctx.lineWidth = 2;
  for (let row = 1; row <= 4; row++) {
    const ry = (row / 5) * h;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }

  // Warm off-white architectural oculus compression ring trim
  ctx.fillStyle = 'rgba(232, 226, 216, 0.96)';
  ctx.fillRect(0, h - 20, w, 20);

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

/**
 * Generates sunlit daytime Barcelona Les Corts plaza & Mediterranean neighborhood ground texture.
 */
export function createDayBarcelonaGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const s = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  // Realistic sunlit Mediterranean travertine stone esplanade fading into dense Les Corts urban blocks & green foothills
  const g = ctx.createRadialGradient(s / 2, s / 2, 42, s / 2, s / 2, s * 0.495);
  g.addColorStop(0.0, '#8d867a');
  g.addColorStop(0.16, '#847e72');
  g.addColorStop(0.38, '#777469');
  g.addColorStop(0.64, '#6d7362');
  g.addColorStop(0.84, '#61715f');
  g.addColorStop(1.0, '#627c8c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Authentic Barcelona Les Corts / Eixample sunlit urban grid & neighborhood park quads
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.rotate(0.28);
  const step = 30;
  for (let gx = -14; gx <= 14; gx++) {
    for (let gy = -14; gy <= 14; gy++) {
      const bx = gx * step;
      const by = gy * step;
      const r = Math.hypot(bx, by);
      if (r < 78 || r > s * 0.45) continue;
      const h = Math.abs((gx * 37 + gy * 73) % 11);
      if (h < 3) {
        // Lush Mediterranean neighborhood park / courtyard garden
        ctx.fillStyle = h === 0 ? 'rgba(72, 102, 54, 0.50)' : 'rgba(84, 112, 62, 0.42)';
      } else if (h < 7) {
        // Sunlit stone block courtyard
        ctx.fillStyle = 'rgba(136, 126, 110, 0.34)';
      } else {
        // Warm terracotta / ochre paved plaza
        ctx.fillStyle = 'rgba(148, 124, 102, 0.28)';
      }
      ctx.fillRect(bx + 3, by + 3, step - 6, step - 6);
    }
  }
  // Crisp sunlit asphalt city street grid
  for (let x = -s * 0.48; x <= s * 0.48; x += step) {
    ctx.strokeStyle = 'rgba(54, 58, 64, 0.34)';
    ctx.lineWidth = Math.abs(x) % (step * 3) < 1 ? 3.2 : 1.7;
    ctx.beginPath();
    ctx.moveTo(x, -s * 0.48);
    ctx.lineTo(x, s * 0.48);
    ctx.stroke();
  }
  for (let y = -s * 0.48; y <= s * 0.48; y += step) {
    ctx.strokeStyle = 'rgba(54, 58, 64, 0.34)';
    ctx.lineWidth = Math.abs(y) % (step * 3) < 1 ? 3.2 : 1.7;
    ctx.beginPath();
    ctx.moveTo(-s * 0.48, y);
    ctx.lineTo(s * 0.48, y);
    ctx.stroke();
  }
  ctx.restore();

  // Sunlit Camp Nou limestone esplanade cleanly framing the stadium center
  ctx.save();
  const plazaGrad = ctx.createRadialGradient(s / 2, s / 2, 34, s / 2, s / 2, 88);
  plazaGrad.addColorStop(0.0, '#918a7d');
  plazaGrad.addColorStop(0.74, '#868074');
  plazaGrad.addColorStop(1.0, 'rgba(130, 124, 114, 0)');
  ctx.fillStyle = plazaGrad;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 88, 0, Math.PI * 2);
  ctx.fill();

  // Subtle architectural stone paving texture speckles around the esplanade
  for (let i = 0; i < 2600; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 45 + ((i * 53) % 380);
    const px = s / 2 + Math.cos(a) * r;
    const py = s / 2 + Math.sin(a) * r;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(48, 44, 38, 0.11)' : 'rgba(182, 174, 158, 0.09)';
    ctx.fillRect(px, py, 2.5, 2.5);
  }

  // Crisp sunlit limestone radial paving joints around Camp Nou esplanade
  ctx.strokeStyle = 'rgba(58, 52, 44, 0.22)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(s / 2 + Math.cos(a) * 44, s / 2 + Math.sin(a) * 44);
    ctx.lineTo(s / 2 + Math.cos(a) * 82, s / 2 + Math.sin(a) * 82);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(58, 52, 44, 0.16)';
  for (const rr of [54, 66, 78]) {
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, rr, 0, Math.PI * 2);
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
 * Generates sunlit daytime Barcelona (Les Corts / Eixample) apartment building facade texture
 * with warm ochre/sandstone plaster walls, balconies, and sky-reflecting windows (no night lights).
 */
export function createDayCityWindowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich grounded Barcelona sandstone/ochre architectural stucco
  const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
  wallGrad.addColorStop(0.0, '#a6937a');
  wallGrad.addColorStop(0.5, '#96836b');
  wallGrad.addColorStop(1.0, '#816f5a');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Horizontal Mediterranean floor ledges & balcony slabs with realistic sunlit under-shadows
  for (let y = 10; y < h - 10; y += 24) {
    ctx.fillStyle = '#bca990';
    ctx.fillRect(0, y + 12, w, 3);
    ctx.fillStyle = 'rgba(42, 34, 26, 0.38)';
    ctx.fillRect(0, y + 15, w, 3);

    for (let x = 8; x < w - 8; x += 18) {
      // Unlit daytime glass reflecting the deep blue Mediterranean sky
      ctx.fillStyle = '#293e54';
      ctx.fillRect(x, y, 10, 12);
      ctx.fillStyle = 'rgba(128, 172, 212, 0.42)';
      ctx.fillRect(x + 1, y + 1, 8, 4);
      // Subtle dark wrought-iron balcony railing
      ctx.fillStyle = 'rgba(32, 38, 46, 0.62)';
      ctx.fillRect(x - 1, y + 9, 12, 2);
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
 * Generates sunlit daytime architectural smoked-glass facade texture for Camp Nou exterior galleries
 * (crisp blue sky reflections & glass mullions, zero night room lights).
 */
export function createDayFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#283444';
  ctx.fillRect(0, 0, w, h);

  const galleries = [
    { y: 34, hh: 114 },
    { y: 194, hh: 114 },
    { y: 354, hh: 118 },
  ];

  for (const gal of galleries) {
    // Architectural tinted curtain-wall glass reflecting deep Barcelona blue sky & shaded concourse
    const g = ctx.createLinearGradient(0, gal.y, 0, gal.y + gal.hh);
    g.addColorStop(0.0, '#162230');
    g.addColorStop(0.28, '#2d4b6c');
    g.addColorStop(0.58, '#41658a');
    g.addColorStop(0.84, '#24364c');
    g.addColorStop(1.0, '#151f2c');
    ctx.fillStyle = g;
    ctx.fillRect(0, gal.y, w, gal.hh);

    // Crisp subtle daylight glass reflections across panes
    for (let x = 0; x < w; x += 28) {
      if ((x / 28) % 3 === 0) {
        ctx.fillStyle = 'rgba(155, 195, 232, 0.18)';
        ctx.fillRect(x + 3, gal.y + 8, 22, gal.hh - 20);
      } else if ((x / 28) % 5 === 0) {
        ctx.fillStyle = 'rgba(15, 24, 38, 0.30)';
        ctx.fillRect(x + 3, gal.y + 8, 22, gal.hh - 20);
      }
      ctx.fillStyle = 'rgba(18, 24, 34, 0.80)';
      ctx.fillRect(x, gal.y, 3, gal.hh);
    }

    ctx.fillStyle = 'rgba(20, 28, 38, 0.58)';
    ctx.fillRect(0, gal.y + gal.hh * 0.62, w, 3);
  }

  // Grounded sunlit Barcelona travertine limestone spandrel slabs
  ctx.fillStyle = '#a49b8e';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillRect(0, 156, w, 28);
  ctx.fillRect(0, 316, w, 28);
  ctx.fillRect(0, 480, w, 32);

  // Crisp architectural daylight shadow beneath each cantilevered deck
  ctx.fillStyle = 'rgba(20, 24, 34, 0.62)';
  ctx.fillRect(0, 24, w, 12);
  ctx.fillRect(0, 184, w, 12);
  ctx.fillRect(0, 344, w, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates sunlit daytime slatted architectural undersides for Camp Nou's 3 cantilevered decks
 * (warm shaded travertine limestone & subtle Blaugrana architectural slats, matching daytime Camp Nou render).
 */
export function createDayCampNouSoffitTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6f685e';
  ctx.fillRect(0, 0, w, h);

  const slatCount = 192;
  const slatStep = w / slatCount;

  for (let i = 0; i < slatCount; i++) {
    const x = i * slatStep;
    let accentHex = '#968d7f';
    if (i % 7 === 0) accentHex = '#2c4f8a';
    else if (i % 7 === 3) accentHex = '#7c2d42';

    const slatGrad = ctx.createLinearGradient(0, 0, 0, h);
    slatGrad.addColorStop(0.0, '#aba396');
    slatGrad.addColorStop(0.32, '#968d7f');
    slatGrad.addColorStop(0.68, accentHex);
    slatGrad.addColorStop(1.0, '#544e46');
    ctx.fillStyle = slatGrad;
    ctx.fillRect(x + 1.4, 0, slatStep - 3.0, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp sunlit daytime architectural warm-ivory pleated PTFE inner canopy texture
 * with sculpted shadow folds (matching the 2027 daytime Spotify Camp Nou aerial photo, never blown out to flat white).
 */
export function createDayRoofInnerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, 'rgba(176, 171, 162, 0.97)');
  baseGrad.addColorStop(0.5, 'rgba(194, 189, 180, 0.96)');
  baseGrad.addColorStop(1.0, 'rgba(204, 199, 190, 0.98)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  const bays = 52;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bayW;
    const pleat = ctx.createLinearGradient(x0, 0, x0 + bayW, 0);
    pleat.addColorStop(0.0, 'rgba(72, 74, 80, 0.44)');
    pleat.addColorStop(0.22, 'rgba(228, 224, 216, 0.56)');
    pleat.addColorStop(0.55, 'rgba(172, 168, 160, 0.28)');
    pleat.addColorStop(0.84, 'rgba(98, 96, 94, 0.36)');
    pleat.addColorStop(1.0, 'rgba(72, 74, 80, 0.44)');
    ctx.fillStyle = pleat;
    ctx.fillRect(x0, 0, bayW, h);

    ctx.fillStyle = 'rgba(218, 214, 206, 0.78)';
    ctx.fillRect(x0 - 1.5, 0, 3, h);
  }

  ctx.strokeStyle = 'rgba(96, 94, 90, 0.32)';
  ctx.lineWidth = 2;
  for (let row = 1; row <= 4; row++) {
    const ry = (row / 5) * h;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(w, ry);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(188, 183, 174, 0.98)';
  ctx.fillRect(0, h - 20, w, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the backlit architectural rear hospitality bar & VIP counter wall texture
 * behind the Camp Nou VIP Lounge armchairs (warm walnut slats, illuminated golden niches,
 * glassware shelves, and crisp VIP LOUNGE / VIP COUNTER branding).
 */
export function createVipCounterWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich architectural dark walnut & obsidian lounge paneling
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#131620');
  bg.addColorStop(0.45, '#1e1b24');
  bg.addColorStop(1.0, '#0e1017');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine vertical walnut & brushed-brass fluted architectural slats
  for (let x = 0; x < w; x += 14) {
    ctx.fillStyle = x % 28 === 0 ? 'rgba(218, 174, 88, 0.14)' : 'rgba(62, 46, 36, 0.36)';
    ctx.fillRect(x, 0, 5, h);
  }

  // 4 illuminated golden VIP hospitality bar alcoves across the gallery
  const bays = 4;
  const bayW = w / bays;
  const labels = ['VIP LOUNGE · BOX 1', 'PRESIDENTIAL VIP COUNTER', 'LEGENDS VIP COUNTER', 'VIP LOUNGE · BOX 4'];

  for (let i = 0; i < bays; i++) {
    const bx = i * bayW;

    // Warm golden backlit hospitality bar niche
    const nicheX = bx + 36;
    const nicheW = bayW - 72;
    const nicheY = 66;
    const nicheH = 148;
    const ng = ctx.createLinearGradient(0, nicheY, 0, nicheY + nicheH);
    ng.addColorStop(0.0, 'rgba(255, 224, 150, 0.44)');
    ng.addColorStop(0.35, 'rgba(214, 152, 68, 0.28)');
    ng.addColorStop(0.85, 'rgba(138, 72, 34, 0.24)');
    ng.addColorStop(1.0, 'rgba(28, 20, 18, 0.55)');
    ctx.fillStyle = ng;
    ctx.fillRect(nicheX, nicheY, nicheW, nicheH);

    // Metallic gold trim frame around each VIP bar alcove
    ctx.strokeStyle = '#e5b84b';
    ctx.lineWidth = 3;
    ctx.strokeRect(nicheX, nicheY, nicheW, nicheH);

    // Two backlit glass hospitality display shelves with subtle glassware silhouettes
    for (const sy of [nicheY + 52, nicheY + 104]) {
      ctx.fillStyle = 'rgba(255, 236, 184, 0.72)';
      ctx.fillRect(nicheX + 8, sy, nicheW - 16, 4);
      for (let gx = nicheX + 24; gx < nicheX + nicheW - 28; gx += 32) {
        const bottleH = 22 + ((gx + i * 17) % 14);
        ctx.fillStyle = 'rgba(28, 20, 18, 0.65)';
        ctx.fillRect(gx, sy - bottleH, 10, bottleH);
        ctx.fillStyle = 'rgba(255, 230, 165, 0.35)';
        ctx.fillRect(gx + 2, sy - bottleH + 4, 2, bottleH - 8);
      }
    }

    // Crisp metallic-gold backlit VIP counter signage header
    ctx.fillStyle = '#0d1424';
    ctx.fillRect(nicheX, 14, nicheW, 42);
    ctx.strokeStyle = '#e8bd52';
    ctx.lineWidth = 2;
    ctx.strokeRect(nicheX, 14, nicheW, 42);

    ctx.fillStyle = '#f6d167';
    ctx.font = '800 24px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[i], bx + bayW / 2, 36);
  }

  // Subtle Blaugrana accent ribbon along lower dado
  ctx.fillStyle = '#8a1834';
  ctx.fillRect(0, h - 18, w, 9);
  ctx.fillStyle = '#14449c';
  ctx.fillRect(0, h - 9, w, 9);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the sleek brushed-gold & deep-navy VIP Lounge fascia header banner
 * mounted cleanly above the Camp Nou VIP Balcony directly underneath "CAMP NOU".
 */
export function createVipFasciaSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep obsidian-navy luxury fascia background
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, '#091224');
  g.addColorStop(0.5, '#121f3a');
  g.addColorStop(1.0, '#091224');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Brushed Catalan gold top & bottom framing strips
  ctx.fillStyle = '#e5b84b';
  ctx.fillRect(0, 0, w, 8);
  ctx.fillRect(0, h - 8, w, 8);

  // Subtle garnet accent pin-line
  ctx.fillStyle = '#9c1b3b';
  ctx.fillRect(0, 8, w, 4);
  ctx.fillRect(0, h - 12, w, 4);

  const items = [
    '★  VIP BOX 1  ·  LOUNGE',
    '★  PRESIDENTIAL VIP COUNTER  ★',
    '★  LEGENDS VIP SUITE  ★',
    '★  VIP BOX 4  ·  LOUNGE',
  ];
  const slotW = w / items.length;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 44px "Barlow Condensed", Arial, sans-serif';

  items.forEach((txt, idx) => {
    const cx = (idx + 0.5) * slotW;
    ctx.fillStyle = idx === 1 || idx === 2 ? '#f7cf54' : '#eef2f7';
    ctx.fillText(txt, cx, h / 2 + 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates modern Barcelona Avinguda Diagonal glass skyscraper facade texture for Night mode
 * (horizontal office glass ribbons with cool cyan & warm amber illuminated suites).
 */
export function createTowerWindowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c1322';
  ctx.fillRect(0, 0, w, h);

  // Sleek horizontal curtain-wall floor spandrels & illuminated office glass bands
  for (let y = 6; y < h - 6; y += 14) {
    // Structural dark spandrel bar
    ctx.fillStyle = '#151f32';
    ctx.fillRect(0, y + 9, w, 4);

    // Deterministic seeded floor illumination pattern
    const floorSeed = Math.sin(y * 12.9898) * 43758.5453;
    const floorLit = floorSeed - Math.floor(floorSeed);
    for (let x = 4; x < w - 4; x += 12) {
      const cellSeed = Math.sin(x * 78.233 + y * 37.719) * 43758.5453;
      const r = cellSeed - Math.floor(cellSeed);
      if (r > 0.62 || (floorLit > 0.78 && r > 0.34)) {
        ctx.fillStyle = r > 0.85 ? '#ffdba3' : r > 0.74 ? '#b7d4f2' : '#9c7d56';
        ctx.fillRect(x, y, 9, 8);
      } else {
        ctx.fillStyle = '#132036';
        ctx.fillRect(x, y, 9, 8);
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
 * Generates sunlit daytime Avinguda Diagonal glass skyscraper curtain-wall texture
 * (Mediterranean blue sky reflections & anodized aluminum mullions, zero night lights).
 */
export function createDayTowerWindowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#5a7fa6');
  g.addColorStop(0.5, '#46688d');
  g.addColorStop(1.0, '#365272');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Horizontal brushed-aluminum spandrel slabs & sky-reflecting tinted glass panes
  for (let y = 6; y < h - 6; y += 14) {
    ctx.fillStyle = '#8b96a3';
    ctx.fillRect(0, y + 9, w, 3);
    ctx.fillStyle = 'rgba(22, 34, 48, 0.36)';
    ctx.fillRect(0, y + 12, w, 1.5);

    for (let x = 3; x < w - 3; x += 12) {
      ctx.fillStyle = '#2d4b6c';
      ctx.fillRect(x, y, 10, 8);
      ctx.fillStyle = 'rgba(154, 196, 232, 0.38)';
      ctx.fillRect(x + 1, y + 1, 8, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export type FanKitVariant =
  | 'barca_home'
  | 'barca_senyera'
  | 'barca_away'
  | 'madrid_home'
  | 'madrid_away';

/**
 * Generates crisp football supporter jersey textures (FC Barcelona Blaugrana / Senyera / Navy
 * and Real Madrid Home White / Away Royal Navy) mapped cleanly onto spectator torso cylinders
 * (with specTorsoGeo rotated PI around Y so canvas center x=w/2 faces the pitch front chest,
 * and x=0/w wraps cleanly across the back).
 */
export function createFanJerseyTexture(variant: FanKitVariant): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const drawWrapped = (fn: (ox: number) => void) => {
    fn(0);
    fn(w);
  };

  if (variant === 'barca_home') {
    // Classic FC Barcelona Blaugrana vertical blue & deep garnet stripes
    const stripes = 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#004d98' : '#a50044';
      ctx.fillRect(i * sw, 0, sw + 1, h);
    }
    // Subtle dark fabric vertical shading near waist
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0.0, 'rgba(255,255,255,0.08)');
    shade.addColorStop(0.65, 'rgba(0,0,0,0.0)');
    shade.addColorStop(1.0, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    // Catalan gold collar trim
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = '#091838';
    ctx.fillRect(0, 10, w, 4);

    // Front chest (x = w/2): gold Spotify wave dot & miniature Barça shield crest
    ctx.fillStyle = '#f2c41a';
    ctx.beginPath();
    ctx.arc(w * 0.5 + 18, 34, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a50044';
    ctx.fillRect(w * 0.5 + 15, 31, 6, 6);
    // Gold front sponsor wordmark bar
    ctx.fillStyle = '#f5cb38';
    ctx.fillRect(w * 0.5 - 24, 52, 48, 8);
    ctx.fillStyle = 'rgba(245, 203, 56, 0.72)';
    ctx.fillRect(w * 0.5 - 16, 64, 32, 4);

    // Back (x = 0 / w): bold gold squad number & Catalan flag collar accent
    drawWrapped((ox) => {
      ctx.fillStyle = '#f4c41c';
      ctx.fillRect(ox - 12, 12, 24, 7);
      ctx.fillStyle = '#cc1936';
      ctx.fillRect(ox - 8, 12, 4, 7);
      ctx.fillRect(ox + 4, 12, 4, 7);
      ctx.fillStyle = '#f7cf48';
      ctx.font = '900 46px "Barlow Condensed", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('10', ox, 66);
    });
  } else if (variant === 'barca_senyera') {
    // FC Barcelona Catalan Senyera gold & crimson striped kit
    ctx.fillStyle = '#f3c11d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8102e';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(w * 0.36 + i * 18, 14, 9, h - 14);
    }
    drawWrapped((ox) => {
      for (let i = -2; i <= 1; i++) {
        ctx.fillStyle = '#c8102e';
        ctx.fillRect(ox + i * 18 + 4, 14, 9, h - 14);
      }
      ctx.fillStyle = '#0c234d';
      ctx.font = '900 42px "Barlow Condensed", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('19', ox, 66);
    });
    // Royal blue collar & hem trim
    ctx.fillStyle = '#004d98';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillRect(0, h - 8, w, 8);
    // Front sponsor stripe
    ctx.fillStyle = '#091838';
    ctx.fillRect(w * 0.5 - 22, 52, 44, 8);
  } else if (variant === 'barca_away') {
    // FC Barcelona sleek midnight navy away kit with Blaugrana side panels & gold chest detail
    ctx.fillStyle = '#0d1a38';
    ctx.fillRect(0, 0, w, h);
    // Side vertical Blaugrana panels (at u=0.25 & u=0.75)
    ctx.fillStyle = '#a50044';
    ctx.fillRect(w * 0.25 - 10, 0, 10, h);
    ctx.fillStyle = '#0052a5';
    ctx.fillRect(w * 0.25, 0, 10, h);
    ctx.fillStyle = '#0052a5';
    ctx.fillRect(w * 0.75 - 10, 0, 10, h);
    ctx.fillStyle = '#a50044';
    ctx.fillRect(w * 0.75, 0, 10, h);
    // Gold collar & front emblem
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(w * 0.5 - 22, 52, 44, 7);
    ctx.beginPath();
    ctx.arc(w * 0.5 + 18, 33, 6.5, 0, Math.PI * 2);
    ctx.fill();
    drawWrapped((ox) => {
      ctx.fillStyle = '#f2c41a';
      ctx.font = '900 44px "Barlow Condensed", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('8', ox, 66);
    });
  } else if (variant === 'madrid_home') {
    // Iconic Real Madrid pure white home kit with royal navy & gold trim
    ctx.fillStyle = '#f2f5fa';
    ctx.fillRect(0, 0, w, h);
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0.0, 'rgba(255,255,255,0.2)');
    shade.addColorStop(0.75, 'rgba(20,30,52,0.03)');
    shade.addColorStop(1.0, 'rgba(20,30,52,0.16)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    // Classic Real Madrid royal navy + gold collar & triple flank stripes
    ctx.fillStyle = '#121d3b';
    ctx.fillRect(0, 0, w, 9);
    ctx.fillStyle = '#d4a11c';
    ctx.fillRect(0, 9, w, 4);

    // Side navy/gold piping at u=0.25 & u=0.75
    for (const sx of [w * 0.25, w * 0.75]) {
      ctx.fillStyle = '#162447';
      ctx.fillRect(sx - 7, 13, 4, h - 13);
      ctx.fillStyle = '#d4a11c';
      ctx.fillRect(sx - 2, 13, 4, h - 13);
      ctx.fillStyle = '#162447';
      ctx.fillRect(sx + 3, 13, 4, h - 13);
    }

    // Front chest (x = w/2): royal golden crest & crisp dark navy chest sponsor mark
    ctx.fillStyle = '#d9a51c';
    ctx.beginPath();
    ctx.arc(w * 0.5 + 18, 34, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d3c85';
    ctx.fillRect(w * 0.5 + 14, 32, 8, 3.5);
    ctx.fillStyle = '#121d3b';
    ctx.fillRect(w * 0.5 - 26, 52, 52, 7.5);
    ctx.fillStyle = '#384666';
    ctx.fillRect(w * 0.5 - 18, 63, 36, 4);

    // Back (x = 0 / w): crisp dark navy squad number
    drawWrapped((ox) => {
      ctx.fillStyle = '#121d3b';
      ctx.font = '900 46px "Barlow Condensed", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('7', ox, 66);
    });
  } else {
    // Real Madrid away royal violet-navy kit with crisp white & gold accents
    ctx.fillStyle = '#252a63';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef2f9';
    ctx.fillRect(0, 0, w, 9);
    ctx.fillStyle = '#e5b935';
    ctx.fillRect(0, 9, w, 3.5);
    for (const sx of [w * 0.25, w * 0.75]) {
      ctx.fillStyle = '#eef2f9';
      ctx.fillRect(sx - 5, 13, 4, h - 13);
      ctx.fillRect(sx + 1, 13, 4, h - 13);
    }
    ctx.fillStyle = '#eef2f9';
    ctx.fillRect(w * 0.5 - 24, 52, 48, 7);
    drawWrapped((ox) => {
      ctx.fillStyle = '#eef2f9';
      ctx.font = '900 44px "Barlow Condensed", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('9', ox, 66);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp overhead cheering matchday scarf textures for Barça and Real Madrid fans.
 */
export function createFanScarfTexture(club: 'barca' | 'madrid'): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (club === 'barca') {
    ctx.fillStyle = '#004d98';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a50044';
    ctx.fillRect(0, 0, 52, h);
    ctx.fillRect(w - 52, 0, 52, h);
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);
    ctx.fillRect(52, 0, 7, h);
    ctx.fillRect(w - 59, 0, 7, h);
    ctx.fillStyle = '#f8d24e';
    ctx.font = '900 32px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BARÇA', w / 2, h / 2 + 2);
  } else {
    ctx.fillStyle = '#f4f6fa';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15244d';
    ctx.fillRect(0, 0, 44, h);
    ctx.fillRect(w - 44, 0, 44, h);
    ctx.fillStyle = '#d9a51c';
    ctx.fillRect(0, 0, w, 7);
    ctx.fillRect(0, h - 7, w, 7);
    ctx.fillRect(44, 0, 7, h);
    ctx.fillRect(w - 51, 0, 7, h);
    ctx.fillStyle = '#15244d';
    ctx.font = '900 28px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MADRID', w / 2, h / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export type StadiumFlagVariant =
  | 'barca_blaugrana'
  | 'barca_senyera'
  | 'barca_ultras'
  | 'madrid_white';

/**
 * Generates vibrant stadium waving flag textures (FC Barcelona Blaugrana, Catalan Senyera,
 * Camp Nou Ultras banner, and Real Madrid Royal White) for cloth-animated stadium flags.
 */
export function createStadiumFlagTexture(variant: StadiumFlagVariant): THREE.CanvasTexture {
  const w = 256;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'barca_blaugrana') {
    // Bold FC Barcelona horizontal/vertical Blaugrana stripes + Catalan gold emblem badge
    const rows = 5;
    const rh = h / rows;
    for (let i = 0; i < rows; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#004d98' : '#a50044';
      ctx.fillRect(0, i * rh, w, rh + 1);
    }
    // Diagonal subtle fabric sheen
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.14)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Central golden crest medallion
    ctx.save();
    ctx.translate(w * 0.52, h * 0.5);
    ctx.fillStyle = '#09142b';
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f2b705';
    ctx.stroke();

    ctx.fillStyle = '#f7cf48';
    ctx.font = '900 28px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FCB', 0, 2);
    ctx.restore();

    // Gold border trim along top & bottom
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(0, 0, w, 6);
    ctx.fillRect(0, h - 6, w, 6);
  } else if (variant === 'barca_senyera') {
    // Iconic Catalan Senyera (Catalan gold + 4 crimson bars) with Blaugrana canton
    ctx.fillStyle = '#f5c518';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c8102e';
    const barH = h / 9;
    for (let i = 1; i < 9; i += 2) {
      ctx.fillRect(0, i * barH, w, barH);
    }
    // Royal blue Barça canton at pole side
    ctx.fillStyle = '#004d98';
    ctx.fillRect(0, 0, w * 0.36, h * 0.55);
    ctx.strokeStyle = '#f5c518';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w * 0.36 - 3, h * 0.55 - 3);
    ctx.fillStyle = '#f5c518';
    ctx.font = '900 28px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BARÇA', w * 0.18, h * 0.28);
  } else if (variant === 'barca_ultras') {
    // Diagonal split Blaugrana supporter banner with bold "BARÇA 1899"
    ctx.fillStyle = '#004d98';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a50044';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Gold diagonal sash
    ctx.strokeStyle = '#f2b705';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 6;
    ctx.fillText('BARÇA', w * 0.52, h * 0.44);
    ctx.fillStyle = '#f7cf48';
    ctx.font = '800 22px "Barlow Condensed", Arial, sans-serif';
    ctx.fillText('1899', w * 0.52, h * 0.72);
  } else {
    // Iconic Real Madrid Royal White flag with royal navy & gold diagonal sash + crown badge
    ctx.fillStyle = '#f4f7fc';
    ctx.fillRect(0, 0, w, h);

    // Royal navy & gold trim bands
    ctx.fillStyle = '#14234a';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillRect(0, h - 12, w, 12);
    ctx.fillStyle = '#d9a51c';
    ctx.fillRect(0, 12, w, 5);
    ctx.fillRect(0, h - 17, w, 5);

    // Royal purple-navy diagonal sash
    ctx.fillStyle = 'rgba(28, 42, 98, 0.14)';
    ctx.beginPath();
    ctx.moveTo(w * 0.18, h);
    ctx.lineTo(w * 0.62, 0);
    ctx.lineTo(w * 0.86, 0);
    ctx.lineTo(w * 0.42, h);
    ctx.closePath();
    ctx.fill();

    // Central golden royal medallion
    ctx.save();
    ctx.translate(w * 0.52, h * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#d9a51c';
    ctx.stroke();

    // Stylized royal crown top accent
    ctx.fillStyle = '#d9a51c';
    ctx.fillRect(-14, -44, 28, 8);
    ctx.fillStyle = '#b91c3b';
    ctx.fillRect(-10, -42, 20, 4);

    ctx.fillStyle = '#14234a';
    ctx.font = '900 24px "Barlow Condensed", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RMA', 0, 2);
    ctx.restore();
  }

  // Pole sleeve strip along left edge (uv.x = 0)
  ctx.fillStyle = 'rgba(12, 18, 32, 0.35)';
  ctx.fillRect(0, 0, 9, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-pressure stadium sprinkler water stream & mist texture (used on arching spray cones).
 */
export function createWaterJetTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Pressurized central jet core + feathered spray streaks
  const baseGrad = ctx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0.0, 'rgba(235, 250, 255, 0.92)');
  baseGrad.addColorStop(0.28, 'rgba(210, 242, 255, 0.68)');
  baseGrad.addColorStop(0.68, 'rgba(185, 232, 255, 0.36)');
  baseGrad.addColorStop(1.0, 'rgba(170, 225, 255, 0.0)');

  const vMask = ctx.createLinearGradient(0, 0, 0, h);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  vMask.addColorStop(0.5, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.75, 'rgba(255,255,255,0.55)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');

  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Crisp fast-moving water filaments & sparkling droplets
  for (let i = 0; i < 42; i++) {
    const sy = 8 + ((i * 37) % (h - 16));
    const sx = (i * 53) % w;
    const len = 28 + ((i * 29) % 72);
    const alpha = 0.25 + ((i * 19) % 45) / 100;
    const g = ctx.createLinearGradient(sx, sy, sx + len, sy);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.45, `rgba(242, 252, 255, ${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.4 + (i % 3) * 0.7;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + len, sy);
    ctx.stroke();
  }

  // Soft vertical edge fade
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Diagonal helical steel blade pattern for professional stadium cylinder/reel turf mowers.
 */
export function createMowerReelTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#18222c';
  ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = '#d4e2ee';
  ctx.lineWidth = 5;
  for (let i = -s; i < s * 2; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s * 0.75, s);
    ctx.stroke();
  }
  ctx.strokeStyle = '#74c365';
  ctx.lineWidth = 2;
  for (let i = -s + 6; i < s * 2; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s * 0.75, s);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}




