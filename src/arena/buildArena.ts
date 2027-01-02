import * as THREE from 'three';
import {
  ARENA_SECTIONS,
  ArenaSection,
  RINK_CR,
  RINK_HX,
  RINK_HZ,
  TIER_CONFIGS,
  TIER_ORDER,
  getSeatBaseHex,
  getSeatWorldPosition,
  getSectionAvailability,
  sampleRoundedRect,
} from './arenaData';
import {
  FanKitVariant,
  PERIMETER_AD_SLIDE_COUNT,
  StadiumFlagVariant,
  createBarcelonaGroundTexture,
  createBlaugranaRimTexture,
  createCampNouSoffitTexture,
  createCityWindowTexture,
  createDayBarcelonaGroundTexture,
  createDayCampNouSoffitTexture,
  createDayCityWindowTexture,
  createDayFacadeTexture,
  createDayRoofInnerTexture,
  createDayTowerWindowTexture,
  createFacadeTexture,
  createFanJerseyTexture,
  createFanScarfTexture,
  createGoalNetTexture,
  createGroundAlphaTexture,
  createLedRibbonTexture,
  createLightPoolTexture,
  createMowerReelTexture,
  createPerimeterBoardTexture,
  createPitchRoughnessTexture,
  createPitchTexture,
  createPlazaRaysTexture,
  createRoofInnerTexture,
  createRoofOuterTexture,
  createStadiumFlagTexture,
  createTowerWindowTexture,
  createVipCounterWallTexture,
  createVipFasciaSignTexture,
  createWaterJetTexture,
} from './textures';
import { buildExteriorSkySignage } from './stadiumSignage';

export interface InteractiveSeatMesh {
  seatId: string;
  sectionId: string;
  row: number;
  seat: number;
  status: 'available' | 'taken';
  price: number;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  backrest: THREE.Mesh;
  cushion: THREE.Mesh;
  basePos: THREE.Vector3;
  normal: THREE.Vector3;
  yawFacingRink: number;
}

export type TimeOfDayMode = 'night' | 'day';
export type WeatherMode = 'clear' | 'rain' | 'snow';

export interface BuiltArena {
  root: THREE.Group;
  sectionHitMeshes: THREE.Mesh[];
  roofHitMeshes: THREE.Mesh[];
  sectionOverlays: Map<string, THREE.Mesh>;
  sectionHighlightBorders: Map<string, THREE.LineLoop>;
  ledTextures: THREE.CanvasTexture[];
  skyHorizonColor: THREE.Color;
  updateLivingDetails: (elapsedSec: number, dt: number) => void;
  updateSky: (cameraPos: THREE.Vector3, elapsedSec: number, dt: number) => void;
  setMatchTime: (timeStr: string) => void;
  setTimeOfDay: (mode: TimeOfDayMode) => void;
  setWeatherMode: (mode: WeatherMode) => void;
  getDayFactor: () => number;
  setRoofOpen: (open: boolean) => void;
  setSprinklersEnabled: (enabled: boolean) => void;
  setMowersEnabled: (enabled: boolean) => void;
  rebuildActiveSectionSeats: (
    sectionId: string | null,
    heldSeatIds: Set<string>,
    hoveredSeatId: string | null,
    activeSeatId?: string | null,
    selectedSeatIds?: Set<string>
  ) => InteractiveSeatMesh[];
  updateActiveSeatColors: (
    heldSeatIds: Set<string>,
    hoveredSeatId: string | null,
    selectedSeatIds?: Set<string>
  ) => void;
  updateSectionVisuals: (
    hoveredSectionId: string | null,
    activeSectionId: string | null,
    overviewMode: boolean,
    heldSeatIds?: Set<string>
  ) => void;
  dispose: () => void;
}

/**
 * Builds a concentric rounded-rectangle ribbon strip between two perimeter offsets/heights.
 */
function createPerimeterBandGeometry(
  offsetBottom: number,
  yBottom: number,
  offsetTop: number,
  yTop: number,
  segments = 192,
  uRepeat = 1,
  sStart = 0,
  sEnd = 1,
  closed = true
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const s = closed ? t : sStart + t * (sEnd - sStart);
    const pBot = sampleRoundedRect(offsetBottom, s);
    const pTop = sampleRoundedRect(offsetTop, s);

    positions.push(pBot.x, yBottom, pBot.z);
    positions.push(pTop.x, yTop, pTop.z);

    const u = t * uRepeat;
    uvs.push(u, 0);
    uvs.push(u, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Samples a point, outward normal, and clockwise tangent on a sleek football-stadium squircle (superellipse).
 * Exponent SQUIRCLE_P = 2.85 gives subtly squared-off long sidelines & curved corners instead of a pure circle.
 * s = 0 starts at North (-Z) and sweeps clockwise: E (+X) -> S (+Z) -> W (-X).
 */
const STADIUM_SQUIRCLE_P = 2.85;
const STADIUM_SQUIRCLE_N = 2 / STADIUM_SQUIRCLE_P;

function evalSquircleXZ(rx: number, rz: number, theta: number) {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const x = rx * Math.sign(sinT) * Math.pow(Math.abs(sinT), STADIUM_SQUIRCLE_N);
  const z = -rz * Math.sign(cosT) * Math.pow(Math.abs(cosT), STADIUM_SQUIRCLE_N);
  return { x, z };
}

function sampleOvalPerimeter(rx: number, rz: number, sInput: number) {
  const s = ((sInput % 1) + 1) % 1;
  const theta = s * Math.PI * 2;
  const p = evalSquircleXZ(rx, rz, theta);
  const eps = 0.002;
  const pPrev = evalSquircleXZ(rx, rz, theta - eps);
  const pNext = evalSquircleXZ(rx, rz, theta + eps);
  const dx = pNext.x - pPrev.x;
  const dz = pNext.z - pPrev.z;
  const tLen = Math.hypot(dx, dz) || 1;
  const tx = dx / tLen;
  const tz = dz / tLen;
  const nx = tz;
  const nz = -tx;
  return { x: p.x, z: p.z, nx, nz, tx, tz };
}

/**
 * Samples a point on a custom rounded rectangle ("square radius") centered at origin.
 * s = 0 starts at North (0, -hz) and sweeps clockwise: E (+hx) -> S (+hz) -> W (-hx),
 * matching sampleOvalPerimeter identically so oval-to-rounded-rect strips connect with zero twist.
 */
function sampleRoundedRectDims(hx: number, hz: number, crInput: number, sInput: number) {
  const s = ((sInput % 1) + 1) % 1;
  const cr = Math.min(crInput, hx * 0.98, hz * 0.98);
  const sx = Math.max(0, hx - cr);
  const sz = Math.max(0, hz - cr);
  const arcLen = 0.5 * Math.PI * cr;
  const perim = 4 * sx + 4 * sz + 4 * arcLen;
  let d = s * perim;

  // 1) East half of North straight: (0, -hz) -> (sx, -hz)
  if (d <= sx) {
    return { x: d, z: -hz };
  }
  d -= sx;
  // 2) NE quarter arc
  if (d <= arcLen) {
    const a = -Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
    return { x: sx + cr * Math.cos(a), z: -sz + cr * Math.sin(a) };
  }
  d -= arcLen;
  // 3) East straight: (hx, -sz) -> (hx, +sz)
  if (d <= 2 * sz) {
    return { x: hx, z: -sz + d };
  }
  d -= 2 * sz;
  // 4) SE quarter arc
  if (d <= arcLen) {
    const a = (d / arcLen) * (Math.PI / 2);
    return { x: sx + cr * Math.cos(a), z: sz + cr * Math.sin(a) };
  }
  d -= arcLen;
  // 5) South straight: (sx, +hz) -> (-sx, +hz)
  if (d <= 2 * sx) {
    return { x: sx - d, z: hz };
  }
  d -= 2 * sx;
  // 6) SW quarter arc
  if (d <= arcLen) {
    const a = Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
    return { x: -sx + cr * Math.cos(a), z: sz + cr * Math.sin(a) };
  }
  d -= arcLen;
  // 7) West straight: (-hx, +sz) -> (-hx, -sz)
  if (d <= 2 * sz) {
    return { x: -hx, z: sz - d };
  }
  d -= 2 * sz;
  // 8) NW quarter arc
  if (d <= arcLen) {
    const a = Math.PI + (d / arcLen) * (Math.PI / 2);
    return { x: -sx + cr * Math.cos(a), z: -sz + cr * Math.sin(a) };
  }
  d -= arcLen;
  // 9) West half of North straight: (-sx, -hz) -> (0, -hz)
  return { x: -sx + d, z: -hz };
}

/**
 * Builds a closed pure-oval ribbon/slab/canopy strip between two concentric ellipses.
 */
function createOvalBandGeometry(
  rxBot: number,
  rzBot: number,
  yBot: number,
  rxTop: number,
  rzTop: number,
  yTop: number,
  segments = 144,
  uRepeat = 1
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pBot = sampleOvalPerimeter(rxBot, rzBot, t);
    const pTop = sampleOvalPerimeter(rxTop, rzTop, t);

    positions.push(pBot.x, yBot, pBot.z);
    positions.push(pTop.x, yTop, pTop.z);

    const u = t * uRepeat;
    uvs.push(u, 0);
    uvs.push(u, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight radial collar bridging the interior rounded-rect bowl rim cleanly to the outer oval roof rim.
 */
function createRectToOvalCapGeometry(
  rectOffset: number,
  yRect: number,
  ovalRx: number,
  ovalRz: number,
  yOval: number,
  segments = 160
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pIn = sampleRoundedRectDims(
      RINK_HX + rectOffset,
      RINK_HZ + rectOffset,
      RINK_CR + rectOffset,
      t
    );
    const radialNorm =
      Math.pow(
        Math.pow(Math.abs(pIn.x / ovalRx), STADIUM_SQUIRCLE_P) +
          Math.pow(Math.abs(pIn.z / ovalRz), STADIUM_SQUIRCLE_P),
        1 / STADIUM_SQUIRCLE_P
      ) || 1;
    const ox = pIn.x / radialNorm;
    const oz = pIn.z / radialNorm;

    positions.push(pIn.x, yRect, pIn.z);
    positions.push(ox, yOval, oz);

    uvs.push(t, 0);
    uvs.push(t, 1);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an authentic Barclays Premier League free-hanging stanchion-pole football goal:
 * - White aluminum front goalposts & crossbar with mitered corner joints
 * - Single slim bottom ground base rod ONLY (no rigid upper/rear metal cage)
 * - Two tall free-standing corner stanchion poles planted behind the back corners
 * - Two taut angled corner tension cables pulling the upper rear corners of the box net up to the poles
 * - Subdivided box netting with uniform square twine UVs and natural subtle tensioned catenary drape
 */
function createFootballGoal(
  frameMat: THREE.Material,
  netMat: THREE.Material,
  groundBarMat: THREE.Material,
  stanchionPoleMat: THREE.Material,
  cableMat: THREE.Material,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const goalWidth = 7.32;
  const halfW = goalWidth / 2;
  const goalHeight = 2.44;
  const goalDepth = 2.25;
  const postRadius = 0.085;
  const groundBarRadius = 0.036;
  const groundBarY = 0.038;

  const upAxis = new THREE.Vector3(0, 1, 0);
  const addSegmentCylinder = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    rBottom: number,
    rTop: number,
    mat: THREE.Material,
    radialSegs = 8
  ) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    if (len < 0.001) return;
    const geo = track(new THREE.CylinderGeometry(rTop, rBottom, len, radialSegs));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p0).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(upAxis, dir.normalize());
    g.add(mesh);
  };

  // 1) Front Goalposts, Crossbar, Mitered Corner Elbows & Ground Sockets
  const postGeo = track(new THREE.CylinderGeometry(postRadius, postRadius, goalHeight, 12));
  const cornerSphereGeo = track(new THREE.SphereGeometry(postRadius * 1.02, 10, 10));
  const socketCollarGeo = track(new THREE.CylinderGeometry(0.115, 0.13, 0.05, 10));
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(0, goalHeight / 2, side * halfW);
    g.add(post);

    const elbow = new THREE.Mesh(cornerSphereGeo, frameMat);
    elbow.position.set(0, goalHeight, side * halfW);
    g.add(elbow);

    const collar = new THREE.Mesh(socketCollarGeo, stanchionPoleMat);
    collar.position.set(0, 0.025, side * halfW);
    g.add(collar);
  }

  const barGeo = track(new THREE.CylinderGeometry(postRadius, postRadius, goalWidth, 12));
  barGeo.rotateX(Math.PI / 2);
  const crossbar = new THREE.Mesh(barGeo, frameMat);
  crossbar.position.set(0, goalHeight, 0);
  g.add(crossbar);

  // 2) Bottom-ONLY Weighted Ground Base Bar (U-shaped slim rod resting flat on the turf)
  const sideGroundGeo = track(new THREE.CylinderGeometry(groundBarRadius, groundBarRadius, goalDepth, 8));
  sideGroundGeo.rotateZ(Math.PI / 2);
  const rearGroundGeo = track(new THREE.CylinderGeometry(groundBarRadius, groundBarRadius, goalWidth, 8));
  rearGroundGeo.rotateX(Math.PI / 2);
  const groundElbowGeo = track(new THREE.SphereGeometry(groundBarRadius * 1.12, 8, 8));

  for (const side of [-1, 1]) {
    const sideRod = new THREE.Mesh(sideGroundGeo, groundBarMat);
    sideRod.position.set(-goalDepth / 2, groundBarY, side * halfW);
    g.add(sideRod);

    const rearElbow = new THREE.Mesh(groundElbowGeo, groundBarMat);
    rearElbow.position.set(-goalDepth, groundBarY, side * halfW);
    g.add(rearElbow);
  }
  const rearRod = new THREE.Mesh(rearGroundGeo, groundBarMat);
  rearRod.position.set(-goalDepth, groundBarY, 0);
  g.add(rearRod);

  // 3) Two Free-Standing Tall Corner Stanchion Poles & Diagonal Corner Tension Cables
  const poleBaseX = -3.32;
  const poleBaseZAbs = halfW + 0.56;
  const poleTopX = -3.48;
  const poleTopZAbs = halfW + 0.68;
  const poleTopY = 3.58;

  const poleSocketGeo = track(new THREE.CylinderGeometry(0.085, 0.105, 0.09, 10));
  const pulleyCapGeo = track(new THREE.CylinderGeometry(0.068, 0.056, 0.11, 10));
  const knotRingGeo = track(new THREE.SphereGeometry(0.036, 8, 8));

  for (const side of [-1, 1]) {
    const poleBase = new THREE.Vector3(poleBaseX, 0.0, side * poleBaseZAbs);
    const poleTop = new THREE.Vector3(poleTopX, poleTopY, side * poleTopZAbs);

    // Tall slightly raked dark-anodized Premier League stanchion pole
    addSegmentCylinder(poleBase, poleTop, 0.056, 0.044, stanchionPoleMat, 10);

    const poleSocket = new THREE.Mesh(poleSocketGeo, stanchionPoleMat);
    poleSocket.position.set(poleBase.x, 0.045, poleBase.z);
    g.add(poleSocket);

    const pulleyCap = new THREE.Mesh(pulleyCapGeo, frameMat);
    pulleyCap.position.set(poleTop.x, poleTop.y + 0.02, poleTop.z);
    g.add(pulleyCap);

    // Top-rear corner of the box net pulled taut by the angled corner tension rope
    const netTopRearCorner = new THREE.Vector3(-goalDepth, goalHeight, side * halfW);
    const netTopFrontCorner = new THREE.Vector3(-postRadius * 0.6, goalHeight, side * halfW);
    const netBotRearCorner = new THREE.Vector3(-goalDepth, groundBarY, side * halfW);
    const pulleyAnchor = new THREE.Vector3(poleTop.x + 0.03, poleTop.y - 0.05, poleTop.z - side * 0.03);

    // Primary angled corner tension cable from upper-rear net corner UP & OUT to stanchion pole top
    addSegmentCylinder(netTopRearCorner, pulleyAnchor, 0.018, 0.018, cableMat, 6);

    // Subtle corner attachment cleat knot at the pulled net corner
    const cornerKnot = new THREE.Mesh(knotRingGeo, frameMat);
    cornerKnot.position.copy(netTopRearCorner);
    g.add(cornerKnot);

    // Slim white braided top-side headline cord (no metal bar on top!)
    addSegmentCylinder(netTopFrontCorner, netTopRearCorner, 0.014, 0.014, cableMat, 6);

    // Subtle vertical rear corner tension twine & ground anchor tie-back cord to stanchion base
    addSegmentCylinder(netTopRearCorner, netBotRearCorner, 0.012, 0.012, cableMat, 6);
    addSegmentCylinder(
      netBotRearCorner,
      new THREE.Vector3(poleBase.x, 0.08, poleBase.z),
      0.011,
      0.011,
      cableMat,
      6
    );
  }

  // Gently sagging taut top-back headline rope between the two pulled upper rear corners
  const topBackDip = 0.065;
  const topBackCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-goalDepth, goalHeight, -halfW),
    new THREE.Vector3(-goalDepth, goalHeight - topBackDip * 2.0, 0),
    new THREE.Vector3(-goalDepth, goalHeight, halfW)
  );
  const topBackRopeGeo = track(new THREE.TubeGeometry(topBackCurve, 14, 0.014, 6, false));
  g.add(new THREE.Mesh(topBackRopeGeo, cableMat));

  // 4) Tensioned Box Netting Panels (uniform square twine UVs + realistic subtle catenary drape)
  const MESH_TILE_M = 0.92; // 8 square net holes per 0.92m => realistic ~11.5cm Premier League squares
  const buildNetPanel = (
    segU: number,
    segV: number,
    uSpanM: number,
    vSpanM: number,
    samplePoint: (u: number, v: number, out: THREE.Vector3) => void
  ): THREE.BufferGeometry => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const pt = new THREE.Vector3();

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        samplePoint(u, v, pt);
        positions.push(pt.x, pt.y, pt.z);
        uvs.push((u * uSpanM) / MESH_TILE_M, (v * vSpanM) / MESH_TILE_M);
      }
    }

    const rowStride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * rowStride + iu;
        const b = a + 1;
        const c = (iv + 1) * rowStride + iu;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Back Net Panel (spans Z = -halfW..+halfW, Y = groundBarY..top-back curve, gentle natural drape)
  const backNetGeo = buildNetPanel(14, 8, goalWidth, goalHeight, (u, v, out) => {
    const z = -halfW + u * goalWidth;
    const midZ = 4 * u * (1 - u); // 0 at pulled corners, 1 at center
    const topY = goalHeight - topBackDip * midZ;
    const y = groundBarY + v * (topY - groundBarY);
    const midY = 4 * v * (1 - v);
    const gentleBillow = 0.055 * midZ * midY;
    out.set(-goalDepth - gentleBillow, y, z);
  });
  g.add(new THREE.Mesh(backNetGeo, netMat));

  // Top Roof Net Panel (spans X = 0..-goalDepth, Z = -halfW..+halfW, pulled crisp into the two upper corners)
  const topNetGeo = buildNetPanel(14, 6, goalWidth, goalDepth, (u, v, out) => {
    const z = -halfW + u * goalWidth;
    const x = -v * goalDepth;
    const midZ = 4 * u * (1 - u);
    const midX = 4 * v * (1 - v);
    const sag = topBackDip * midZ * v + 0.045 * midX * (0.45 + 0.55 * midZ);
    out.set(x, goalHeight - sag, z);
  });
  g.add(new THREE.Mesh(topNetGeo, netMat));

  // Left & Right Side Net Panels (taut from front post to pulled rear corner and bottom ground bar)
  for (const side of [-1, 1]) {
    const sideNetGeo = buildNetPanel(8, 8, goalDepth, goalHeight, (u, v, out) => {
      const x = -u * goalDepth;
      const midX = 4 * u * (1 - u);
      const topY = goalHeight - 0.025 * midX;
      const y = groundBarY + v * (topY - groundBarY);
      const midY = 4 * v * (1 - v);
      const inwardPull = 0.03 * midX * midY;
      out.set(x, y, side * (halfW - inwardPull));
    });
    g.add(new THREE.Mesh(sideNetGeo, netMat));
  }

  return g;
}

/**
 * Creates a smooth rounded-corner beveled ExtrudeGeometry centered at origin.
 * Used for ergonomic contoured Camp Nou stadium backrests & seat cushions.
 */
function createRoundedSeatPart(
  width: number,
  height: number,
  depth: number,
  cornerRadius: number,
  topArch = 0,
  bevelSize = 0.032,
  curveSegs = 4
): THREE.BufferGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(cornerRadius, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  if (topArch > 0) {
    shape.quadraticCurveTo(0, hh + topArch, -hw + r, hh);
  } else {
    shape.lineTo(-hw + r, hh);
  }
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: curveSegs,
  });
  geo.center();
  return geo;
}

/**
 * Builds Camp Nou 3D stadium + Barcelona Les Corts neighborhood environment.
 */
export function buildArena(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): BuiltArena {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Procedural Textures
  const pitchTex = track(createPitchTexture(maxAniso));
  const pitchRoughTex = track(createPitchRoughnessTexture(maxAniso));
  const goalNetTex = track(createGoalNetTexture());
  const ledTexClub = track(createLedRibbonTexture(maxAniso));
  const ledTexUpper = track(createLedRibbonTexture(maxAniso));
  ledTexUpper.offset.x = 0.45;
  const boardTex = track(createPerimeterBoardTexture(maxAniso));
  const facadeTex = track(createFacadeTexture(maxAniso));
  const soffitTex = track(createCampNouSoffitTexture(maxAniso));
  const plazaRaysTex = track(createPlazaRaysTexture(maxAniso));
  const groundTex = track(createBarcelonaGroundTexture(maxAniso));
  const groundAlphaTex = track(createGroundAlphaTexture());
  const cityWinTex = track(createCityWindowTexture());
  const towerWinTex = track(createTowerWindowTexture());
  const poolTex = track(createLightPoolTexture());
  const vipCounterWallTex = track(createVipCounterWallTexture(maxAniso));
  const vipFasciaSignTex = track(createVipFasciaSignTexture(maxAniso));

  // Lazy Day-mode procedural textures (created once on first switch to Day mode for instant Night startup)
  let dayFacadeTex: THREE.CanvasTexture | null = null;
  let daySoffitTex: THREE.CanvasTexture | null = null;
  let dayGroundTex: THREE.CanvasTexture | null = null;
  let dayCityWinTex: THREE.CanvasTexture | null = null;
  let dayTowerWinTex: THREE.CanvasTexture | null = null;
  let dayRoofInnerTex: THREE.CanvasTexture | null = null;
  const ensureDayTextures = () => {
    if (!dayFacadeTex) dayFacadeTex = track(createDayFacadeTexture(maxAniso));
    if (!daySoffitTex) daySoffitTex = track(createDayCampNouSoffitTexture(maxAniso));
    if (!dayGroundTex) dayGroundTex = track(createDayBarcelonaGroundTexture(maxAniso));
    if (!dayCityWinTex) dayCityWinTex = track(createDayCityWindowTexture());
    if (!dayTowerWinTex) dayTowerWinTex = track(createDayTowerWindowTexture());
    if (!dayRoofInnerTex) dayRoofInnerTex = track(createDayRoofInnerTexture(maxAniso));
  };

  // =========================================================
  // 0. MATCH-TIME-SYNCED 360° BARCELONA SKY DOME (NIGHT / TWILIGHT / DUSK)
  // =========================================================
  interface SkyPreset {
    horizonColor: THREE.Color;
    midSkyColor: THREE.Color;
    zenithColor: THREE.Color;
    cloudShadow: THREE.Color;
    cloudLight: THREE.Color;
    sunsetColor: THREE.Color;
    sunsetStrength: number;
    starOpacity: number;
    moonOpacity: number;
    sunOpacity: number;
  }

  const SKY_PRESETS: Record<'night' | 'twilight' | 'dusk' | 'day', SkyPreset> = {
    // 20:45 / 21:00 / 21:30 — Authentic Barcelona Night Match under floodlights, moon & stars
    night: {
      horizonColor: new THREE.Color(0x0b1426),
      midSkyColor: new THREE.Color(0x050b1b),
      zenithColor: new THREE.Color(0x02050f),
      cloudShadow: new THREE.Color(0x050a16),
      cloudLight: new THREE.Color(0x1a2c4d),
      sunsetColor: new THREE.Color(0x152544),
      sunsetStrength: 0.24,
      starOpacity: 1.0,
      moonOpacity: 1.0,
      sunOpacity: 0.0,
    },
    // 19:00 — Deep Mediterranean Blue-Hour Twilight
    twilight: {
      horizonColor: new THREE.Color(0x18213a),
      midSkyColor: new THREE.Color(0x0b1630),
      zenithColor: new THREE.Color(0x040a1c),
      cloudShadow: new THREE.Color(0x0b1124),
      cloudLight: new THREE.Color(0x3a486c),
      sunsetColor: new THREE.Color(0x7c4036),
      sunsetStrength: 0.52,
      starOpacity: 0.62,
      moonOpacity: 0.68,
      sunOpacity: 0.0,
    },
    // 18:30 — Warm Late-Evening Golden Dusk
    dusk: {
      horizonColor: new THREE.Color(0x27233b),
      midSkyColor: new THREE.Color(0x142042),
      zenithColor: new THREE.Color(0x071028),
      cloudShadow: new THREE.Color(0x13192e),
      cloudLight: new THREE.Color(0x76505c),
      sunsetColor: new THREE.Color(0xbf5a34),
      sunsetStrength: 0.82,
      starOpacity: 0.24,
      moonOpacity: 0.30,
      sunOpacity: 0.0,
    },
    // Crisp Sunlit Mediterranean Morning / Daytime Barcelona Sky (rich azure, zero white washout)
    day: {
      horizonColor: new THREE.Color(0x6c9cc8),
      midSkyColor: new THREE.Color(0x2867b5),
      zenithColor: new THREE.Color(0x0c3b82),
      cloudShadow: new THREE.Color(0x6c87a4),
      cloudLight: new THREE.Color(0xc6d6e6),
      sunsetColor: new THREE.Color(0xe0cfa4),
      sunsetStrength: 0.14,
      starOpacity: 0.0,
      moonOpacity: 0.0,
      sunOpacity: 1.0,
    },
  };

  function getSkyPresetForTime(timeStr: string): SkyPreset {
    const parts = timeStr.split(':');
    const h = Number(parts[0] ?? 21);
    const m = Number(parts[1] ?? 0);
    const hour = (Number.isFinite(h) ? h : 21) + (Number.isFinite(m) ? m : 0) / 60;
    if (hour >= 20.0 || hour < 5.5) return SKY_PRESETS.night;
    if (hour >= 18.85) return SKY_PRESETS.twilight;
    return SKY_PRESETS.dusk;
  }

  let currentMatchTimeStr = '21:00';
  let timeOfDayMode: TimeOfDayMode = 'night';
  let dayFactor = 0;
  let targetSkyPreset: SkyPreset = SKY_PRESETS.night;
  let applyTimeOfDayMaterials: ((df: number) => void) | null = null;

  const skyHorizonColor = SKY_PRESETS.night.horizonColor.clone();
  const skyUniforms = {
    uTime: { value: 0 },
    uHorizonShift: { value: -0.22 },
    uSunDir: { value: new THREE.Vector3(-0.32, 0.08, -0.94).normalize() },
    uDaySunDir: { value: new THREE.Vector3(0.46, 0.36, -0.81).normalize() },
    uMoonDir: { value: new THREE.Vector3(0.54, 0.16, -0.82).normalize() },
    uHorizonColor: { value: skyHorizonColor },
    uMidSkyColor: { value: SKY_PRESETS.night.midSkyColor.clone() },
    uZenithColor: { value: SKY_PRESETS.night.zenithColor.clone() },
    uCloudShadow: { value: SKY_PRESETS.night.cloudShadow.clone() },
    uCloudLight: { value: SKY_PRESETS.night.cloudLight.clone() },
    uSunsetColor: { value: SKY_PRESETS.night.sunsetColor.clone() },
    uSunsetStrength: { value: SKY_PRESETS.night.sunsetStrength },
    uStarOpacity: { value: SKY_PRESETS.night.starOpacity },
    uMoonOpacity: { value: SKY_PRESETS.night.moonOpacity },
    uSunOpacity: { value: SKY_PRESETS.night.sunOpacity },
  };

  const skyMat = track(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uHorizonShift;
        uniform vec3 uSunDir;
        uniform vec3 uDaySunDir;
        uniform vec3 uMoonDir;
        uniform vec3 uHorizonColor;
        uniform vec3 uMidSkyColor;
        uniform vec3 uZenithColor;
        uniform vec3 uCloudShadow;
        uniform vec3 uCloudLight;
        uniform vec3 uSunsetColor;
        uniform float uSunsetStrength;
        uniform float uStarOpacity;
        uniform float uMoonOpacity;
        uniform float uSunOpacity;
        varying vec3 vDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.52;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 4; i++) {
            v += amp * valueNoise(p);
            p = rot * p * 2.04 + vec2(17.1, 31.7);
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float y = clamp((dir.y - uHorizonShift) / (1.0 - max(0.0, -uHorizonShift) * 0.35), -0.45, 1.0);

          // Exact match at and below horizon so ground & fog merge with zero seam
          float midBlend  = smoothstep(0.02, 0.36, y);
          float highBlend = smoothstep(0.30, 0.92, y);

          vec3 sky = mix(uHorizonColor, uMidSkyColor, midBlend);
          sky = mix(sky, uZenithColor, highBlend);

          // Directional horizon glow (night coastal haze / dusk afterglow / warm morning scatter)
          vec3 shiftedDir = normalize(vec3(dir.x, max(y, -0.2), dir.z));
          float sunAlign = max(dot(shiftedDir, uSunDir), 0.0);
          float horizonBand = exp(-abs(y - 0.025) * 7.5) * smoothstep(-0.08, 0.015, y);
          float glowBroad = pow(sunAlign, 2.4) * horizonBand;
          float glowCore  = pow(sunAlign, 9.0) * exp(-abs(y - 0.02) * 14.0) * smoothstep(-0.06, 0.015, y);
          sky += uSunsetColor * (glowBroad * 0.68 + glowCore * 0.55) * uSunsetStrength * (1.0 - uSunOpacity * 0.72);

          // Radiant Mediterranean morning sun + natural atmospheric solar scatter in Day mode
          if (uSunOpacity > 0.01) {
            float daySunAlign = max(dot(shiftedDir, uDaySunDir), 0.0);
            float daySunDisc = smoothstep(0.9968, 0.9990, daySunAlign);
            float daySunHalo = pow(daySunAlign, 22.0) * 0.24 + pow(daySunAlign, 5.0) * 0.08;
            float sunVis = smoothstep(-0.02, 0.06, y) * uSunOpacity;
            sky += vec3(0.96, 0.90, 0.74) * daySunHalo * sunVis;
            sky += vec3(1.0, 0.97, 0.88) * daySunDisc * 1.15 * sunVis;
          }

          // Luminous nocturnal moon + soft atmospheric halo
          if (uMoonOpacity > 0.01) {
            float moonAlign = max(dot(shiftedDir, uMoonDir), 0.0);
            float moonDisc = smoothstep(0.9986, 0.99935, moonAlign);
            float moonHalo = pow(moonAlign, 26.0) * 0.34 + pow(moonAlign, 6.0) * 0.075;
            float moonVis = smoothstep(-0.01, 0.05, y) * uMoonOpacity;
            sky += vec3(0.45, 0.60, 0.88) * moonHalo * moonVis;
            sky += vec3(0.95, 0.97, 1.0) * moonDisc * 1.45 * moonVis;
          }

          // Layered drifting clouds (dark nocturnal clouds at night, sculpted soft cumulus in daylight)
          float cloudMask = 0.0;
          if (y > -0.01) {
            float elev = max(y, 0.0) + 0.25;
            vec2 cloudUv = (dir.xz / elev) * 1.18;
            vec2 drift1 = vec2(uTime * 0.0068, uTime * 0.0024);
            vec2 drift2 = vec2(-uTime * 0.0042, uTime * 0.0038);

            float c1 = fbm(cloudUv * 1.38 + drift1);
            float c2 = fbm(cloudUv * 2.72 + drift2 + vec2(4.2, -2.9));
            float cloudShape = c1 * 0.68 + c2 * 0.32;

            cloudMask = smoothstep(0.50, 0.80, cloudShape);
            float cloudFade = smoothstep(0.01, 0.11, y) * (1.0 - smoothstep(0.68, 0.98, y) * 0.45);
            cloudMask *= cloudFade;

            float cloudTopLit = smoothstep(0.30, 0.72, c2);
            float moonAlignC = max(dot(shiftedDir, uMoonDir), 0.0);
            float daySunAlignC = max(dot(shiftedDir, uDaySunDir), 0.0);
            vec3 moonRim = vec3(0.32, 0.46, 0.74) * pow(moonAlignC, 3.5) * uMoonOpacity;
            vec3 duskRim = uSunsetColor * pow(sunAlign, 2.2) * uSunsetStrength * 0.9 * (1.0 - uSunOpacity);
            vec3 sunRim = vec3(0.14, 0.13, 0.10) * pow(daySunAlignC, 3.0) * uSunOpacity;
            vec3 litCol = uCloudLight + moonRim + duskRim + sunRim;
            vec3 cloudCol = mix(uCloudShadow, litCol, 0.30 + 0.70 * cloudTopLit);

            sky = mix(sky, cloudCol, cloudMask * mix(0.74, 0.78, uSunOpacity));

            // Crisp twinkling stars in clear night sky (fade out completely in daytime)
            if (y > 0.05 && uStarOpacity > 0.01) {
              vec2 starCoord = (dir.xz / (y + 0.52)) * 175.0;
              vec2 starGrid = floor(starCoord);
              float starRand = hash21(starGrid);
              if (starRand > 0.989) {
                vec2 cellUv = fract(starCoord) - 0.5;
                float d = length(cellUv);
                float twinkle = 0.62 + 0.38 * sin(uTime * (1.4 + fract(starRand * 73.1) * 2.8) + starRand * 100.0);
                float starElev = smoothstep(0.05, 0.22, y);
                float star = smoothstep(0.24, 0.02, d) * twinkle * starElev * (1.0 - cloudMask * 0.92) * uStarOpacity;
                sky += vec3(0.82, 0.90, 1.0) * star * 1.15;
              }
            }
          }

          // Smooth horizon mist seal right at y=0 so distant terrain melts invisibly into sky
          float horizonSeal = exp(-abs(y) * 14.0) * 0.38;
          sky = mix(sky, uHorizonColor, horizonSeal);

          gl_FragColor = vec4(sky, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(1080, 48, 32)), skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -1000;
  root.add(skyDome);

  const syncTargetSkyPreset = () => {
    targetSkyPreset = timeOfDayMode === 'day' ? SKY_PRESETS.day : getSkyPresetForTime(currentMatchTimeStr);
  };

  const setMatchTime = (timeStr: string) => {
    currentMatchTimeStr = timeStr;
    syncTargetSkyPreset();
  };

  const setTimeOfDay = (mode: TimeOfDayMode) => {
    timeOfDayMode = mode;
    syncTargetSkyPreset();
  };

  const getDayFactor = () => dayFactor;

  const updateSky = (cameraPos: THREE.Vector3, elapsedSec: number, dt: number) => {
    skyDome.position.copy(cameraPos);
    skyUniforms.uTime.value = elapsedSec;
    // Lower horizon gently when elevated in overview so sky, clouds & stars/sun frame the stadium cleanly
    const targetShift = -THREE.MathUtils.clamp((cameraPos.y - 24) / 310, 0, 0.27);
    skyUniforms.uHorizonShift.value = targetShift;

    const k = dt > 0 ? 1 - Math.exp(-3.4 * dt) : 1;
    const targetDay = timeOfDayMode === 'day' ? 1 : 0;
    dayFactor += (targetDay - dayFactor) * k;

    skyHorizonColor.lerp(targetSkyPreset.horizonColor, k);
    skyUniforms.uMidSkyColor.value.lerp(targetSkyPreset.midSkyColor, k);
    skyUniforms.uZenithColor.value.lerp(targetSkyPreset.zenithColor, k);
    skyUniforms.uCloudShadow.value.lerp(targetSkyPreset.cloudShadow, k);
    skyUniforms.uCloudLight.value.lerp(targetSkyPreset.cloudLight, k);
    skyUniforms.uSunsetColor.value.lerp(targetSkyPreset.sunsetColor, k);
    skyUniforms.uSunsetStrength.value += (targetSkyPreset.sunsetStrength - skyUniforms.uSunsetStrength.value) * k;
    skyUniforms.uStarOpacity.value += (targetSkyPreset.starOpacity - skyUniforms.uStarOpacity.value) * k;
    skyUniforms.uMoonOpacity.value += (targetSkyPreset.moonOpacity - skyUniforms.uMoonOpacity.value) * k;
    skyUniforms.uSunOpacity.value += (targetSkyPreset.sunOpacity - skyUniforms.uSunOpacity.value) * k;

    applyTimeOfDayMaterials?.(dayFactor);
  };

  // =========================================================
  // 1. BARCELONA LES CORTS PLAZA, RING BOULEVARD & CITYSCAPE
  // =========================================================
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: groundTex,
      alphaMap: groundAlphaTex,
      transparent: true,
      depthWrite: true,
      fog: false,
      roughness: 0.96,
      metalness: 0.02,
    })
  );
  // Blend outer ground terrain seamlessly into the exact linear sky horizon color before tone mapping
  groundMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHorizonColor = skyUniforms.uHorizonColor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGroundWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGroundWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uHorizonColor;
        varying vec3 vGroundWorldPos;`
      )
      .replace(
        '#include <tonemapping_fragment>',
        `float groundRadialDist = length(vGroundWorldPos.xz);
        float groundSkyMerge = smoothstep(520.0, 880.0, groundRadialDist);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonColor, groundSkyMerge);
        #include <tonemapping_fragment>`
      );
  };
  const groundMesh = new THREE.Mesh(track(new THREE.CircleGeometry(940, 88)), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = -0.35;
  groundMesh.renderOrder = -500;
  groundMesh.receiveShadow = !isSoftwareGl;
  root.add(groundMesh);

  // Smooth-oval exterior coordinate helper (constant 15m eccentricity matching the rounded oval stadium shell)
  const OVAL_DIFF = 15.0;
  const sampleExteriorOval = (rx: number, s: number) => sampleOvalPerimeter(rx, rx - OVAL_DIFF, s);

  // Radiating cool-blue/white architectural uplight rays on the Camp Nou plaza base
  const plazaRaysGeo = track(
    createOvalBandGeometry(86.0, 71.0, -0.28, 113.0, 98.0, -0.28, 144)
  );
  const plazaRaysMat = track(
    new THREE.MeshBasicMaterial({
      map: plazaRaysTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const plazaRaysMesh = new THREE.Mesh(plazaRaysGeo, plazaRaysMat);
  plazaRaysMesh.renderOrder = -400;
  root.add(plazaRaysMesh);

  // Outer Travessera de les Corts oval ring avenue
  const roadGeo = track(createOvalBandGeometry(111.5, 111.5 - OVAL_DIFF, -0.26, 122.5, 122.5 - OVAL_DIFF, -0.26, 160));
  const roadMat = track(new THREE.MeshStandardMaterial({ color: 0x1a202d, roughness: 0.9 }));
  root.add(new THREE.Mesh(roadGeo, roadMat));

  // Oval plaza curb rings
  const curbMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.85 }));
  for (const off of [111.1, 122.8]) {
    root.add(
      new THREE.Mesh(
        track(
          createOvalBandGeometry(
            off,
            off - OVAL_DIFF,
            -0.24,
            off + 0.45,
            off + 0.45 - OVAL_DIFF,
            -0.14,
            160
          )
        ),
        curbMat
      )
    );
  }

  // Dashed lane line on oval ring avenue
  const dashGeo = track(new THREE.PlaneGeometry(2.5, 0.25));
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = track(new THREE.MeshBasicMaterial({ color: 0x7c869a, transparent: true, opacity: 0.42 }));
  const dashCount = 80;
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dashCount; i++) {
    const p = sampleExteriorOval(117.0, i / dashCount);
    dummy.position.set(p.x, -0.23, p.z);
    dummy.rotation.set(0, Math.atan2(p.tx, p.tz) - Math.PI / 2, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(i, dummy.matrix);
  }
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  root.add(dashInst);

  // Warm avenue streetlights with radial pools around oval esplanade
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x202736, roughness: 0.5, metalness: 0.65 }));
  const bulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffe4ad }));
  const poolMat = track(
    new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    })
  );
  const poleGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 7.6, 8));
  const armGeo = track(new THREE.BoxGeometry(1.7, 0.14, 0.14));
  const bulbGeo = track(new THREE.SphereGeometry(0.32, 10, 8));
  const poolGeo = track(new THREE.PlaneGeometry(18, 18));
  poolGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < 22; i++) {
    const p = sampleExteriorOval(110.0, (i + 0.5) / 22);
    const lg = new THREE.Group();
    lg.position.set(p.x, -0.22, p.z);
    lg.rotation.y = Math.atan2(p.nx, p.nz);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 3.8;
    lg.add(pole);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(0, 7.5, 0.8);
    arm.rotation.y = Math.PI / 2;
    lg.add(arm);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 7.3, 1.45);
    lg.add(bulb);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.position.set(0, 0.05, 2.3);
    lg.add(pool);
    root.add(lg);
  }

  // =========================================================
  // 1A. DEEP BARCELONA URBAN ROAD NETWORK (OUTER RING + 6 RADIATING AVENUES)
  // =========================================================
  // Outer Les Corts / Avinguda Diagonal arterial ring boulevard
  const outerRingGeo = track(
    createOvalBandGeometry(282.0, 282.0 - OVAL_DIFF, -0.27, 294.5, 294.5 - OVAL_DIFF, -0.27, 160)
  );
  root.add(new THREE.Mesh(outerRingGeo, roadMat));

  // Outer boulevard dashed lane markings
  const outerDashCount = 120;
  const outerDashInst = new THREE.InstancedMesh(dashGeo, dashMat, outerDashCount);
  for (let i = 0; i < outerDashCount; i++) {
    const p = sampleExteriorOval(288.2, i / outerDashCount);
    dummy.position.set(p.x, -0.24, p.z);
    dummy.rotation.set(0, Math.atan2(p.tx, p.tz) - Math.PI / 2, 0);
    dummy.scale.set(1.3, 1, 1.1);
    dummy.updateMatrix();
    outerDashInst.setMatrixAt(i, dummy.matrix);
  }
  outerDashInst.instanceMatrix.needsUpdate = true;
  outerDashInst.computeBoundingSphere();
  root.add(outerDashInst);

  // 6 major Barcelona radiating avenues (Joan XXIII, Travessera de les Corts E/W, Arístides Maillol, Maternitat, Diagonal)
  const avenueAngles = [0.22, 1.24, 2.28, 3.36, 4.38, 5.42];
  const avenueStartR = 121.0;
  const avenueEndR = 620.0;
  const avenueLen = avenueEndR - avenueStartR;
  const avenueWidth = 11.2;
  const avenueRoadGeo = track(new THREE.PlaneGeometry(avenueWidth, avenueLen));
  avenueRoadGeo.rotateX(-Math.PI / 2);

  for (const ang of avenueAngles) {
    const midR = (avenueStartR + avenueEndR) * 0.5;
    const avMesh = new THREE.Mesh(avenueRoadGeo, roadMat);
    avMesh.position.set(Math.cos(ang) * midR, -0.28, Math.sin(ang) * midR);
    avMesh.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));
    root.add(avMesh);
  }

  // Instanced warm golden streetlamps & luminous road glow pools along radiating avenues + outer ring
  const distLampPositions: Array<{ x: number; z: number }> = [];
  for (const ang of avenueAngles) {
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const perpX = -dirZ;
    const perpZ = dirX;
    for (let r = 138; r <= 590; r += 30) {
      const side = ((r / 30) | 0) % 2 === 0 ? 1 : -1;
      distLampPositions.push({
        x: dirX * r + perpX * side * 6.4,
        z: dirZ * r + perpZ * side * 6.4,
      });
    }
  }
  for (let i = 0; i < 48; i++) {
    const p = sampleExteriorOval(280.2, (i + 0.5) / 48);
    distLampPositions.push({ x: p.x, z: p.z });
  }

  const distLampCount = distLampPositions.length;
  const distLampPoleGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 6.8, 5));
  const distLampBulbGeo = track(new THREE.SphereGeometry(0.55, 6, 5));
  const distLampPoolGeo = track(new THREE.PlaneGeometry(24, 24));
  distLampPoolGeo.rotateX(-Math.PI / 2);

  const distLampPoles = new THREE.InstancedMesh(distLampPoleGeo, poleMat, distLampCount);
  const distLampBulbs = new THREE.InstancedMesh(distLampBulbGeo, bulbMat, distLampCount);
  const distLampPools = new THREE.InstancedMesh(distLampPoolGeo, poolMat, distLampCount);

  for (let i = 0; i < distLampCount; i++) {
    const lp = distLampPositions[i];
    dummy.position.set(lp.x, 3.15, lp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    distLampPoles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x, 6.7, lp.z);
    dummy.updateMatrix();
    distLampBulbs.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x, -0.21, lp.z);
    dummy.updateMatrix();
    distLampPools.setMatrixAt(i, dummy.matrix);
  }
  [distLampPoles, distLampBulbs, distLampPools].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    root.add(m);
  });

  // Helper to keep buildings & landmarks clear of the 6 radiating avenues & outer ring road
  const isClearOfAvenue = (x: number, z: number, pad: number): boolean => {
    const r = Math.hypot(x, z);
    // Keep clear of outer ring boulevard (oval approximated conservatively)
    const ovalR = Math.hypot(x, z * (288 / (288 - OVAL_DIFF)));
    if (Math.abs(ovalR - 288.2) < 11.5 + pad) return false;
    // Keep clear of all 6 radiating avenues
    if (r > 118) {
      for (const ang of avenueAngles) {
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const along = x * dx + z * dz;
        if (along > 110) {
          const perp = Math.abs(-x * dz + z * dx);
          if (perp < 8.5 + pad) return false;
        }
      }
    }
    return true;
  };

  // Mediterranean Stone Pines & Boulevard Plane Trees across esplanade, avenues & Les Corts parks
  const treeCoords: Array<{ x: number; z: number; scale: number }> = [];
  // Inner Camp Nou oval esplanade & immediate ring
  for (let i = 0; i < 68; i++) {
    const s = (i * 0.6180339887 + 0.03) % 1;
    const dist = i % 3 === 0 ? 108.0 : 128.0 + ((i * 11.7) % 24);
    const p = sampleExteriorOval(dist, s);
    treeCoords.push({ x: p.x, z: p.z, scale: 0.78 + ((i * 29) % 100) / 210 });
  }
  // Tree-lined radiating Barcelona boulevards
  for (const ang of avenueAngles) {
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const px = -dz;
    const pz = dx;
    for (let r = 148; r <= 440; r += 26) {
      if (Math.abs(r - 288) < 18) continue;
      for (const side of [-1, 1]) {
        treeCoords.push({
          x: dx * r + px * side * 8.4,
          z: dz * r + pz * side * 8.4,
          scale: 0.76 + (((r * 7 + (side > 0 ? 13 : 29)) % 40) / 100),
        });
      }
    }
  }
  // Lush Mediterranean neighborhood parks (Parc de la Maternitat, Les Corts squares & Jardins)
  const parkHubs = [
    { x: 168, z: -135, spread: 28, count: 16 },
    { x: -195, z: -165, spread: 30, count: 16 },
    { x: 235, z: 145, spread: 32, count: 16 },
    { x: -110, z: 215, spread: 26, count: 14 },
    { x: 55, z: -240, spread: 28, count: 14 },
  ];
  for (const hub of parkHubs) {
    for (let k = 0; k < hub.count; k++) {
      const a = k * 2.39996;
      const rad = 5 + ((k * 17.3) % hub.spread);
      const tx = hub.x + Math.cos(a) * rad;
      const tz = hub.z + Math.sin(a) * rad;
      if (isClearOfAvenue(tx, tz, 2.0)) {
        treeCoords.push({ x: tx, z: tz, scale: 0.85 + ((k * 19) % 45) / 100 });
      }
    }
  }

  const treeCount = treeCoords.length;
  const trunkGeo = track(new THREE.CylinderGeometry(0.28, 0.42, 6.2, 6));
  const crownGeo1 = track(new THREE.SphereGeometry(2.8, 7, 5));
  crownGeo1.scale(1.15, 0.65, 1.15);
  const crownGeo2 = track(new THREE.SphereGeometry(2.0, 6, 5));
  crownGeo2.scale(1.1, 0.6, 1.1);
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.94 }));
  const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x264432, roughness: 0.88 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns1 = new THREE.InstancedMesh(crownGeo1, leafMat, treeCount);
  const crowns2 = new THREE.InstancedMesh(crownGeo2, leafMat, treeCount);
  const tint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const tc = treeCoords[i];
    const scale = tc.scale;

    dummy.position.set(tc.x, -0.25 + 3.0 * scale, tc.z);
    dummy.rotation.set(0, (i * 1.9) % (Math.PI * 2), 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.y = -0.25 + 6.4 * scale;
    dummy.updateMatrix();
    crowns1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tc.x + 0.9 * scale, -0.25 + 7.2 * scale, tc.z - 0.5 * scale);
    dummy.updateMatrix();
    crowns2.setMatrixAt(i, dummy.matrix);

    const shade = 0.78 + ((i * 17) % 35) / 100;
    tint.setRGB(0.16 * shade, 0.30 * shade, 0.21 * shade);
    crowns1.setColorAt(i, tint);
    crowns2.setColorAt(i, tint);
  }
  [trunks, crowns1, crowns2].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    root.add(m);
  });

  // =========================================================
  // 1A-2. ESPAI BARÇA CAMPUS LANDMARKS (NEW PALAU BLAUGRANA & GLASS PAVILIONS)
  // =========================================================
  const bldgWallMat = track(
    new THREE.MeshStandardMaterial({
      map: cityWinTex,
      emissive: new THREE.Color(0x45311b),
      emissiveMap: cityWinTex,
      emissiveIntensity: 0.65,
      roughness: 0.85,
      metalness: 0.1,
    })
  );
  const bldgRoofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141b27,
      roughness: 0.96,
      metalness: 0.04,
    })
  );
  const bldgCrownMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c2536,
      roughness: 0.88,
      metalness: 0.12,
    })
  );
  const towerWallMat = track(
    new THREE.MeshStandardMaterial({
      map: towerWinTex,
      emissive: new THREE.Color(0x526e94),
      emissiveMap: towerWinTex,
      emissiveIntensity: 0.68,
      roughness: 0.42,
      metalness: 0.55,
    })
  );
  const palauRoofMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a364c,
      emissive: new THREE.Color(0x1f365c),
      emissiveIntensity: 0.18,
      roughness: 0.52,
      metalness: 0.45,
    })
  );
  const palauGlassMat = track(
    new THREE.MeshStandardMaterial({
      map: towerWinTex,
      emissive: new THREE.Color(0x6e85a8),
      emissiveMap: towerWinTex,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.5,
    })
  );
  const palauAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9b1d3d,
      emissive: new THREE.Color(0xa81d42),
      emissiveIntensity: 0.5,
      roughness: 0.4,
      metalness: 0.25,
    })
  );

  // Sculpted New Palau Blaugrana multi-part indoor arena on SW Espai Barça campus
  const palauCenter = { x: -176, z: 98 };
  const palauGroup = new THREE.Group();
  palauGroup.position.set(palauCenter.x, -0.32, palauCenter.z);
  palauGroup.rotation.y = 0.42;
  const palauBase = new THREE.Mesh(track(new THREE.CylinderGeometry(31, 34, 4.2, 24)), bldgCrownMat);
  palauBase.scale.set(1.24, 1, 0.88);
  palauBase.position.y = 2.1;
  palauGroup.add(palauBase);
  const palauBody = new THREE.Mesh(track(new THREE.CylinderGeometry(28.5, 30.2, 9.6, 24)), palauGlassMat);
  palauBody.scale.set(1.24, 1, 0.88);
  palauBody.position.y = 8.9;
  palauGroup.add(palauBody);
  const palauRing = new THREE.Mesh(track(new THREE.TorusGeometry(29.8, 0.65, 8, 36)), palauAccentMat);
  palauRing.rotation.x = Math.PI / 2;
  palauRing.scale.set(1.24, 0.88, 1);
  palauRing.position.y = 13.8;
  palauGroup.add(palauRing);
  const palauDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(30.4, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.34)),
    palauRoofMat
  );
  palauDome.scale.set(1.24, 0.34, 0.88);
  palauDome.position.y = 11.2;
  palauGroup.add(palauDome);
  root.add(palauGroup);

  // 3 terraced modern Espai Barça Campus glass & stone pavilions (West esplanade)
  const campusPavilions = [
    { x: -168, z: -26, w: 34, d: 18, h: 15, rot: 0.12 },
    { x: -158, z: -76, w: 28, d: 20, h: 18, rot: -0.24 },
    { x: -206, z: 22, w: 30, d: 16, h: 13, rot: 0.28 },
  ];
  const unitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  for (const pav of campusPavilions) {
    const pg = new THREE.Group();
    pg.position.set(pav.x, -0.34, pav.z);
    pg.rotation.y = pav.rot;
    const lower = new THREE.Mesh(unitBoxGeo, [palauGlassMat, palauGlassMat, palauRoofMat, bldgRoofMat, palauGlassMat, palauGlassMat]);
    lower.scale.set(pav.w, pav.h * 0.65, pav.d);
    lower.position.y = (pav.h * 0.65) / 2;
    pg.add(lower);
    const upper = new THREE.Mesh(unitBoxGeo, [palauGlassMat, palauGlassMat, palauRoofMat, bldgRoofMat, palauGlassMat, palauGlassMat]);
    upper.scale.set(pav.w * 0.72, pav.h * 0.42, pav.d * 0.76);
    upper.position.set(pav.w * 0.08, pav.h * 0.65 + (pav.h * 0.42) / 2, 0);
    pg.add(upper);
    const cap = new THREE.Mesh(unitBoxGeo, palauAccentMat);
    cap.scale.set(pav.w * 0.74, 0.48, pav.d * 0.78);
    cap.position.set(pav.w * 0.08, pav.h * 1.07 + 0.24, 0);
    pg.add(cap);
    root.add(pg);
  }

  // =========================================================
  // 1A-3. DEEP MULTI-RING BARCELONA CITYSCAPE (LES CORTS + EIXAMPLE + DIAGONAL TOWERS)
  // =========================================================
  interface CityBlockSpec {
    x: number;
    z: number;
    bw: number;
    bh: number;
    bd: number;
    rot: number;
    hasCrown: boolean;
  }
  const cityBlocks: CityBlockSpec[] = [];

  const isClearOfCampusLandmarks = (x: number, z: number, pad: number): boolean => {
    if (Math.hypot(x - palauCenter.x, z - palauCenter.z) < 48 + pad) return false;
    for (const pav of campusPavilions) {
      if (Math.hypot(x - pav.x, z - pav.z) < 26 + pad) return false;
    }
    for (const hub of parkHubs) {
      if (Math.hypot(x - hub.x, z - hub.z) < hub.spread * 0.72) return false;
    }
    return true;
  };

  // Concentric multi-layer urban rings extending deep from 156m all the way out to 625m
  const urbanRings = [
    // Ring 1: Immediate Les Corts detailed residential & commercial blocks
    { count: 68, rMin: 156, rSpan: 68, bwMin: 16, bwSpan: 18, bdMin: 13, bdSpan: 12, bhMin: 10, bhSpan: 16, seed: 11 },
    // Ring 2: Mid-distance Les Corts / Pedralbes / Sants Eixample blocks
    { count: 108, rMin: 230, rSpan: 48, bwMin: 18, bwSpan: 20, bdMin: 14, bdSpan: 14, bhMin: 11, bhSpan: 19, seed: 29 },
    // Ring 3: Outer boulevard blocks beyond Travessera / Diagonal ring
    { count: 142, rMin: 306, rSpan: 98, bwMin: 20, bwSpan: 22, bdMin: 15, bdSpan: 15, bhMin: 10, bhSpan: 21, seed: 53 },
    // Ring 4: Deep horizon Barcelona urban fabric extending toward Collserola & sea
    { count: 176, rMin: 412, rSpan: 198, bwMin: 22, bwSpan: 26, bdMin: 16, bdSpan: 18, bhMin: 8, bhSpan: 18, seed: 89 },
  ];

  for (let ri = 0; ri < urbanRings.length; ri++) {
    const ring = urbanRings[ri];
    for (let i = 0; i < ring.count; i++) {
      const s = ((i + 0.5) / ring.count + ri * 0.017) % 1;
      const h1 = Math.abs(Math.sin((i + 1) * 12.9898 + ring.seed * 78.233) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin((i + 7) * 39.346 + ring.seed * 11.135) * 24634.6345) % 1;
      const h3 = Math.abs(Math.sin((i + 13) * 73.156 + ring.seed * 52.719) * 19531.2317) % 1;

      const ringOff = ring.rMin + h1 * ring.rSpan;
      const p = sampleExteriorOval(ringOff, s);
      const bw = ring.bwMin + h2 * ring.bwSpan;
      const bd = ring.bdMin + h3 * ring.bdSpan;
      const bh = ring.bhMin + ((h1 * 0.55 + h2 * 0.45) * ring.bhSpan);
      const halfFootprint = Math.max(bw, bd) * 0.48;

      if (!isClearOfAvenue(p.x, p.z, halfFootprint)) continue;
      if (!isClearOfCampusLandmarks(p.x, p.z, halfFootprint)) continue;

      // Align outer Eixample blocks subtly to street grid or radial tangent
      const rot = ri >= 2 && h3 > 0.45 ? 0.28 + (h2 > 0.5 ? Math.PI / 2 : 0) : Math.atan2(p.nx, p.nz);
      cityBlocks.push({
        x: p.x,
        z: p.z,
        bw,
        bh,
        bd,
        rot,
        hasCrown: h2 > 0.24,
      });
    }
  }

  const bldgCount = cityBlocks.length;
  const bldgInst = new THREE.InstancedMesh(
    unitBoxGeo,
    [bldgWallMat, bldgWallMat, bldgRoofMat, bldgRoofMat, bldgWallMat, bldgWallMat],
    bldgCount
  );
  const crownBlocks = cityBlocks.filter((b) => b.hasCrown);
  const bldgCrownInst = new THREE.InstancedMesh(unitBoxGeo, bldgCrownMat, crownBlocks.length);
  const bldgTint = new THREE.Color();

  let crownIdx = 0;
  for (let i = 0; i < bldgCount; i++) {
    const b = cityBlocks[i];
    dummy.position.set(b.x, b.bh / 2 - 0.35, b.z);
    dummy.rotation.set(0, b.rot, 0);
    dummy.scale.set(b.bw, b.bh, b.bd);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(i, dummy.matrix);

    // Subtle per-block tonal variation (warm sandstone/ochre/cream nuance)
    const v = 0.88 + ((i * 23) % 24) / 100;
    bldgTint.setRGB(v, v * 0.985, v * 0.955);
    bldgInst.setColorAt(i, bldgTint);

    if (b.hasCrown) {
      const ch = 1.6 + ((i * 7) % 10) * 0.22;
      dummy.position.set(b.x, b.bh - 0.35 + ch / 2, b.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.set(b.bw * 0.56, ch, b.bd * 0.54);
      dummy.updateMatrix();
      bldgCrownInst.setMatrixAt(crownIdx++, dummy.matrix);
    }
  }
  bldgInst.instanceMatrix.needsUpdate = true;
  if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
  bldgInst.computeBoundingSphere();
  root.add(bldgInst);

  bldgCrownInst.instanceMatrix.needsUpdate = true;
  bldgCrownInst.computeBoundingSphere();
  root.add(bldgCrownInst);

  // Iconic Avinguda Diagonal & Plaça Maria Cristina High-Rise Glass Towers (36 towers + crowns + red beacons)
  interface TowerSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    rot: number;
  }
  const towers: TowerSpec[] = [];
  // Clustered naturally along the North/Northwest Avinguda Diagonal corridor + East skyline & South Plaça Europa
  const towerZones = [
    { baseAng: -1.18, spread: 0.72, count: 14, rMin: 252, rMax: 520, hMin: 36, hMax: 78 }, // Avinguda Diagonal NW/N
    { baseAng: -0.22, spread: 0.58, count: 10, rMin: 315, rMax: 565, hMin: 34, hMax: 72 }, // Eixample / Torre Glòries direction NE
    { baseAng: 2.45, spread: 0.68, count: 7, rMin: 325, rMax: 560, hMin: 32, hMax: 62 },   // Hospitalet / Plaça Europa SW
    { baseAng: 1.05, spread: 0.55, count: 6, rMin: 350, rMax: 585, hMin: 30, hMax: 58 },   // Sants / Montjuïc SE
  ];
  let tSeed = 1;
  for (const zDef of towerZones) {
    for (let k = 0; k < zDef.count; k++) {
      tSeed++;
      const f1 = Math.abs(Math.sin(tSeed * 19.13 + k * 7.7) * 43758.54) % 1;
      const f2 = Math.abs(Math.sin(tSeed * 41.97 + k * 13.3) * 24634.63) % 1;
      const f3 = Math.abs(Math.sin(tSeed * 67.31 + k * 23.9) * 19531.23) % 1;
      const ang = zDef.baseAng + (f1 - 0.5) * zDef.spread;
      const rad = zDef.rMin + f2 * (zDef.rMax - zDef.rMin);
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const w = 13 + f3 * 13;
      const d = 12 + f1 * 11;
      const h = zDef.hMin + (f2 * 0.6 + f3 * 0.4) * (zDef.hMax - zDef.hMin);
      if (!isClearOfAvenue(tx, tz, Math.max(w, d) * 0.55)) continue;
      towers.push({ x: tx, z: tz, w, d, h, rot: 0.28 + (k % 2) * (Math.PI / 2) });
    }
  }

  const towerCount = towers.length;
  const towerInst = new THREE.InstancedMesh(
    unitBoxGeo,
    [towerWallMat, towerWallMat, bldgRoofMat, bldgRoofMat, towerWallMat, towerWallMat],
    towerCount
  );
  const towerCrownInst = new THREE.InstancedMesh(unitBoxGeo, bldgCrownMat, towerCount);
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xff2b38 }));
  const beaconGeo = track(new THREE.SphereGeometry(0.68, 6, 5));
  const towerBeaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, towerCount);

  for (let i = 0; i < towerCount; i++) {
    const t = towers[i];
    dummy.position.set(t.x, t.h / 2 - 0.35, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.w, t.h, t.d);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);

    const ch = 3.2 + (i % 4) * 0.9;
    dummy.position.set(t.x, t.h - 0.35 + ch / 2, t.z);
    dummy.scale.set(t.w * 0.62, ch, t.d * 0.62);
    dummy.updateMatrix();
    towerCrownInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, t.h - 0.35 + ch + 1.1, t.z);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    towerBeaconInst.setMatrixAt(i, dummy.matrix);
  }
  [towerInst, towerCrownInst, towerBeaconInst].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    root.add(m);
  });

  // =========================================================
  // 1A-4. DISTANT SERRA DE COLLSEROLA MOUNTAINS, TORRE DE COLLSEROLA & TIBIDABO LIGHTS
  // =========================================================
  const hillSegsTheta = 128;
  const hillRings = [
    { r: 625, elevScale: 0.0, yBase: -1.4 },
    { r: 685, elevScale: 0.36, yBase: -0.6 },
    { r: 760, elevScale: 0.86, yBase: 0.0 },
    { r: 830, elevScale: 1.0, yBase: 0.0 },
    { r: 925, elevScale: 0.15, yBase: -14.0 },
  ];

  const sampleHillElevation = (theta: number): number => {
    // Collserola mountain range rises prominently behind North/Northwest Barcelona (theta ~ -PI/2 to -PI)
    const collserolaMask = Math.pow(Math.max(0, Math.cos(theta + 2.05)), 1.35);
    // Gentle Montjuïc coastal hill toward South-Southeast (theta ~ 1.15)
    const montjuicMask = Math.pow(Math.max(0, Math.cos(theta - 1.18)), 2.8) * 0.42;
    const ridgeNoise =
      0.56 +
      0.24 * Math.sin(theta * 5.0 + 0.7) +
      0.13 * Math.cos(theta * 11.0 - 1.2) +
      0.07 * Math.sin(theta * 19.0 + 2.1);
    const collserolaH = collserolaMask * (46 + 44 * ridgeNoise);
    const montjuicH = montjuicMask * (28 + 16 * ridgeNoise);
    const ambientCoast = 4.5 + 3.5 * Math.sin(theta * 7.0 + 0.3);
    return collserolaH + montjuicH + ambientCoast;
  };

  const hillPositions: number[] = [];
  const hillColors: number[] = [];
  const hillIndices: number[] = [];
  const ringVertCount = hillSegsTheta + 1;

  for (let ri = 0; ri < hillRings.length; ri++) {
    const hr = hillRings[ri];
    for (let si = 0; si <= hillSegsTheta; si++) {
      const theta = (si / hillSegsTheta) * Math.PI * 2;
      const maxH = sampleHillElevation(theta);
      const y = hr.yBase + maxH * hr.elevScale;
      hillPositions.push(Math.cos(theta) * hr.r, y, Math.sin(theta) * hr.r);
      // Subtle altitude shading (darker lush base -> slightly lighter atmospheric ridge crest)
      const hNorm = THREE.MathUtils.clamp(y / 85, 0, 1);
      hillColors.push(0.58 + hNorm * 0.38, 0.64 + hNorm * 0.32, 0.68 + hNorm * 0.30);
    }
  }
  for (let ri = 0; ri < hillRings.length - 1; ri++) {
    for (let si = 0; si < hillSegsTheta; si++) {
      const a = ri * ringVertCount + si;
      const b = (ri + 1) * ringVertCount + si;
      const c = (ri + 1) * ringVertCount + si + 1;
      const d = ri * ringVertCount + si + 1;
      hillIndices.push(a, d, b, b, d, c);
    }
  }
  const hillsGeo = track(new THREE.BufferGeometry());
  hillsGeo.setAttribute('position', new THREE.Float32BufferAttribute(hillPositions, 3));
  hillsGeo.setAttribute('color', new THREE.Float32BufferAttribute(hillColors, 3));
  hillsGeo.setIndex(hillIndices);
  hillsGeo.computeVertexNormals();

  const hillsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x162238,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const hillsMesh = new THREE.Mesh(hillsGeo, hillsMat);
  root.add(hillsMesh);

  // Iconic Torre de Collserola spire silhouette on the northwest ridge crest
  const torreTheta = -2.02;
  const torreR = 795;
  const torreBaseY = sampleHillElevation(torreTheta) * 0.92;
  const torreGroup = new THREE.Group();
  torreGroup.position.set(Math.cos(torreTheta) * torreR, torreBaseY - 2, Math.sin(torreTheta) * torreR);
  const torreMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.9, 1.8, 44, 6)), bldgCrownMat);
  torreMast.position.y = 22;
  torreGroup.add(torreMast);
  const torrePod = new THREE.Mesh(track(new THREE.CylinderGeometry(4.2, 3.0, 9.5, 6)), palauRoofMat);
  torrePod.position.y = 20;
  torreGroup.add(torrePod);
  const torreTip = new THREE.Mesh(track(new THREE.SphereGeometry(1.15, 6, 5)), beaconMat);
  torreTip.position.y = 44.5;
  torreGroup.add(torreTip);
  root.add(torreGroup);

  // Distant twinkling Tibidabo & Collserola hillside village lights at night (1 fast Points draw call)
  const hillLightCount = 260;
  const hlPos = new Float32Array(hillLightCount * 3);
  const hlCol = new Float32Array(hillLightCount * 3);
  const hlColorScratch = new THREE.Color();
  for (let i = 0; i < hillLightCount; i++) {
    const u1 = Math.abs(Math.sin((i + 3) * 12.9898) * 43758.5453) % 1;
    const u2 = Math.abs(Math.sin((i + 17) * 78.233) * 24634.6345) % 1;
    // Concentrate along the populated Collserola foothills & Tibidabo slopes (-3.3 to -0.6 rad) + Montjuïc
    const theta = i < 215 ? -3.35 + u1 * 2.85 : 0.75 + u1 * 0.95;
    const r = 640 + u2 * 135;
    const frac = THREE.MathUtils.clamp((r - 625) / 145, 0, 1);
    const y = sampleHillElevation(theta) * (frac * 0.78) + 1.6;
    hlPos[i * 3] = Math.cos(theta) * r;
    hlPos[i * 3 + 1] = y;
    hlPos[i * 3 + 2] = Math.sin(theta) * r;
    hlColorScratch.setHex(i % 5 === 0 ? 0xffe6b3 : i % 3 === 0 ? 0xffc670 : 0xd8e6ff);
    hlCol[i * 3] = hlColorScratch.r;
    hlCol[i * 3 + 1] = hlColorScratch.g;
    hlCol[i * 3 + 2] = hlColorScratch.b;
  }
  const hillLightsGeo = track(new THREE.BufferGeometry());
  hillLightsGeo.setAttribute('position', new THREE.BufferAttribute(hlPos, 3));
  hillLightsGeo.setAttribute('color', new THREE.BufferAttribute(hlCol, 3));
  const hillLightsMat = track(
    new THREE.PointsMaterial({
      size: 6.2,
      map: poolTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  const hillLightsPoints = new THREE.Points(hillLightsGeo, hillLightsMat);
  root.add(hillLightsPoints);

  // =========================================================
  // 1B. LIVING EXTERIOR: MOVING CARS, TAXIS & WALKING FANS
  // =========================================================
  const carCount = 38;
  interface MovingCar {
    group: THREE.Group;
    s: number;
    speed: number;
    laneOffset: number;
    dir: 1 | -1;
  }
  const cars: MovingCar[] = [];
  const carBodyGeo = track(new THREE.BoxGeometry(1.75, 0.72, 3.85));
  const carCabinGeo = track(new THREE.BoxGeometry(1.5, 0.56, 2.0));
  const carWheelGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 8));
  carWheelGeo.rotateZ(Math.PI / 2);
  const headlightGeo = track(new THREE.BoxGeometry(0.34, 0.16, 0.12));
  const taillightGeo = track(new THREE.BoxGeometry(0.36, 0.14, 0.1));
  const beamGeo = track(new THREE.PlaneGeometry(2.8, 5.2));
  beamGeo.rotateX(-Math.PI / 2);

  const carCabinMat = track(
    new THREE.MeshStandardMaterial({ color: 0x101828, roughness: 0.22, metalness: 0.72 })
  );
  const wheelMat = track(new THREE.MeshStandardMaterial({ color: 0x0f1218, roughness: 0.9 }));
  const headLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff5cc }));
  const tailLightMat = track(new THREE.MeshBasicMaterial({ color: 0xff2f3b }));
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      map: poolTex,
      color: 0xffeeb5,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  // Authentic Barcelona palette: yellow/black taxis, white, silver, navy, garnet
  const carPalette = [
    0xf2c12e, // Barcelona taxi yellow
    0xdce2ec, // Pearl white
    0x1b3668, // Navy sedan
    0x7c1d32, // Garnet coupe
    0x8b95a5, // Silver metallic
    0x212936, // Graphite
  ];
  const carBodyMats = carPalette.map((hex) =>
    track(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.38, metalness: 0.42 }))
  );

  for (let i = 0; i < carCount; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const onOuterRing = i >= 22;
    const laneOffset = onOuterRing
      ? (dir === 1 ? 285.2 : 291.4)
      : (dir === 1 ? 114.3 : 119.7);
    const ringIdx = onOuterRing ? i - 22 : i;
    const ringHalfCount = onOuterRing ? (carCount - 22) / 2 : 11;
    const s = ((ringIdx * 0.5) / ringHalfCount + (dir === 1 ? 0.03 : 0.17)) % 1;
    const speedScale = onOuterRing ? 0.46 : 1.0;
    const speed = ((dir === 1 ? 0.018 : 0.016) + ((i * 7) % 10) * 0.0008) * speedScale;

    const cg = new THREE.Group();
    const mat = carBodyMats[i % carBodyMats.length];
    const body = new THREE.Mesh(carBodyGeo, mat);
    body.position.y = 0.52;
    cg.add(body);

    const cabin = new THREE.Mesh(carCabinGeo, carCabinMat);
    cabin.position.set(0, 1.06, -0.18);
    cg.add(cabin);

    for (const wx of [-0.85, 0.85]) {
      for (const wz of [-1.18, 1.18]) {
        const wh = new THREE.Mesh(carWheelGeo, wheelMat);
        wh.position.set(wx, 0.24, wz);
        cg.add(wh);
      }
    }

    // Glowing headlights at front (+Z)
    for (const lx of [-0.56, 0.56]) {
      const hl = new THREE.Mesh(headlightGeo, headLightMat);
      hl.position.set(lx, 0.56, 1.92);
      cg.add(hl);

      const tl = new THREE.Mesh(taillightGeo, tailLightMat);
      tl.position.set(lx, 0.56, -1.92);
      cg.add(tl);
    }

    // Soft warm road headlight pool ahead of the bumper
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 0.06, 4.1);
    cg.add(beam);

    root.add(cg);
    cars.push({ group: cg, s, speed, laneOffset, dir });
  }

  // Stylized walking matchday fans on the Camp Nou esplanade (2 fast draw calls)
  const pedCount = 72;
  const pedBodyGeo = track(new THREE.CylinderGeometry(0.18, 0.22, 0.92, 6));
  const pedHeadGeo = track(new THREE.SphereGeometry(0.18, 6, 5));
  const pedMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
  const pedHeadMat = track(new THREE.MeshStandardMaterial({ color: 0xe6bfa4, roughness: 0.85 }));

  const pedBodies = new THREE.InstancedMesh(pedBodyGeo, pedMat, pedCount);
  const pedHeads = new THREE.InstancedMesh(pedHeadGeo, pedHeadMat, pedCount);

  const fanShirtPalette = [0xa51b38, 0x1652a8, 0xf2b705, 0xe8e4dc, 0x24344d, 0x7d162e];
  const pedMeta: Array<{ s: number; speed: number; offset: number; dir: 1 | -1; phase: number; scale: number }> = [];
  const pedColor = new THREE.Color();

  for (let i = 0; i < pedCount; i++) {
    const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const onInnerPlaza = i % 3 !== 0;
    const offset = onInnerPlaza
      ? 103.0 + ((i * 1.7) % 4.6)
      : 124.8 + ((i * 0.9) % 2.4);
    const s = (i * 0.6180339887 + 0.11) % 1;
    const speed = 0.0022 + ((i * 13) % 9) * 0.00032;
    const phase = (i * 2.3) % (Math.PI * 2);
    const scale = 0.88 + ((i * 11) % 24) / 100;
    pedMeta.push({ s, speed, offset, dir, phase, scale });

    pedColor.setHex(fanShirtPalette[i % fanShirtPalette.length]);
    pedBodies.setColorAt(i, pedColor);
  }
  if (pedBodies.instanceColor) pedBodies.instanceColor.needsUpdate = true;
  pedBodies.frustumCulled = false;
  pedHeads.frustumCulled = false;
  root.add(pedBodies);
  root.add(pedHeads);

  const updateLivingDetails = (elapsedSec: number, dt: number) => {
    // Move cars smoothly along both lanes of the oval ring avenue
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      c.s = (c.s + c.dir * c.speed * dt + 1) % 1;
      const p = sampleExteriorOval(c.laneOffset, c.s);
      c.group.position.set(p.x, -0.25, p.z);
      const yaw = Math.atan2(p.tx * c.dir, p.tz * c.dir);
      c.group.rotation.y = yaw;
    }

    // Move fans strolling smoothly around the oval esplanade with subtle walking bob
    for (let i = 0; i < pedMeta.length; i++) {
      const pm = pedMeta[i];
      pm.s = (pm.s + pm.dir * pm.speed * dt + 1) % 1;
      const p = sampleExteriorOval(pm.offset, pm.s);
      const bob = Math.abs(Math.sin(elapsedSec * 5.2 + pm.phase)) * 0.12;
      const s = pm.scale;

      dummy.position.set(p.x, -0.2 + 0.56 * s + bob, p.z);
      dummy.rotation.set(0, Math.atan2(p.tx * pm.dir, p.tz * pm.dir), 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      pedBodies.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, -0.2 + 1.18 * s + bob, p.z);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      pedHeads.setMatrixAt(i, dummy.matrix);
    }
    pedBodies.instanceMatrix.needsUpdate = true;
    pedHeads.instanceMatrix.needsUpdate = true;
  };
  // Seed initial positions so frame 1 already shows cars and fans in place
  updateLivingDetails(0, 0);

  // =========================================================
  // 1C. 3D CELEBRATION FIREWORKS / FIRECRACKERS AROUND STADIUM
  // =========================================================
  // Soft radial glowing spark sprite texture (created once, reused for all fireworks)
  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.width = 64;
  sparkCanvas.height = 64;
  const sCtx = sparkCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.22, 'rgba(255,248,220,0.95)');
    grad.addColorStop(0.55, 'rgba(255,220,160,0.35)');
    grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 64, 64);
  }
  const sparkTex = track(new THREE.CanvasTexture(sparkCanvas));

  const FW_SHELL_COUNT = 8;
  const FW_SPARKS_PER_SHELL = 112;
  const FW_TOTAL_POINTS = FW_SHELL_COUNT * (FW_SPARKS_PER_SHELL + 1); // +1 rocket head per shell

  const fwPositions = new Float32Array(FW_TOTAL_POINTS * 3);
  const fwColors = new Float32Array(FW_TOTAL_POINTS * 3);
  const fwGeo = track(new THREE.BufferGeometry());
  const fwPosAttr = new THREE.BufferAttribute(fwPositions, 3);
  const fwColAttr = new THREE.BufferAttribute(fwColors, 3);
  fwPosAttr.setUsage(THREE.DynamicDrawUsage);
  fwColAttr.setUsage(THREE.DynamicDrawUsage);
  fwGeo.setAttribute('position', fwPosAttr);
  fwGeo.setAttribute('color', fwColAttr);

  const fwMat = track(
    new THREE.PointsMaterial({
      size: 4.1,
      map: sparkTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  const fwPoints = new THREE.Points(fwGeo, fwMat);
  fwPoints.frustumCulled = false;
  root.add(fwPoints);

  // Authentic Barcelona celebration palette
  const fwPalette = [
    new THREE.Color(0xffcf33), // Catalan Gold
    new THREE.Color(0xff385c), // Blaugrana Garnet
    new THREE.Color(0x3a9bff), // Royal Barça Blue
    new THREE.Color(0xfff1c9), // Champagne Spark
    new THREE.Color(0xff7e33), // Warm Amber
    new THREE.Color(0x63e8ff), // Electric Sky
  ];

  // Staggered perimeter launch spots around all sides of Camp Nou
  const fwLaunchSlots = [0.05, 0.17, 0.3, 0.44, 0.56, 0.69, 0.82, 0.93];

  interface FireworkShell {
    phase: 'wait' | 'rise' | 'burst';
    timer: number;
    waitDur: number;
    burstAge: number;
    burstDur: number;
    slotIdx: number;
    originX: number;
    originZ: number;
    x: number;
    y: number;
    z: number;
    vy: number;
    targetY: number;
    color: THREE.Color;
    secondaryColor: THREE.Color;
    sx: Float32Array;
    sy: Float32Array;
    sz: Float32Array;
    vx: Float32Array;
    svy: Float32Array;
    vz: Float32Array;
    twinkle: Float32Array;
  }

  const shells: FireworkShell[] = [];
  const resetShell = (sh: FireworkShell, initialDelay?: number) => {
    sh.slotIdx = (sh.slotIdx + 1 + Math.floor(Math.random() * 2)) % fwLaunchSlots.length;
    const s = (fwLaunchSlots[sh.slotIdx] + (Math.random() - 0.5) * 0.06 + 1) % 1;
    const p = sampleExteriorOval(106.0 + Math.random() * 14, s);
    sh.originX = p.x;
    sh.originZ = p.z;
    sh.x = p.x;
    sh.y = 20 + Math.random() * 4;
    sh.z = p.z;
    sh.vy = 28 + Math.random() * 11;
    sh.targetY = 44 + Math.random() * 24;
    sh.color = fwPalette[Math.floor(Math.random() * fwPalette.length)];
    sh.secondaryColor = fwPalette[Math.floor(Math.random() * fwPalette.length)];
    sh.phase = initialDelay !== undefined && initialDelay > 0 ? 'wait' : 'rise';
    sh.timer = 0;
    sh.waitDur = initialDelay !== undefined ? initialDelay : 0.35 + Math.random() * 1.45;
    sh.burstAge = 0;
    sh.burstDur = 1.85 + Math.random() * 0.75;
  };

  for (let i = 0; i < FW_SHELL_COUNT; i++) {
    const sh: FireworkShell = {
      phase: 'wait',
      timer: 0,
      waitDur: 0,
      burstAge: 0,
      burstDur: 1.9,
      slotIdx: i,
      originX: 0,
      originZ: 0,
      x: 0,
      y: -999,
      z: 0,
      vy: 30,
      targetY: 54,
      color: fwPalette[i % fwPalette.length],
      secondaryColor: fwPalette[(i + 2) % fwPalette.length],
      sx: new Float32Array(FW_SPARKS_PER_SHELL),
      sy: new Float32Array(FW_SPARKS_PER_SHELL),
      sz: new Float32Array(FW_SPARKS_PER_SHELL),
      vx: new Float32Array(FW_SPARKS_PER_SHELL),
      svy: new Float32Array(FW_SPARKS_PER_SHELL),
      vz: new Float32Array(FW_SPARKS_PER_SHELL),
      twinkle: new Float32Array(FW_SPARKS_PER_SHELL),
    };
    resetShell(sh, i * 0.65);
    shells.push(sh);
  }

  const triggerBurst = (sh: FireworkShell) => {
    sh.phase = 'burst';
    sh.burstAge = 0;
    const isRing = Math.random() < 0.35;
    for (let j = 0; j < FW_SPARKS_PER_SHELL; j++) {
      sh.sx[j] = sh.x;
      sh.sy[j] = sh.y;
      sh.sz[j] = sh.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = isRing
        ? Math.PI * 0.5 + (Math.random() - 0.5) * 0.38
        : Math.acos(2 * Math.random() - 1);
      const spd = (isRing ? 15.5 : 10.5) + Math.random() * 11.5;
      sh.vx[j] = Math.sin(phi) * Math.cos(theta) * spd;
      sh.svy[j] = Math.cos(phi) * spd + 1.8;
      sh.vz[j] = Math.sin(phi) * Math.sin(theta) * spd;
      sh.twinkle[j] = Math.random() * Math.PI * 2;
    }
  };

  const updateFireworks = (elapsedSec: number, dt: number) => {
    const stride = FW_SPARKS_PER_SHELL + 1;
    for (let i = 0; i < FW_SHELL_COUNT; i++) {
      const sh = shells[i];
      const base = i * stride;

      if (sh.phase === 'wait') {
        sh.timer += dt;
        // Hide rocket & sparks cleanly below ground
        for (let j = 0; j < stride; j++) {
          const p3 = (base + j) * 3;
          fwPositions[p3 + 1] = -999;
          fwColors[p3] = 0;
          fwColors[p3 + 1] = 0;
          fwColors[p3 + 2] = 0;
        }
        if (sh.timer >= sh.waitDur) {
          sh.phase = 'rise';
        }
      } else if (sh.phase === 'rise') {
        sh.y += sh.vy * dt;
        sh.vy -= 5.8 * dt;
        // Slight drifting spark trail behind rising shell
        const h3 = base * 3;
        fwPositions[h3] = sh.x;
        fwPositions[h3 + 1] = sh.y;
        fwPositions[h3 + 2] = sh.z;
        fwColors[h3] = 1.0;
        fwColors[h3 + 1] = 0.92;
        fwColors[h3 + 2] = 0.72;

        for (let j = 0; j < FW_SPARKS_PER_SHELL; j++) {
          const p3 = (base + 1 + j) * 3;
          if (j < 18) {
            const back = (j + 1) * 0.72;
            fwPositions[p3] = sh.x + Math.sin(elapsedSec * 24 + j) * 0.22;
            fwPositions[p3 + 1] = sh.y - back;
            fwPositions[p3 + 2] = sh.z + Math.cos(elapsedSec * 22 + j) * 0.22;
            const fade = Math.max(0, 1 - j / 18);
            fwColors[p3] = sh.color.r * fade * 0.95;
            fwColors[p3 + 1] = sh.color.g * fade * 0.9;
            fwColors[p3 + 2] = sh.color.b * fade * 0.78;
          } else {
            fwPositions[p3 + 1] = -999;
            fwColors[p3] = 0;
            fwColors[p3 + 1] = 0;
            fwColors[p3 + 2] = 0;
          }
        }

        if (sh.y >= sh.targetY || sh.vy <= 2.5) {
          triggerBurst(sh);
        }
      } else {
        // Burst explosion shower with drag, gravity & sparkling twinkle
        sh.burstAge += dt;
        const progress = Math.min(1, sh.burstAge / sh.burstDur);
        const fade = Math.pow(1 - progress, 1.35);
        const drag = Math.exp(-dt * 1.55);

        // Hide rocket head immediately on burst
        fwPositions[base * 3 + 1] = -999;

        for (let j = 0; j < FW_SPARKS_PER_SHELL; j++) {
          sh.vx[j] *= drag;
          sh.svy[j] = sh.svy[j] * drag - 6.8 * dt;
          sh.vz[j] *= drag;
          sh.sx[j] += sh.vx[j] * dt;
          sh.sy[j] += sh.svy[j] * dt;
          sh.sz[j] += sh.vz[j] * dt;

          const p3 = (base + 1 + j) * 3;
          fwPositions[p3] = sh.sx[j];
          fwPositions[p3 + 1] = sh.sy[j];
          fwPositions[p3 + 2] = sh.sz[j];

          const col = j % 3 === 0 ? sh.secondaryColor : sh.color;
          const glint = progress > 0.42 ? 0.58 + 0.42 * Math.sin(elapsedSec * 30 + sh.twinkle[j]) : 1.0;
          const intensity = fade * glint * 1.35;
          fwColors[p3] = Math.min(1, col.r * intensity + (progress < 0.16 ? 0.52 : 0));
          fwColors[p3 + 1] = Math.min(1, col.g * intensity + (progress < 0.16 ? 0.52 : 0));
          fwColors[p3 + 2] = Math.min(1, col.b * intensity + (progress < 0.16 ? 0.52 : 0));
        }

        if (sh.burstAge >= sh.burstDur) {
          resetShell(sh);
        }
      }
    }
    fwPosAttr.needsUpdate = true;
    fwColAttr.needsUpdate = true;
  };

  // Pre-seed two bursts at different sides & heights so the night sky sparkles immediately on load
  shells[0].y = 50;
  triggerBurst(shells[0]);
  shells[0].burstAge = 0.22;
  shells[3].y = 56;
  triggerBurst(shells[3]);
  shells[3].burstAge = 0.48;
  shells[5].phase = 'rise';
  shells[5].y = 34;

  // Real-life football LED pitchside ad board controller:
  // Holds each sponsor reel cleanly, then smoothly slides the next ad UP from the bottom!
  const AD_HOLD_SEC = 3.1;
  const AD_SLIDE_SEC = 0.68;
  const AD_CYCLE_SEC = AD_HOLD_SEC + AD_SLIDE_SEC;
  const updatePerimeterAds = (elapsedSec: number, dt: number) => {
    const cycleIdx = Math.floor(elapsedSec / AD_CYCLE_SEC);
    const localT = elapsedSec - cycleIdx * AD_CYCLE_SEC;
    let slideProgress = 0;
    if (localT > AD_HOLD_SEC) {
      const p = Math.min(1, (localT - AD_HOLD_SEC) / AD_SLIDE_SEC);
      // Crisp cubic ease-in-out vertical wipe
      slideProgress = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    }
    const virtualSlide = (cycleIdx + slideProgress) % PERIMETER_AD_SLIDE_COUNT;
    // Decreasing offset.y pushes the current ad out the top & slides the new ad up from the bottom!
    const stepV = 1 / PERIMETER_AD_SLIDE_COUNT;
    boardTex.offset.y = ((1 - stepV - virtualSlide * stepV) % 1 + 1) % 1;
    // Subtle slow broadcast horizontal drift across the boards
    boardTex.offset.x = (boardTex.offset.x + dt * 0.015) % 1;
  };

  let updateRoofAnim: (dt: number) => void = () => {};
  let updateCheeringCrowd: (elapsedSec: number) => void = () => {};
  let updatePitchPrep: (elapsedSec: number, dt: number) => void = () => {};
  let updateWeather: (elapsedSec: number, dt: number) => void = () => {};

  const updateAllLiving = (elapsedSec: number, dt: number) => {
    updateLivingDetails(elapsedSec, dt);
    updateFireworks(elapsedSec, dt);
    updatePerimeterAds(elapsedSec, dt);
    updateRoofAnim(dt);
    updateCheeringCrowd(elapsedSec);
    updatePitchPrep(elapsedSec, dt);
    updateWeather(elapsedSec, dt);
  };
  updateFireworks(0, 0.016);
  updatePerimeterAds(0, 0);

  // =========================================================
  // 2. FOOTBALL PITCH, ADVERTISING BOARDS, DUGOUTS & GOALS
  // =========================================================
  // Crisp rectangular pitch sized strictly inside the 1st-tier rounded bowl so
  // all four corners stay razor-sharp 90° grass with zero curved clipping!
  const pitchW = 85.2; // half = 42.6m
  const pitchH = 55.6; // half = 27.8m
  const pitchGeo = track(new THREE.PlaneGeometry(pitchW, pitchH));
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = track(
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughnessMap: pitchRoughTex,
      bumpMap: pitchRoughTex,
      bumpScale: 0.045,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    })
  );
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.position.y = 0.14;
  pitchMesh.receiveShadow = !isSoftwareGl;
  root.add(pitchMesh);

  // Classic match football seated on the center spot
  const ballGeo = track(new THREE.IcosahedronGeometry(0.26, 1));
  const ballMat = track(new THREE.MeshStandardMaterial({ color: 0xf7f8fa, roughness: 0.35, metalness: 0.05 }));
  const matchBall = new THREE.Mesh(ballGeo, ballMat);
  matchBall.position.set(0, 0.4, 0);
  root.add(matchBall);

  // Exact white goal line & touchline coordinates matching createPitchTexture() (padX=110/1024, padY=92/680)
  const goalX = (pitchW / 2) * ((1024 - 110) / 1024); // ±38.02m
  const flagZ = (pitchH / 2) * ((680 - 92) / 680);    // ±24.04m

  // Single-mesh 6-material LED perimeter advertising boards (ZERO coplanar z-fighting when orbiting zoomed out!)
  // (goal net extends 2.25m behind ±38.02m => ±40.27m, leaving 2.2m+ clean grass before ±42.5m boards!)
  const boardMat = track(new THREE.MeshBasicMaterial({ map: boardTex }));
  const boardBackMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.72, metalness: 0.24 })
  );
  const boardFaceMats = [
    boardBackMat, // +X
    boardBackMat, // -X
    boardBackMat, // +Y top
    boardBackMat, // -Y bottom
    boardMat,     // +Z front (facing pitch)
    boardBackMat, // -Z rear
  ];
  const boardH = 1.05;
  const boardDepth = 0.26;
  const boardHX = pitchW / 2 - 0.1; // ±42.5m
  const boardHZ = pitchH / 2 - 0.1; // ±27.7m
  const makeBoard = (len: number, x: number, z: number, ry: number) => {
    const mesh = new THREE.Mesh(
      track(new THREE.BoxGeometry(len, boardH, boardDepth)),
      boardFaceMats
    );
    mesh.position.set(x, boardH / 2 + 0.14, z);
    mesh.rotation.y = ry;
    root.add(mesh);
  };
  makeBoard(boardHX * 2 + boardDepth, 0, -boardHZ, 0);          // North (faces +Z pitch)
  makeBoard(boardHX * 2 + boardDepth, 0, boardHZ, Math.PI);     // South (faces -Z pitch)
  makeBoard(boardHZ * 2, -boardHX, 0, Math.PI / 2);             // West  (faces +X pitch)
  makeBoard(boardHZ * 2, boardHX, 0, -Math.PI / 2);             // East  (faces -X pitch)

  // Team dugouts along the Tribuna touchline (+Z), aligned right behind coaching technical boxes (±10.5m)
  const dugoutGlassMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xbdd4eb, transparent: true, opacity: 0.35, roughness: 0.1 })
  );
  const dugoutBaseMat = track(new THREE.MeshStandardMaterial({ color: 0x0b2248, roughness: 0.5 }));
  for (const dx of [-10.5, 10.5]) {
    const dg = new THREE.Group();
    dg.position.set(dx, 0.085, boardHZ + 1.15);
    const bench = new THREE.Mesh(track(new THREE.BoxGeometry(8.2, 0.55, 1.3)), dugoutBaseMat);
    bench.position.y = 0.35;
    dg.add(bench);
    const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 2.0, 1.5)), dugoutGlassMat);
    canopy.position.y = 1.05;
    dg.add(canopy);
    root.add(dg);
  }

  // Barclays Premier League Free-Hanging Stanchion Goals (corner tension poles sit cleanly inside LED boards!)
  const goalFrameMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.24, metalness: 0.34 }));
  const goalGroundBarMat = track(new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.36, metalness: 0.48 }));
  const goalStanchionMat = track(new THREE.MeshStandardMaterial({ color: 0x202b3a, roughness: 0.38, metalness: 0.56 }));
  const goalCableMat = track(new THREE.MeshStandardMaterial({ color: 0xeaf1f8, roughness: 0.52, metalness: 0.16 }));
  const goalNetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8fc,
      map: goalNetTex,
      transparent: true,
      opacity: 0.94,
      roughness: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  // Goal frame local -X is the back net:
  // westGoal at -goalX uses rotation.y = 0 (net & corner poles extend to -X, behind west goal line)
  const westGoal = createFootballGoal(
    goalFrameMat,
    goalNetMat,
    goalGroundBarMat,
    goalStanchionMat,
    goalCableMat,
    track
  );
  westGoal.position.set(-goalX, 0.14, 0);
  westGoal.rotation.y = 0;
  root.add(westGoal);

  // eastGoal at +goalX uses rotation.y = Math.PI (net & corner poles extend to +X, behind east goal line)
  const eastGoal = createFootballGoal(
    goalFrameMat,
    goalNetMat,
    goalGroundBarMat,
    goalStanchionMat,
    goalCableMat,
    track
  );
  eastGoal.position.set(goalX, 0.14, 0);
  eastGoal.rotation.y = Math.PI;
  root.add(eastGoal);

  // Corner flags positioned cleanly on the 4 crisp white pitch corners, pennants facing inward
  const flagPoleMat = track(new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.4 }));
  const flagMat = track(new THREE.MeshBasicMaterial({ color: 0xa51b38, side: THREE.DoubleSide }));
  for (const fx of [-goalX, goalX]) {
    for (const fz of [-flagZ, flagZ]) {
      const fp = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6)), flagPoleMat);
      fp.position.set(fx, 0.89, fz);
      root.add(fp);
      const fl = new THREE.Mesh(track(new THREE.PlaneGeometry(0.45, 0.3)), flagMat);
      fl.position.set(fx + (fx < 0 ? 0.22 : -0.22), 1.48, fz);
      root.add(fl);
    }
  }

  // Flat dark slate pitchside concrete track floor (replaces old sloped rounded apron that cut into pitch corners!)
  const trackFloorGeo = track(new THREE.PlaneGeometry(108, 76));
  trackFloorGeo.rotateX(-Math.PI / 2);
  const trackFloorMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f1a26, roughness: 0.9, metalness: 0.06 })
  );
  const trackFloor = new THREE.Mesh(trackFloorGeo, trackFloorMat);
  trackFloor.position.y = 0.02;
  trackFloor.receiveShadow = !isSoftwareGl;
  root.add(trackFloor);

  // Subtle recessed dark-green turf apron collar right outside the LED boards for architectural contrast
  const boardApronGeo = track(new THREE.PlaneGeometry(boardHX * 2 + 2.2, boardHZ * 2 + 2.2));
  boardApronGeo.rotateX(-Math.PI / 2);
  const boardApronMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x15271f,
      roughness: 0.94,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    })
  );
  const boardApron = new THREE.Mesh(boardApronGeo, boardApronMat);
  boardApron.position.y = 0.08;
  root.add(boardApron);

  // =========================================================
  // 2B. PRE-MATCH PITCH IRRIGATION SPRINKLERS & GROUNDSKEEPING TURF MOWERS
  // =========================================================
  let sprinklersTargetOn = true;
  let mowersTargetOn = true;
  let sprinklerLift = 1.0; // Smoothly ramps 0 -> 1 as pop-up risers emerge from turf

  const setSprinklersEnabled = (enabled: boolean) => {
    sprinklersTargetOn = enabled;
  };
  const setMowersEnabled = (enabled: boolean) => {
    mowersTargetOn = enabled;
  };

  // --- (i) 4 Subtle In-Ground Pop-Up Stadium Irrigation Sprinklers ---
  const SPRINKLER_SPECS = [
    { x: -19.5, z: -13.5, spinSpeed: 0.52, phase: 0.0 },
    { x:  19.5, z: -13.5, spinSpeed: -0.48, phase: 1.6 },
    { x: -19.5, z:  13.5, spinSpeed: -0.54, phase: 3.2 },
    { x:  19.5, z:  13.5, spinSpeed: 0.50, phase: 4.8 },
  ];

  const waterJetTex = track(createWaterJetTexture());
  const sprinklerCapGeo = track(new THREE.CylinderGeometry(0.14, 0.16, 0.024, 10));
  const sprinklerRingGeo = track(new THREE.TorusGeometry(0.10, 0.014, 6, 12));
  sprinklerRingGeo.rotateX(Math.PI / 2);
  const sprinklerStemGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 0.24, 8));
  const sprinklerHeadGeo = track(new THREE.CylinderGeometry(0.056, 0.048, 0.075, 8));
  const sprinklerNozzleGeo = track(new THREE.CylinderGeometry(0.016, 0.022, 0.18, 6));
  sprinklerNozzleGeo.rotateZ(-Math.PI * 0.34);
  sprinklerNozzleGeo.translate(0.08, 0.045, 0);

  const sprinklerCapMat = track(new THREE.MeshStandardMaterial({ color: 0x182b1e, roughness: 0.88, metalness: 0.08 }));
  const sprinklerStemMat = track(new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.48, metalness: 0.42 }));
  const sprinklerBrassMat = track(new THREE.MeshStandardMaterial({ color: 0xc99c3c, roughness: 0.32, metalness: 0.78 }));

  // Build volumetric crossed parabolic water-jet stream geometry (visible from aerial overview & pitch POV!)
  const createParabolicJetGeo = (length: number, apexH: number, startW: number, endW: number): THREE.BufferGeometry => {
    const segs = 14;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const addRibbon = (isVertical: boolean) => {
      const baseVert = positions.length / 3;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const px = t * length;
        const py = apexH * 4 * t * (1 - t * 0.88) + 0.08;
        const halfW = THREE.MathUtils.lerp(startW, endW, Math.pow(t, 0.78)) * 0.5;
        if (isVertical) {
          positions.push(px, py - halfW, 0, px, py + halfW, 0);
        } else {
          positions.push(px, py, -halfW, px, py, halfW);
        }
        uvs.push(t, 0, t, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = baseVert + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    };

    addRibbon(true);
    addRibbon(false);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  const mainJetGeo = track(createParabolicJetGeo(4.6, 1.05, 0.045, 0.44));
  const secondaryMistGeo = track(createParabolicJetGeo(2.2, 0.48, 0.055, 0.54));

  const mainJetMat = track(
    new THREE.MeshBasicMaterial({
      map: waterJetTex,
      color: 0xdff5ff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const secondaryMistMat = track(
    new THREE.MeshBasicMaterial({
      map: waterJetTex,
      color: 0xcbeeff,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Subtle glistening wet-grass sheen circle under each active sprinkler
  const wetSheenGeo = track(new THREE.CircleGeometry(3.8, 18));
  wetSheenGeo.rotateX(-Math.PI / 2);
  const wetSheenMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0b3622,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -5,
    })
  );

  interface SprinklerRig {
    riser: THREE.Group;
    turret: THREE.Group;
    jetGroup: THREE.Group;
    wetRing: THREE.Mesh;
    spinSpeed: number;
    phase: number;
  }

  const sprinklerRigs: SprinklerRig[] = [];
  for (const sp of SPRINKLER_SPECS) {
    const base = new THREE.Group();
    base.position.set(sp.x, 0.145, sp.z);
    root.add(base);

    const cap = new THREE.Mesh(sprinklerCapGeo, sprinklerCapMat);
    const ring = new THREE.Mesh(sprinklerRingGeo, sprinklerBrassMat);
    ring.position.y = 0.018;
    base.add(cap, ring);

    const wetRing = new THREE.Mesh(wetSheenGeo, wetSheenMat);
    wetRing.position.y = 0.012;
    base.add(wetRing);

    const riser = new THREE.Group();
    riser.position.y = 0.30;
    const stem = new THREE.Mesh(sprinklerStemGeo, sprinklerStemMat);
    stem.position.y = -0.14;
    riser.add(stem);

    const turret = new THREE.Group();
    turret.position.y = 0.04;
    const headMesh = new THREE.Mesh(sprinklerHeadGeo, sprinklerBrassMat);
    const nozzle = new THREE.Mesh(sprinklerNozzleGeo, sprinklerBrassMat);
    turret.add(headMesh, nozzle);

    const jetGroup = new THREE.Group();
    jetGroup.position.set(0.16, 0.08, 0);
    const mainJet = new THREE.Mesh(mainJetGeo, mainJetMat);
    const secJet = new THREE.Mesh(secondaryMistGeo, secondaryMistMat);
    jetGroup.add(mainJet, secJet);
    turret.add(jetGroup);

    riser.add(turret);
    base.add(riser);

    sprinklerRigs.push({
      riser,
      turret,
      jetGroup,
      wetRing,
      spinSpeed: sp.spinSpeed,
      phase: sp.phase,
    });
  }

  // GPU-animated fine water droplets & delicate mist across the 4 sprinklers
  const DROPLETS_PER_HEAD = 52;
  const totalDroplets = SPRINKLER_SPECS.length * DROPLETS_PER_HEAD;
  const dropPositions = new Float32Array(totalDroplets * 3);
  const dropSpins = new Float32Array(totalDroplets * 2);
  const dropParams = new Float32Array(totalDroplets * 4);
  const dropSizes = new Float32Array(totalDroplets);

  let dpIdx = 0;
  for (let sIdx = 0; sIdx < SPRINKLER_SPECS.length; sIdx++) {
    const sp = SPRINKLER_SPECS[sIdx];
    for (let k = 0; k < DROPLETS_PER_HEAD; k++) {
      const seed = (sIdx * 997 + k * 313) % 10000;
      const r1 = ((seed * 17) % 1000) / 1000;
      const r2 = ((seed * 41 + 123) % 1000) / 1000;
      const r3 = ((seed * 73 + 457) % 1000) / 1000;
      const r4 = ((seed * 97 + 789) % 1000) / 1000;

      dropPositions[dpIdx * 3] = sp.x;
      dropPositions[dpIdx * 3 + 1] = 0.38;
      dropPositions[dpIdx * 3 + 2] = sp.z;

      dropSpins[dpIdx * 2] = sp.spinSpeed;
      dropSpins[dpIdx * 2 + 1] = sp.phase;

      // lifeOffset (0..1), throwRange (1.6..5.0m), launchUpVelocity (2.6..4.8), lateralMistSpread (-1..1)
      dropParams[dpIdx * 4] = r1;
      dropParams[dpIdx * 4 + 1] = 1.6 + r2 * 3.4;
      dropParams[dpIdx * 4 + 2] = 2.6 + r3 * 2.2;
      dropParams[dpIdx * 4 + 3] = (r4 - 0.5) * 2.0;

      dropSizes[dpIdx] = 1.3 + r2 * 1.4;
      dpIdx++;
    }
  }

  const waterDropsGeo = track(new THREE.BufferGeometry());
  waterDropsGeo.setAttribute('position', new THREE.BufferAttribute(dropPositions, 3));
  waterDropsGeo.setAttribute('aSpin', new THREE.BufferAttribute(dropSpins, 2));
  waterDropsGeo.setAttribute('aParams', new THREE.BufferAttribute(dropParams, 4));
  waterDropsGeo.setAttribute('aSize', new THREE.BufferAttribute(dropSizes, 1));

  const waterTimeUniform = { value: 0 };
  const waterLiftUniform = { value: 1 };

  const waterDropsMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uWaterTime: waterTimeUniform,
        uLift: waterLiftUniform,
      },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec2 aSpin;
        attribute vec4 aParams;
        attribute float aSize;
        uniform float uWaterTime;
        uniform float uLift;
        varying float vAlpha;
        varying float vSparkle;

        void main() {
          float rate = 0.85;
          float age = fract(uWaterTime * rate + aParams.x);
          float launchTime = uWaterTime - age / rate;
          float yaw = launchTime * aSpin.x + aSpin.y;

          float dist = aParams.y * age * uLift;
          float upY = (aParams.z * age - 4.6 * age * age) * uLift;
          float mistSpread = age * age * 0.62 * aParams.w;

          float cy = cos(yaw);
          float sy = sin(yaw);
          vec3 worldPos = position + vec3(
            dist * cy + mistSpread * sy,
            max(upY, -0.22),
            -dist * sy + mistSpread * cy
          );

          vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float fadeIn = smoothstep(0.0, 0.10, age);
          float fadeOut = 1.0 - smoothstep(0.68, 1.0, age);
          vAlpha = fadeIn * fadeOut * uLift * 0.24;
          vSparkle = 0.72 + 0.28 * sin(uWaterTime * 12.0 + aParams.x * 62.0);

          float perspSize = aSize * (120.0 / max(-mvPosition.z, 1.0));
          gl_PointSize = clamp(perspSize * (0.75 + 0.45 * age), 1.0, 4.4);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        varying float vSparkle;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.10, d);
          vec3 col = mix(vec3(0.76, 0.92, 1.0), vec3(0.98, 1.0, 1.0), soft * vSparkle);
          gl_FragColor = vec4(col, soft * vAlpha);
        }
      `,
    })
  );

  const waterDropsPoints = new THREE.Points(waterDropsGeo, waterDropsMat);
  waterDropsPoints.frustumCulled = false;
  root.add(waterDropsPoints);

  // --- (ii) 2 Detailed Animated Groundskeeping Turf Reel Mowers ---
  const mowerReelTex = track(createMowerReelTexture());
  const mowerBodyMat = track(new THREE.MeshStandardMaterial({ color: 0x1a7f42, roughness: 0.36, metalness: 0.22 }));
  const mowerGoldMat = track(new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.34, metalness: 0.38 }));
  const mowerDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x18202a, roughness: 0.72, metalness: 0.28 }));
  const mowerChromeMat = track(new THREE.MeshStandardMaterial({ color: 0xdde6f0, roughness: 0.18, metalness: 0.88 }));
  const mowerTireMat = track(new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.9, metalness: 0.05 }));
  const mowerReelMat = track(new THREE.MeshStandardMaterial({ map: mowerReelTex, roughness: 0.32, metalness: 0.65 }));
  const mowerVestMat = track(new THREE.MeshStandardMaterial({ color: 0xc8f522, roughness: 0.62, metalness: 0.04, emissive: 0x263800 }));
  const mowerSkinMat = track(new THREE.MeshStandardMaterial({ color: 0xdfb18c, roughness: 0.84, metalness: 0.02 }));
  const mowerHeadlightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff4c2 }));
  const mowerFreshTrailMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x62cf68,
      transparent: true,
      opacity: 0.10,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -5,
    })
  );

  // Shared mower component geometries
  const mwChassisGeo = track(new THREE.BoxGeometry(1.32, 0.42, 2.05));
  const mwHoodGeo = track(new THREE.BoxGeometry(1.18, 0.34, 0.92));
  const mwDeckGeo = track(new THREE.BoxGeometry(2.24, 0.24, 0.56));
  const mwCatcherGeo = track(new THREE.BoxGeometry(2.12, 0.36, 0.46));
  const mwReelGeo = track(new THREE.CylinderGeometry(0.155, 0.155, 2.1, 12));
  mwReelGeo.rotateZ(Math.PI / 2);
  const mwRollerGeo = track(new THREE.CylinderGeometry(0.145, 0.145, 2.18, 12));
  mwRollerGeo.rotateZ(Math.PI / 2);
  const mwTireGeo = track(new THREE.CylinderGeometry(0.27, 0.27, 0.22, 12));
  mwTireGeo.rotateZ(Math.PI / 2);
  const mwHubGeo = track(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 8));
  mwHubGeo.rotateZ(Math.PI / 2);
  const mwSeatGeo = track(new THREE.BoxGeometry(0.46, 0.14, 0.44));
  const mwSeatBackGeo = track(new THREE.BoxGeometry(0.44, 0.42, 0.12));
  const mwSteerPostGeo = track(new THREE.CylinderGeometry(0.04, 0.05, 0.56, 8));
  const mwSteerWheelGeo = track(new THREE.TorusGeometry(0.16, 0.025, 6, 12));
  const mwRollbarPillarGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 1.18, 6));
  const mwRollbarTopGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 0.98, 6));
  mwRollbarTopGeo.rotateZ(Math.PI / 2);
  const mwBeaconGeo = track(new THREE.CylinderGeometry(0.072, 0.085, 0.14, 8));
  const mwHeadlightGeo = track(new THREE.BoxGeometry(0.18, 0.09, 0.06));
  const mwTrailGeo = track(new THREE.PlaneGeometry(2.12, 4.8));
  mwTrailGeo.rotateX(-Math.PI / 2);

  // Groundskeeper operator geometries (high-vis vest + cap + headphones + arms gripping wheel)
  const opTorsoGeo = track(new THREE.CapsuleGeometry(0.16, 0.28, 5, 8));
  const opHeadGeo = track(new THREE.SphereGeometry(0.125, 10, 8));
  const opCapGeo = track(new THREE.SphereGeometry(0.132, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.54));
  const opArmGeo = track(new THREE.CapsuleGeometry(0.045, 0.34, 4, 6));
  opArmGeo.rotateX(Math.PI * 0.42);
  const opEarMuffGeo = track(new THREE.SphereGeometry(0.045, 6, 5));

  interface TurfMowerRig {
    group: THREE.Group;
    reel: THREE.Mesh;
    roller: THREE.Mesh;
    wheels: THREE.Group[];
    beaconMat: THREE.MeshBasicMaterial;
    trail: THREE.Mesh;
    operator: THREE.Group;
    curve: THREE.CatmullRomCurve3;
    parkPos: THREE.Vector3;
    parkYaw: number;
    u: number;
    speedU: number;
    activeBlend: number;
    phase: number;
  }

  const buildMowingSpline = (lanesZ: number[], startLeft: boolean): THREE.CatmullRomCurve3 => {
    const pts: THREE.Vector3[] = [];
    const xMin = -32.2;
    const xMax = 32.2;
    let goRight = startLeft;

    for (let i = 0; i < lanesZ.length; i++) {
      const z = lanesZ[i];
      if (goRight) {
        pts.push(new THREE.Vector3(xMin, 0.14, z));
        pts.push(new THREE.Vector3(0, 0.14, z));
        pts.push(new THREE.Vector3(xMax, 0.14, z));
        if (i < lanesZ.length - 1) {
          const nextZ = lanesZ[i + 1];
          pts.push(new THREE.Vector3(xMax + 2.4, 0.14, (z + nextZ) * 0.5));
        }
      } else {
        pts.push(new THREE.Vector3(xMax, 0.14, z));
        pts.push(new THREE.Vector3(0, 0.14, z));
        pts.push(new THREE.Vector3(xMin, 0.14, z));
        if (i < lanesZ.length - 1) {
          const nextZ = lanesZ[i + 1];
          pts.push(new THREE.Vector3(xMin - 2.4, 0.14, (z + nextZ) * 0.5));
        }
      }
      goRight = !goRight;
    }

    // Smooth return loop along outer flank back to lane 0
    const lastZ = lanesZ[lanesZ.length - 1];
    const firstZ = lanesZ[0];
    const returnX = startLeft ? xMin - 3.2 : xMax + 3.2;
    pts.push(new THREE.Vector3(returnX, 0.14, (lastZ + firstZ) * 0.5));

    return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.35);
  };

  const createGroundskeepingMower = (
    lanesZ: number[],
    startLeft: boolean,
    initialU: number,
    parkPos: THREE.Vector3,
    parkYaw: number,
    phase: number
  ): TurfMowerRig => {
    const group = new THREE.Group();

    // Main chassis & rear engine hood
    const chassis = new THREE.Mesh(mwChassisGeo, mowerBodyMat);
    chassis.position.set(0, 0.44, -0.05);
    group.add(chassis);

    const trimStripe = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.36, 0.11, 2.08)),
      mowerGoldMat
    );
    trimStripe.position.set(0, 0.54, -0.05);
    group.add(trimStripe);

    const rearHood = new THREE.Mesh(mwHoodGeo, mowerBodyMat);
    rearHood.position.set(0, 0.72, -0.68);
    group.add(rearHood);

    // Dual front LED headlights
    for (const sx of [-0.42, 0.42]) {
      const hl = new THREE.Mesh(mwHeadlightGeo, mowerHeadlightMat);
      hl.position.set(sx, 0.52, 0.99);
      group.add(hl);
    }

    // Wide front helical cylinder cutting deck + spinning blade reel + grass catcher box
    const deck = new THREE.Mesh(mwDeckGeo, mowerBodyMat);
    deck.position.set(0, 0.34, 1.24);
    group.add(deck);

    const reel = new THREE.Mesh(mwReelGeo, mowerReelMat);
    reel.position.set(0, 0.19, 1.26);
    group.add(reel);

    const catcher = new THREE.Mesh(mwCatcherGeo, mowerDarkMat);
    catcher.position.set(0, 0.39, 1.66);
    group.add(catcher);

    // Gleaming rear chrome turf-striping roller
    const roller = new THREE.Mesh(mwRollerGeo, mowerChromeMat);
    roller.position.set(0, 0.16, -1.24);
    group.add(roller);

    // 4 rotating chunky turf wheels with yellow hubcaps
    const wheels: THREE.Group[] = [];
    const wheelCoords: [number, number][] = [
      [-0.72, 0.62],
      [0.72, 0.62],
      [-0.74, -0.68],
      [0.74, -0.68],
    ];
    for (const [wx, wz] of wheelCoords) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.27, wz);
      const tire = new THREE.Mesh(mwTireGeo, mowerTireMat);
      const hub = new THREE.Mesh(mwHubGeo, mowerGoldMat);
      wGroup.add(tire, hub);
      group.add(wGroup);
      wheels.push(wGroup);
    }

    // Driver cockpit: seat, steering column, wheel, ROPS safety bar & flashing amber warning beacon
    const seat = new THREE.Mesh(mwSeatGeo, mowerDarkMat);
    seat.position.set(0, 0.72, -0.05);
    const seatBack = new THREE.Mesh(mwSeatBackGeo, mowerDarkMat);
    seatBack.position.set(0, 0.94, -0.25);
    group.add(seat, seatBack);

    const steerPost = new THREE.Mesh(mwSteerPostGeo, mowerDarkMat);
    steerPost.position.set(0, 0.86, 0.56);
    steerPost.rotation.x = -0.35;
    const steerWheel = new THREE.Mesh(mwSteerWheelGeo, mowerDarkMat);
    steerWheel.position.set(0, 1.12, 0.45);
    steerWheel.rotation.x = Math.PI * 0.36;
    group.add(steerPost, steerWheel);

    for (const sx of [-0.48, 0.48]) {
      const pillar = new THREE.Mesh(mwRollbarPillarGeo, mowerDarkMat);
      pillar.position.set(sx, 1.24, -0.34);
      group.add(pillar);
    }
    const topBar = new THREE.Mesh(mwRollbarTopGeo, mowerDarkMat);
    topBar.position.set(0, 1.82, -0.34);
    group.add(topBar);

    const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xffb300 }));
    const beacon = new THREE.Mesh(mwBeaconGeo, beaconMat);
    beacon.position.set(0, 1.92, -0.34);
    group.add(beacon);

    // Sculpted groundskeeper operator in high-vis safety vest, Barça cap & ear defenders
    const operator = new THREE.Group();
    operator.position.set(0, 0.78, -0.05);
    const torso = new THREE.Mesh(opTorsoGeo, mowerVestMat);
    torso.position.set(0, 0.28, 0);
    const head = new THREE.Mesh(opHeadGeo, mowerSkinMat);
    head.position.set(0, 0.64, 0.02);
    const cap = new THREE.Mesh(opCapGeo, mowerBodyMat);
    cap.position.set(0, 0.66, 0.02);
    cap.rotation.x = -0.15;
    operator.add(torso, head, cap);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(opArmGeo, mowerVestMat);
      arm.position.set(side * 0.2, 0.36, 0.22);
      arm.rotation.y = side * -0.16;
      const muff = new THREE.Mesh(opEarMuffGeo, mowerGoldMat);
      muff.position.set(side * 0.13, 0.64, 0.02);
      operator.add(arm, muff);
    }
    group.add(operator);

    // Subtle freshly-mowed bright grass stripe sheen trailing behind the striping roller
    const trail = new THREE.Mesh(mwTrailGeo, mowerFreshTrailMat);
    trail.position.set(0, 0.018, -3.65);
    group.add(trail);

    root.add(group);

    const curve = buildMowingSpline(lanesZ, startLeft);
    const totalLen = curve.getLength();
    const speedU = 4.1 / Math.max(totalLen, 1); // ~4.1 m/s authentic turf-mowing pace

    return {
      group,
      reel,
      roller,
      wheels,
      beaconMat,
      trail,
      operator,
      curve,
      parkPos,
      parkYaw,
      u: initialU,
      speedU,
      activeBlend: 1,
      phase,
    };
  };

  const turfMowers: TurfMowerRig[] = [
    createGroundskeepingMower(
      [-20.2, -14.6, -9.0, -3.8],
      true,
      0.06,
      new THREE.Vector3(-36.4, 0.14, -25.8),
      Math.PI / 2,
      0.0
    ),
    createGroundskeepingMower(
      [3.8, 9.0, 14.6, 20.2],
      false,
      0.52,
      new THREE.Vector3(36.4, 0.14, 25.8),
      -Math.PI / 2,
      2.4
    ),
  ];

  // Scratch vectors for GC-free mower motion
  const _mwPos = new THREE.Vector3();
  const _mwTan = new THREE.Vector3();
  const _mwCurr = new THREE.Vector3();

  updatePitchPrep = (elapsedSec: number, dt: number) => {
    const safeDt = Math.min(dt, 0.05);

    // 1. Pop-up pitch irrigation sprinklers smooth lift, nozzle rotation, flowing jet UV & GPU mist particles
    const targetLift = sprinklersTargetOn ? 1.0 : 0.0;
    sprinklerLift += (targetLift - sprinklerLift) * Math.min(1, safeDt * 3.8);
    if (Math.abs(targetLift - sprinklerLift) < 0.002) sprinklerLift = targetLift;

    waterTimeUniform.value = elapsedSec;
    waterLiftUniform.value = sprinklerLift;
    waterDropsPoints.visible = sprinklerLift > 0.01;

    if (sprinklerLift > 0.005) {
      waterJetTex.offset.x = (waterJetTex.offset.x - safeDt * 2.8) % 1;
      mainJetMat.opacity = 0.16 * sprinklerLift;
      secondaryMistMat.opacity = 0.07 * sprinklerLift;
      wetSheenMat.opacity = 0.045 * sprinklerLift;
    }

    for (let i = 0; i < sprinklerRigs.length; i++) {
      const r = sprinklerRigs[i];
      // Telescopic pop-up from flush ground (0.01) up to 0.20m height
      r.riser.position.y = 0.01 + sprinklerLift * 0.19;
      r.turret.rotation.y = elapsedSec * r.spinSpeed + r.phase;
      r.jetGroup.visible = sprinklerLift > 0.02;
      r.jetGroup.scale.setScalar(Math.max(0.01, sprinklerLift));
      r.wetRing.visible = sprinklerLift > 0.02;
    }

    // 2. Groundskeeping turf reel mowers smoothly mowing stadium stripes (or parking off-touchline when OFF)
    for (let i = 0; i < turfMowers.length; i++) {
      const m = turfMowers[i];
      const targetBlend = mowersTargetOn ? 1.0 : 0.0;
      m.activeBlend += (targetBlend - m.activeBlend) * Math.min(1, safeDt * 2.2);

      if (mowersTargetOn) {
        m.u = (m.u + safeDt * m.speedU) % 1;
        m.curve.getPointAt(m.u, _mwPos);
        m.curve.getTangentAt(m.u, _mwTan);
        const targetYaw = Math.atan2(_mwTan.x, _mwTan.z);

        // Smoothly rejoin mowing lane from parked position if just switched ON
        if (m.activeBlend > 0.96) {
          m.group.position.copy(_mwPos);
          m.group.rotation.y = targetYaw;
        } else {
          m.group.position.lerp(_mwPos, Math.min(1, safeDt * 3.5));
          let diff = targetYaw - m.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.group.rotation.y += diff * Math.min(1, safeDt * 4.5);
        }

        // Spin cutting reel, striping roller & all 4 turf wheels
        m.reel.rotation.x += safeDt * 22.0;
        m.roller.rotation.x += safeDt * 12.0;
        for (let w = 0; w < m.wheels.length; w++) {
          m.wheels[w].rotation.x += safeDt * 11.5;
        }

        // Gentle vibration bob for operator & flashing amber beacon
        m.operator.position.y = 0.78 + Math.sin(elapsedSec * 16.0 + m.phase) * 0.012;
        const flash = Math.sin(elapsedSec * 9.5 + m.phase) > 0.05;
        m.beaconMat.color.setHex(flash ? 0xffc400 : 0x5c3600);
        m.trail.visible = true;
      } else {
        // Smoothly drive off the pitch to park neatly at the touchline apron
        _mwCurr.copy(m.parkPos).sub(m.group.position);
        const dist = _mwCurr.length();
        if (dist > 0.12) {
          const step = Math.min(dist, safeDt * 7.5);
          _mwCurr.normalize();
          m.group.position.addScaledVector(_mwCurr, step);
          const driveYaw = Math.atan2(_mwCurr.x, _mwCurr.z);
          let diff = driveYaw - m.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.group.rotation.y += diff * Math.min(1, safeDt * 5.0);
          for (let w = 0; w < m.wheels.length; w++) {
            m.wheels[w].rotation.x += safeDt * 10.0;
          }
        } else {
          m.group.position.copy(m.parkPos);
          let diff = m.parkYaw - m.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.group.rotation.y += diff * Math.min(1, safeDt * 4.0);
        }
        m.beaconMat.color.setHex(0x4a2e00);
        m.trail.visible = false;
      }
    }
  };
  updatePitchPrep(0, 0.016);

  // =========================================================
  // 3. THREE-TIER CAMP NOU BOWL, LED RIBBONS & AISLE STRIPS
  // =========================================================
  const riserMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0b162a, roughness: 0.86, side: THREE.DoubleSide })
  );
  const stepMat = track(
    new THREE.MeshStandardMaterial({ color: 0x11203b, roughness: 0.84, side: THREE.DoubleSide })
  );

  for (const tierId of TIER_ORDER) {
    if (tierId === 'vip') continue; // Bespoke architectural VIP Balcony & Counter built below
    const t = TIER_CONFIGS[tierId];
    for (let r = 0; r < t.rows; r++) {
      const offIn = t.innerOffset + r * t.rowDepth;
      const offOut = offIn + t.rowDepth;
      const y = t.baseY + r * t.rowRise;
      root.add(new THREE.Mesh(track(createPerimeterBandGeometry(offIn, y, offOut, y, 160)), stepMat));
      if (r > 0) {
        root.add(new THREE.Mesh(track(createPerimeterBandGeometry(offIn, y - t.rowRise, offIn, y, 160)), riserMat));
      }
    }
    const wallH = tierId === 'lower' ? 1.4 : tierId === 'club' ? 0.85 : 1.9;
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(t.innerOffset - 0.14, t.baseY - wallH, t.innerOffset - 0.14, t.baseY + 0.18, 160)),
        track(new THREE.MeshStandardMaterial({ color: 0x091325, roughness: 0.8, side: THREE.DoubleSide }))
      )
    );
  }

  // Watertight 360° mid-concourse mezzanine deck & recessed gallery wall between 1st Tier and 2nd Tier
  const midDeckMat = track(new THREE.MeshStandardMaterial({ color: 0x131d2e, roughness: 0.84, side: THREE.DoubleSide }));
  const midWallMat = track(new THREE.MeshStandardMaterial({ color: 0x0b1424, roughness: 0.82, side: THREE.DoubleSide }));
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(13.76, 5.8, 13.76, 6.50, 160)),
      midWallMat
    )
  );
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(13.76, 6.50, 16.66, 6.50, 160)),
      midDeckMat
    )
  );
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(16.54, 6.50, 16.54, 8.62, 160)),
      midWallMat
    )
  );

  // Lower LED ribbon board (front fascia of 2nd Tier directly crowning the VIP Balcony)
  const clubRibbon = new THREE.Mesh(
    track(createPerimeterBandGeometry(TIER_CONFIGS.club.innerOffset - 0.18, 8.56, TIER_CONFIGS.club.innerOffset - 0.18, 9.20, 160)),
    track(new THREE.MeshBasicMaterial({ map: ledTexClub, side: THREE.DoubleSide }))
  );
  root.add(clubRibbon);

  // =========================================================
  // 3B. CAMP NOU VIP LOUNGE, PRESIDENTIAL BOXES & VIP COUNTER
  //     (Directly beneath the yellow "CAMP NOU" lettering + Tribuna Central)
  // =========================================================
  const vipFloorMat = track(
    new THREE.MeshStandardMaterial({ color: 0x241d1a, roughness: 0.52, metalness: 0.12, side: THREE.DoubleSide })
  );
  const vipGoldTrimMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9ad3c, roughness: 0.30, metalness: 0.78, side: THREE.DoubleSide })
  );
  const vipMarbleMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1b1e26, roughness: 0.24, metalness: 0.22, side: THREE.DoubleSide })
  );
  const vipGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4e6f8,
      transparent: true,
      opacity: 0.28,
      roughness: 0.12,
      metalness: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const vipDividerGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe8d5b0,
      transparent: true,
      opacity: 0.34,
      roughness: 0.24,
      metalness: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const vipCounterWallMat = track(
    new THREE.MeshStandardMaterial({
      map: vipCounterWallTex,
      emissive: new THREE.Color(0xffdba0),
      emissiveMap: vipCounterWallTex,
      emissiveIntensity: 0.55,
      roughness: 0.42,
      metalness: 0.16,
      side: THREE.DoubleSide,
    })
  );
  const vipFasciaMat = track(
    new THREE.MeshStandardMaterial({
      map: vipFasciaSignTex,
      emissive: new THREE.Color(0xffe4a8),
      emissiveMap: vipFasciaSignTex,
      emissiveIntensity: 0.42,
      roughness: 0.38,
      metalness: 0.26,
      side: THREE.DoubleSide,
    })
  );
  const vipUnderLedMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffd778, side: THREE.DoubleSide })
  );
  const vipDownlightMat = track(
    new THREE.MeshBasicMaterial({ color: 0xffe4a4 })
  );

  const vipWings: Array<{ sStart: number; sEnd: number; dividers: number[] }> = [
    // North Lateral Hero VIP Wing directly underneath "CAMP NOU" (Boxes V1, V2, V3, V4)
    { sStart: 0.030, sEnd: 0.219, dividers: [0.030, 0.0775, 0.1245, 0.1715, 0.219] },
    // South Tribuna Presidential VIP Wing directly above team dugouts (Boxes V5, V6)
    { sStart: 0.564, sEnd: 0.684, dividers: [0.564, 0.624, 0.684] },
  ];

  const downlightPositions: Array<{ x: number; y: number; z: number }> = [];
  const tableTransforms: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  const stanchionTransforms: Array<{ x: number; y: number; z: number }> = [];

  for (const wing of vipWings) {
    const segs = 36;
    // 1) Elevated dark walnut/marble VIP Floor Deck & Row 2 step platform
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(13.86, 6.54, 15.00, 6.54, segs, 1, wing.sStart, wing.sEnd, false)),
        vipFloorMat
      )
    );
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(15.00, 6.54, 15.00, 6.82, segs, 1, wing.sStart, wing.sEnd, false)),
        vipMarbleMat
      )
    );
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(15.00, 6.82, 16.52, 6.82, segs, 1, wing.sStart, wing.sEnd, false)),
        vipFloorMat
      )
    );

    // 2) Brushed Catalan-gold front deck nosing strip (immediately highlights the VIP terrace under CAMP NOU)
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(13.84, 6.38, 13.84, 6.58, segs, 1, wing.sStart, wing.sEnd, false)),
        vipGoldTrimMat
      )
    );
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(13.84, 6.58, 14.02, 6.58, segs, 1, wing.sStart, wing.sEnd, false)),
        vipGoldTrimMat
      )
    );

    // 3) Frameless tinted glass front balustrade + brushed gold top rail
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(13.94, 6.56, 13.94, 7.36, segs, 1, wing.sStart, wing.sEnd, false)),
        vipGlassMat
      )
    );
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(13.89, 7.36, 13.99, 7.42, segs, 1, wing.sStart, wing.sEnd, false)),
        vipGoldTrimMat
      )
    );

    // 4) Rear VIP Hospitality Counter / Champagne & Tapas Bar right behind Row 2
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(15.92, 6.82, 15.92, 7.78, segs, 1, wing.sStart, wing.sEnd, false)),
        vipMarbleMat
      )
    );
    // Warm recessed under-counter golden LED accent bar
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(15.89, 7.71, 15.89, 7.77, segs, 1, wing.sStart, wing.sEnd, false)),
        vipUnderLedMat
      )
    );
    // Brushed-gold marble bar counter top slab
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(15.86, 7.79, 16.46, 7.79, segs, 1, wing.sStart, wing.sEnd, false)),
        vipGoldTrimMat
      )
    );
    // Backlit VIP Lounge & Bar Rear Wall with VIP COUNTER signage & illuminated alcoves
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(16.48, 6.82, 16.48, 8.50, segs, 1, wing.sStart, wing.sEnd, false)),
        vipCounterWallMat
      )
    );

    // 5) Warm VIP Lounge Ceiling Soffit & Gold-Framed Overhead VIP Header Sign directly below "CAMP NOU"
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(14.00, 8.50, 16.54, 8.50, segs, 1, wing.sStart, wing.sEnd, false)),
        vipFloorMat
      )
    );
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(14.00, 8.48, 14.00, 9.04, segs, 1, wing.sStart, wing.sEnd, false)),
        vipFasciaMat
      )
    );
    root.add(
      new THREE.Mesh(
        track(createPerimeterBandGeometry(13.98, 8.44, 14.04, 8.50, segs, 1, wing.sStart, wing.sEnd, false)),
        vipGoldTrimMat
      )
    );

    // 6) Private VIP Suite Glass & Gold Partition Dividers
    const divGlassGeo = track(new THREE.BoxGeometry(0.08, 1.88, 2.52));
    const divFrameGeo = track(new THREE.BoxGeometry(0.12, 1.92, 0.08));
    for (const ds of wing.dividers) {
      const pMid = sampleRoundedRect(15.22, ds);
      const yaw = Math.atan2(pMid.nx, pMid.nz);
      const divGroup = new THREE.Group();
      divGroup.position.set(pMid.x, 7.52, pMid.z);
      divGroup.rotation.y = yaw;
      divGroup.add(new THREE.Mesh(divGlassGeo, vipDividerGlassMat));
      const frontPost = new THREE.Mesh(divFrameGeo, vipGoldTrimMat);
      frontPost.position.z = -1.24;
      divGroup.add(frontPost);
      const backPost = new THREE.Mesh(divFrameGeo, vipGoldTrimMat);
      backPost.position.z = 1.24;
      divGroup.add(backPost);
      root.add(divGroup);
    }

    // 7) Collect recessed ceiling downlights, glass rail stanchions & cocktail table positions
    const lampCount = Math.round((wing.sEnd - wing.sStart) * 140);
    for (let i = 0; i < lampCount; i++) {
      const s = wing.sStart + ((i + 0.5) / lampCount) * (wing.sEnd - wing.sStart);
      const pL = sampleRoundedRect(15.35, s);
      downlightPositions.push({ x: pL.x, y: 8.47, z: pL.z });
      const pRail = sampleRoundedRect(13.94, s);
      stanchionTransforms.push({ x: pRail.x, y: 6.96, z: pRail.z });
    }
  }

  // Place sleek marble-and-gold VIP side cocktail tables between pairs of VIP armchairs
  for (const sec of ARENA_SECTIONS) {
    if (sec.tier !== 'vip') continue;
    for (let r = 1; r <= sec.rowCount; r++) {
      for (let seatNum = 2; seatNum < sec.seatsPerRow; seatNum += 2) {
        const pA = getSeatWorldPosition(sec, r, seatNum);
        const pB = getSeatWorldPosition(sec, r, seatNum + 1);
        tableTransforms.push({
          x: (pA.x + pB.x) * 0.5,
          y: pA.y,
          z: (pA.z + pB.z) * 0.5,
          yaw: pA.yawFacingRink,
        });
      }
    }
  }

  // Instanced warm recessed VIP ceiling downlight pucks
  const downlightGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 8));
  const downlightInst = new THREE.InstancedMesh(downlightGeo, vipDownlightMat, downlightPositions.length);
  downlightPositions.forEach((lp, i) => {
    dummy.position.set(lp.x, lp.y, lp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    downlightInst.setMatrixAt(i, dummy.matrix);
  });
  downlightInst.instanceMatrix.needsUpdate = true;
  downlightInst.computeBoundingSphere();
  root.add(downlightInst);

  // Instanced brushed-gold balustrade stanchions
  const stanchionGeo = track(new THREE.CylinderGeometry(0.032, 0.032, 0.82, 6));
  const stanchionInst = new THREE.InstancedMesh(stanchionGeo, vipGoldTrimMat, stanchionTransforms.length);
  stanchionTransforms.forEach((sp, i) => {
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    stanchionInst.setMatrixAt(i, dummy.matrix);
  });
  stanchionInst.instanceMatrix.needsUpdate = true;
  stanchionInst.computeBoundingSphere();
  root.add(stanchionInst);

  // Instanced VIP side cocktail tables (gold pedestal + dark marble top)
  const tblLegGeo = track(new THREE.CylinderGeometry(0.035, 0.08, 0.52, 8));
  const tblTopGeo = track(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 12));
  const tblLegInst = new THREE.InstancedMesh(tblLegGeo, vipGoldTrimMat, tableTransforms.length);
  const tblTopInst = new THREE.InstancedMesh(tblTopGeo, vipMarbleMat, tableTransforms.length);
  tableTransforms.forEach((tp, i) => {
    dummy.position.set(tp.x, tp.y + 0.26, tp.z);
    dummy.rotation.set(0, tp.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    tblLegInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tp.x, tp.y + 0.54, tp.z);
    dummy.updateMatrix();
    tblTopInst.setMatrixAt(i, dummy.matrix);
  });
  tblLegInst.instanceMatrix.needsUpdate = true;
  tblTopInst.instanceMatrix.needsUpdate = true;
  tblLegInst.computeBoundingSphere();
  tblTopInst.computeBoundingSphere();
  root.add(tblLegInst);
  root.add(tblTopInst);

  // Iconic Spotify Camp Nou double VIP glass hospitality ring between 2nd & 3rd tier
  const vipRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4d66,
      emissive: new THREE.Color(0xffe7ba),
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(TIER_CONFIGS.upper.innerOffset - 0.6, 14.95, TIER_CONFIGS.upper.innerOffset - 0.6, 16.05, 160)),
      vipRingMat
    )
  );
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(TIER_CONFIGS.upper.innerOffset - 0.22, 16.25, TIER_CONFIGS.upper.innerOffset - 0.22, 17.65, 160)),
      track(new THREE.MeshBasicMaterial({ map: ledTexUpper, side: THREE.DoubleSide }))
    )
  );

  // Subtle metallic fascia trim lines
  const trimMat = track(new THREE.MeshBasicMaterial({ color: 0x9aa6b5, side: THREE.DoubleSide }));
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(TIER_CONFIGS.club.innerOffset - 0.24, 8.48, TIER_CONFIGS.club.innerOffset - 0.04, 8.56, 160)),
      trimMat
    )
  );
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(TIER_CONFIGS.upper.innerOffset - 0.26, 16.12, TIER_CONFIGS.upper.innerOffset - 0.05, 16.25, 160)),
      trimMat
    )
  );

  // Warm aisle step strips marking section divisions
  const aisleMat = track(new THREE.MeshBasicMaterial({ color: 0xf7d06b }));
  const aisleGeo = track(new THREE.BoxGeometry(0.18, 0.08, 0.36));
  const aislePts: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (const sec of ARENA_SECTIONS) {
    if (sec.tier === 'vip') continue;
    const t = TIER_CONFIGS[sec.tier];
    for (let r = 0; r < t.rows; r += 2) {
      const p = sampleRoundedRect(t.innerOffset + r * t.rowDepth + 0.45, sec.sStart);
      aislePts.push({ x: p.x, y: t.baseY + r * t.rowRise + 0.06, z: p.z, yaw: Math.atan2(p.nx, p.nz) });
    }
  }
  const aisleInst = new THREE.InstancedMesh(aisleGeo, aisleMat, aislePts.length);
  aislePts.forEach((ap, i) => {
    dummy.position.set(ap.x, ap.y, ap.z);
    dummy.rotation.set(0, ap.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    aisleInst.setMatrixAt(i, dummy.matrix);
  });
  aisleInst.instanceMatrix.needsUpdate = true;
  aisleInst.computeBoundingSphere();
  root.add(aisleInst);

  // =========================================================
  // 4. FUTUR CAMP NOU / 2027 SMOOTH OVAL 3-LAYER OPEN-TERRACE EXTERIOR
  //    (3 cantilevered horizontal rings, glowing crimson/ivory slatted undersides,
  //     recessed glass galleries, diagonal exterior escalators & slender columns)
  // =========================================================
  const outerOffset = TIER_CONFIGS.upper.innerOffset + TIER_CONFIGS.upper.rows * TIER_CONFIGS.upper.rowDepth + 1.2;
  const roofY = TIER_CONFIGS.upper.baseY + TIER_CONFIGS.upper.rows * TIER_CONFIGS.upper.rowRise + 2.4;

  // Sleek football-stadium squircle exterior closely wrapping all 3 interior seating tiers
  const OVAL_CORE_RX = 86.2;
  const OVAL_CORE_RZ = 71.2;
  const OVAL_ROOF_RX = 94.6;
  const OVAL_ROOF_RZ = 79.6;

  // Inner upper back wall enclosing the top of the 3rd tier inside the bowl
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(outerOffset - 0.8, roofY - 3.6, outerOffset - 0.8, roofY, 160)),
      track(new THREE.MeshStandardMaterial({ color: 0x162030, roughness: 0.85, side: THREE.DoubleSide }))
    )
  );

  // Recessed smooth-oval smoked-glass concourse core with randomly illuminated warm & cool interior windows
  const facadeMat = track(
    new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: facadeTex,
      emissiveIntensity: 0.92,
      roughness: 0.28,
      metalness: 0.34,
      side: THREE.DoubleSide,
    })
  );
  root.add(
    new THREE.Mesh(
      track(createOvalBandGeometry(OVAL_CORE_RX, OVAL_CORE_RZ, -0.35, OVAL_CORE_RX + 0.5, OVAL_CORE_RZ + 0.5, roofY, 144)),
      facadeMat
    )
  );

  // Ground-level warm Barcelona travertine limestone plinth grounding the stadium cleanly onto the plaza
  const plinthMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb6afa2, roughness: 0.72, metalness: 0.06, side: THREE.DoubleSide })
  );
  root.add(
    new THREE.Mesh(
      track(createOvalBandGeometry(OVAL_CORE_RX + 2.3, OVAL_CORE_RZ + 2.3, -0.35, OVAL_CORE_RX + 1.9, OVAL_CORE_RZ + 1.9, 0.72, 144)),
      plinthMat
    )
  );
  root.add(
    new THREE.Mesh(
      track(createOvalBandGeometry(OVAL_CORE_RX - 0.2, OVAL_CORE_RZ - 0.2, 0.72, OVAL_CORE_RX + 1.9, OVAL_CORE_RZ + 1.9, 0.72, 144)),
      plinthMat
    )
  );

  // 3 Iconic Horizontal Cantilevered Promenade Rings in natural warm Barcelona off-white architectural limestone
  const whiteFasciaMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4cdc1,
      emissive: new THREE.Color(0xc4b2a6),
      emissiveIntensity: 0.14,
      roughness: 0.56,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  const terraceWalkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbcb5a8,
      roughness: 0.78,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );
  const soffitMat = track(
    new THREE.MeshStandardMaterial({
      map: soffitTex,
      emissive: new THREE.Color(0xff9ab8),
      emissiveMap: soffitTex,
      emissiveIntensity: 0.52,
      roughness: 0.54,
      metalness: 0.1,
      side: THREE.DoubleSide,
    })
  );
  const glassRailMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xcad6e8,
      transparent: true,
      opacity: 0.32,
      roughness: 0.14,
      metalness: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const handrailMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd0d8,
      roughness: 0.36,
      metalness: 0.56,
      side: THREE.DoubleSide,
    })
  );

  const exteriorTiers = [
    { y: 8.4, rx: 90.6, rz: 75.6, fasciaH: 1.0, soffitDrop: 1.08 },
    { y: 16.5, rx: 92.6, rz: 77.6, fasciaH: 1.06, soffitDrop: 1.18 },
    { y: 24.6, rx: 94.2, rz: 79.2, fasciaH: 1.12, soffitDrop: 1.28 },
  ];

  for (const tier of exteriorTiers) {
    // 1) Crisp horizontal bright-white/blush outer ring fascia (the 3 signature layers!)
    root.add(
      new THREE.Mesh(
        track(
          createOvalBandGeometry(
            tier.rx - 0.32,
            tier.rz - 0.32,
            tier.y - tier.fasciaH,
            tier.rx,
            tier.rz,
            tier.y,
            144
          )
        ),
        whiteFasciaMat
      )
    );

    // 2) Open-air horizontal promenade walkway deck
    root.add(
      new THREE.Mesh(
        track(
          createOvalBandGeometry(
            OVAL_CORE_RX - 0.1,
            OVAL_CORE_RZ - 0.1,
            tier.y,
            tier.rx,
            tier.rz,
            tier.y,
            144
          )
        ),
        terraceWalkMat
      )
    );

    // 3) Glowing slatted Blaugrana-crimson & pale-ivory soffit underside
    root.add(
      new THREE.Mesh(
        track(
          createOvalBandGeometry(
            OVAL_CORE_RX - 0.1,
            OVAL_CORE_RZ - 0.1,
            tier.y - tier.fasciaH - tier.soffitDrop,
            tier.rx - 0.3,
            tier.rz - 0.3,
            tier.y - tier.fasciaH,
            144,
            1
          )
        ),
        soffitMat
      )
    );

    // 4) Sleek glass safety balustrade + silver handrail around every level
    root.add(
      new THREE.Mesh(
        track(
          createOvalBandGeometry(
            tier.rx - 0.24,
            tier.rz - 0.24,
            tier.y + 0.02,
            tier.rx - 0.24,
            tier.rz - 0.24,
            tier.y + 1.12,
            144
          )
        ),
        glassRailMat
      )
    );
    root.add(
      new THREE.Mesh(
        track(
          createOvalBandGeometry(
            tier.rx - 0.35,
            tier.rz - 0.35,
            tier.y + 1.1,
            tier.rx - 0.15,
            tier.rz - 0.15,
            tier.y + 1.2,
            144
          )
        ),
        handrailMat
      )
    );
  }

  // 44 slender warm limestone-concrete structural columns rising cleanly through all 3 horizontal open decks
  const colCount = 44;
  const colGeo = track(new THREE.CylinderGeometry(0.4, 0.44, roofY + 0.2, 10));
  const colMat = track(
    new THREE.MeshStandardMaterial({ color: 0xc2bbb0, roughness: 0.56, metalness: 0.14 })
  );
  const colInst = new THREE.InstancedMesh(colGeo, colMat, colCount);
  for (let i = 0; i < colCount; i++) {
    const p = sampleOvalPerimeter(OVAL_CORE_RX + 1.85, OVAL_CORE_RZ + 1.85, i / colCount);
    dummy.position.set(p.x, (roofY - 0.35) / 2, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    colInst.setMatrixAt(i, dummy.matrix);
  }
  colInst.instanceMatrix.needsUpdate = true;
  colInst.computeBoundingSphere();
  root.add(colInst);

  // Iconic crisscrossing diagonal exterior escalators/stair flights visible inside the 3 open concourse levels (matching FUTUR CAMP NOU photo!)
  const escGeo = track(new THREE.BoxGeometry(11.2, 1.05, 1.55));
  const escMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a1e2a, roughness: 0.48, metalness: 0.55 })
  );
  const escSlots = 12;
  const escInst = new THREE.InstancedMesh(escGeo, escMat, escSlots * 2);
  let escIdx = 0;
  for (let i = 0; i < escSlots; i++) {
    const s = (i + 0.35) / escSlots;
    const p = sampleOvalPerimeter(OVAL_CORE_RX + 2.1, OVAL_CORE_RZ + 2.1, s);
    const tangentYaw = Math.atan2(p.tx, p.tz) - Math.PI / 2;

    // Level 1 -> Level 2 ascending diagonal flight
    dummy.position.set(p.x, 12.1, p.z);
    dummy.rotation.set(0, tangentYaw, 0.52);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    escInst.setMatrixAt(escIdx++, dummy.matrix);

    // Level 2 -> Level 3 criss-cross opposite diagonal flight
    dummy.position.set(p.x, 20.2, p.z);
    dummy.rotation.set(0, tangentYaw, -0.52);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    escInst.setMatrixAt(escIdx++, dummy.matrix);
  }
  escInst.instanceMatrix.needsUpdate = true;
  escInst.computeBoundingSphere();
  root.add(escInst);

  // Permanent sleek oval outer roof crown rim capping the 3 layers
  const roofCrownMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1c3a74,
      emissive: new THREE.Color(0x1f4999),
      emissiveIntensity: 0.38,
      roughness: 0.32,
      metalness: 0.42,
      side: THREE.DoubleSide,
    })
  );
  // Slatted glowing soffit underside under roof overhang
  root.add(
    new THREE.Mesh(
      track(
        createOvalBandGeometry(
          OVAL_CORE_RX + 0.2,
          OVAL_CORE_RZ + 0.2,
          roofY - 0.85,
          OVAL_ROOF_RX - 0.2,
          OVAL_ROOF_RZ - 0.2,
          roofY + 0.18,
          144
        )
      ),
      soffitMat
    )
  );
  // Outer curved blue metallic roof crown cap
  root.add(
    new THREE.Mesh(
      track(
        createOvalBandGeometry(
          OVAL_ROOF_RX - 0.2,
          OVAL_ROOF_RZ - 0.2,
          roofY + 0.14,
          OVAL_ROOF_RX,
          OVAL_ROOF_RZ,
          roofY + 1.35,
          144
        )
      ),
      roofCrownMat
    )
  );

  // Clean background-free 3D architectural exterior signage mounted on the Second Floor
  // fascia on BOTH long sides (South Tribuna & North Lateral)
  const secondFloorTier = exteriorTiers[1];
  const exteriorSkySignage = buildExteriorSkySignage({
    root,
    track,
    sampleOval: sampleOvalPerimeter,
    tierRx: secondFloorTier.rx,
    tierRz: secondFloorTier.rz,
    tierY: secondFloorTier.y,
    maxAnisotropy: maxAniso,
  });

  const roofOuterTex = track(createRoofOuterTexture(maxAniso));
  const roofInnerTex = track(createRoofInnerTexture(maxAniso));
  const blaugranaRimTex = track(createBlaugranaRimTexture(maxAniso));

  // Permanent blue outer roof collar bridging the 3rd-tier floodlight rim to the outer rim
  // Carries FUTUR CAMP NOU text + Barca & Spotify end logos even after the retractable canopy opens!
  const collarMat = track(
    new THREE.MeshStandardMaterial({
      map: roofOuterTex,
      emissive: new THREE.Color(0xc8e0ff),
      emissiveMap: roofOuterTex,
      emissiveIntensity: 0.42,
      roughness: 0.42,
      metalness: 0.24,
      side: THREE.DoubleSide,
    })
  );
  root.add(
    new THREE.Mesh(
      track(
        createRectToOvalCapGeometry(
          outerOffset - 2.6,
          roofY + 0.42,
          OVAL_ROOF_RX,
          OVAL_ROOF_RZ,
          roofY + 1.32,
          160
        )
      ),
      collarMat
    )
  );

  // Subtle glowing cool-white floodlight strip lining inner roof lip
  const floodStripMat = track(new THREE.MeshBasicMaterial({ color: 0xf4f8ff, side: THREE.DoubleSide }));
  root.add(
    new THREE.Mesh(
      track(createPerimeterBandGeometry(outerOffset - 2.9, roofY + 0.14, outerOffset - 2.5, roofY + 0.48, 160)),
      floodStripMat
    )
  );

  // =========================================================
  // 4B. RETRACTABLE "FUTUR CAMP NOU" ROOF CANOPY
  //     (Sleeker ~35% trimmed overhang revealing the full green pitch & lower stands from above -> opens on click!)
  // =========================================================
  const roofCoverGroup = new THREE.Group();
  root.add(roofCoverGroup);

  const ROOF_SEGS = 128;
  const ROOF_RIB_COUNT = 52;

  // Generous rounded-rectangle ("square radius") skylight opening revealing the pitch & inner stands from above
  const CLOSED_OCULUS_HX = 46.5;
  const CLOSED_OCULUS_HZ = 31.5;
  const CLOSED_OCULUS_CR = 10.5;
  const CLOSED_MID_RX = 69.5;
  const CLOSED_MID_RZ = 55.5;

  const OPEN_OCULUS_HX = 81.5;
  const OPEN_OCULUS_HZ = 66.5;
  const OPEN_OCULUS_CR = 31.0;
  const OPEN_MID_RX = 88.0;
  const OPEN_MID_RZ = 73.0;

  const updateBandFromSamplers = (
    geo: THREE.BufferGeometry,
    sampleInner: (s: number) => { x: number; z: number },
    yInner: number,
    sampleOuter: (s: number) => { x: number; z: number },
    yOuter: number,
    segments: number
  ) => {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= segments; i++) {
      const s = i / segments;
      const pBot = sampleInner(s);
      const pTop = sampleOuter(s);
      const idx = i * 2;
      pos.setXYZ(idx, pBot.x, yInner, pBot.z);
      pos.setXYZ(idx + 1, pTop.x, yOuter, pTop.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };

  // 1) Outer luminous FC Barcelona blue scalloped canopy carrying white "FUTUR CAMP NOU" + FCB & Spotify logos
  const outerCoverGeo = track(
    createOvalBandGeometry(
      CLOSED_MID_RX,
      CLOSED_MID_RZ,
      roofY + 2.95,
      OVAL_ROOF_RX,
      OVAL_ROOF_RZ,
      roofY + 1.38,
      ROOF_SEGS
    )
  );
  const outerCoverMat = track(
    new THREE.MeshStandardMaterial({
      map: roofOuterTex,
      emissive: new THREE.Color(0xc8e0ff),
      emissiveMap: roofOuterTex,
      emissiveIntensity: 0.46,
      roughness: 0.4,
      metalness: 0.22,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
    })
  );
  const outerCoverMesh = new THREE.Mesh(outerCoverGeo, outerCoverMat);
  roofCoverGroup.add(outerCoverMesh);

  // 2) Inner glowing pleated translucent Blaugrana tension canopy bridging rounded-rect oculus -> oval outer blue ring
  const innerCoverGeo = track(
    createOvalBandGeometry(
      CLOSED_OCULUS_HX,
      CLOSED_OCULUS_HZ,
      roofY + 2.1,
      CLOSED_MID_RX,
      CLOSED_MID_RZ,
      roofY + 2.95,
      ROOF_SEGS
    )
  );
  const innerCoverMat = track(
    new THREE.MeshStandardMaterial({
      map: roofInnerTex,
      emissive: new THREE.Color(0xffb8d0),
      emissiveMap: roofInnerTex,
      emissiveIntensity: 0.56,
      roughness: 0.44,
      metalness: 0.08,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const innerCoverMesh = new THREE.Mesh(innerCoverGeo, innerCoverMat);
  innerCoverMesh.renderOrder = 2;
  roofCoverGroup.add(innerCoverMesh);

  // 3) Warm architectural off-white rounded-rectangle ("square radius") oculus compression ring
  const oculusRingGeo = track(
    createOvalBandGeometry(
      CLOSED_OCULUS_HX - 1.0,
      CLOSED_OCULUS_HZ - 0.9,
      roofY + 1.94,
      CLOSED_OCULUS_HX + 0.8,
      CLOSED_OCULUS_HZ + 0.7,
      roofY + 2.2,
      ROOF_SEGS
    )
  );
  const oculusRingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdcd6cb,
      emissive: new THREE.Color(0x9fb0c8),
      emissiveIntensity: 0.22,
      roughness: 0.44,
      metalness: 0.24,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
    })
  );
  const oculusRingMesh = new THREE.Mesh(oculusRingGeo, oculusRingMat);
  roofCoverGroup.add(oculusRingMesh);

  // 4) Iconic 360-degree inner Blaugrana sky-halo LED screen hugging the rounded-rectangle oculus
  const oculusLedGeo = track(
    createOvalBandGeometry(
      CLOSED_OCULUS_HX - 0.85,
      CLOSED_OCULUS_HZ - 0.78,
      roofY + 0.62,
      CLOSED_OCULUS_HX - 0.85,
      CLOSED_OCULUS_HZ - 0.78,
      roofY + 1.96,
      ROOF_SEGS,
      2
    )
  );
  const oculusLedMat = track(
    new THREE.MeshBasicMaterial({
      map: ledTexClub,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
    })
  );
  const oculusLedMesh = new THREE.Mesh(oculusLedGeo, oculusLedMat);
  roofCoverGroup.add(oculusLedMesh);

  // 5) Subtle illuminated Blaugrana crimson-and-blue accent rim along the sleek oval roof cornice
  const blaugranaRimGeo = track(
    createOvalBandGeometry(
      OVAL_ROOF_RX - 0.12,
      OVAL_ROOF_RZ - 0.12,
      roofY - 0.25,
      OVAL_ROOF_RX + 0.08,
      OVAL_ROOF_RZ + 0.08,
      roofY + 0.45,
      ROOF_SEGS
    )
  );
  const blaugranaRimMat = track(
    new THREE.MeshBasicMaterial({
      map: blaugranaRimTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
  );
  const blaugranaRimMesh = new THREE.Mesh(blaugranaRimGeo, blaugranaRimMat);
  root.add(blaugranaRimMesh);

  // 6) 52 3D radial structural truss ribs spanning smoothly from the rounded-rect oculus to the oval outer rim
  const roofRibGeo = track(new THREE.BoxGeometry(0.22, 0.18, 1));
  const roofRibMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4cec4,
      emissive: new THREE.Color(0x506896),
      emissiveIntensity: 0.2,
      roughness: 0.42,
      metalness: 0.42,
      transparent: true,
      opacity: 0.9,
    })
  );
  const roofRibsInst = new THREE.InstancedMesh(roofRibGeo, roofRibMat, ROOF_RIB_COUNT);
  roofCoverGroup.add(roofRibsInst);

  const roofRibStart = new THREE.Vector3();
  const roofRibEnd = new THREE.Vector3();
  const roofRibMid = new THREE.Vector3();
  const roofRibDir = new THREE.Vector3();
  const roofRibQuat = new THREE.Quaternion();
  const zAxisVec = new THREE.Vector3(0, 0, 1);

  const applyRoofState = (progress: number) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    if (p >= 0.999) {
      roofCoverGroup.visible = false;
      return;
    }
    roofCoverGroup.visible = true;

    const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const ocHx = THREE.MathUtils.lerp(CLOSED_OCULUS_HX, OPEN_OCULUS_HX, ease);
    const ocHz = THREE.MathUtils.lerp(CLOSED_OCULUS_HZ, OPEN_OCULUS_HZ, ease);
    const ocCr = THREE.MathUtils.lerp(CLOSED_OCULUS_CR, OPEN_OCULUS_CR, ease);
    const midRx = THREE.MathUtils.lerp(CLOSED_MID_RX, OPEN_MID_RX, ease);
    const midRz = THREE.MathUtils.lerp(CLOSED_MID_RZ, OPEN_MID_RZ, ease);

    const yOculus = THREE.MathUtils.lerp(roofY + 2.1, roofY + 1.25, ease);
    const yMid = THREE.MathUtils.lerp(roofY + 2.95, roofY + 1.36, ease);
    const yRim = THREE.MathUtils.lerp(roofY + 1.38, roofY + 1.32, ease);

    updateBandFromSamplers(
      outerCoverGeo,
      (s) => sampleOvalPerimeter(midRx, midRz, s),
      yMid,
      (s) => sampleOvalPerimeter(OVAL_ROOF_RX, OVAL_ROOF_RZ, s),
      yRim,
      ROOF_SEGS
    );
    updateBandFromSamplers(
      innerCoverGeo,
      (s) => sampleRoundedRectDims(ocHx, ocHz, ocCr, s),
      yOculus,
      (s) => sampleOvalPerimeter(midRx, midRz, s),
      yMid,
      ROOF_SEGS
    );
    updateBandFromSamplers(
      oculusRingGeo,
      (s) => sampleRoundedRectDims(ocHx - 1.0, ocHz - 0.9, Math.max(2.0, ocCr - 0.6), s),
      yOculus - 0.16,
      (s) => sampleRoundedRectDims(ocHx + 0.8, ocHz + 0.7, ocCr + 0.5, s),
      yOculus + 0.1,
      ROOF_SEGS
    );
    updateBandFromSamplers(
      oculusLedGeo,
      (s) => sampleRoundedRectDims(ocHx - 0.85, ocHz - 0.78, Math.max(2.0, ocCr - 0.5), s),
      yOculus - 1.48,
      (s) => sampleRoundedRectDims(ocHx - 0.85, ocHz - 0.78, Math.max(2.0, ocCr - 0.5), s),
      yOculus - 0.14,
      ROOF_SEGS
    );

    for (let i = 0; i < ROOF_RIB_COUNT; i++) {
      const s = i / ROOF_RIB_COUNT;
      const pIn = sampleRoundedRectDims(ocHx, ocHz, ocCr, s);
      const pOut = sampleOvalPerimeter(OVAL_ROOF_RX - 0.4, OVAL_ROOF_RZ - 0.4, s);
      roofRibStart.set(pIn.x, yOculus + 0.1, pIn.z);
      roofRibEnd.set(pOut.x, yRim + 0.1, pOut.z);
      roofRibMid.addVectors(roofRibStart, roofRibEnd).multiplyScalar(0.5);
      roofRibDir.subVectors(roofRibEnd, roofRibStart);
      const len = Math.max(0.2, roofRibDir.length());
      roofRibDir.divideScalar(len);
      roofRibQuat.setFromUnitVectors(zAxisVec, roofRibDir);
      dummy.position.copy(roofRibMid);
      dummy.quaternion.copy(roofRibQuat);
      dummy.scale.set(1, 1, len);
      dummy.updateMatrix();
      roofRibsInst.setMatrixAt(i, dummy.matrix);
    }
    roofRibsInst.instanceMatrix.needsUpdate = true;

    const fade = ease < 0.74 ? 1 : Math.max(0, 1 - (ease - 0.74) / 0.26);
    outerCoverMat.opacity = fade;
    innerCoverMat.opacity = 0.92 * fade;
    oculusRingMat.opacity = fade;
    oculusLedMat.opacity = 0.96 * fade;
    roofRibMat.opacity = 0.9 * fade;
  };

  let roofTargetOpen = false;
  let roofProgress = 0;
  let lastAppliedRoofProgress = -1;
  const ROOF_OPEN_DURATION = 1.45;

  const setRoofOpen = (open: boolean) => {
    roofTargetOpen = open;
  };

  updateRoofAnim = (dt: number) => {
    const target = roofTargetOpen ? 1 : 0;
    if (Math.abs(roofProgress - target) > 0.0005) {
      const step = dt / ROOF_OPEN_DURATION;
      if (roofProgress < target) {
        roofProgress = Math.min(target, roofProgress + step);
      } else {
        roofProgress = Math.max(target, roofProgress - step);
      }
    } else {
      roofProgress = target;
    }
    if (Math.abs(roofProgress - lastAppliedRoofProgress) > 0.0004) {
      applyRoofState(roofProgress);
      lastAppliedRoofProgress = roofProgress;
    }
  };
  applyRoofState(0);
  lastAppliedRoofProgress = 0;

  // =========================================================
  // 4B. ATMOSPHERIC STADIUM WEATHER (LIGHT RAIN & LIGHT SNOW)
  // =========================================================
  // Fully GPU-driven, canopy-aware weather particles (zero per-frame CPU allocations!)
  let weatherTargetMode: WeatherMode = 'clear';
  let rainBlend = 0;
  let snowBlend = 0;

  const setWeatherMode = (mode: WeatherMode) => {
    weatherTargetMode = mode;
  };

  const weatherTimeUniform = { value: 0 };
  const weatherRoofOpenUniform = { value: 0 };
  const weatherDayUniform = { value: 0 };
  const rainOpacityUniform = { value: 0 };
  const snowOpacityUniform = { value: 0 };

  // 1) Delicate Floodlit Light Rain Streaks (THREE.LineSegments — 1 single draw call)
  const RAIN_DROP_COUNT = 1550;
  const rainOrigins = new Float32Array(RAIN_DROP_COUNT * 2 * 3);
  const rainParams = new Float32Array(RAIN_DROP_COUNT * 2 * 4); // speed, length, windX, windZ
  const rainEnds = new Float32Array(RAIN_DROP_COUNT * 2); // 0 = bottom head, 1 = top tail

  let wSeed = 48271;
  const nextWeatherRand = () => {
    wSeed = (wSeed * 16807) % 2147483647;
    return (wSeed - 1) / 2147483646;
  };

  for (let i = 0; i < RAIN_DROP_COUNT; i++) {
    // Concentrate ~58% inside the stadium bowl & pitch, ~42% across the immediate exterior skyline
    const insideBowl = i < RAIN_DROP_COUNT * 0.58;
    const rx = insideBowl ? (nextWeatherRand() - 0.5) * 116 : (nextWeatherRand() - 0.5) * 210;
    const rz = insideBowl ? (nextWeatherRand() - 0.5) * 88 : (nextWeatherRand() - 0.5) * 175;
    const ry = nextWeatherRand() * 76;

    const speed = 21.0 + nextWeatherRand() * 9.5;
    const streakLen = 1.45 + nextWeatherRand() * 0.95;
    const windX = 2.0 + (nextWeatherRand() - 0.5) * 0.9;
    const windZ = 0.75 + (nextWeatherRand() - 0.5) * 0.6;

    for (let end = 0; end < 2; end++) {
      const vIdx = i * 2 + end;
      rainOrigins[vIdx * 3] = rx;
      rainOrigins[vIdx * 3 + 1] = ry;
      rainOrigins[vIdx * 3 + 2] = rz;

      rainParams[vIdx * 4] = speed;
      rainParams[vIdx * 4 + 1] = streakLen;
      rainParams[vIdx * 4 + 2] = windX;
      rainParams[vIdx * 4 + 3] = windZ;

      rainEnds[vIdx] = end;
    }
  }

  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainOrigins, 3));
  rainGeo.setAttribute('aRainParam', new THREE.BufferAttribute(rainParams, 4));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEnds, 1));

  const rainMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: weatherTimeUniform,
        uRoofOpen: weatherRoofOpenUniform,
        uDayFactor: weatherDayUniform,
        uIntensity: rainOpacityUniform,
        uRoofY: { value: roofY + 0.6 },
        uRoofRx: { value: OVAL_ROOF_RX - 2.0 },
        uRoofRz: { value: OVAL_ROOF_RZ - 2.0 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec4 aRainParam;
        attribute float aEnd;
        uniform float uTime;
        uniform float uRoofOpen;
        uniform float uRoofY;
        uniform float uRoofRx;
        uniform float uRoofRz;
        varying float vAlpha;
        varying float vEnd;

        void main() {
          float fallSpan = 76.0;
          float speed = aRainParam.x;
          float streakLen = aRainParam.y;
          float windX = aRainParam.z;
          float windZ = aRainParam.w;

          float y = mod(position.y - uTime * speed, fallSpan) + 0.18;
          float fallDist = fallSpan - y;
          float x = position.x + windX * (fallDist * 0.048);
          float z = position.z + windZ * (fallDist * 0.048);

          // Offset tail vertex back up along the raindrop trajectory
          vec3 headPos = vec3(x, y, z);
          vec3 tailOffset = normalize(vec3(-windX, speed * 0.34, -windZ)) * streakLen;
          vec3 worldPos = headPos + tailOffset * aEnd;

          // Respect closed retractable stadium canopy: mask raindrops under the closed roof footprint
          float ovalNorm = (worldPos.x * worldPos.x) / (uRoofRx * uRoofRx)
                         + (worldPos.z * worldPos.z) / (uRoofRz * uRoofRz);
          float underRoof = (1.0 - smoothstep(0.84, 1.02, ovalNorm))
                          * (1.0 - smoothstep(uRoofY - 1.5, uRoofY + 2.5, worldPos.y));
          float canopyMask = 1.0 - underRoof * (1.0 - uRoofOpen);

          float groundFade = smoothstep(0.18, 2.2, worldPos.y);
          float topFade = 1.0 - smoothstep(66.0, 76.0, worldPos.y);
          vAlpha = groundFade * topFade * canopyMask;
          vEnd = aEnd;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uIntensity;
        uniform float uDayFactor;
        varying float vAlpha;
        varying float vEnd;

        void main() {
          float taper = mix(1.0, 0.14, vEnd);
          float alpha = vAlpha * taper * uIntensity * mix(0.27, 0.21, uDayFactor);
          if (alpha < 0.004) discard;
          vec3 nightTint = vec3(0.76, 0.88, 1.0);
          vec3 dayTint = vec3(0.86, 0.92, 0.98);
          vec3 col = mix(nightTint, dayTint, uDayFactor);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );

  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  root.add(rainLines);

  // 2) Gentle Drifting Light Snowflakes (THREE.Points — 1 single draw call)
  const SNOW_FLAKE_COUNT = 1350;
  const snowOrigins = new Float32Array(SNOW_FLAKE_COUNT * 3);
  const snowParams = new Float32Array(SNOW_FLAKE_COUNT * 4); // fallSpeed, swayAmp, swayFreq, phase
  const snowSizes = new Float32Array(SNOW_FLAKE_COUNT);

  for (let i = 0; i < SNOW_FLAKE_COUNT; i++) {
    const insideBowl = i < SNOW_FLAKE_COUNT * 0.62;
    snowOrigins[i * 3] = insideBowl ? (nextWeatherRand() - 0.5) * 118 : (nextWeatherRand() - 0.5) * 215;
    snowOrigins[i * 3 + 1] = nextWeatherRand() * 76;
    snowOrigins[i * 3 + 2] = insideBowl ? (nextWeatherRand() - 0.5) * 90 : (nextWeatherRand() - 0.5) * 180;

    snowParams[i * 4] = 2.0 + nextWeatherRand() * 1.7;        // slow peaceful snowfall
    snowParams[i * 4 + 1] = 0.9 + nextWeatherRand() * 1.5;    // gentle horizontal drift amplitude
    snowParams[i * 4 + 2] = 0.45 + nextWeatherRand() * 0.65;  // drift frequency
    snowParams[i * 4 + 3] = nextWeatherRand() * Math.PI * 2;  // phase

    snowSizes[i] = 1.65 + nextWeatherRand() * 1.85;
  }

  const snowGeo = track(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowOrigins, 3));
  snowGeo.setAttribute('aSnowParam', new THREE.BufferAttribute(snowParams, 4));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));

  const snowMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: weatherTimeUniform,
        uRoofOpen: weatherRoofOpenUniform,
        uDayFactor: weatherDayUniform,
        uIntensity: snowOpacityUniform,
        uRoofY: { value: roofY + 0.6 },
        uRoofRx: { value: OVAL_ROOF_RX - 2.0 },
        uRoofRz: { value: OVAL_ROOF_RZ - 2.0 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec4 aSnowParam;
        attribute float aSize;
        uniform float uTime;
        uniform float uRoofOpen;
        uniform float uRoofY;
        uniform float uRoofRx;
        uniform float uRoofRz;
        varying float vAlpha;
        varying float vTwinkle;

        void main() {
          float fallSpan = 76.0;
          float speed = aSnowParam.x;
          float swayAmp = aSnowParam.y;
          float swayFreq = aSnowParam.z;
          float phase = aSnowParam.w;

          float y = mod(position.y - uTime * speed, fallSpan) + 0.22;
          float driftX = sin(uTime * swayFreq + phase) * swayAmp
                       + cos(uTime * swayFreq * 0.52 + phase * 1.7) * (swayAmp * 0.45);
          float driftZ = cos(uTime * swayFreq * 0.85 + phase * 1.3) * swayAmp;

          vec3 worldPos = vec3(position.x + driftX, y, position.z + driftZ);

          // Respect closed retractable stadium canopy
          float ovalNorm = (worldPos.x * worldPos.x) / (uRoofRx * uRoofRx)
                         + (worldPos.z * worldPos.z) / (uRoofRz * uRoofRz);
          float underRoof = (1.0 - smoothstep(0.84, 1.02, ovalNorm))
                          * (1.0 - smoothstep(uRoofY - 1.5, uRoofY + 2.5, worldPos.y));
          float canopyMask = 1.0 - underRoof * (1.0 - uRoofOpen);

          float groundFade = smoothstep(0.22, 2.4, worldPos.y);
          float topFade = 1.0 - smoothstep(66.0, 76.0, worldPos.y);
          vAlpha = groundFade * topFade * canopyMask;
          vTwinkle = 0.78 + 0.22 * sin(uTime * 2.6 + phase * 4.0);

          vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float persp = aSize * (155.0 / max(-mvPosition.z, 1.0));
          gl_PointSize = clamp(persp, 1.5, 5.2);
        }
      `,
      fragmentShader: `
        uniform float uIntensity;
        uniform float uDayFactor;
        varying float vAlpha;
        varying float vTwinkle;

        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          float softDisc = smoothstep(0.5, 0.08, dist);
          float alpha = softDisc * vAlpha * vTwinkle * uIntensity * mix(0.68, 0.56, uDayFactor);
          if (alpha < 0.005) discard;
          vec3 col = mix(vec3(0.92, 0.96, 1.0), vec3(0.98, 0.99, 1.0), uDayFactor);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );

  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  root.add(snowPoints);

  updateWeather = (elapsedSec: number, dt: number) => {
    const safeDt = Math.min(dt, 0.08);
    const targetRain = weatherTargetMode === 'rain' ? 1.0 : 0.0;
    const targetSnow = weatherTargetMode === 'snow' ? 1.0 : 0.0;
    const damp = Math.min(1, safeDt * 2.2);

    rainBlend += (targetRain - rainBlend) * damp;
    snowBlend += (targetSnow - snowBlend) * damp;
    if (Math.abs(targetRain - rainBlend) < 0.002) rainBlend = targetRain;
    if (Math.abs(targetSnow - snowBlend) < 0.002) snowBlend = targetSnow;

    weatherTimeUniform.value = elapsedSec;
    weatherRoofOpenUniform.value = roofProgress;
    weatherDayUniform.value = dayFactor;
    rainOpacityUniform.value = rainBlend;
    snowOpacityUniform.value = snowBlend;

    rainLines.visible = rainBlend > 0.005;
    snowPoints.visible = snowBlend > 0.005;

    // Subtle damp pitch sheen during light rain (reflects Camp Nou floodlights nicely)
    const targetRoughness = 0.92 - rainBlend * 0.28 * roofProgress - snowBlend * 0.05 * roofProgress;
    if (Math.abs(pitchMat.roughness - targetRoughness) > 0.002) {
      pitchMat.roughness = targetRoughness;
    }
  };

  // Full-stadium oval invisible click proxy (layer 3) so clicking ANYWHERE on the covered stadium opens the roof!
  const roofHitMat = track(new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  const roofHitMeshes: THREE.Mesh[] = [];
  const roofTopHitMesh = new THREE.Mesh(
    track(createOvalBandGeometry(1.0, 0.8, roofY + 2.4, OVAL_ROOF_RX + 1.4, OVAL_ROOF_RZ + 1.4, roofY + 1.4, 64)),
    roofHitMat
  );
  roofTopHitMesh.layers.set(3);
  root.add(roofTopHitMesh);
  roofHitMeshes.push(roofTopHitMesh);

  const roofWallHitMesh = new THREE.Mesh(
    track(createOvalBandGeometry(OVAL_ROOF_RX + 0.5, OVAL_ROOF_RZ + 0.5, 0, OVAL_ROOF_RX + 0.8, OVAL_ROOF_RZ + 0.8, roofY + 1.5, 64)),
    roofHitMat
  );
  roofWallHitMesh.layers.set(3);
  root.add(roofWallHitMesh);
  roofHitMeshes.push(roofWallHitMesh);

  // Continuous 360-degree connected stadium LED floodlight ring hugging the entire inner upper rim
  const ringLedCanvas = document.createElement('canvas');
  ringLedCanvas.width = 512;
  ringLedCanvas.height = 128;
  const rlCtx = ringLedCanvas.getContext('2d');
  if (rlCtx) {
    // Smooth bright continuous LED light bar core with subtle diode matrix texture
    const bgGrad = rlCtx.createLinearGradient(0, 0, 0, 128);
    bgGrad.addColorStop(0.0, '#182438');
    bgGrad.addColorStop(0.14, '#cce4ff');
    bgGrad.addColorStop(0.5, '#ffffff');
    bgGrad.addColorStop(0.86, '#cce4ff');
    bgGrad.addColorStop(1.0, '#182438');
    rlCtx.fillStyle = bgGrad;
    rlCtx.fillRect(0, 0, 512, 128);

    // Fine repeating LED module dividers & luminous spots so the continuous ring reads as high-output stadium LEDs
    for (let col = 0; col < 16; col++) {
      const cx = (col + 0.5) * 32;
      for (let row = 0; row < 3; row++) {
        const cy = 28 + row * 36;
        const g = rlCtx.createRadialGradient(cx, cy, 2, cx, cy, 18);
        g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
        g.addColorStop(0.55, 'rgba(238,248,255,0.92)');
        g.addColorStop(1.0, 'rgba(180,218,255,0.0)');
        rlCtx.fillStyle = g;
        rlCtx.fillRect(cx - 18, cy - 18, 36, 36);
      }
      // Ultra-subtle module seam
      rlCtx.fillStyle = 'rgba(22, 36, 58, 0.24)';
      rlCtx.fillRect(col * 32, 0, 1.5, 128);
    }
  }
  const ringLedTex = track(new THREE.CanvasTexture(ringLedCanvas));
  ringLedTex.colorSpace = THREE.SRGBColorSpace;
  ringLedTex.wrapS = THREE.RepeatWrapping;
  ringLedTex.wrapT = THREE.ClampToEdgeWrapping;
  ringLedTex.anisotropy = maxAniso;

  const ringGlowCanvas = document.createElement('canvas');
  ringGlowCanvas.width = 64;
  ringGlowCanvas.height = 128;
  const rgCtx = ringGlowCanvas.getContext('2d');
  if (rgCtx) {
    const gg = rgCtx.createLinearGradient(0, 0, 0, 128);
    gg.addColorStop(0.0, 'rgba(165,212,255,0.0)');
    gg.addColorStop(0.28, 'rgba(218,238,255,0.42)');
    gg.addColorStop(0.50, 'rgba(255,255,255,0.88)');
    gg.addColorStop(0.72, 'rgba(218,238,255,0.42)');
    gg.addColorStop(1.0, 'rgba(165,212,255,0.0)');
    rgCtx.fillStyle = gg;
    rgCtx.fillRect(0, 0, 64, 128);
  }
  const ringGlowTex = track(new THREE.CanvasTexture(ringGlowCanvas));
  ringGlowTex.colorSpace = THREE.SRGBColorSpace;

  const FLOOD_RING_SEGS = 144;
  const floodRingHousingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x162032,
      roughness: 0.42,
      metalness: 0.68,
      side: THREE.DoubleSide,
    })
  );
  // Sleek continuous upper gantry rail & back hood holding the 360° connected floodlight ring
  root.add(
    new THREE.Mesh(
      track(
        createPerimeterBandGeometry(
          outerOffset - 3.05,
          roofY + 0.62,
          outerOffset - 1.55,
          roofY + 0.72,
          FLOOD_RING_SEGS
        )
      ),
      floodRingHousingMat
    )
  );
  root.add(
    new THREE.Mesh(
      track(
        createPerimeterBandGeometry(
          outerOffset - 1.55,
          roofY - 0.12,
          outerOffset - 1.55,
          roofY + 0.72,
          FLOOD_RING_SEGS
        )
      ),
      floodRingHousingMat
    )
  );

  // Continuous 360° connected glowing stadium LED floodlight band angled smoothly inward toward the pitch
  const floodRingLightGeo = track(
    createPerimeterBandGeometry(
      outerOffset - 2.98,
      roofY - 0.18,
      outerOffset - 1.98,
      roofY + 0.64,
      FLOOD_RING_SEGS,
      44
    )
  );
  const floodRingLightMat = track(
    new THREE.MeshBasicMaterial({
      map: ringLedTex,
      color: 0xffffff,
      side: THREE.DoubleSide,
    })
  );
  root.add(new THREE.Mesh(floodRingLightGeo, floodRingLightMat));

  // Continuous 360° soft luminous bloom band wrapping the connected floodlight ring
  const floodRingGlowGeo = track(
    createPerimeterBandGeometry(
      outerOffset - 3.45,
      roofY - 0.65,
      outerOffset - 1.65,
      roofY + 0.95,
      FLOOD_RING_SEGS
    )
  );
  const floodRingGlowMat = track(
    new THREE.MeshBasicMaterial({
      map: ringGlowTex,
      color: 0xe6f3ff,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const floodRingGlowMesh = new THREE.Mesh(floodRingGlowGeo, floodRingGlowMat);
  floodRingGlowMesh.renderOrder = 3;
  root.add(floodRingGlowMesh);

  // Smooth Day <-> Night material, texture & fixture adaptation across the entire stadium, plaza & cityscape
  const _colNightRoad = new THREE.Color(0x1a202d);
  const _colDayRoad = new THREE.Color(0x3a404a);
  const _colNightCurb = new THREE.Color(0x3b4252);
  const _colDayCurb = new THREE.Color(0x948c7e);
  const _colNightDash = new THREE.Color(0x7c869a);
  const _colDayDash = new THREE.Color(0xd2d6de);
  const _colNightPole = new THREE.Color(0x202736);
  const _colDayPole = new THREE.Color(0x5d6673);
  const _colNightLeaf = new THREE.Color(0x264432);
  const _colDayLeaf = new THREE.Color(0x6b9a5c);
  const _colNightTrunk = new THREE.Color(0x3b2c22);
  const _colDayTrunk = new THREE.Color(0x594232);
  const _colNightRoof = new THREE.Color(0x141b27);
  const _colDayRoof = new THREE.Color(0x7c5440);
  const _colNightCrown = new THREE.Color(0x1c2536);
  const _colDayCrown = new THREE.Color(0x8c8478);
  const _colNightPalauRoof = new THREE.Color(0x2a364c);
  const _colDayPalauRoof = new THREE.Color(0x9ea5ae);
  const _colNightHills = new THREE.Color(0x162238);
  const _colDayHills = new THREE.Color(0x5d7a6c);
  const _colNightBeacon = new THREE.Color(0xff2b38);
  const _colDayBeacon = new THREE.Color(0x6e2b30);
  const _colNightBulb = new THREE.Color(0xffe4ad);
  const _colDayBulb = new THREE.Color(0x8c96a2);
  const _colNightHead = new THREE.Color(0xfff5cc);
  const _colDayHead = new THREE.Color(0xa6b2be);
  const _colNightTail = new THREE.Color(0xff2f3b);
  const _colDayTail = new THREE.Color(0x6e1f26);
  const _colNightFlood = new THREE.Color(0xffffff);
  const _colDayFlood = new THREE.Color(0x747f8e);
  const _colNightStrip = new THREE.Color(0xf4f8ff);
  const _colDayStrip = new THREE.Color(0x7e8794);
  const _colNightSoffitEmissive = new THREE.Color(0xff9ab8);
  const _colDaySoffitEmissive = new THREE.Color(0x000000);
  const _colNightFascia = new THREE.Color(0xd4cdc1);
  const _colDayFascia = new THREE.Color(0xada699);
  const _colNightWalk = new THREE.Color(0xbcb5a8);
  const _colDayWalk = new THREE.Color(0x8c8578);
  const _colNightPlinth = new THREE.Color(0xb6afa2);
  const _colDayPlinth = new THREE.Color(0x8a8376);
  const _colNightCol = new THREE.Color(0xc2bbb0);
  const _colDayCol = new THREE.Color(0x968f83);
  const _colNightOculus = new THREE.Color(0xdcd6cb);
  const _colDayOculus = new THREE.Color(0xb4aea2);
  const _colNightRib = new THREE.Color(0xd4cec4);
  const _colDayRib = new THREE.Color(0x9e988e);

  let appliedDayMaps = false;

  applyTimeOfDayMaterials = (df: number) => {
    const nf = 1 - df;
    const useDayMaps = df >= 0.45;
    if (useDayMaps !== appliedDayMaps) {
      appliedDayMaps = useDayMaps;
      if (useDayMaps) ensureDayTextures();

      groundMat.map = useDayMaps ? dayGroundTex : groundTex;
      groundMat.needsUpdate = true;

      bldgWallMat.map = useDayMaps ? dayCityWinTex : cityWinTex;
      bldgWallMat.emissiveMap = useDayMaps ? null : cityWinTex;
      bldgWallMat.needsUpdate = true;

      towerWallMat.map = useDayMaps ? dayTowerWinTex : towerWinTex;
      towerWallMat.emissiveMap = useDayMaps ? null : towerWinTex;
      towerWallMat.needsUpdate = true;

      palauGlassMat.map = useDayMaps ? dayTowerWinTex : towerWinTex;
      palauGlassMat.emissiveMap = useDayMaps ? null : towerWinTex;
      palauGlassMat.needsUpdate = true;

      facadeMat.map = useDayMaps ? dayFacadeTex : facadeTex;
      facadeMat.emissiveMap = useDayMaps ? null : facadeTex;
      facadeMat.needsUpdate = true;

      soffitMat.map = useDayMaps ? daySoffitTex : soffitTex;
      soffitMat.emissiveMap = useDayMaps ? null : soffitTex;
      soffitMat.needsUpdate = true;

      innerCoverMat.map = useDayMaps ? dayRoofInnerTex : roofInnerTex;
      innerCoverMat.emissiveMap = useDayMaps ? null : roofInnerTex;
      innerCoverMat.needsUpdate = true;
    }

    roadMat.color.lerpColors(_colNightRoad, _colDayRoad, df);
    curbMat.color.lerpColors(_colNightCurb, _colDayCurb, df);
    dashMat.color.lerpColors(_colNightDash, _colDayDash, df);
    dashMat.opacity = 0.42 * nf + 0.62 * df;
    poleMat.color.lerpColors(_colNightPole, _colDayPole, df);
    leafMat.color.lerpColors(_colNightLeaf, _colDayLeaf, df);
    trunkMat.color.lerpColors(_colNightTrunk, _colDayTrunk, df);
    bldgRoofMat.color.lerpColors(_colNightRoof, _colDayRoof, df);
    bldgCrownMat.color.lerpColors(_colNightCrown, _colDayCrown, df);
    palauRoofMat.color.lerpColors(_colNightPalauRoof, _colDayPalauRoof, df);
    palauRoofMat.emissiveIntensity = 0.18 * nf;
    palauGlassMat.emissiveIntensity = 0.52 * nf;
    palauAccentMat.emissiveIntensity = 0.52 * nf + 0.05 * df;
    bldgWallMat.emissiveIntensity = 0.46 * nf;
    towerWallMat.emissiveIntensity = 0.66 * nf;
    hillsMat.color.lerpColors(_colNightHills, _colDayHills, df);
    beaconMat.color.lerpColors(_colNightBeacon, _colDayBeacon, df);
    hillLightsMat.opacity = 0.72 * nf;
    hillLightsPoints.visible = nf > 0.04;
    distLampPools.visible = nf > 0.04;
    bulbMat.color.lerpColors(_colNightBulb, _colDayBulb, df);
    headLightMat.color.lerpColors(_colNightHead, _colDayHead, df);
    tailLightMat.color.lerpColors(_colNightTail, _colDayTail, df);
    poolMat.opacity = 0.52 * nf;
    beamMat.opacity = 0.38 * nf;
    plazaRaysMat.opacity = 0.50 * nf;
    plazaRaysMesh.visible = nf > 0.02;
    fwPoints.visible = nf > 0.14;

    whiteFasciaMat.color.lerpColors(_colNightFascia, _colDayFascia, df);
    terraceWalkMat.color.lerpColors(_colNightWalk, _colDayWalk, df);
    plinthMat.color.lerpColors(_colNightPlinth, _colDayPlinth, df);
    colMat.color.lerpColors(_colNightCol, _colDayCol, df);
    oculusRingMat.color.lerpColors(_colNightOculus, _colDayOculus, df);
    roofRibMat.color.lerpColors(_colNightRib, _colDayRib, df);

    facadeMat.emissiveIntensity = 0.62 * nf;
    soffitMat.emissive.lerpColors(_colNightSoffitEmissive, _colDaySoffitEmissive, df);
    soffitMat.emissiveIntensity = 0.30 * nf;
    whiteFasciaMat.emissiveIntensity = 0.06 * nf;
    outerCoverMat.emissiveIntensity = 0.22 * nf;
    collarMat.emissiveIntensity = 0.22 * nf;
    innerCoverMat.emissiveIntensity = 0.24 * nf;
    oculusRingMat.emissiveIntensity = 0.10 * nf;
    roofRibMat.emissiveIntensity = 0.10 * nf;
    roofCrownMat.emissiveIntensity = 0.20 * nf;
    blaugranaRimMat.opacity = 0.72 * nf + 0.22 * df;

    floodStripMat.color.lerpColors(_colNightStrip, _colDayStrip, df);
    floodRingLightMat.color.lerpColors(_colNightFlood, _colDayFlood, df);
    floodRingGlowMat.opacity = 0.28 * nf;
    floodRingGlowMesh.visible = nf > 0.02;

    vipCounterWallMat.emissiveIntensity = 0.55 * nf + 0.14 * df;
    vipFasciaMat.emissiveIntensity = 0.42 * nf + 0.08 * df;
    vipRingMat.emissiveIntensity = 0.36 * nf + 0.06 * df;

    exteriorSkySignage.updateTimeOfDay(df, nf);
  };
  applyTimeOfDayMaterials(0);

  // =========================================================
  // 5. ALL-STADIUM INSTANCED ROUNDED CHAIRS — SPOTIFY CAMP NOU GRADIENT
  // =========================================================
  let totalSeatCount = 0;
  for (const sec of ARENA_SECTIONS) totalSeatCount += sec.seats.length;

  // Sculpted rounded contoured seat geometry (fast low-segment extrusions with bevels)
  const instBackGeo = track(createRoundedSeatPart(0.56, 0.54, 0.13, 0.12, 0.055, 0.025, 3));
  const instBaseGeo = track(createRoundedSeatPart(0.54, 0.42, 0.12, 0.11, 0, 0.025, 3));
  instBaseGeo.rotateX(Math.PI / 2);
  const instSeatMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48, metalness: 0.08 })
  );

  const allBacksInst = new THREE.InstancedMesh(instBackGeo, instSeatMat, totalSeatCount);
  const allBasesInst = new THREE.InstancedMesh(instBaseGeo, instSeatMat, totalSeatCount);

  const seatCol = new THREE.Color();
  const seatInstanceIndexMap = new Map<string, number[]>();
  let idxCounter = 0;

  for (const sec of ARENA_SECTIONS) {
    const indices: number[] = [];
    const isVipSec = sec.tier === 'vip';
    for (const st of sec.seats) {
      const wp = getSeatWorldPosition(sec, st.row, st.seat);

      // Gently reclined rounded ergonomic backrest (wider plush lounge backrest for VIP Boxes!)
      dummy.position.set(wp.x + wp.nx * 0.21, wp.y + (isVipSec ? 0.60 : 0.54), wp.z + wp.nz * 0.21);
      dummy.rotation.set(-0.12, wp.yawFacingRink, 0, 'YXZ');
      dummy.scale.set(isVipSec ? 1.28 : 1, isVipSec ? 1.18 : 1, isVipSec ? 1.22 : 1);
      dummy.updateMatrix();
      allBacksInst.setMatrixAt(idxCounter, dummy.matrix);

      // Rounded cushioned seat pan
      dummy.position.set(wp.x, wp.y + (isVipSec ? 0.30 : 0.27), wp.z);
      dummy.rotation.set(0, wp.yawFacingRink, 0, 'YXZ');
      dummy.scale.set(isVipSec ? 1.28 : 1, isVipSec ? 1.14 : 1, isVipSec ? 1.18 : 1);
      dummy.updateMatrix();
      allBasesInst.setMatrixAt(idxCounter, dummy.matrix);

      seatCol.setHex(getSeatBaseHex(sec.tier, st.row, wp.s, sec.id, st.seat, sec.seatsPerRow));
      allBacksInst.setColorAt(idxCounter, seatCol);
      allBasesInst.setColorAt(idxCounter, seatCol.clone().multiplyScalar(0.88));

      indices.push(idxCounter);
      idxCounter++;
    }
    seatInstanceIndexMap.set(sec.id, indices);
  }
  allBacksInst.instanceMatrix.needsUpdate = true;
  allBasesInst.instanceMatrix.needsUpdate = true;
  if (allBacksInst.instanceColor) allBacksInst.instanceColor.needsUpdate = true;
  if (allBasesInst.instanceColor) allBasesInst.instanceColor.needsUpdate = true;
  allBacksInst.computeBoundingSphere();
  allBasesInst.computeBoundingSphere();
  root.add(allBacksInst);
  root.add(allBasesInst);

  // =========================================================
  // 6. SECTION HIT PROXIES & HOVER HIGHLIGHT OVERLAYS
  // =========================================================
  const sectionHitMeshes: THREE.Mesh[] = [];
  const sectionOverlays = new Map<string, THREE.Mesh>();
  const sectionHighlightBorders = new Map<string, THREE.LineLoop>();

  for (const sec of ARENA_SECTIONS) {
    const t = TIER_CONFIGS[sec.tier];
    const innerOff = t.innerOffset;
    const outerOff = t.innerOffset + t.rows * t.rowDepth;
    const yIn = t.baseY + 0.72;
    const yOut = t.baseY + (t.rows - 1) * t.rowRise + 0.88;

    const segs = 14;
    const hitGeo = track(
      createPerimeterBandGeometry(innerOff, yIn, outerOff, yOut, segs, 1, sec.sStart, sec.sEnd, false)
    );
    const hitMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf2b705,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const overlayMesh = new THREE.Mesh(hitGeo, hitMat);
    overlayMesh.userData = { sectionId: sec.id };
    overlayMesh.layers.enable(1);
    overlayMesh.renderOrder = 3;
    root.add(overlayMesh);

    sectionHitMeshes.push(overlayMesh);
    sectionOverlays.set(sec.id, overlayMesh);

    const borderPts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const s = sec.sStart + (i / segs) * (sec.sEnd - sec.sStart);
      const p = sampleRoundedRect(innerOff, s);
      borderPts.push(new THREE.Vector3(p.x, yIn + 0.14, p.z));
    }
    for (let i = segs; i >= 0; i--) {
      const s = sec.sStart + (i / segs) * (sec.sEnd - sec.sStart);
      const p = sampleRoundedRect(outerOff, s);
      borderPts.push(new THREE.Vector3(p.x, yOut + 0.14, p.z));
    }
    const borderGeo = track(new THREE.BufferGeometry().setFromPoints(borderPts));
    const borderMat = track(
      new THREE.LineBasicMaterial({ color: 0xffe48a, transparent: true, opacity: 0 })
    );
    const borderLine = new THREE.LineLoop(borderGeo, borderMat);
    borderLine.renderOrder = 4;
    root.add(borderLine);
    sectionHighlightBorders.set(sec.id, borderLine);
  }

  // =========================================================
  // 7. ACTIVE SECTION INTERACTIVE SCULPTED STADIUM CHAIRS (Stage 2)
  // =========================================================
  const activeSeatsGroup = new THREE.Group();
  root.add(activeSeatsGroup);

  // High-detail rounded ergonomic stadium seat parts with armrests & pedestal legs
  const detailBackGeo = track(createRoundedSeatPart(0.58, 0.56, 0.14, 0.15, 0.08, 0.036, 6));
  const detailCushionGeo = track(createRoundedSeatPart(0.56, 0.45, 0.13, 0.13, 0, 0.034, 6));
  detailCushionGeo.rotateX(Math.PI / 2);
  const armrestGeo = track(createRoundedSeatPart(0.065, 0.075, 0.36, 0.02, 0, 0.012, 3));
  const legGeo = track(createRoundedSeatPart(0.055, 0.46, 0.08, 0.015, 0, 0.01, 2));
  const frameMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1a2333, roughness: 0.42, metalness: 0.55 })
  );
  const detailHitGeo = track(new THREE.BoxGeometry(0.76, 0.9, 0.76));
  const detailHitMat = track(new THREE.MeshBasicMaterial({ visible: false }));

  // =========================================================
  // 7B. DETAILED SCULPTED BARÇA & REAL MADRID FANS + WAVING FLAGS (SECTION / SEAT VIEW)
  // =========================================================
  // Shared GPU time uniform driving both close-up waving flag cloth and stadium-wide instanced crowd
  const crowdTimeUniform = { value: 0 };

  // Sculpted curved athletic human torso (tapered waist -> broad chest -> curved shoulders -> collar)
  const specTorsoProfile = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.136, -0.205), // jersey hem / hips
    new THREE.Vector2(0.128, -0.10),  // athletic tapered waist
    new THREE.Vector2(0.156, 0.025),  // ribcage
    new THREE.Vector2(0.184, 0.14),   // broad chest / pecs
    new THREE.Vector2(0.172, 0.195),  // curved shoulder slope
    new THREE.Vector2(0.095, 0.222),  // collar rim
    new THREE.Vector2(0.066, 0.226),  // inner collar
  ];
  const specTorsoGeo = track(new THREE.LatheGeometry(specTorsoProfile, 14));
  specTorsoGeo.scale(1.22, 1.0, 0.78);
  // Rotate PI around Y so canvas center u=0.5 faces +Z (pitch front chest) & u=0/1 wraps cleanly on back
  specTorsoGeo.rotateY(Math.PI);

  // Sculpted rounded pelvis, neck, shoulder caps & organic capsule limbs + knees + sneakers (1:1 seat-meter scale)
  const specPelvisGeo = track(new THREE.CapsuleGeometry(0.064, 0.13, 4, 8));
  specPelvisGeo.rotateZ(Math.PI / 2);
  specPelvisGeo.scale(1.0, 0.82, 0.92);

  const specNeckGeo = track(new THREE.CylinderGeometry(0.052, 0.064, 0.105, 8));
  const specShoulderCapGeo = track(new THREE.SphereGeometry(0.064, 8, 7));
  specShoulderCapGeo.scale(0.95, 1.06, 0.92);

  const specThighGeo = track(new THREE.CapsuleGeometry(0.048, 0.26, 5, 8));
  specThighGeo.rotateX(Math.PI / 2);
  const specKneeGeo = track(new THREE.SphereGeometry(0.047, 7, 6));
  const specCalfGeo = track(new THREE.CapsuleGeometry(0.040, 0.245, 5, 8));
  const specSneakerGeo = track(new THREE.CapsuleGeometry(0.038, 0.095, 4, 8));
  specSneakerGeo.rotateX(Math.PI / 2);
  specSneakerGeo.scale(1.02, 0.78, 1.0);

  // 2-Segment articulated arms: Shoulder Pivot -> Jersey Sleeve -> Elbow Pivot -> Skin Forearm -> Hand
  const specSleeveGeo = track(new THREE.CapsuleGeometry(0.044, 0.105, 5, 8));
  specSleeveGeo.translate(0, 0.095, 0);
  const specForearmGeo = track(new THREE.CapsuleGeometry(0.036, 0.12, 5, 8));
  specForearmGeo.translate(0, 0.092, 0);
  const specHandGeo = track(new THREE.SphereGeometry(0.041, 8, 6));
  specHandGeo.scale(0.92, 1.12, 0.84);
  specHandGeo.translate(0, 0.202, 0);

  // Recognizable sculpted human head + facial features (ears, nose, eyes, brows, cheering mouth, hair/cap/beard)
  const specHeadGeo = track(new THREE.SphereGeometry(0.116, 12, 10));
  specHeadGeo.scale(0.93, 1.12, 0.97);
  const specEarGeo = track(new THREE.SphereGeometry(0.024, 6, 5));
  specEarGeo.scale(0.48, 1.25, 0.85);
  const specNoseGeo = track(new THREE.ConeGeometry(0.017, 0.042, 6));
  specNoseGeo.rotateX(Math.PI * 0.42);
  const specEyeGeo = track(new THREE.SphereGeometry(0.0125, 6, 5));
  const specBrowGeo = track(new THREE.CapsuleGeometry(0.0055, 0.022, 3, 5));
  specBrowGeo.rotateZ(Math.PI / 2);
  const specMouthGeo = track(new THREE.SphereGeometry(0.019, 6, 5));
  specMouthGeo.scale(1.3, 0.78, 0.45);
  const specSunglassesGeo = track(new THREE.CapsuleGeometry(0.016, 0.092, 3, 6));
  specSunglassesGeo.rotateZ(Math.PI / 2);
  specSunglassesGeo.scale(1.0, 0.95, 0.65);
  const specBeardGeo = track(
    new THREE.SphereGeometry(0.114, 10, 6, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.56, Math.PI * 0.42)
  );
  specBeardGeo.scale(0.95, 1.1, 0.98);

  // Varied natural hairstyles & curved club baseball cap
  const specShortHairGeo = track(
    new THREE.SphereGeometry(0.123, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.60)
  );
  specShortHairGeo.scale(0.96, 1.1, 1.0);
  const specPonytailGeo = track(new THREE.SphereGeometry(0.056, 8, 6));
  specPonytailGeo.scale(0.94, 1.15, 1.2);
  const specCurlySideGeo = track(new THREE.SphereGeometry(0.058, 7, 6));
  const specCapDomeGeo = track(
    new THREE.SphereGeometry(0.124, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.52)
  );
  specCapDomeGeo.scale(0.96, 1.06, 1.0);
  const specCapBrimGeo = track(
    new THREE.CylinderGeometry(0.106, 0.122, 0.016, 10, 1, false, -0.68, 1.36)
  );
  specCapBrimGeo.scale(1.0, 1.0, 1.22);
  const specCapBtnGeo = track(new THREE.SphereGeometry(0.014, 6, 5));

  // Accessories: collar scarf, sculpted wavy overhead scarf, smartphone (for filming gesture), & tall stadium flag
  const specNeckScarfGeo = track(new THREE.TorusGeometry(0.112, 0.028, 7, 14));
  specNeckScarfGeo.rotateX(Math.PI / 2);

  // Subdivided gently arched scarf banner so overhead club scarves look like soft fabric instead of rigid bars
  const specHeldScarfGeo = track(new THREE.PlaneGeometry(0.68, 0.135, 10, 2));
  {
    const posAttr = specHeldScarfGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const t = px / 0.34; // -1..1
      posAttr.setY(i, posAttr.getY(i) - 0.022 * (1 - t * t));
      posAttr.setZ(i, Math.sin(t * Math.PI * 1.5) * 0.018);
    }
    specHeldScarfGeo.computeVertexNormals();
  }

  // Smartphone prop for fans filming the Camp Nou atmosphere
  const specPhoneBodyGeo = track(new THREE.BoxGeometry(0.056, 0.105, 0.01));
  const specPhoneScreenGeo = track(new THREE.PlaneGeometry(0.048, 0.092));

  // Close-up giant waving stadium flag geometry (hoist pinned at x=0, flying outward along +X)
  const CLOSE_FLAG_W = 1.36;
  const CLOSE_FLAG_H = 0.86;
  const specFlagPoleGeo = track(new THREE.CylinderGeometry(0.012, 0.017, 1.98, 7));
  specFlagPoleGeo.translate(0, 0.86, 0);
  const specFlagFinialGeo = track(new THREE.SphereGeometry(0.026, 7, 6));
  specFlagFinialGeo.translate(0, 1.86, 0);
  const specFlagClothGeo = track(new THREE.PlaneGeometry(CLOSE_FLAG_W, CLOSE_FLAG_H, 12, 6));
  specFlagClothGeo.translate(CLOSE_FLAG_W * 0.5, 1.83 - CLOSE_FLAG_H * 0.5, 0);

  const specPantsPalette = [0x171d29, 0x202a3c, 0x2a2523, 0x12151a, 0x2e3748, 0x1b263b];
  const specSneakerPalette = [0xf2f5fa, 0x1d2536, 0xa50044, 0x004d98, 0x2b303a, 0xe8edf5];
  const specSkinPalette = [0xefc5a6, 0xd8a682, 0xb87f5a, 0x8f5d3c, 0x663e26, 0xe2c1a4];
  const specHairPalette = [0x181311, 0x332015, 0x5c3a22, 0x9c763e, 0x6b2a19, 0x241d1a, 0xb89658];
  const specCapPalette = [0x004d98, 0xa50044, 0xf2f5fa, 0x121d3b, 0xf2b705];

  const specMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const getSpecMat = (hex: number, roughness = 0.86, metalness = 0.04) => {
    const key = hex * 100 + Math.round(roughness * 10) * 10 + Math.round(metalness * 10);
    let mat = specMatCache.get(key);
    if (!mat) {
      mat = track(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness,
          metalness,
        })
      );
      specMatCache.set(key, mat);
    }
    return mat;
  };

  const specEyeMat = track(new THREE.MeshStandardMaterial({ color: 0x131114, roughness: 0.28, metalness: 0.1 }));
  const specMouthMat = track(new THREE.MeshStandardMaterial({ color: 0x4b1d1c, roughness: 0.72, metalness: 0.02 }));
  const specGlassesMat = track(new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 0.16, metalness: 0.72 }));
  const specPhoneBodyMat = track(new THREE.MeshStandardMaterial({ color: 0x141820, roughness: 0.3, metalness: 0.65 }));
  const specPhoneScreenMat = track(new THREE.MeshBasicMaterial({ color: 0x9ee8c0 }));
  const specFlagPoleMat = track(new THREE.MeshStandardMaterial({ color: 0xe6ecf5, roughness: 0.32, metalness: 0.38 }));
  const specFlagFinialMat = track(new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.28, metalness: 0.75 }));

  // Lazy-created authentic Barça & Real Madrid jersey, scarf & rippling cloth flag materials
  let fanKitMaterials: Record<FanKitVariant, { torso: THREE.MeshStandardMaterial; sleeveHex: number; club: 'barca' | 'madrid' }> | null = null;
  let fanScarfMaterials: Record<'barca' | 'madrid', THREE.MeshStandardMaterial> | null = null;
  let closeFlagMaterials: Record<StadiumFlagVariant, THREE.MeshStandardMaterial> | null = null;
  let flagTexturesCache: Record<StadiumFlagVariant, THREE.CanvasTexture> | null = null;

  const applyCloseFlagClothShader = (mat: THREE.MeshStandardMaterial, variant: string) => {
    mat.customProgramCacheKey = () => `campNouCloseFlagClothV1_${variant}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCrowdTime = crowdTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uCrowdTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            float pin = smoothstep(0.0, 0.18, uv.x);
            float fPhase = modelMatrix[3].x * 0.73 + modelMatrix[3].z * 0.91;
            float wt = uCrowdTime * 6.4 + fPhase;
            float wave1 = sin(uv.x * 6.8 - wt) * 0.15 * pin;
            float wave2 = sin(uv.x * 11.4 - wt * 1.48 + uv.y * 2.5) * 0.055 * pin;
            transformed.z += wave1 + wave2;
            transformed.y += sin(uv.x * 4.4 - wt * 0.85) * 0.048 * pin - 0.075 * uv.x * uv.x;
          }`
        );
    };
  };

  const ensureFanKitMaterials = () => {
    if (fanKitMaterials && fanScarfMaterials && closeFlagMaterials && flagTexturesCache) return;
    const makeKit = (variant: FanKitVariant, sleeveHex: number, club: 'barca' | 'madrid') => {
      const tex = track(createFanJerseyTexture(variant));
      const torso = track(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.76,
          metalness: 0.04,
        })
      );
      return { torso, sleeveHex, club };
    };

    fanKitMaterials = {
      barca_home: makeKit('barca_home', 0x004d98, 'barca'),
      barca_senyera: makeKit('barca_senyera', 0xf3c11d, 'barca'),
      barca_away: makeKit('barca_away', 0x0d1a38, 'barca'),
      madrid_home: makeKit('madrid_home', 0xf2f5fa, 'madrid'),
      madrid_away: makeKit('madrid_away', 0x252a63, 'madrid'),
    };

    const barcaScarfTex = track(createFanScarfTexture('barca'));
    const madridScarfTex = track(createFanScarfTexture('madrid'));
    fanScarfMaterials = {
      barca: track(
        new THREE.MeshStandardMaterial({
          map: barcaScarfTex,
          side: THREE.DoubleSide,
          roughness: 0.84,
          metalness: 0.02,
        })
      ),
      madrid: track(
        new THREE.MeshStandardMaterial({
          map: madridScarfTex,
          side: THREE.DoubleSide,
          roughness: 0.84,
          metalness: 0.02,
        })
      ),
    };

    flagTexturesCache = {
      barca_blaugrana: track(createStadiumFlagTexture('barca_blaugrana')),
      barca_senyera: track(createStadiumFlagTexture('barca_senyera')),
      barca_ultras: track(createStadiumFlagTexture('barca_ultras')),
      madrid_white: track(createStadiumFlagTexture('madrid_white')),
    };

    const makeCloseFlagMat = (variant: StadiumFlagVariant) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          map: flagTexturesCache![variant],
          side: THREE.DoubleSide,
          roughness: 0.62,
          metalness: 0.04,
        })
      );
      applyCloseFlagClothShader(mat, variant);
      return mat;
    };

    closeFlagMaterials = {
      barca_blaugrana: makeCloseFlagMat('barca_blaugrana'),
      barca_senyera: makeCloseFlagMat('barca_senyera'),
      barca_ultras: makeCloseFlagMat('barca_ultras'),
      madrid_white: makeCloseFlagMat('madrid_white'),
    };
  };

  type CheerStyle =
    | 'flagWave'
    | 'scarfWave'
    | 'standRoar'
    | 'clapCheer'
    | 'fistPump'
    | 'phoneRecord'
    | 'chantPoint';

  interface CheeringFanAnim {
    upper: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftElbow: THREE.Group;
    rightElbow: THREE.Group;
    headGroup: THREE.Group;
    heldScarf: THREE.Mesh | null;
    flagPivot: THREE.Group | null;
    style: CheerStyle;
    phase: number;
    speed: number;
    energy: number;
    baseUpperY: number;
    baseLeanX: number;
    baseHeadYaw: number;
    dominantSide: number;
    waveOffset: number;
  }

  let activeCheeringFans: CheeringFanAnim[] = [];

  function hashSeed(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createCheeringSpectator(
    seatId: string,
    isUserBooked: boolean,
    rowIdx: number,
    seatIdx: number,
    isVipSection: boolean
  ): { group: THREE.Group; anim: CheeringFanAnim } {
    ensureFanKitMaterials();
    const h = hashSeed(seatId);
    const pick = <T,>(arr: T[], shift: number): T => arr[((h >>> shift) + h) % arr.length];

    // Club kit selection: User's booked seats always rep iconic FC Barcelona Blaugrana Home!
    // Taken seats feature vibrant El Clásico mix (~76% Barça Blaugrana/Senyera/Navy + ~24% Real Madrid White/Away)
    let kitVariant: FanKitVariant = 'barca_home';
    if (!isUserBooked) {
      const kitRoll = (h >>> 2) % 100;
      if (kitRoll < 52) {
        kitVariant = 'barca_home';
      } else if (kitRoll < 66) {
        kitVariant = 'barca_senyera';
      } else if (kitRoll < 76) {
        kitVariant = 'barca_away';
      } else if (kitRoll < 95) {
        kitVariant = 'madrid_home';
      } else {
        kitVariant = 'madrid_away';
      }
    }

    const kit = fanKitMaterials![kitVariant];
    const isMadrid = kit.club === 'madrid';
    const pantsHex = isMadrid && ((h >>> 7) % 100) < 42 ? 0xe8edf5 : pick(specPantsPalette, 4);
    const sneakerHex = pick(specSneakerPalette, 5);
    const skinHex = pick(specSkinPalette, 8);
    const hairHex = pick(specHairPalette, 12);
    const hairRoll = (h >>> 16) % 100;
    const hairStyle: 'cap' | 'ponytail' | 'curly' | 'short' =
      hairRoll < 22 ? 'cap' : hairRoll < 44 ? 'ponytail' : hairRoll < 64 ? 'curly' : 'short';
    const hasSunglasses = ((h >>> 18) % 100) < 16;
    const hasBeard = hairStyle !== 'ponytail' && ((h >>> 21) % 100) < 28;
    const hasNeckScarf = ((h >>> 20) % 100) < 28;

    // Pick 1 of 7 lively, varied human cheering gestures (flags kept tasteful & sparse so crowd and pitch view stay clean)
    const styleRoll = (h >>> 11) % 100;
    let style: CheerStyle = 'standRoar';
    if (isUserBooked) {
      if (rowIdx >= 1 && styleRoll < 10) style = 'flagWave';
      else if (styleRoll < 52) style = 'scarfWave';
      else style = 'standRoar';
    } else if (rowIdx >= 1 && styleRoll < 4) {
      style = 'flagWave';
    } else if (styleRoll < 22) {
      style = 'scarfWave';
    } else if (styleRoll < 40) {
      style = 'standRoar';
    } else if (styleRoll < 57) {
      style = 'clapCheer';
    } else if (styleRoll < 73) {
      style = 'fistPump';
    } else if (styleRoll < 86) {
      style = 'phoneRecord';
    } else {
      style = 'chantPoint';
    }

    const dominantSide = (h & 1) === 0 ? 1 : -1;
    const person = new THREE.Group();
    const heightScale = 0.93 + ((h >>> 22) % 15) / 100;
    const widthScale = 0.93 + ((h >>> 26) % 14) / 100;
    const baseLeanX = 0.05 + (((h >>> 3) % 8) / 100);

    // Exact chair surface clearance so pelvis & thighs sit ON TOP of cushion and knees/calves/sneakers sit cleanly IN FRONT
    const cushionTopY = isVipSection ? 0.378 : 0.348;
    const cushionFrontZ = isVipSection ? 0.338 : 0.292;
    const hipZ = -0.005;
    const kneeZ = cushionFrontZ + 0.056;
    const kneeY = cushionTopY + 0.048;
    const ankleY = 0.064;
    const ankleZ = kneeZ + 0.016;
    const baseUpperY = cushionTopY + 0.072;

    const torsoMat = kit.torso;
    const sleeveMat = getSpecMat(kit.sleeveHex, 0.78);
    const pantsMat = getSpecMat(pantsHex, 0.9);
    const sneakerMat = getSpecMat(sneakerHex, 0.55);
    const skinMat = getSpecMat(skinHex, 0.84);
    const hairMat = getSpecMat(hairHex, 0.92);

    // Seated pelvis resting squarely ON top of cushion (zero sink-through)
    const pelvis = new THREE.Mesh(specPelvisGeo, pantsMat);
    pelvis.position.set(0, cushionTopY + 0.050, hipZ);
    person.add(pelvis);

    const thighSpanZ = kneeZ - hipZ;
    const calfSpanY = kneeY - ankleY;
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(specThighGeo, pantsMat);
      thigh.position.set(side * 0.095, cushionTopY + 0.050, (hipZ + kneeZ) * 0.5);
      thigh.scale.set(1, 1, thighSpanZ / 0.356);
      thigh.rotation.y = side * 0.04;
      person.add(thigh);

      const knee = new THREE.Mesh(specKneeGeo, pantsMat);
      knee.position.set(side * 0.096, kneeY, kneeZ);
      person.add(knee);

      const calf = new THREE.Mesh(specCalfGeo, pantsMat);
      calf.position.set(side * 0.097, (kneeY + ankleY) * 0.5, (kneeZ + ankleZ) * 0.5);
      calf.scale.set(1, calfSpanY / 0.31, 1);
      calf.rotation.x = -0.05;
      person.add(calf);

      const sneaker = new THREE.Mesh(specSneakerGeo, sneakerMat);
      sneaker.position.set(side * 0.099, 0.032, ankleZ + 0.044);
      person.add(sneaker);
    }

    // Animated sculpted upper body assembly anchored cleanly to seated hips
    const upper = new THREE.Group();
    upper.position.set(0, baseUpperY, hipZ);
    upper.rotation.x = baseLeanX;
    upper.scale.set(0.88 * widthScale, 0.88 * heightScale, 0.88);

    const torso = new THREE.Mesh(specTorsoGeo, torsoMat);
    torso.position.set(0, 0.22, 0);
    upper.add(torso);

    const neck = new THREE.Mesh(specNeckGeo, skinMat);
    neck.position.set(0, 0.455, 0.006);
    upper.add(neck);

    // 2-Segment articulated cheering arms (Shoulder -> Cap + Capsule Sleeve -> Elbow Pivot -> Forearm -> Hand)
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.218, 0.365, 0.0);

      const cap = new THREE.Mesh(specShoulderCapGeo, sleeveMat);
      const sleeve = new THREE.Mesh(specSleeveGeo, sleeveMat);

      const elbow = new THREE.Group();
      elbow.position.set(0, 0.185, 0);
      const forearm = new THREE.Mesh(specForearmGeo, skinMat);
      const hand = new THREE.Mesh(specHandGeo, skinMat);
      elbow.add(forearm, hand);

      shoulder.add(cap, sleeve, elbow);
      upper.add(shoulder);
      return { shoulder, elbow };
    };
    const leftRig = buildArm(-1);
    const rightRig = buildArm(1);

    // Smartphone filming prop attached directly inside dominant hand for 'phoneRecord' gesture
    if (style === 'phoneRecord') {
      const phoneGroup = new THREE.Group();
      phoneGroup.position.set(0, 0.235, 0.035);
      phoneGroup.rotation.x = -0.25;
      const body = new THREE.Mesh(specPhoneBodyGeo, specPhoneBodyMat);
      const screen = new THREE.Mesh(specPhoneScreenGeo, specPhoneScreenMat);
      screen.position.z = -0.0056; // screen faces back toward fan while camera faces pitch
      screen.rotation.y = Math.PI;
      phoneGroup.add(body, screen);
      (dominantSide > 0 ? rightRig.elbow : leftRig.elbow).add(phoneGroup);
    }

    // Giant waving stadium flag gripped on tall fiberglass flagpole for 'flagWave' gesture
    let flagPivot: THREE.Group | null = null;
    if (style === 'flagWave') {
      let flagVariant: StadiumFlagVariant;
      if (isMadrid) {
        flagVariant = 'madrid_white';
      } else {
        const fRoll = (h >>> 13) % 100;
        flagVariant =
          fRoll < 48 ? 'barca_blaugrana' : fRoll < 78 ? 'barca_senyera' : 'barca_ultras';
      }
      flagPivot = new THREE.Group();
      flagPivot.position.set(dominantSide * 0.13, 0.43, 0.15);
      const pole = new THREE.Mesh(specFlagPoleGeo, specFlagPoleMat);
      const finial = new THREE.Mesh(specFlagFinialGeo, specFlagFinialMat);
      const cloth = new THREE.Mesh(specFlagClothGeo, closeFlagMaterials![flagVariant]);
      cloth.frustumCulled = false;
      flagPivot.add(pole, finial, cloth);
      upper.add(flagPivot);
    }

    // Overhead raised club scarf (BARÇA / MADRID) held high between both hands
    let heldScarf: THREE.Mesh | null = null;
    if (style === 'scarfWave') {
      heldScarf = new THREE.Mesh(specHeldScarfGeo, fanScarfMaterials![kit.club]);
      heldScarf.position.set(0, 0.72, 0.09);
      upper.add(heldScarf);
    }

    // Optional matchday scarf wrapped around collar
    if (hasNeckScarf && !heldScarf) {
      const collarHex = isMadrid ? 0xf2f5fa : ((h >>> 5) % 2 === 0 ? 0xa50044 : 0x004d98);
      const scarf = new THREE.Mesh(specNeckScarfGeo, getSpecMat(collarHex, 0.76));
      scarf.position.set(0, 0.422, 0.008);
      upper.add(scarf);
    }

    // Recognizable sculpted human head & expressive face looking toward pitch
    const headGroup = new THREE.Group();
    const baseHeadYaw = (((h >>> 6) % 100) / 100 - 0.5) * 0.36;
    headGroup.position.set(0, 0.565, 0.018);
    headGroup.rotation.y = baseHeadYaw;
    headGroup.rotation.x = 0.03;

    const head = new THREE.Mesh(specHeadGeo, skinMat);
    headGroup.add(head);

    // Ears & sculpted nose
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(specEarGeo, skinMat);
      ear.position.set(side * 0.109, -0.004, -0.006);
      headGroup.add(ear);
    }
    const nose = new THREE.Mesh(specNoseGeo, skinMat);
    nose.position.set(0, -0.006, 0.112);
    headGroup.add(nose);

    // Eyes / sunglasses & eyebrows
    if (hasSunglasses) {
      const shades = new THREE.Mesh(specSunglassesGeo, specGlassesMat);
      shades.position.set(0, 0.02, 0.102);
      headGroup.add(shades);
    } else {
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(specEyeGeo, specEyeMat);
        eye.position.set(side * 0.038, 0.02, 0.103);
        headGroup.add(eye);

        const brow = new THREE.Mesh(specBrowGeo, hairMat);
        brow.position.set(side * 0.039, 0.044, 0.104);
        brow.rotation.z = side * -0.1;
        headGroup.add(brow);
      }
    }

    // Cheering mouth + optional beard
    const mouth = new THREE.Mesh(specMouthGeo, specMouthMat);
    mouth.position.set(0, -0.052, 0.102);
    headGroup.add(mouth);

    if (hasBeard) {
      const beard = new THREE.Mesh(specBeardGeo, hairMat);
      beard.position.set(0, -0.008, 0.005);
      headGroup.add(beard);
    }

    // Distinct hairstyles & curved club cap
    if (hairStyle === 'cap') {
      const capHex = isMadrid
        ? ((h >>> 14) % 2 === 0 ? 0xf2f5fa : 0x121d3b)
        : pick(specCapPalette, 14);
      const capMat = getSpecMat(capHex, 0.68);
      const capDome = new THREE.Mesh(specCapDomeGeo, capMat);
      capDome.position.y = 0.02;
      capDome.rotation.x = -0.14;
      headGroup.add(capDome);

      const brim = new THREE.Mesh(specCapBrimGeo, capMat);
      brim.position.set(0, 0.046, 0.05);
      brim.rotation.x = 0.1;
      headGroup.add(brim);

      const btn = new THREE.Mesh(specCapBtnGeo, capMat);
      btn.position.set(0, 0.148, -0.015);
      headGroup.add(btn);
    } else if (hairStyle === 'ponytail') {
      const crown = new THREE.Mesh(specShortHairGeo, hairMat);
      crown.position.y = 0.014;
      crown.rotation.x = -0.24;
      headGroup.add(crown);

      const pony = new THREE.Mesh(specPonytailGeo, hairMat);
      pony.position.set(0, 0.026, -0.132);
      pony.rotation.x = -0.35;
      headGroup.add(pony);
    } else if (hairStyle === 'curly') {
      const crown = new THREE.Mesh(specShortHairGeo, hairMat);
      crown.position.y = 0.026;
      crown.scale.set(1.07, 1.08, 1.06);
      crown.rotation.x = -0.18;
      headGroup.add(crown);

      for (const side of [-1, 1]) {
        const puff = new THREE.Mesh(specCurlySideGeo, hairMat);
        puff.position.set(side * 0.088, 0.068, -0.02);
        headGroup.add(puff);
      }
    } else {
      const hair = new THREE.Mesh(specShortHairGeo, hairMat);
      hair.position.y = 0.014;
      hair.rotation.x = -0.22;
      headGroup.add(hair);
    }

    upper.add(headGroup);
    person.add(upper);

    const anim: CheeringFanAnim = {
      upper,
      leftArm: leftRig.shoulder,
      rightArm: rightRig.shoulder,
      leftElbow: leftRig.elbow,
      rightElbow: rightRig.elbow,
      headGroup,
      heldScarf,
      flagPivot,
      style,
      phase: ((h >>> 9) % 628) / 100,
      speed: 3.4 + ((h >>> 15) % 24) / 10,
      energy: 0.78 + ((h >>> 19) % 35) / 100,
      baseUpperY,
      baseLeanX,
      baseHeadYaw,
      dominantSide,
      waveOffset: rowIdx * 0.42 + seatIdx * 0.14,
    };

    return { group: person, anim };
  }

  // =========================================================
  // 7C. STADIUM-WIDE SCULPTED GPU CROWD + GIANT WAVING FLAGS (ALL OTHER SECTIONS)
  // =========================================================
  // Lazy-built on first section/seat zoom; completely hidden in aerial overview so overview stays crisp & instant.
  let stadiumCrowdGroup: THREE.Group | null = null;

  interface StadiumCrowdSeatRec {
    seatId: string;
    sectionId: string;
    status: 'available' | 'taken';
    x: number;
    y: number;
    z: number;
    yaw: number;
    sx: number;
    sy: number;
    bucket: 'barca' | 'senyera' | 'madrid';
    bucketIdx: number;
    headIdx: number;
    hairIdx: number;
    armsIdx: number;
    scarfClub: 'barca' | 'madrid' | null;
    scarfIdx: number;
    flagVariant: StadiumFlagVariant | null;
    flagIdx: number;
    poleIdx: number;
    visible: boolean;
  }

  let stadiumCrowdRecs: StadiumCrowdSeatRec[] = [];
  let crowdBarcaInst: THREE.InstancedMesh | null = null;
  let crowdSenyeraInst: THREE.InstancedMesh | null = null;
  let crowdMadridInst: THREE.InstancedMesh | null = null;
  let crowdHeadInst: THREE.InstancedMesh | null = null;
  let crowdHairInst: THREE.InstancedMesh | null = null;
  let crowdArmsInst: THREE.InstancedMesh | null = null;
  let crowdBarcaScarfInst: THREE.InstancedMesh | null = null;
  let crowdMadridScarfInst: THREE.InstancedMesh | null = null;
  let crowdFlagPoleInst: THREE.InstancedMesh | null = null;
  let crowdBarcaFlagInst: THREE.InstancedMesh | null = null;
  let crowdSenyeraFlagInst: THREE.InstancedMesh | null = null;
  let crowdUltrasFlagInst: THREE.InstancedMesh | null = null;
  let crowdMadridFlagInst: THREE.InstancedMesh | null = null;

  const mergeCrowdGeometries = (geos: THREE.BufferGeometry[]): THREE.BufferGeometry => {
    const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    let totalVerts = 0;
    for (const g of parts) totalVerts += g.attributes.position.count;
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    let offset = 0;
    for (let i = 0; i < parts.length; i++) {
      const g = parts[i];
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const u = g.attributes.uv;
      pos.set(p.array as Float32Array, offset * 3);
      if (n) norm.set(n.array as Float32Array, offset * 3);
      if (u) uv.set(u.array as Float32Array, offset * 2);
      offset += p.count;
      if (g !== geos[i]) g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return merged;
  };

  const applyCrowdCheerShader = (mat: THREE.MeshStandardMaterial, suffix: string) => {
    mat.customProgramCacheKey = () => `campNouCrowdCheerV2_${suffix}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCrowdTime = crowdTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aPhase;
          uniform float uCrowdTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            float ct = uCrowdTime * 4.2 + aPhase;
            float roar = 0.72 + 0.38 * (0.5 + 0.5 * sin(uCrowdTime * 1.15 - aPhase * 0.38));
            float bounce = abs(sin(ct)) * 0.115 * roar;
            float upperMask = smoothstep(0.32, 0.66, transformed.y);
            float armMask = smoothstep(0.84, 1.12, transformed.y);
            transformed.y += bounce * upperMask;
            transformed.y += sin(ct * 1.25) * 0.08 * roar * armMask;
            transformed.x += sin(ct * 0.72) * 0.07 * roar * armMask;
          }`
        );
    };
  };

  // GPU shader waving giant stadium flagpoles + rippling cloth in exact lockstep across all stands
  const applyInstancedFlagShader = (
    mat: THREE.MeshStandardMaterial,
    suffix: string,
    isCloth: boolean
  ) => {
    mat.customProgramCacheKey = () => `campNouInstFlagV1_${suffix}_${isCloth ? 'c' : 'p'}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCrowdTime = crowdTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aPhase;
          uniform float uCrowdTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          {
            vec3 pivot = vec3(0.14, 0.86, 0.12);
            vec3 lp = transformed - pivot;
            ${
              isCloth
                ? `float pin = smoothstep(0.0, 0.20, uv.x);
            float wt = uCrowdTime * 6.2 + aPhase * 1.7;
            lp.z += sin(uv.x * 6.5 - wt) * 0.22 * pin + sin(uv.x * 11.2 - wt * 1.4 + uv.y * 2.4) * 0.08 * pin;
            lp.y += sin(uv.x * 4.2 - wt * 0.9) * 0.07 * pin - 0.11 * uv.x * uv.x;`
                : ''
            }
            float sweep = sin(uCrowdTime * 2.55 + aPhase) * 0.36;
            float tilt = cos(uCrowdTime * 1.85 + aPhase * 1.3) * 0.14;
            float cz = cos(sweep); float sz = sin(sweep);
            lp.xy = vec2(lp.x * cz - lp.y * sz, lp.x * sz + lp.y * cz);
            float cx = cos(tilt); float sx = sin(tilt);
            lp.yz = vec2(lp.y * cx - lp.z * sx, lp.y * sx + lp.z * cx);
            transformed = lp + pivot;
          }`
        );
    };
  };

  const ensureStadiumCrowdBuilt = () => {
    if (stadiumCrowdGroup) return;
    ensureFanKitMaterials();

    stadiumCrowdGroup = new THREE.Group();
    stadiumCrowdGroup.visible = false;
    root.add(stadiumCrowdGroup);

    // Sculpted curved torso (LatheGeometry) positioned cleanly above seat cushions & clear of backrests
    const baseTorso = new THREE.LatheGeometry(specTorsoProfile, 10);
    baseTorso.scale(1.22, 1.0, 0.78);
    baseTorso.rotateY(Math.PI);
    baseTorso.translate(0, 0.625, 0.0);

    // Oval human head + sculpted neck
    const headOvalTmp = new THREE.SphereGeometry(0.118, 8, 7);
    headOvalTmp.scale(0.93, 1.12, 0.97);
    headOvalTmp.translate(0, 0.965, 0.015);
    const neckTmp = new THREE.CylinderGeometry(0.052, 0.064, 0.10, 6);
    neckTmp.translate(0, 0.855, 0.01);
    const baseHead = mergeCrowdGeometries([headOvalTmp, neckTmp]);
    headOvalTmp.dispose();
    neckTmp.dispose();

    // Sculpted hair/club-cap dome layer for natural human silhouettes across the entire bowl
    const baseHair = new THREE.SphereGeometry(0.125, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
    baseHair.scale(0.96, 1.09, 1.0);
    baseHair.rotateX(-0.2);
    baseHair.translate(0, 0.98, 0.013);

    // Bent-elbow natural cheering arms (upper arm angled outward + forearm rising upward)
    const buildInstArmPair = () => {
      const parts: THREE.BufferGeometry[] = [];
      for (const side of [-1, 1]) {
        const upperArm = new THREE.CapsuleGeometry(0.046, 0.11, 4, 6);
        upperArm.translate(0, 0.09, 0);
        upperArm.rotateZ(-side * 0.62);
        upperArm.rotateX(0.24);
        upperArm.translate(side * 0.21, 0.765, 0.005);
        parts.push(upperArm);

        const lowerArm = new THREE.CapsuleGeometry(0.037, 0.14, 4, 6);
        lowerArm.translate(0, 0.1, 0);
        lowerArm.rotateZ(-side * 0.14);
        lowerArm.rotateX(0.12);
        lowerArm.translate(side * 0.31, 0.885, 0.045);
        parts.push(lowerArm);
      }
      const merged = mergeCrowdGeometries(parts);
      parts.forEach((p) => p.dispose());
      return merged;
    };
    const baseArms = buildInstArmPair();

    const baseScarf = specHeldScarfGeo.clone();
    baseScarf.translate(0, 1.165, 0.095);

    // Giant stadium-wide waving flag pole & cloth (scaled to read vividly across the entire 105k-seat bowl!)
    const GIANT_FLAG_W = 1.92;
    const GIANT_FLAG_H = 1.22;
    const poleShaftTmp = new THREE.CylinderGeometry(0.018, 0.024, 2.55, 6);
    poleShaftTmp.translate(0.14, 2.08, 0.12);
    const poleTipTmp = new THREE.SphereGeometry(0.038, 6, 5);
    poleTipTmp.translate(0.14, 3.36, 0.12);
    const baseFlagPole = mergeCrowdGeometries([poleShaftTmp, poleTipTmp]);
    poleShaftTmp.dispose();
    poleTipTmp.dispose();

    const baseFlagCloth = new THREE.PlaneGeometry(GIANT_FLAG_W, GIANT_FLAG_H, 8, 4);
    baseFlagCloth.translate(0.14 + GIANT_FLAG_W * 0.5, 3.32 - GIANT_FLAG_H * 0.5, 0.12);

    // Classify every seat across all sections into Barça / Senyera / Madrid + giant flag buckets
    const barcaPhases: number[] = [];
    const senyeraPhases: number[] = [];
    const madridPhases: number[] = [];
    const headPhases: number[] = [];
    const headColors: number[] = [];
    const hairPhases: number[] = [];
    const hairColors: number[] = [];
    const armsPhases: number[] = [];
    const armsColors: number[] = [];
    const barcaScarfPhases: number[] = [];
    const madridScarfPhases: number[] = [];
    const flagPolePhases: number[] = [];
    const barcaFlagPhases: number[] = [];
    const senyeraFlagPhases: number[] = [];
    const ultrasFlagPhases: number[] = [];
    const madridFlagPhases: number[] = [];

    const recs: StadiumCrowdSeatRec[] = [];

    for (const sec of ARENA_SECTIONS) {
      for (const st of sec.seats) {
        const wp = getSeatWorldPosition(sec, st.row, st.seat);
        const h = hashSeed(st.id);
        const phase = ((h >>> 9) % 628) / 100 + st.row * 0.36 + st.seat * 0.12;
        const sy = 0.86 + ((h >>> 22) % 14) / 100;
        const sx = 0.86 + ((h >>> 26) % 12) / 100;

        // Available seats go into the Barça Home bucket (hidden until user books them!)
        let bucket: 'barca' | 'senyera' | 'madrid' = 'barca';
        if (st.status === 'taken') {
          const kitRoll = (h >>> 2) % 100;
          if (kitRoll < 60) bucket = 'barca';
          else if (kitRoll < 75) bucket = 'senyera';
          else bucket = 'madrid';
        }

        let bucketIdx = 0;
        if (bucket === 'barca') {
          bucketIdx = barcaPhases.length;
          barcaPhases.push(phase);
        } else if (bucket === 'senyera') {
          bucketIdx = senyeraPhases.length;
          senyeraPhases.push(phase);
        } else {
          bucketIdx = madridPhases.length;
          madridPhases.push(phase);
        }

        const headIdx = headPhases.length;
        headPhases.push(phase);
        const skinHex = specSkinPalette[((h >>> 8) + h) % specSkinPalette.length];
        headColors.push(skinHex);

        const hairIdx = hairPhases.length;
        hairPhases.push(phase);
        const isCap = ((h >>> 16) % 100) < 22;
        const hairCol = isCap
          ? bucket === 'madrid'
            ? 0xf2f5fa
            : specCapPalette[((h >>> 14) + h) % specCapPalette.length]
          : specHairPalette[((h >>> 12) + h) % specHairPalette.length];
        hairColors.push(hairCol);

        const armsIdx = armsPhases.length;
        armsPhases.push(phase);
        const armHex =
          bucket === 'madrid'
            ? 0xf2f5fa
            : bucket === 'senyera'
            ? 0xf3c11d
            : (h & 1) === 0
            ? 0x004d98
            : 0xa50044;
        armsColors.push(armHex);

        // ~2% of fans scattered across the stadium wave giant Barça, Senyera, Barça 1899, or Real Madrid flags
        const hasFlag =
          st.row >= 1 &&
          (st.status === 'available' ? ((h >>> 11) % 100) < 8 : ((h >>> 11) % 100) < 2);

        let flagVariant: StadiumFlagVariant | null = null;
        let flagIdx = -1;
        let poleIdx = -1;
        if (hasFlag) {
          poleIdx = flagPolePhases.length;
          flagPolePhases.push(phase);
          if (bucket === 'madrid') {
            flagVariant = 'madrid_white';
            flagIdx = madridFlagPhases.length;
            madridFlagPhases.push(phase);
          } else {
            const fRoll = (h >>> 13) % 100;
            if (fRoll < 46) {
              flagVariant = 'barca_blaugrana';
              flagIdx = barcaFlagPhases.length;
              barcaFlagPhases.push(phase);
            } else if (fRoll < 76) {
              flagVariant = 'barca_senyera';
              flagIdx = senyeraFlagPhases.length;
              senyeraFlagPhases.push(phase);
            } else {
              flagVariant = 'barca_ultras';
              flagIdx = ultrasFlagPhases.length;
              ultrasFlagPhases.push(phase);
            }
          }
        }

        // ~20% of non-flag fans hold an overhead waving Barça or Real Madrid club scarf
        const hasScarf =
          !hasFlag && (st.status === 'available' ? (h & 1) === 0 : ((h >>> 11) % 100) < 30);
        let scarfClub: 'barca' | 'madrid' | null = null;
        let scarfIdx = -1;
        if (hasScarf) {
          scarfClub = bucket === 'madrid' ? 'madrid' : 'barca';
          if (scarfClub === 'barca') {
            scarfIdx = barcaScarfPhases.length;
            barcaScarfPhases.push(phase);
          } else {
            scarfIdx = madridScarfPhases.length;
            madridScarfPhases.push(phase);
          }
        }

        recs.push({
          seatId: st.id,
          sectionId: sec.id,
          status: st.status,
          x: wp.x,
          y: wp.y,
          z: wp.z,
          yaw: wp.yawFacingRink,
          sx,
          sy,
          bucket,
          bucketIdx,
          headIdx,
          hairIdx,
          armsIdx,
          scarfClub,
          scarfIdx,
          flagVariant,
          flagIdx,
          poleIdx,
          visible: false,
        });
      }
    }

    const buildInstancedLayer = (
      geoBase: THREE.BufferGeometry,
      mat: THREE.MeshStandardMaterial,
      phases: number[],
      colors?: number[]
    ): THREE.InstancedMesh | null => {
      if (phases.length === 0) return null;
      const geo = track(geoBase.clone());
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(phases), 1));
      const mesh = new THREE.InstancedMesh(geo, mat, phases.length);
      mesh.frustumCulled = false;

      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      const tmpCol = new THREE.Color();
      for (let i = 0; i < phases.length; i++) {
        mesh.setMatrixAt(i, dummy.matrix);
        if (colors) {
          tmpCol.setHex(colors[i]);
          mesh.setColorAt(i, tmpCol);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      stadiumCrowdGroup!.add(mesh);
      return mesh;
    };

    // Clone kit materials so the GPU cheering vertex shader applies cleanly to stadium-wide instanced fans
    const barcaInstMat = track(fanKitMaterials!.barca_home.torso.clone());
    applyCrowdCheerShader(barcaInstMat, 'barca');
    const senyeraInstMat = track(fanKitMaterials!.barca_senyera.torso.clone());
    applyCrowdCheerShader(senyeraInstMat, 'senyera');
    const madridInstMat = track(fanKitMaterials!.madrid_home.torso.clone());
    applyCrowdCheerShader(madridInstMat, 'madrid');

    const headInstMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.03 }));
    applyCrowdCheerShader(headInstMat, 'head');

    const hairInstMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.04 }));
    applyCrowdCheerShader(hairInstMat, 'hair');

    const armsInstMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04 }));
    applyCrowdCheerShader(armsInstMat, 'arms');

    const barcaScarfInstMat = track(fanScarfMaterials!.barca.clone());
    applyCrowdCheerShader(barcaScarfInstMat, 'barcaScarf');
    const madridScarfInstMat = track(fanScarfMaterials!.madrid.clone());
    applyCrowdCheerShader(madridScarfInstMat, 'madridScarf');

    // Synchronized GPU waving flagpole + 4 giant flag cloth materials
    const flagPoleInstMat = track(
      new THREE.MeshStandardMaterial({ color: 0xecf1f8, roughness: 0.35, metalness: 0.35 })
    );
    applyInstancedFlagShader(flagPoleInstMat, 'pole', false);

    const makeInstFlagMat = (variant: StadiumFlagVariant) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          map: flagTexturesCache![variant],
          side: THREE.DoubleSide,
          roughness: 0.62,
          metalness: 0.04,
        })
      );
      applyInstancedFlagShader(mat, variant, true);
      return mat;
    };

    crowdBarcaInst = buildInstancedLayer(baseTorso, barcaInstMat, barcaPhases);
    crowdSenyeraInst = buildInstancedLayer(baseTorso, senyeraInstMat, senyeraPhases);
    crowdMadridInst = buildInstancedLayer(baseTorso, madridInstMat, madridPhases);
    crowdHeadInst = buildInstancedLayer(baseHead, headInstMat, headPhases, headColors);
    crowdHairInst = buildInstancedLayer(baseHair, hairInstMat, hairPhases, hairColors);
    crowdArmsInst = buildInstancedLayer(baseArms, armsInstMat, armsPhases, armsColors);
    crowdBarcaScarfInst = buildInstancedLayer(baseScarf, barcaScarfInstMat, barcaScarfPhases);
    crowdMadridScarfInst = buildInstancedLayer(baseScarf, madridScarfInstMat, madridScarfPhases);
    crowdFlagPoleInst = buildInstancedLayer(baseFlagPole, flagPoleInstMat, flagPolePhases);
    crowdBarcaFlagInst = buildInstancedLayer(
      baseFlagCloth,
      makeInstFlagMat('barca_blaugrana'),
      barcaFlagPhases
    );
    crowdSenyeraFlagInst = buildInstancedLayer(
      baseFlagCloth,
      makeInstFlagMat('barca_senyera'),
      senyeraFlagPhases
    );
    crowdUltrasFlagInst = buildInstancedLayer(
      baseFlagCloth,
      makeInstFlagMat('barca_ultras'),
      ultrasFlagPhases
    );
    crowdMadridFlagInst = buildInstancedLayer(
      baseFlagCloth,
      makeInstFlagMat('madrid_white'),
      madridFlagPhases
    );

    baseTorso.dispose();
    baseHead.dispose();
    baseHair.dispose();
    baseArms.dispose();
    baseScarf.dispose();
    baseFlagPole.dispose();
    baseFlagCloth.dispose();

    stadiumCrowdRecs = recs;
  };

  const syncStadiumCrowd = (activeSecId: string | null, heldSeatIds: Set<string>) => {
    if (!activeSecId) {
      if (stadiumCrowdGroup) stadiumCrowdGroup.visible = false;
      return;
    }

    ensureStadiumCrowdBuilt();
    stadiumCrowdGroup!.visible = true;

    let barcaDirty = false;
    let senyeraDirty = false;
    let madridDirty = false;
    let headDirty = false;
    let hairDirty = false;
    let armsDirty = false;
    let barcaScarfDirty = false;
    let madridScarfDirty = false;
    let flagPoleDirty = false;
    let barcaFlagDirty = false;
    let senyeraFlagDirty = false;
    let ultrasFlagDirty = false;
    let madridFlagDirty = false;

    for (let i = 0; i < stadiumCrowdRecs.length; i++) {
      const rec = stadiumCrowdRecs[i];
      const shouldShow =
        rec.sectionId !== activeSecId &&
        (rec.status === 'taken' || heldSeatIds.has(rec.seatId));
      if (shouldShow === rec.visible) continue;
      rec.visible = shouldShow;

      if (shouldShow) {
        dummy.position.set(rec.x, rec.y + 0.02, rec.z);
        dummy.rotation.set(0, rec.yaw, 0, 'YXZ');
        dummy.scale.set(rec.sx, rec.sy, 0.88);
      } else {
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();

      if (rec.bucket === 'barca' && crowdBarcaInst) {
        crowdBarcaInst.setMatrixAt(rec.bucketIdx, dummy.matrix);
        barcaDirty = true;
      } else if (rec.bucket === 'senyera' && crowdSenyeraInst) {
        crowdSenyeraInst.setMatrixAt(rec.bucketIdx, dummy.matrix);
        senyeraDirty = true;
      } else if (rec.bucket === 'madrid' && crowdMadridInst) {
        crowdMadridInst.setMatrixAt(rec.bucketIdx, dummy.matrix);
        madridDirty = true;
      }

      if (crowdHeadInst) {
        crowdHeadInst.setMatrixAt(rec.headIdx, dummy.matrix);
        headDirty = true;
      }
      if (crowdHairInst) {
        crowdHairInst.setMatrixAt(rec.hairIdx, dummy.matrix);
        hairDirty = true;
      }
      if (crowdArmsInst) {
        crowdArmsInst.setMatrixAt(rec.armsIdx, dummy.matrix);
        armsDirty = true;
      }
      if (rec.scarfClub === 'barca' && crowdBarcaScarfInst && rec.scarfIdx >= 0) {
        crowdBarcaScarfInst.setMatrixAt(rec.scarfIdx, dummy.matrix);
        barcaScarfDirty = true;
      } else if (rec.scarfClub === 'madrid' && crowdMadridScarfInst && rec.scarfIdx >= 0) {
        crowdMadridScarfInst.setMatrixAt(rec.scarfIdx, dummy.matrix);
        madridScarfDirty = true;
      }

      if (rec.poleIdx >= 0 && crowdFlagPoleInst) {
        crowdFlagPoleInst.setMatrixAt(rec.poleIdx, dummy.matrix);
        flagPoleDirty = true;
      }
      if (rec.flagIdx >= 0) {
        if (rec.flagVariant === 'barca_blaugrana' && crowdBarcaFlagInst) {
          crowdBarcaFlagInst.setMatrixAt(rec.flagIdx, dummy.matrix);
          barcaFlagDirty = true;
        } else if (rec.flagVariant === 'barca_senyera' && crowdSenyeraFlagInst) {
          crowdSenyeraFlagInst.setMatrixAt(rec.flagIdx, dummy.matrix);
          senyeraFlagDirty = true;
        } else if (rec.flagVariant === 'barca_ultras' && crowdUltrasFlagInst) {
          crowdUltrasFlagInst.setMatrixAt(rec.flagIdx, dummy.matrix);
          ultrasFlagDirty = true;
        } else if (rec.flagVariant === 'madrid_white' && crowdMadridFlagInst) {
          crowdMadridFlagInst.setMatrixAt(rec.flagIdx, dummy.matrix);
          madridFlagDirty = true;
        }
      }
    }

    if (barcaDirty && crowdBarcaInst) crowdBarcaInst.instanceMatrix.needsUpdate = true;
    if (senyeraDirty && crowdSenyeraInst) crowdSenyeraInst.instanceMatrix.needsUpdate = true;
    if (madridDirty && crowdMadridInst) crowdMadridInst.instanceMatrix.needsUpdate = true;
    if (headDirty && crowdHeadInst) crowdHeadInst.instanceMatrix.needsUpdate = true;
    if (hairDirty && crowdHairInst) crowdHairInst.instanceMatrix.needsUpdate = true;
    if (armsDirty && crowdArmsInst) crowdArmsInst.instanceMatrix.needsUpdate = true;
    if (barcaScarfDirty && crowdBarcaScarfInst) crowdBarcaScarfInst.instanceMatrix.needsUpdate = true;
    if (madridScarfDirty && crowdMadridScarfInst) crowdMadridScarfInst.instanceMatrix.needsUpdate = true;
    if (flagPoleDirty && crowdFlagPoleInst) crowdFlagPoleInst.instanceMatrix.needsUpdate = true;
    if (barcaFlagDirty && crowdBarcaFlagInst) crowdBarcaFlagInst.instanceMatrix.needsUpdate = true;
    if (senyeraFlagDirty && crowdSenyeraFlagInst) crowdSenyeraFlagInst.instanceMatrix.needsUpdate = true;
    if (ultrasFlagDirty && crowdUltrasFlagInst) crowdUltrasFlagInst.instanceMatrix.needsUpdate = true;
    if (madridFlagDirty && crowdMadridFlagInst) crowdMadridFlagInst.instanceMatrix.needsUpdate = true;
  };

  // Per-frame cheering crowd & waving flags animation (only runs when user is zoomed into a section or seat!)
  updateCheeringCrowd = (elapsedSec: number) => {
    const count = activeCheeringFans.length;
    if ((stadiumCrowdGroup && stadiumCrowdGroup.visible) || count > 0) {
      crowdTimeUniform.value = elapsedSec;
    }

    if (count === 0) return;

    for (let i = 0; i < count; i++) {
      const f = activeCheeringFans[i];
      // Periodic stadium roar surge sweeping organically across rows & seats
      const roarSurge = 0.76 + 0.36 * (0.5 + 0.5 * Math.sin(elapsedSec * 1.15 - f.waveOffset));
      const t = elapsedSec * f.speed + f.phase;
      const bounce = Math.abs(Math.sin(t)) * f.energy * roarSurge;
      const sway = Math.sin(t * 0.55) * f.energy;

      // Default torso & head motion anchored tightly to seated hips (zero waist gap or cushion clip)
      f.upper.position.y = f.baseUpperY + bounce * 0.036;
      f.upper.rotation.x = f.baseLeanX + bounce * 0.09;
      f.upper.rotation.z = sway * 0.055;
      f.headGroup.rotation.x = 0.02 - bounce * 0.11;
      f.headGroup.rotation.y = f.baseHeadYaw + sway * 0.1;

      if (f.style === 'flagWave') {
        // Big figure-8 sweeping stadium flag held enthusiastically with both bent elbows
        const sweep = Math.sin(elapsedSec * 2.6 + f.phase) * 0.42 * roarSurge;
        const fig8 = Math.cos(elapsedSec * 5.2 + f.phase) * 0.14;
        const dom = f.dominantSide;
        f.upper.rotation.z = -sweep * 0.24;
        f.upper.rotation.x = f.baseLeanX + 0.06 + Math.abs(sweep) * 0.12;
        if (f.flagPivot) {
          f.flagPivot.rotation.z = sweep;
          f.flagPivot.rotation.x = 0.16 + fig8;
          f.flagPivot.rotation.y = Math.sin(elapsedSec * 1.7 + f.phase) * 0.22;
        }
        // Dominant arm grips higher on the pole; off-hand supports lower grip
        if (dom > 0) {
          f.rightArm.rotation.set(0.75 + fig8 * 0.5, 0, 0.26 + sweep * 0.45);
          f.rightElbow.rotation.set(-0.42, 0, 0.48);
          f.leftArm.rotation.set(1.05 + fig8 * 0.3, 0, -0.52 + sweep * 0.35);
          f.leftElbow.rotation.set(-0.28, 0, -0.58);
        } else {
          f.leftArm.rotation.set(0.75 + fig8 * 0.5, 0, -0.26 + sweep * 0.45);
          f.leftElbow.rotation.set(-0.42, 0, -0.48);
          f.rightArm.rotation.set(1.05 + fig8 * 0.3, 0, 0.52 + sweep * 0.35);
          f.rightElbow.rotation.set(-0.28, 0, 0.58);
        }
      } else if (f.style === 'scarfWave') {
        // Holding Barça / Real Madrid matchday scarf high overhead & swaying side to side
        const scarfSway = Math.sin(t * 0.72) * 0.22 * roarSurge;
        f.leftArm.rotation.set(0.24 + bounce * 0.12, 0, 0.34 + scarfSway * 0.42);
        f.rightArm.rotation.set(0.24 + bounce * 0.12, 0, -0.34 + scarfSway * 0.42);
        f.leftElbow.rotation.set(-0.18, 0, -0.24);
        f.rightElbow.rotation.set(-0.18, 0, 0.24);
        if (f.heldScarf) {
          f.heldScarf.position.y = 0.72 + bounce * 0.045;
          f.heldScarf.position.x = -scarfSway * 0.14;
          f.heldScarf.rotation.z = scarfSway * 0.85;
        }
      } else if (f.style === 'standRoar') {
        // Passionate excited lift throwing both arms wide in a roaring V!
        const jump = 0.5 + 0.5 * Math.sin(t * 0.95);
        f.upper.position.y = f.baseUpperY + jump * 0.058 * roarSurge;
        f.upper.rotation.x = f.baseLeanX + 0.08 + jump * 0.08;
        f.headGroup.rotation.x = -0.14 * jump;
        f.leftArm.rotation.set(0.18 + jump * 0.24, 0, 0.42 + jump * 0.22);
        f.rightArm.rotation.set(0.18 + jump * 0.24, 0, -(0.42 + jump * 0.22));
        f.leftElbow.rotation.set(-0.12, 0, -0.22 + jump * 0.16);
        f.rightElbow.rotation.set(-0.12, 0, 0.22 - jump * 0.16);
      } else if (f.style === 'clapCheer') {
        // Leaning forward clapping hands rhythmically together above chest with natural elbow bend
        const clap = 0.5 + 0.5 * Math.sin(t * 1.9);
        f.upper.rotation.x = f.baseLeanX + 0.12 + bounce * 0.06;
        f.leftArm.rotation.set(1.08 + bounce * 0.12, 0, 0.14 - clap * 0.18);
        f.rightArm.rotation.set(1.08 + bounce * 0.12, 0, -(0.14 - clap * 0.18));
        f.leftElbow.rotation.set(-0.35, 0, -0.45 - clap * 0.36);
        f.rightElbow.rotation.set(-0.35, 0, 0.45 + clap * 0.36);
      } else if (f.style === 'fistPump') {
        // Dominant arm punches skyward with crisp elbow extension while off-hand cheers near chest
        const pump = 0.5 + 0.5 * Math.sin(t * 1.25);
        if (f.dominantSide > 0) {
          f.rightArm.rotation.set(0.16 + pump * 0.34, 0, -(0.26 + pump * 0.18));
          f.rightElbow.rotation.set(-0.22 * (1 - pump), 0, 0.35 * (1 - pump));
          f.leftArm.rotation.set(1.36 + bounce * 0.1, 0, 0.22);
          f.leftElbow.rotation.set(-0.55, 0, -0.62);
        } else {
          f.leftArm.rotation.set(0.16 + pump * 0.34, 0, 0.26 + pump * 0.18);
          f.leftElbow.rotation.set(-0.22 * (1 - pump), 0, -0.35 * (1 - pump));
          f.rightArm.rotation.set(1.36 + bounce * 0.1, 0, -0.22);
          f.rightElbow.rotation.set(-0.55, 0, 0.62);
        }
      } else if (f.style === 'phoneRecord') {
        // Recording the match atmosphere with glowing smartphone while opposite arm waves!
        const pan = Math.sin(elapsedSec * 0.9 + f.phase) * 0.22;
        const wave = Math.sin(t * 1.15) * 0.26;
        f.upper.position.y = f.baseUpperY + bounce * 0.022;
        f.headGroup.rotation.y = f.baseHeadYaw + pan * 0.7;
        if (f.dominantSide > 0) {
          f.rightArm.rotation.set(1.12, 0, 0.14 + pan * 0.4);
          f.rightElbow.rotation.set(-0.85, 0, 0.22);
          f.leftArm.rotation.set(0.32 + bounce * 0.16, 0, 0.38 + wave);
          f.leftElbow.rotation.set(-0.18, 0, -0.25 + wave * 0.5);
        } else {
          f.leftArm.rotation.set(1.12, 0, -0.14 + pan * 0.4);
          f.leftElbow.rotation.set(-0.85, 0, -0.22);
          f.rightArm.rotation.set(0.32 + bounce * 0.16, 0, -0.38 + wave);
          f.rightElbow.rotation.set(-0.18, 0, 0.25 + wave * 0.5);
        }
      } else {
        // 'chantPoint': Singing & leaning forward, alternating gesturing/pointing arms toward the pitch!
        const alt = Math.sin(t * 1.1);
        f.upper.rotation.x = f.baseLeanX + 0.16 + bounce * 0.08;
        f.headGroup.rotation.x = 0.05 + Math.sin(t * 1.6) * 0.1;
        f.leftArm.rotation.set(0.75 + alt * 0.34, 0, 0.22 + alt * 0.16);
        f.leftElbow.rotation.set(-0.26 + alt * 0.2, 0, -0.24);
        f.rightArm.rotation.set(0.75 - alt * 0.34, 0, -0.22 + alt * 0.16);
        f.rightElbow.rotation.set(-0.26 - alt * 0.2, 0, 0.24);
      }
    }
  };

  let currentInteractiveSeats: InteractiveSeatMesh[] = [];
  let hiddenSectionId: string | null = null;

  const COLOR_FREE = 0x1b8f62;   // calm, realistic stadium emerald = Open to Book (zero harsh neon glare)
  const COLOR_TAKEN = 0x162133;  // deep matte charcoal-navy = Occupied by fan
  const COLOR_HELD = 0xdca812;   // refined Catalan gold = Your Booked Seat
  const COLOR_CART = 0x2689ff;   // vibrant Camp Nou sky-royal blue = Group Selected Seat
  const COLOR_HOVER = 0xe2ece7;  // soft crisp highlight when hovered

  function restoreHiddenInstancedSection() {
    if (!hiddenSectionId) return;
    const prevSec = ARENA_SECTIONS.find((s) => s.id === hiddenSectionId);
    const idxs = seatInstanceIndexMap.get(hiddenSectionId);
    if (prevSec && idxs) {
      const isVipPrev = prevSec.tier === 'vip';
      idxs.forEach((instIdx, j) => {
        const st = prevSec.seats[j];
        const wp = getSeatWorldPosition(prevSec, st.row, st.seat);
        dummy.position.set(wp.x + wp.nx * 0.21, wp.y + (isVipPrev ? 0.60 : 0.54), wp.z + wp.nz * 0.21);
        dummy.rotation.set(-0.12, wp.yawFacingRink, 0, 'YXZ');
        dummy.scale.set(isVipPrev ? 1.28 : 1, isVipPrev ? 1.18 : 1, isVipPrev ? 1.22 : 1);
        dummy.updateMatrix();
        allBacksInst.setMatrixAt(instIdx, dummy.matrix);
        dummy.position.set(wp.x, wp.y + (isVipPrev ? 0.30 : 0.27), wp.z);
        dummy.rotation.set(0, wp.yawFacingRink, 0, 'YXZ');
        dummy.scale.set(isVipPrev ? 1.28 : 1, isVipPrev ? 1.14 : 1, isVipPrev ? 1.18 : 1);
        dummy.updateMatrix();
        allBasesInst.setMatrixAt(instIdx, dummy.matrix);
      });
      allBacksInst.instanceMatrix.needsUpdate = true;
      allBasesInst.instanceMatrix.needsUpdate = true;
    }
    hiddenSectionId = null;
  }

  function clearActiveSectionSeats() {
    for (const item of currentInteractiveSeats) {
      (item.backrest.material as THREE.Material).dispose();
      (item.cushion.material as THREE.Material).dispose();
      activeSeatsGroup.remove(item.group);
    }
    currentInteractiveSeats = [];
    activeCheeringFans = [];
    restoreHiddenInstancedSection();
  }

  function applySeatStyle(
    item: InteractiveSeatMesh,
    heldSeatIds: Set<string>,
    hoveredSeatId: string | null,
    selectedSeatIds?: Set<string>
  ) {
    const isHeld = heldSeatIds.has(item.seatId);
    const isSelected = Boolean(selectedSeatIds && selectedSeatIds.has(item.seatId));
    const isHovered = hoveredSeatId === item.seatId;
    const backMat = item.backrest.material as THREE.MeshStandardMaterial;
    const cushMat = item.cushion.material as THREE.MeshStandardMaterial;

    if (isHovered) {
      if (isSelected) {
        backMat.color.setHex(0x8bc9ff);
        backMat.emissive.setHex(0x1b4d8a);
        cushMat.color.setHex(0x6fb7ff);
        cushMat.emissive.setHex(0x133866);
      } else {
        backMat.color.setHex(COLOR_HOVER);
        backMat.emissive.setHex(0x32423a);
        cushMat.color.setHex(0xd4e2dc);
        cushMat.emissive.setHex(0x202b25);
      }
      item.group.position.set(
        item.basePos.x - item.normal.x * 0.16,
        item.basePos.y + 0.18,
        item.basePos.z - item.normal.z * 0.16
      );
    } else if (isHeld) {
      backMat.color.setHex(COLOR_HELD);
      backMat.emissive.setHex(0x4a3400);
      cushMat.color.setHex(0xc2900c);
      cushMat.emissive.setHex(0x2b1e00);
      item.group.position.set(
        item.basePos.x,
        item.basePos.y + 0.06,
        item.basePos.z
      );
    } else if (isSelected) {
      backMat.color.setHex(COLOR_CART);
      backMat.emissive.setHex(0x0c346b);
      cushMat.color.setHex(0x1d70db);
      cushMat.emissive.setHex(0x08234a);
      item.group.position.set(
        item.basePos.x - item.normal.x * 0.08,
        item.basePos.y + 0.11,
        item.basePos.z - item.normal.z * 0.08
      );
    } else if (item.status === 'available') {
      backMat.color.setHex(COLOR_FREE);
      backMat.emissive.setHex(0x062b1c);
      cushMat.color.setHex(0x15734e);
      cushMat.emissive.setHex(0x041d13);
      item.group.position.copy(item.basePos);
    } else {
      backMat.color.setHex(COLOR_TAKEN);
      backMat.emissive.setHex(0x000000);
      cushMat.color.setHex(0x111a29);
      cushMat.emissive.setHex(0x000000);
      item.group.position.copy(item.basePos);
    }
  }

  function rebuildActiveSectionSeats(
    sectionId: string | null,
    heldSeatIds: Set<string>,
    hoveredSeatId: string | null,
    activeSeatId: string | null = null,
    selectedSeatIds?: Set<string>
  ): InteractiveSeatMesh[] {
    clearActiveSectionSeats();
    syncStadiumCrowd(sectionId, heldSeatIds);
    if (!sectionId) return [];

    const sec: ArenaSection | undefined = ARENA_SECTIONS.find((s) => s.id === sectionId);
    if (!sec) return [];

    const idxs = seatInstanceIndexMap.get(sectionId);
    if (idxs) {
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      for (const instIdx of idxs) {
        allBacksInst.setMatrixAt(instIdx, dummy.matrix);
        allBasesInst.setMatrixAt(instIdx, dummy.matrix);
      }
      allBacksInst.instanceMatrix.needsUpdate = true;
      allBasesInst.instanceMatrix.needsUpdate = true;
      hiddenSectionId = sectionId;
    }

    const built: InteractiveSeatMesh[] = [];
    const isVipSection = sec.tier === 'vip';
    for (const st of sec.seats) {
      const wp = getSeatWorldPosition(sec, st.row, st.seat);
      const seatGroup = new THREE.Group();
      const basePos = new THREE.Vector3(wp.x, wp.y, wp.z);
      seatGroup.position.copy(basePos);
      seatGroup.rotation.y = wp.yawFacingRink;

      const backMat = new THREE.MeshStandardMaterial({
        color: COLOR_FREE,
        roughness: isVipSection ? 0.42 : 0.54,
        metalness: isVipSection ? 0.08 : 0.04,
      });
      const cushMat = new THREE.MeshStandardMaterial({
        color: COLOR_FREE,
        roughness: isVipSection ? 0.46 : 0.58,
        metalness: isVipSection ? 0.06 : 0.04,
      });

      // Rounded reclined stadium backrest (wide plush executive VIP leather lounge armchair for VIP Boxes!)
      const backrest = new THREE.Mesh(detailBackGeo, backMat);
      backrest.position.set(0, isVipSection ? 0.64 : 0.59, -0.2);
      backrest.rotation.x = -0.14;
      if (isVipSection) backrest.scale.set(1.26, 1.18, 1.24);
      seatGroup.add(backrest);

      // Rounded contoured seat cushion
      const cushion = new THREE.Mesh(detailCushionGeo, cushMat);
      cushion.position.set(0, isVipSection ? 0.30 : 0.28, 0.03);
      if (isVipSection) cushion.scale.set(1.26, 1.16, 1.18);
      seatGroup.add(cushion);

      // Sculpted armrests & pedestal legs (brushed Catalan gold trim on VIP lounge armchairs!)
      const activeFrameMat = isVipSection ? vipGoldTrimMat : frameMat;
      const armOffsetX = isVipSection ? 0.38 : 0.315;
      for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(armrestGeo, activeFrameMat);
        arm.position.set(side * armOffsetX, isVipSection ? 0.50 : 0.46, -0.02);
        if (isVipSection) arm.scale.set(1.35, 1.25, 1.15);
        seatGroup.add(arm);

        const leg = new THREE.Mesh(legGeo, activeFrameMat);
        leg.position.set(side * (armOffsetX - 0.03), 0.23, -0.1);
        seatGroup.add(leg);
      }

      // Plush VIP headrest gold bolster accent
      if (isVipSection) {
        const bolster = new THREE.Mesh(armrestGeo, vipGoldTrimMat);
        bolster.rotation.y = Math.PI / 2;
        bolster.scale.set(0.85, 0.85, 1.65);
        bolster.position.set(0, 0.99, -0.25);
        seatGroup.add(bolster);
      }

      // Spawn a lively cheering Barça or Real Madrid fan on every booked/taken seat
      // (skipping only the exact seat the camera is sitting inside during Seat POV!)
      const isUserBooked = heldSeatIds.has(st.id);
      if ((st.status === 'taken' || isUserBooked) && st.id !== activeSeatId) {
        const fan = createCheeringSpectator(st.id, isUserBooked, st.row, st.seat, isVipSection);
        seatGroup.add(fan.group);
        activeCheeringFans.push(fan.anim);
      }

      const hitMesh = new THREE.Mesh(detailHitGeo, detailHitMat);
      hitMesh.position.set(0, 0.45, 0);
      hitMesh.userData = { seatId: st.id, sectionId: sec.id };
      hitMesh.layers.enable(2);
      seatGroup.add(hitMesh);

      activeSeatsGroup.add(seatGroup);

      const item: InteractiveSeatMesh = {
        seatId: st.id,
        sectionId: sec.id,
        row: st.row,
        seat: st.seat,
        status: st.status,
        price: st.price,
        group: seatGroup,
        hitMesh,
        backrest,
        cushion,
        basePos,
        normal: new THREE.Vector3(wp.nx, 0, wp.nz),
        yawFacingRink: wp.yawFacingRink,
      };
      applySeatStyle(item, heldSeatIds, hoveredSeatId, selectedSeatIds);
      built.push(item);
    }

    currentInteractiveSeats = built;
    return built;
  }

  function updateActiveSeatColors(
    heldSeatIds: Set<string>,
    hoveredSeatId: string | null,
    selectedSeatIds?: Set<string>
  ) {
    for (const item of currentInteractiveSeats) {
      applySeatStyle(item, heldSeatIds, hoveredSeatId, selectedSeatIds);
    }
  }

  function updateSectionVisuals(
    hoveredSectionId: string | null,
    activeSectionId: string | null,
    overviewMode: boolean,
    heldSeatIds?: Set<string>
  ) {
    for (const sec of ARENA_SECTIONS) {
      const overlay = sectionOverlays.get(sec.id);
      const border = sectionHighlightBorders.get(sec.id);
      if (!overlay || !border) continue;

      const ovMat = overlay.material as THREE.MeshBasicMaterial;
      const brMat = border.material as THREE.LineBasicMaterial;

      if (!overviewMode) {
        ovMat.opacity = 0;
        brMat.opacity = 0;
        continue;
      }

      if (sec.id === hoveredSectionId) {
        const avail = getSectionAvailability(sec, heldSeatIds);
        ovMat.color.setHex(avail.fillHex);
        ovMat.opacity = 0.48;
        brMat.color.setHex(avail.borderHex);
        brMat.opacity = 0.98;
      } else if (sec.id === activeSectionId) {
        const avail = getSectionAvailability(sec, heldSeatIds);
        ovMat.color.setHex(avail.fillHex);
        ovMat.opacity = 0.24;
        brMat.color.setHex(avail.borderHex);
        brMat.opacity = 0.6;
      } else {
        ovMat.opacity = 0;
        brMat.opacity = 0;
      }
    }
  }

  return {
    root,
    sectionHitMeshes,
    roofHitMeshes,
    sectionOverlays,
    sectionHighlightBorders,
    ledTextures: [ledTexClub, ledTexUpper],
    skyHorizonColor,
    updateLivingDetails: updateAllLiving,
    updateSky,
    setMatchTime,
    setTimeOfDay,
    setWeatherMode,
    getDayFactor,
    setRoofOpen,
    setSprinklersEnabled,
    setMowersEnabled,
    rebuildActiveSectionSeats,
    updateActiveSeatColors,
    updateSectionVisuals,
    dispose: () => {
      clearActiveSectionSeats();
      detailBackGeo.dispose();
      detailCushionGeo.dispose();
      armrestGeo.dispose();
      legGeo.dispose();
      frameMat.dispose();
      detailHitGeo.dispose();
      detailHitMat.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
