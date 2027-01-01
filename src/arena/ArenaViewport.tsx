import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENA_SECTIONS,
  ArenaSection,
  SeatRecord,
  TIER_CONFIGS,
  ViewMode,
  getSeatWorldPosition,
  sampleRoundedRect,
} from './arenaData';
import { BuiltArena, InteractiveSeatMesh, TimeOfDayMode, buildArena } from './buildArena';

export interface HoverAnchor {
  x: number;
  y: number;
  section?: ArenaSection;
  seat?: SeatRecord;
}

interface ArenaViewportProps {
  viewMode: ViewMode;
  activeSectionId: string | null;
  activeSeatId: string | null;
  heldSeatIds: Set<string>;
  matchTime: string;
  timeOfDay: TimeOfDayMode;
  roofOpen: boolean;
  onOpenRoof: () => void;
  onHoverChange: (anchor: HoverAnchor | null) => void;
  onSelectSection: (sectionId: string) => void;
  onSelectSeat: (sectionId: string, seatId: string) => void;
  resetToken: number;
}

// Pre-allocated scratch vectors for GC-free animation loop
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3Proj = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const OVERVIEW_CAM_POS = new THREE.Vector3(-42, 108, 158);
const OVERVIEW_TARGET = new THREE.Vector3(0, 6.0, -2);
const OVERVIEW_BASE_OFFSET = OVERVIEW_CAM_POS.clone().sub(OVERVIEW_TARGET);

/** Keep desktop framing identical; zoom out cleanly on narrow/mobile viewports so the stadium never clips. */
function getOverviewCamPos(aspect: number): THREE.Vector3 {
  if (aspect >= 1.15) return OVERVIEW_CAM_POS.clone();
  const zoomScale = THREE.MathUtils.clamp(1.18 / Math.max(aspect, 0.42), 1.0, 2.28);
  return OVERVIEW_TARGET.clone().addScaledVector(OVERVIEW_BASE_OFFSET, zoomScale);
}

export const ArenaViewport: React.FC<ArenaViewportProps> = ({
  viewMode,
  activeSectionId,
  activeSeatId,
  heldSeatIds,
  matchTime,
  timeOfDay,
  roofOpen,
  onOpenRoof,
  onHoverChange,
  onSelectSection,
  onSelectSeat,
  resetToken,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs synced from React props so the WebGL scene is built strictly once
  const viewModeRef = useRef<ViewMode>(viewMode);
  const activeSectionIdRef = useRef<string | null>(activeSectionId);
  const activeSeatIdRef = useRef<string | null>(activeSeatId);
  const heldSeatIdsRef = useRef<Set<string>>(heldSeatIds);
  const matchTimeRef = useRef<string>(matchTime);
  const timeOfDayRef = useRef<TimeOfDayMode>(timeOfDay);
  const roofOpenRef = useRef<boolean>(roofOpen);
  const onOpenRoofRef = useRef(onOpenRoof);
  const onHoverChangeRef = useRef(onHoverChange);
  const onSelectSectionRef = useRef(onSelectSection);
  const onSelectSeatRef = useRef(onSelectSeat);

  // External transition trigger API exposed via ref
  const transitionTriggerRef = useRef<(() => void) | null>(null);
  const rebuildSeatsTriggerRef = useRef<(() => void) | null>(null);
  const updateColorsTriggerRef = useRef<(() => void) | null>(null);
  const updateRoofTriggerRef = useRef<((open: boolean) => void) | null>(null);
  const updateMatchTimeTriggerRef = useRef<((time: string) => void) | null>(null);
  const updateTimeOfDayTriggerRef = useRef<((mode: TimeOfDayMode) => void) | null>(null);

  viewModeRef.current = viewMode;
  activeSectionIdRef.current = activeSectionId;
  activeSeatIdRef.current = activeSeatId;
  heldSeatIdsRef.current = heldSeatIds;
  matchTimeRef.current = matchTime;
  timeOfDayRef.current = timeOfDay;
  roofOpenRef.current = roofOpen;
  onOpenRoofRef.current = onOpenRoof;
  onHoverChangeRef.current = onHoverChange;
  onSelectSectionRef.current = onSelectSection;
  onSelectSeatRef.current = onSelectSeat;

  // Trigger camera transitions & seat mesh swaps when props change
  useEffect(() => {
    rebuildSeatsTriggerRef.current?.();
    transitionTriggerRef.current?.();
  }, [viewMode, activeSectionId, activeSeatId, resetToken]);

  useEffect(() => {
    updateColorsTriggerRef.current?.();
  }, [heldSeatIds]);

  useEffect(() => {
    updateRoofTriggerRef.current?.(roofOpen);
  }, [roofOpen]);

  useEffect(() => {
    updateMatchTimeTriggerRef.current?.(matchTime);
  }, [matchTime]);

  useEffect(() => {
    updateTimeOfDayTriggerRef.current?.(timeOfDay);
  }, [timeOfDay]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL probe (used strictly for rendering cost / pacing)
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is not available in this browser environment.');
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    // Scene, Fog & Luminous Floodlit Mediterranean Night / Match-Time Sky
    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x0b1426);
    scene.background = bgColor;
    const fog = new THREE.FogExp2(0x0b1426, 0.00105);
    scene.fog = fog;

    // Procedural Studio Environment Reflection
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Camera (automatically zoomed out cleanly on mobile/portrait aspect ratios)
    const initialAspect = width / Math.max(height, 1);
    let currentOverviewPos = getOverviewCamPos(initialAspect);
    const camera = new THREE.PerspectiveCamera(44, initialAspect, 0.82, 1550);
    camera.position.copy(currentOverviewPos);

    // OrbitControls (enabled strictly in overview mode)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 72;
    controls.maxDistance = initialAspect < 1.15 ? 380 : 285;
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.target.copy(OVERVIEW_TARGET);
    controls.enablePan = false;
    controls.update();

    // Balanced, atmospheric Mediterranean stadium night floodlight rig (rich details, zero over-brightness)
    const hemiLight = new THREE.HemisphereLight(0xc2d8f8, 0x162134, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.12);
    keyLight.position.set(55, 96, 48);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -115;
      keyLight.shadow.camera.right = 115;
      keyLight.shadow.camera.top = 115;
      keyLight.shadow.camera.bottom = -115;
      keyLight.shadow.bias = -0.0006;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    // Cool night skyline rim light
    const rimLight = new THREE.DirectionalLight(0x7ea8eb, 0.48);
    rimLight.position.set(-70, 56, -85);
    scene.add(rimLight);

    // Soft camera-side exterior fill so Camp Nou facade & bowl stay crisp without washing out details
    const exteriorFill = new THREE.DirectionalLight(0xaec8f0, 0.36);
    exteriorFill.position.set(-60, 68, 120);
    scene.add(exteriorFill);

    // Crisp pitch floodlights illuminating the grass field under the night ring without glaring seats
    const pitchLightLeft = new THREE.PointLight(0xf2f7ff, 340, 185, 1.38);
    pitchLightLeft.position.set(-24, 34, 0);
    scene.add(pitchLightLeft);

    const pitchLightRight = new THREE.PointLight(0xf2f7ff, 340, 185, 1.38);
    pitchLightRight.position.set(24, 34, 0);
    scene.add(pitchLightRight);

    // Subtle warm concourse bounce illuminating upper tiers & seating colors cleanly
    const bowlGlowNorth = new THREE.PointLight(0xf5c47a, 145, 138, 1.48);
    bowlGlowNorth.position.set(0, 22, -38);
    scene.add(bowlGlowNorth);

    const bowlGlowSouth = new THREE.PointLight(0xf5c47a, 135, 138, 1.48);
    bowlGlowSouth.position.set(0, 22, 38);
    scene.add(bowlGlowSouth);

    // Build Camp Nou
    const arena: BuiltArena = buildArena(renderer, isSoftwareGl);
    scene.add(arena.root);

    // Pre-compile shaders once on GPU devices
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Active section interactive seats
    let interactiveSeats: InteractiveSeatMesh[] = [];
    let interactiveHitMeshes: THREE.Mesh[] = [];

    let hoveredSectionId: string | null = null;
    let hoveredSeatId: string | null = null;

    // Camera transition state
    let isTransitioning = false;
    const goalPos = new THREE.Vector3().copy(currentOverviewPos);
    const goalTarget = new THREE.Vector3().copy(OVERVIEW_TARGET);
    let goalFov = 44;

    // First-person Seat Look state (yaw/pitch relative to seat's initial aim)
    let seatBaseYaw = 0;
    let seatLookYawOffset = 0;
    let seatLookPitch = -0.18;
    let seatTargetYawOffset = 0;
    let seatTargetPitch = -0.18;
    let seatEyePos = new THREE.Vector3();
    let seatTargetFov = 58;

    // Draggable / pannable Section Seat-Picker state (works smoothly on desktop & mobile!)
    let sectionCenter = new THREE.Vector3();
    let sectionNormal = new THREE.Vector3(0, 0, 1);
    let sectionTangent = new THREE.Vector3(1, 0, 0);
    let sectionBaseDist = 20;
    let sectionDistScale = 1.0;
    let sectionTargetDistScale = 1.0;
    let sectionPanU = 0; // left <-> right across seats
    let sectionPanV = 0; // down <-> up across rows (negative = lower row, positive = upper row)
    let sectionTargetPanU = 0;
    let sectionTargetPanV = 0;
    let sectionMaxPanU = 14;
    let sectionMaxPanV = 6;
    let sectionBaseFov = 48;

    // Pointer tracking
    let isPointerDown = false;
    let dragDistance = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let lastRaycastTime = 0;
    const pointerNDC = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();

    // Gentle cinematic opening rotation state in overview mode
    let autoOrbitActive = true;
    let autoOrbitTime = 0;
    let overviewRadius = Math.hypot(
      currentOverviewPos.x - OVERVIEW_TARGET.x,
      currentOverviewPos.z - OVERVIEW_TARGET.z
    );
    const overviewBaseAngle = Math.atan2(
      OVERVIEW_CAM_POS.x - OVERVIEW_TARGET.x,
      OVERVIEW_CAM_POS.z - OVERVIEW_TARGET.z
    );

    // Cancel camera transition & auto-orbit if user manually grabs OrbitControls in overview
    const onOrbitStart = () => {
      if (viewModeRef.current === 'overview') {
        isTransitioning = false;
        autoOrbitActive = false;
      }
    };
    controls.addEventListener('start', onOrbitStart);

    // Compute camera goal pose for each mode
    const computeSectionViewPose = (sec: ArenaSection) => {
      const t = TIER_CONFIGS[sec.tier];
      const sMid = (sec.sStart + sec.sEnd) / 2;
      const midRowOffset = t.innerOffset + t.rows * t.rowDepth * 0.5;
      const midY = t.baseY + (t.rows - 1) * t.rowRise * 0.5 + 0.65;
      const seatCenter = sampleRoundedRect(midRowOffset, sMid);

      // Pull back slightly on portrait/mobile screens so more seats & rows fit cleanly
      const baseDist =
        sec.tier === 'vip' ? 12.2 : sec.tier === 'upper' ? 28 : sec.tier === 'club' ? 22 : 17.5;
      const distInward = camera.aspect < 1.15 ? baseDist * 1.28 : baseDist;
      const fov = camera.aspect < 1.15 ? 54 : sec.tier === 'vip' ? 46 : 48;

      const camX = seatCenter.x - seatCenter.nx * distInward;
      const camZ = seatCenter.z - seatCenter.nz * distInward;
      const camY = sec.tier === 'vip' ? midY + 0.85 : midY + 1.2;

      return {
        center: new THREE.Vector3(seatCenter.x, midY, seatCenter.z),
        normal: new THREE.Vector3(seatCenter.nx, 0, seatCenter.nz).normalize(),
        tangent: new THREE.Vector3(seatCenter.tx, 0, seatCenter.tz).normalize(),
        distInward,
        halfHeight: Math.max(3.5, (t.rows * t.rowRise) * 0.95),
        halfWidth: Math.max(8, sec.seatsPerRow * 0.65),
        pos: new THREE.Vector3(camX, camY, camZ),
        target: new THREE.Vector3(seatCenter.x, midY, seatCenter.z),
        fov,
      };
    };

    const computeSeatViewPose = (sec: ArenaSection, seatId: string) => {
      const st = sec.seats.find((s) => s.id === seatId) || sec.seats[Math.floor(sec.seats.length / 2)];
      const wp = getSeatWorldPosition(sec, st.row, st.seat);
      const eye = new THREE.Vector3(wp.x - wp.nx * 0.12, wp.y + 1.18, wp.z - wp.nz * 0.12);

      // Look naturally toward center ice slightly biased toward the rink core
      const aimTarget = new THREE.Vector3(wp.x * 0.12, 1.0, wp.z * 0.08);
      const dir = aimTarget.clone().sub(eye).normalize();
      const baseYaw = Math.atan2(-dir.x, -dir.z);
      const basePitch = THREE.MathUtils.clamp(Math.asin(dir.y), -0.45, 0.28);

      return { eye, aimTarget, baseYaw, basePitch };
    };

    const applyModeTransition = () => {
      const mode = viewModeRef.current;
      const secId = activeSectionIdRef.current;
      const seatId = activeSeatIdRef.current;

      hoveredSectionId = null;
      hoveredSeatId = null;
      onHoverChangeRef.current(null);

      if (mode === 'overview') {
        controls.enabled = true;
        currentOverviewPos = getOverviewCamPos(camera.aspect);
        overviewRadius = Math.hypot(
          currentOverviewPos.x - OVERVIEW_TARGET.x,
          currentOverviewPos.z - OVERVIEW_TARGET.z
        );
        controls.maxDistance = camera.aspect < 1.15 ? 360 : 260;
        goalPos.copy(currentOverviewPos);
        goalTarget.copy(OVERVIEW_TARGET);
        goalFov = 44;
        isTransitioning = true;
        autoOrbitActive = true;
        autoOrbitTime = 0;
      } else if (mode === 'section' && secId) {
        controls.enabled = false;
        const sec = ARENA_SECTIONS.find((s) => s.id === secId);
        if (sec) {
          const pose = computeSectionViewPose(sec);
          sectionCenter.copy(pose.center);
          sectionNormal.copy(pose.normal);
          sectionTangent.copy(pose.tangent);
          sectionBaseDist = pose.distInward;
          sectionDistScale = 1.0;
          sectionTargetDistScale = 1.0;
          sectionPanU = 0;
          sectionPanV = 0;
          sectionTargetPanU = 0;
          sectionTargetPanV = 0;
          // Generous drag bounds so users can effortlessly pan to outer seats, top row & front row (and peek into neighbors!)
          sectionMaxPanU = pose.halfWidth + 5;
          sectionMaxPanV = pose.halfHeight + 4.5;
          sectionBaseFov = pose.fov;
          goalPos.copy(pose.pos);
          goalTarget.copy(pose.target);
          goalFov = pose.fov;
          isTransitioning = true;
        }
      } else if (mode === 'seat' && secId && seatId) {
        controls.enabled = false;
        const sec = ARENA_SECTIONS.find((s) => s.id === secId);
        if (sec) {
          const pose = computeSeatViewPose(sec, seatId);
          seatEyePos.copy(pose.eye);
          seatBaseYaw = pose.baseYaw;
          seatLookYawOffset = 0;
          seatTargetYawOffset = 0;
          seatLookPitch = pose.basePitch;
          seatTargetPitch = pose.basePitch;
          seatTargetFov = 58;
          goalPos.copy(pose.eye);
          goalTarget.copy(pose.aimTarget);
          goalFov = 58;
          isTransitioning = true;
        }
      }

      arena.updateSectionVisuals(hoveredSectionId, activeSectionIdRef.current, mode === 'overview');
    };

    const rebuildSeats = () => {
      const mode = viewModeRef.current;
      const secId = activeSectionIdRef.current;
      if ((mode === 'section' || mode === 'seat') && secId) {
        interactiveSeats = arena.rebuildActiveSectionSeats(
          secId,
          heldSeatIdsRef.current,
          hoveredSeatId
        );
        interactiveHitMeshes = interactiveSeats.map((s) => s.hitMesh);
      } else {
        interactiveSeats = arena.rebuildActiveSectionSeats(null, heldSeatIdsRef.current, null);
        interactiveHitMeshes = [];
      }
      arena.updateSectionVisuals(hoveredSectionId, secId, mode === 'overview');
    };

    transitionTriggerRef.current = applyModeTransition;
    rebuildSeatsTriggerRef.current = rebuildSeats;
    updateColorsTriggerRef.current = () => {
      arena.updateActiveSeatColors(heldSeatIdsRef.current, hoveredSeatId);
    };
    updateRoofTriggerRef.current = (open: boolean) => {
      arena.setRoofOpen(open);
    };
    updateMatchTimeTriggerRef.current = (time: string) => {
      arena.setMatchTime(time);
    };
    updateTimeOfDayTriggerRef.current = (mode: TimeOfDayMode) => {
      arena.setTimeOfDay(mode);
    };

    // Pre-allocated Day <-> Night lighting palette for GC-free per-frame transitions
    const nightHemiSky = new THREE.Color(0xc2d8f8);
    const dayHemiSky = new THREE.Color(0x9bc4ec);
    const nightHemiGround = new THREE.Color(0x162134);
    const dayHemiGround = new THREE.Color(0x585042);
    const nightKeyCol = new THREE.Color(0xfff1dc);
    const dayKeyCol = new THREE.Color(0xfff2da);
    const nightRimCol = new THREE.Color(0x7ea8eb);
    const dayRimCol = new THREE.Color(0xaecce8);
    const nightFillCol = new THREE.Color(0xaec8f0);
    const dayFillCol = new THREE.Color(0xe8dfd0);
    const nightKeyPos = new THREE.Vector3(55, 96, 48);
    const dayKeyPos = new THREE.Vector3(96, 126, 68);

    const applyLightingForDayFactor = (df: number) => {
      const nf = 1 - df;
      hemiLight.color.lerpColors(nightHemiSky, dayHemiSky, df);
      hemiLight.groundColor.lerpColors(nightHemiGround, dayHemiGround, df);
      hemiLight.intensity = 0.78 * nf + 0.68 * df;

      keyLight.color.lerpColors(nightKeyCol, dayKeyCol, df);
      keyLight.intensity = 1.12 * nf + 1.48 * df;
      keyLight.position.lerpVectors(nightKeyPos, dayKeyPos, df);

      rimLight.color.lerpColors(nightRimCol, dayRimCol, df);
      rimLight.intensity = 0.48 * nf + 0.24 * df;

      exteriorFill.color.lerpColors(nightFillCol, dayFillCol, df);
      exteriorFill.intensity = 0.36 * nf + 0.22 * df;

      pitchLightLeft.intensity = 340 * nf;
      pitchLightRight.intensity = 340 * nf;
      bowlGlowNorth.intensity = 145 * nf;
      bowlGlowSouth.intensity = 135 * nf;

      scene.environmentIntensity = 0.42 * nf + 0.34 * df;
      fog.density = 0.00102 * nf + 0.00042 * df;
      renderer.toneMappingExposure = 0.94 * nf + 0.86 * df;
    };

    // Initial state sync
    arena.setMatchTime(matchTimeRef.current);
    arena.setTimeOfDay(timeOfDayRef.current);
    arena.setRoofOpen(roofOpenRef.current);
    arena.updateSky(camera.position, 0, 0);
    applyLightingForDayFactor(arena.getDayFactor());
    bgColor.copy(arena.skyHorizonColor);
    fog.color.copy(arena.skyHorizonColor);
    rebuildSeats();
    arena.updateSectionVisuals(null, null, viewModeRef.current === 'overview');

    const projectWorldToScreen = (worldVec: THREE.Vector3) => {
      _v3Proj.copy(worldVec).project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: ((_v3Proj.x + 1) / 2) * rect.width,
        y: (-(_v3Proj.y - 1) / 2) * rect.height,
      };
    };

    const updatePointerNDC = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const performHoverRaycast = (ev: PointerEvent) => {
      const mode = viewModeRef.current;
      if (mode === 'seat') {
        if (hoveredSeatId || hoveredSectionId) {
          hoveredSeatId = null;
          hoveredSectionId = null;
          onHoverChangeRef.current(null);
        }
        renderer.domElement.style.cursor = isPointerDown ? 'grabbing' : 'grab';
        return;
      }

      updatePointerNDC(ev);
      raycaster.setFromCamera(pointerNDC, camera);

      if (mode === 'overview') {
        if (!roofOpenRef.current) {
          if (hoveredSectionId) {
            hoveredSectionId = null;
            arena.updateSectionVisuals(null, activeSectionIdRef.current, true);
          }
          onHoverChangeRef.current(null);
          raycaster.layers.set(3);
          const roofHits = raycaster.intersectObjects(arena.roofHitMeshes, false);
          renderer.domElement.style.cursor =
            roofHits.length > 0 ? 'pointer' : isPointerDown ? 'grabbing' : 'grab';
          return;
        }

        raycaster.layers.set(1);
        const hits = raycaster.intersectObjects(arena.sectionHitMeshes, false);
        const hitId = hits.length > 0 ? (hits[0].object.userData.sectionId as string) : null;

        if (hitId !== hoveredSectionId) {
          hoveredSectionId = hitId;
          arena.updateSectionVisuals(hoveredSectionId, activeSectionIdRef.current, true);
        }

        if (hitId) {
          const sec = ARENA_SECTIONS.find((s) => s.id === hitId);
          if (sec) {
            const t = TIER_CONFIGS[sec.tier];
            const sMid = (sec.sStart + sec.sEnd) / 2;
            const p = sampleRoundedRect(t.innerOffset + t.rows * t.rowDepth * 0.5, sMid);
            _v3A.set(p.x, t.baseY + t.rows * t.rowRise * 0.72, p.z);
            const screen = projectWorldToScreen(_v3A);
            onHoverChangeRef.current({ x: screen.x, y: screen.y, section: sec });
            renderer.domElement.style.cursor = 'pointer';
            return;
          }
        }
        onHoverChangeRef.current(null);
        renderer.domElement.style.cursor = isPointerDown ? 'grabbing' : 'grab';
      } else if (mode === 'section') {
        raycaster.layers.set(2);
        const hits = raycaster.intersectObjects(interactiveHitMeshes, false);
        const hitSeatId = hits.length > 0 ? (hits[0].object.userData.seatId as string) : null;

        if (hitSeatId !== hoveredSeatId) {
          hoveredSeatId = hitSeatId;
          arena.updateActiveSeatColors(heldSeatIdsRef.current, hoveredSeatId);
        }

        if (hitSeatId) {
          const seatObj = interactiveSeats.find((s) => s.seatId === hitSeatId);
          const sec = ARENA_SECTIONS.find((s) => s.id === activeSectionIdRef.current);
          const rec = sec?.seats.find((s) => s.id === hitSeatId);
          if (seatObj && sec && rec) {
            _v3A.set(seatObj.basePos.x, seatObj.basePos.y + 1.05, seatObj.basePos.z);
            const screen = projectWorldToScreen(_v3A);
            onHoverChangeRef.current({ x: screen.x, y: screen.y, section: sec, seat: rec });
            const clickable = rec.status === 'available' || heldSeatIdsRef.current.has(rec.id);
            renderer.domElement.style.cursor = clickable ? 'pointer' : 'not-allowed';
            return;
          }
        }
        onHoverChangeRef.current(null);
        renderer.domElement.style.cursor = isPointerDown ? 'grabbing' : 'grab';
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      isPointerDown = true;
      dragDistance = 0;
      lastPointerX = ev.clientX;
      lastPointerY = ev.clientY;
      if (viewModeRef.current === 'seat' || viewModeRef.current === 'section') {
        renderer.domElement.style.cursor = 'grabbing';
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastPointerX;
      const dy = ev.clientY - lastPointerY;
      if (isPointerDown) {
        dragDistance += Math.hypot(dx, dy);
        if (viewModeRef.current === 'seat' && !isTransitioning) {
          // Smooth drag-to-look around from fixed seat head position
          seatTargetYawOffset = THREE.MathUtils.clamp(
            seatTargetYawOffset + dx * 0.0042,
            -Math.PI * 0.68,
            Math.PI * 0.68
          );
          seatTargetPitch = THREE.MathUtils.clamp(
            seatTargetPitch + dy * 0.0036,
            -0.68,
            0.52
          );
        } else if (viewModeRef.current === 'section' && !isTransitioning) {
          // Silky drag-to-pan across rows (up/down) and seats (left/right) on desktop & mobile!
          const viewH = Math.max(container.clientHeight || window.innerHeight, 320);
          const panSpeed = ((sectionBaseDist * sectionDistScale) / viewH) * 1.15;
          // Screen-left vector = (0, 1, 0) x forward(+sectionNormal); drag right moves camera target left
          _v3A.set(0, 1, 0).cross(sectionNormal).normalize();
          const tangentDir = _v3A.dot(sectionTangent) >= 0 ? 1 : -1;
          sectionTargetPanU = THREE.MathUtils.clamp(
            sectionTargetPanU + dx * panSpeed * tangentDir,
            -sectionMaxPanU,
            sectionMaxPanU
          );
          // Drag down (dy > 0) reveals higher rows; drag up (dy < 0) reveals lower rows
          sectionTargetPanV = THREE.MathUtils.clamp(
            sectionTargetPanV + dy * panSpeed,
            -sectionMaxPanV,
            sectionMaxPanV
          );
        }
      }
      lastPointerX = ev.clientX;
      lastPointerY = ev.clientY;

      const now = performance.now();
      if (now - lastRaycastTime >= 36) {
        lastRaycastTime = now;
        performHoverRaycast(ev);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const wasClick = dragDistance < 7;
      isPointerDown = false;
      if (viewModeRef.current === 'seat' || viewModeRef.current === 'section') {
        renderer.domElement.style.cursor = 'grab';
      }
      if (!wasClick) return;

      const mode = viewModeRef.current;
      updatePointerNDC(ev);
      raycaster.setFromCamera(pointerNDC, camera);

      if (mode === 'overview') {
        if (!roofOpenRef.current) {
          raycaster.layers.set(3);
          const roofHits = raycaster.intersectObjects(arena.roofHitMeshes, false);
          if (roofHits.length > 0) {
            onOpenRoofRef.current();
            return;
          }
          raycaster.layers.set(1);
          const bowlHits = raycaster.intersectObjects(arena.sectionHitMeshes, false);
          if (bowlHits.length > 0) {
            onOpenRoofRef.current();
          }
          return;
        }

        raycaster.layers.set(1);
        const hits = raycaster.intersectObjects(arena.sectionHitMeshes, false);
        if (hits.length > 0) {
          const secId = hits[0].object.userData.sectionId as string;
          if (secId) onSelectSectionRef.current(secId);
        }
      } else if (mode === 'section') {
        raycaster.layers.set(2);
        const hits = raycaster.intersectObjects(interactiveHitMeshes, false);
        if (hits.length > 0) {
          const seatId = hits[0].object.userData.seatId as string;
          const secId = hits[0].object.userData.sectionId as string;
          const sec = ARENA_SECTIONS.find((s) => s.id === secId);
          const rec = sec?.seats.find((s) => s.id === seatId);
          if (sec && rec && (rec.status === 'available' || heldSeatIdsRef.current.has(rec.id))) {
            onSelectSeatRef.current(sec.id, rec.id);
          }
        }
      }
    };

    const onPointerLeave = () => {
      isPointerDown = false;
      hoveredSectionId = null;
      hoveredSeatId = null;
      arena.updateSectionVisuals(null, activeSectionIdRef.current, viewModeRef.current === 'overview');
      arena.updateActiveSeatColors(heldSeatIdsRef.current, null);
      onHoverChangeRef.current(null);
    };

    const onWheel = (ev: WheelEvent) => {
      if (viewModeRef.current === 'seat') {
        ev.preventDefault();
        seatTargetFov = THREE.MathUtils.clamp(seatTargetFov + ev.deltaY * 0.025, 36, 74);
      } else if (viewModeRef.current === 'section') {
        ev.preventDefault();
        // Wheel zoom inside section mode to inspect rows closer or view the whole block at once
        sectionTargetDistScale = THREE.MathUtils.clamp(
          sectionTargetDistScale + ev.deltaY * 0.0012,
          0.62,
          1.75
        );
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const aspect = w / Math.max(h, 1);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      currentOverviewPos = getOverviewCamPos(aspect);
      overviewRadius = Math.hypot(
        currentOverviewPos.x - OVERVIEW_TARGET.x,
        currentOverviewPos.z - OVERVIEW_TARGET.z
      );
      controls.maxDistance = aspect < 1.15 ? 380 : 285;
      if (viewModeRef.current === 'overview' && autoOrbitActive && !isTransitioning) {
        goalPos.copy(currentOverviewPos);
      }
    };
    window.addEventListener('resize', onResize);

    // Animation loop (paced via afterDraw on software WebGL)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedSec = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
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
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;
      elapsedSec += dt;

      // Gentle LED fascia ribbon scrolling + animated cars & walking fans
      arena.ledTextures[0].offset.x += dt * 0.016;
      arena.ledTextures[1].offset.x -= dt * 0.012;
      arena.updateLivingDetails(elapsedSec, dt);

      const mode = viewModeRef.current;

      if (isTransitioning) {
        const lambda = mode === 'seat' ? 5.2 : 4.4;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.z, lambda, dt);

        if (Math.abs(camera.fov - goalFov) > 0.04) {
          camera.fov = THREE.MathUtils.damp(camera.fov, goalFov, lambda, dt);
          camera.updateProjectionMatrix();
        }

        if (mode === 'overview') {
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTarget.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTarget.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTarget.z, lambda, dt);
          controls.update();
        } else {
          _v3B.copy(goalTarget);
          camera.lookAt(_v3B);
        }

        const dist = camera.position.distanceTo(goalPos);
        if (dist < 0.06 && Math.abs(camera.fov - goalFov) < 0.15) {
          camera.position.copy(goalPos);
          camera.fov = goalFov;
          camera.updateProjectionMatrix();
          if (mode === 'overview') {
            controls.target.copy(goalTarget);
            controls.update();
          }
          isTransitioning = false;
        }
      } else if (mode === 'overview') {
        if (autoOrbitActive) {
          autoOrbitTime += dt;
          // Smooth gentle cinematic sway around the user's preferred hero overview angle
          const angleOffset = Math.sin(autoOrbitTime * 0.28) * 0.22;
          const elevOffset = Math.sin(autoOrbitTime * 0.19) * 3.2;
          const angle = overviewBaseAngle + angleOffset;
          camera.position.set(
            OVERVIEW_TARGET.x + Math.sin(angle) * overviewRadius,
            currentOverviewPos.y + elevOffset,
            OVERVIEW_TARGET.z + Math.cos(angle) * overviewRadius
          );
          controls.target.copy(OVERVIEW_TARGET);
        }
        controls.update();
      } else if (mode === 'section') {
        // Silky damped drag-to-pan across rows (up/down) & seats (left/right) + zoom inside the section
        sectionPanU = THREE.MathUtils.damp(sectionPanU, sectionTargetPanU, 9.5, dt);
        sectionPanV = THREE.MathUtils.damp(sectionPanV, sectionTargetPanV, 9.5, dt);
        sectionDistScale = THREE.MathUtils.damp(sectionDistScale, sectionTargetDistScale, 8, dt);

        if (Math.abs(camera.fov - sectionBaseFov) > 0.04) {
          camera.fov = THREE.MathUtils.damp(camera.fov, sectionBaseFov, 8, dt);
          camera.updateProjectionMatrix();
        }

        const activeDist = sectionBaseDist * sectionDistScale;
        _v3A
          .copy(sectionCenter)
          .addScaledVector(sectionTangent, sectionPanU);
        _v3A.y += sectionPanV;

        camera.position
          .copy(_v3A)
          .addScaledVector(sectionNormal, -activeDist);
        camera.position.y += 1.2;
        camera.lookAt(_v3A);
      } else if (mode === 'seat') {
        // Silky drag-to-look around from fixed seat position
        seatLookYawOffset = THREE.MathUtils.damp(seatLookYawOffset, seatTargetYawOffset, 10, dt);
        seatLookPitch = THREE.MathUtils.damp(seatLookPitch, seatTargetPitch, 10, dt);
        if (Math.abs(camera.fov - seatTargetFov) > 0.04) {
          camera.fov = THREE.MathUtils.damp(camera.fov, seatTargetFov, 8, dt);
          camera.updateProjectionMatrix();
        }
        camera.position.copy(seatEyePos);
        _euler.set(seatLookPitch, seatBaseYaw + seatLookYawOffset, 0, 'YXZ');
        camera.quaternion.setFromEuler(_euler);
      }

      arena.updateSky(camera.position, elapsedSec, dt);
      applyLightingForDayFactor(arena.getDayFactor());
      bgColor.copy(arena.skyHorizonColor);
      fog.color.copy(arena.skyHorizonColor);
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      controls.removeEventListener('start', onOrbitStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      window.removeEventListener('resize', onResize);
      arena.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#130c0b] px-6 text-center">
        <div className="max-w-md space-y-2 border border-white/10 bg-[#1c1312] p-6">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#f6efe9]">
            3D View Unavailable
          </h2>
          <p className="text-sm text-[#c7b3ae]">{webglError}</p>
        </div>
      </div>
    );
  }

  return <div ref={mountRef} className="h-full w-full" />;
};
