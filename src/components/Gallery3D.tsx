import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { PEOPLE, SMALL_SCREEN_QUERY, prefersReducedMotion, type PersonItem } from '../data/people';
import {
  drawFallbackPortraitCanvas,
  drawImageCoverToCanvas,
  getPortraitFallbackUrl,
  getPortraitUrl,
} from '../services/portraitService';

// ── Ring geometry scaled to comfortably hang 400 unique portraits ─────
const R = 102;
const RIN = 96.2; // 5.8 m corridor width preserved
const H = 6.2;
const PW = 1.36;
const PH = (1.36 * 763) / 567; // ~1.83 m portrait aspect
const PY = 1.95;
const OUTER_COUNT = 240; // IDs 0..239
const INNER_COUNT = 160; // IDs 240..399
const STEP = (Math.PI * 2) / OUTER_COUNT;
const SPEED_SCALE = 18 / R; // Keep identical physical walking speed in metres

interface Pose {
  th: number;
  r: number;
  yaw: number;
  y: number;
  pitch: number;
}

interface PortraitEntry {
  person: PersonItem;
  wall: 'outer' | 'inner';
  angle: number;
  mesh: THREE.Mesh;
  group: THREE.Group;
  portraitCanvas: HTMLCanvasElement;
  portraitTex: THREE.CanvasTexture;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  photoLoaded: boolean;
  photoLoading: boolean;
  labelDrawnWithFonts: boolean;
}

export interface PillState {
  visible: boolean;
  x: number;
  y: number;
}

export interface Gallery3DHandle {
  step: (dir: 1 | -1) => void;
  focusPerson: (personId: number) => void;
  stepBack: () => void;
  getLastFocusedId: () => number;
  getProjectedRect: (personId: number) => DOMRect | null;
}

interface Gallery3DProps {
  blocked: boolean;
  onReady: () => void;
  onFocusChange: (focusedId: number | null) => void;
  onOpenPerson: (personId: number, rect: DOMRect | null) => void;
  onPillChange: (pill: PillState) => void;
}

// Pre-allocated math helpers
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _look = new THREE.Vector3();
const _corner = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function normalizeDeltaAngle(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return current + d;
}

function angleDiff(a: number, b: number): number {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

function isPortraitSmall(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(SMALL_SCREEN_QUERY).matches && window.innerHeight > window.innerWidth;
}

function getWalkOffset(): number {
  return (isPortraitSmall() ? 0.14 + 0.9 * ((Math.PI * 2) / 36) : 0.14) * SPEED_SCALE;
}

function getWalkPose(th: number): Pose {
  if (isPortraitSmall()) {
    return { th, r: R - 2.6, yaw: -0.34, y: 1.9, pitch: -0.1 };
  }
  return { th, r: R - 2.4, yaw: -0.22, y: 1.92, pitch: -0.12 };
}

function getFocusPose(wall: 'outer' | 'inner', angle: number): Pose {
  const portrait = isPortraitSmall();
  const dist = portrait ? 5.2 : 4.26;
  const y = portrait ? PY - 1.05 : PY - 0.52;
  if (wall === 'outer') {
    return { th: angle, r: R - dist, yaw: Math.PI / 2, y, pitch: 0 };
  }
  return { th: angle, r: RIN + dist, yaw: -Math.PI / 2, y, pitch: 0 };
}

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}
function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

// ── Shared Procedural Room Textures ───────────────────────────────────

function createWallGradientTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFloorGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#16141A';
  ctx.fillRect(0, 0, 1024, 1024);
  const r0 = (512 * RIN) / R;
  const grad = ctx.createRadialGradient(512, 512, r0, 512, 512, 512);
  grad.addColorStop(0, '#16141A');
  grad.addColorStop(0.55, '#1F1D24');
  grad.addColorStop(1, '#18161C');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(512, 512, 512, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPictureGlowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(128, 186);
  ctx.scale(1, 1.3);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255, 196, 120, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 196, 120, 0.59)');
  grad.addColorStop(0.66, 'rgba(255, 196, 120, 0.19)');
  grad.addColorStop(1, 'rgba(255, 196, 120, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-200, -250, 400, 500);
  ctx.restore();

  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createLinearGradient(0, 0, 0, h);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.4, 'rgba(255,255,255,1)');
  mask.addColorStop(0.7, 'rgba(255,255,255,0.16)');
  mask.addColorStop(0.9, 'rgba(255,255,255,0)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.125,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0.5)');
  grad.addColorStop(0.25, 'rgba(0,0,0,0.5)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(out + '…').width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out.trimEnd() + '…';
}

function drawLabelCanvas(canvas: HTMLCanvasElement, person: PersonItem): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'alphabetic';

  const maxW = canvas.width - 37;

  ctx.fillStyle = '#F2ECE2';
  ctx.font = '500 39px "Newsreader", Georgia, serif';
  ctx.fillText(fitText(ctx, person.name, maxW), 19, 60);

  ctx.fillStyle = '#F2ECE2';
  ctx.font = 'italic 400 30px "Newsreader", Georgia, serif';
  ctx.fillText(fitText(ctx, person.knownFor, maxW), 19, 105);

  ctx.fillStyle = 'rgba(242, 236, 226, 0.72)';
  ctx.font = '400 19px "DM Mono", ui-monospace, monospace';
  const num = String(person.id + 1).padStart(3, '0');
  ctx.fillText(fitText(ctx, `#${num} · ${person.years}`, maxW), 19, 149);
}

function createCurvedGlowGeometry(
  width: number,
  height: number,
  rr: number,
  sign: 1 | -1,
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 24, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = sign * (rr - Math.sqrt(Math.max(0, rr * rr - x * x)));
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export const Gallery3D = forwardRef<Gallery3DHandle, Gallery3DProps>(function Gallery3D(
  { blocked, onReady, onFocusChange, onOpenPerson, onPillChange },
  forwardedRef,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const blockedRef = useRef(blocked);
  const callbacksRef = useRef({ onReady, onFocusChange, onOpenPerson, onPillChange });

  blockedRef.current = blocked;
  callbacksRef.current = { onReady, onFocusChange, onOpenPerson, onPillChange };

  const handleRef = useRef<Gallery3DHandle>({
    step: () => {},
    focusPerson: () => {},
    stepBack: () => {},
    getLastFocusedId: () => 0,
    getProjectedRect: () => null,
  });

  useImperativeHandle(forwardedRef, () => handleRef.current, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const containerEl = container;

    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    containerEl.appendChild(renderer.domElement);

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#26232C');
    scene.fog = new THREE.Fog('#26232C', 10, 48);

    const getFov = () => (window.innerWidth >= window.innerHeight ? 56 : 70);
    const camera = new THREE.PerspectiveCamera(
      getFov(),
      window.innerWidth / window.innerHeight,
      0.05,
      100,
    );

    scene.add(new THREE.HemisphereLight(0xfffdf6, 0xe9cfa6, 1.55));
    scene.add(new THREE.AmbientLight(0xfff6e6, 0.55));

    // Room cylinder walls, floor, ceiling
    const outerWallGeo = new THREE.CylinderGeometry(R, R, H, 240, 1, true);
    const outerWallTex = createWallGradientTexture([
      [0, '#1C1A21'],
      [0.2, '#2A2730'],
      [0.6, '#2A2730'],
      [0.86, '#25222B'],
      [1, '#18161C'],
    ]);
    const outerWallMat = new THREE.MeshBasicMaterial({ map: outerWallTex, side: THREE.BackSide });
    const outerWall = new THREE.Mesh(outerWallGeo, outerWallMat);
    outerWall.position.y = H / 2;
    scene.add(outerWall);

    const innerWallGeo = new THREE.CylinderGeometry(RIN, RIN, H, 220, 1, true);
    const innerWallTex = createWallGradientTexture([
      [0, '#1E1C23'],
      [0.3, '#2E2B35'],
      [0.8, '#2A2730'],
      [1, '#1A181F'],
    ]);
    const innerWallMat = new THREE.MeshBasicMaterial({ map: innerWallTex, side: THREE.FrontSide });
    const innerWall = new THREE.Mesh(innerWallGeo, innerWallMat);
    innerWall.position.y = H / 2;
    scene.add(innerWall);

    const floorGeo = new THREE.CircleGeometry(R, 240);
    const floorTex = createFloorGradientTexture();
    const floorMat = new THREE.MeshBasicMaterial({ map: floorTex });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const ceilingGeo = new THREE.CircleGeometry(R, 240);
    const ceilingMat = new THREE.MeshBasicMaterial({ color: '#211E26', side: THREE.BackSide });
    const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
    ceiling.rotation.x = -Math.PI / 2;
    ceiling.position.y = H;
    scene.add(ceiling);

    // Shared geometries & materials for all 400 portrait groups
    const glowTex = createPictureGlowTexture();
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    const outerGlowGeo = createCurvedGlowGeometry(1.75 * PW, 1.6 * PH, R - 0.02, 1);
    const innerGlowGeo = createCurvedGlowGeometry(1.75 * PW, 1.6 * PH, RIN + 0.02, -1);

    const shadowTex = createShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.25 * PW, 1.18 * PH);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      fog: true,
    });

    const frameGeo = new THREE.BoxGeometry(PW + 0.07, PH + 0.07, 0.06);
    const frameMat = new THREE.MeshBasicMaterial({ color: '#B8893E' });
    const printGeo = new THREE.PlaneGeometry(PW, PH);
    const labelGeo = new THREE.PlaneGeometry(0.98, (0.98 * 208) / 512);

    const entries: PortraitEntry[] = [];
    const pickables: THREE.Mesh[] = [];
    const entryByWikiTitle = new Map<string, PortraitEntry>();
    const printMaterials: THREE.MeshBasicMaterial[] = [];
    const labelMaterials: THREE.MeshBasicMaterial[] = [];

    function createEntry(wall: 'outer' | 'inner', angle: number, person: PersonItem): PortraitEntry {
      const group = new THREE.Group();
      const radius = wall === 'outer' ? R - 0.02 : RIN + 0.02;
      group.position.set(radius * Math.cos(angle), 0, radius * Math.sin(angle));
      if (wall === 'outer') {
        group.lookAt(0, 0, 0);
      } else {
        group.lookAt(group.position.x * 2, 0, group.position.z * 2);
      }

      const glowMesh = new THREE.Mesh(wall === 'outer' ? outerGlowGeo : innerGlowGeo, glowMat);
      glowMesh.position.set(0, PY + 0.276 * PH, 0.005);
      glowMesh.renderOrder = 1;
      group.add(glowMesh);

      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.position.set(0.05, PY - 0.06, 0.01);
      shadowMesh.renderOrder = 2;
      group.add(shadowMesh);

      const frameMesh = new THREE.Mesh(frameGeo, frameMat);
      frameMesh.position.set(0, PY, 0.045);
      group.add(frameMesh);

      const portraitCanvas = document.createElement('canvas');
      portraitCanvas.width = 240;
      portraitCanvas.height = 320;
      drawFallbackPortraitCanvas(portraitCanvas, person);
      const portraitTex = new THREE.CanvasTexture(portraitCanvas);
      portraitTex.colorSpace = THREE.SRGBColorSpace;
      portraitTex.anisotropy = maxAniso;
      portraitTex.needsUpdate = true;
      const pMat = new THREE.MeshBasicMaterial({ map: portraitTex });
      printMaterials.push(pMat);

      const printMesh = new THREE.Mesh(printGeo, pMat);
      printMesh.position.set(0, PY, 0.077);
      group.add(printMesh);

      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 448;
      labelCanvas.height = 182;
      drawLabelCanvas(labelCanvas, person);
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      labelTex.anisotropy = maxAniso;
      labelTex.needsUpdate = true;
      const lMat = new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
        depthWrite: false,
        fog: true,
      });
      labelMaterials.push(lMat);

      const labelMesh = new THREE.Mesh(labelGeo, lMat);
      labelMesh.position.set(-PW / 2 + 0.49, PY - PH / 2 - 0.42, 0.02);
      labelMesh.renderOrder = 3;
      group.add(labelMesh);

      scene.add(group);

      const entry: PortraitEntry = {
        person,
        wall,
        angle,
        mesh: printMesh,
        group,
        portraitCanvas,
        portraitTex,
        labelCanvas,
        labelTex,
        photoLoaded: false,
        photoLoading: false,
        labelDrawnWithFonts: false,
      };
      printMesh.userData.entry = entry;
      entries.push(entry);
      pickables.push(printMesh);
      entryByWikiTitle.set(person.wikiTitle, entry);
      return entry;
    }

    // Place 240 unique portraits on the outer wall (IDs 0..239)
    for (let s = 0; s < OUTER_COUNT; s++) {
      const person = PEOPLE[s];
      if (!person) break;
      createEntry('outer', s * ((Math.PI * 2) / OUTER_COUNT), person);
    }
    // Place 160 unique portraits on the inner wall (IDs 240..399)
    for (let k = 0; k < INNER_COUNT; k++) {
      const person = PEOPLE[OUTER_COUNT + k];
      if (!person) break;
      createEntry('inner', (k + 0.5) * ((Math.PI * 2) / INNER_COUNT), person);
    }

    // ── Camera & Interaction State ────────────────────────────────────
    let walkOffset = getWalkOffset();
    let targetTh = walkOffset;
    const baseWalk = getWalkPose(walkOffset);
    const pose: Pose = { ...baseWalk };

    let focusedEntry: PortraitEntry | null = null;
    let lastFocusedId = 0;
    let glide: {
      startTime: number;
      duration: number;
      from: Pose;
      to: Pose;
      mode: 'focus' | 'walk' | 'intro';
    } | null = null;

    let introStarted = false;
    let destroyed = false;

    const loadedOrQueued = new Set<number>();
    let activeImgDownloads = 0;
    const MAX_IMG_DOWNLOADS = 6;
    const imgQueue: PortraitEntry[] = [];

    function pumpImageQueue() {
      while (!destroyed && activeImgDownloads < MAX_IMG_DOWNLOADS && imgQueue.length > 0) {
        // Always pick the queued entry closest to current camera angle
        let bestIdx = 0;
        let bestDist = angleDiff(imgQueue[0].angle, pose.th);
        for (let i = 1; i < imgQueue.length; i++) {
          const d = angleDiff(imgQueue[i].angle, pose.th);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        const entry = imgQueue.splice(bestIdx, 1)[0];
        if (!entry || entry.photoLoaded) continue;
        const primaryUrl = getPortraitUrl(entry.person.id);
        if (!primaryUrl) continue;

        activeImgDownloads++;
        entry.photoLoading = true;

        const loadUrl = (url: string, isRetry: boolean) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.referrerPolicy = 'no-referrer';
          img.decoding = 'async';
          img.onload = () => {
            entry.photoLoading = false;
            activeImgDownloads--;
            if (!destroyed) {
              drawImageCoverToCanvas(entry.portraitCanvas, img);
              entry.portraitTex.needsUpdate = true;
              entry.photoLoaded = true;
              requestRender();
            }
            pumpImageQueue();
          };
          img.onerror = () => {
            if (!isRetry) {
              const alt = getPortraitFallbackUrl(url);
              if (alt) {
                loadUrl(alt, true);
                return;
              }
            }
            entry.photoLoading = false;
            activeImgDownloads--;
            pumpImageQueue();
          };
          img.src = url;
        };

        loadUrl(primaryUrl, false);
      }
    }

    function prioritizeNearbyPortraits() {
      if (destroyed) return;
      for (const entry of entries) {
        if (entry.photoLoaded || loadedOrQueued.has(entry.person.id)) continue;
        loadedOrQueued.add(entry.person.id);
        imgQueue.push(entry);
      }
      pumpImageQueue();
    }

    function applyCameraPose(p: Pose) {
      _pos.set(p.r * Math.cos(p.th), p.y, p.r * Math.sin(p.th));
      _tan.set(Math.sin(p.th), 0, -Math.cos(p.th));
      _norm.set(Math.cos(p.th), 0, Math.sin(p.th));
      _dir
        .copy(_tan)
        .multiplyScalar(Math.cos(p.yaw))
        .addScaledVector(_norm, Math.sin(p.yaw));
      _look.copy(_pos).add(_dir);
      _look.y += p.pitch;
      camera.position.copy(_pos);
      camera.lookAt(_look);
    }

    function startIntro() {
      if (introStarted || destroyed) return;
      introStarted = true;
      const wp = getWalkPose(targetTh);
      if (prefersReducedMotion()) {
        Object.assign(pose, wp);
        applyCameraPose(pose);
        glide = null;
      } else {
        const from: Pose = {
          ...wp,
          th: wp.th + 0.16 * SPEED_SCALE,
          r: wp.r - 0.35,
        };
        Object.assign(pose, from);
        applyCameraPose(pose);
        glide = {
          startTime: performance.now(),
          duration: 1400,
          from,
          to: wp,
          mode: 'intro',
        };
      }
      prioritizeNearbyPortraits();
      requestRender();
    }

    function projectEntryRect(entry: PortraitEntry): DOMRect | null {
      entry.mesh.updateWorldMatrix(true, false);
      const hw = PW / 2;
      const hh = PH / 2;
      const corners = [
        [-hw, -hh, 0],
        [hw, -hh, 0],
        [-hw, hh, 0],
        [hw, hh, 0],
      ];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [cx, cy, cz] of corners) {
        _corner.set(cx, cy, cz).applyMatrix4(entry.mesh.matrixWorld).project(camera);
        const sx = ((_corner.x + 1) / 2) * window.innerWidth;
        const sy = (-(_corner.y - 1) / 2) * window.innerHeight;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
      if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return null;
      return new DOMRect(minX, minY, maxX - minX, maxY - minY);
    }

    function updateSmallScreenPill() {
      if (!focusedEntry || blockedRef.current) {
        callbacksRef.current.onPillChange({ visible: false, x: 0, y: 0 });
        return;
      }
      if (window.matchMedia(SMALL_SCREEN_QUERY).matches) {
        const rect = projectEntryRect(focusedEntry);
        if (rect) {
          callbacksRef.current.onPillChange({
            visible: true,
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height * 0.55,
          });
        }
      }
    }

    function focusEntry(entry: PortraitEntry) {
      focusedEntry = entry;
      lastFocusedId = entry.person.id;
      callbacksRef.current.onFocusChange(entry.person.id);

      const rawTarget = getFocusPose(entry.wall, entry.angle);
      const shortTh = normalizeDeltaAngle(rawTarget.th, pose.th);
      const to: Pose = { ...rawTarget, th: shortTh };

      if (prefersReducedMotion()) {
        Object.assign(pose, to);
        targetTh = to.th;
        glide = null;
        applyCameraPose(pose);
        updateSmallScreenPill();
      } else {
        glide = {
          startTime: performance.now(),
          duration: 950,
          from: { ...pose },
          to,
          mode: 'focus',
        };
        targetTh = to.th;
      }
      prioritizeNearbyPortraits();
      requestRender();
    }

    function stepBack() {
      if (!focusedEntry && glide?.mode !== 'focus') return;
      focusedEntry = null;
      callbacksRef.current.onFocusChange(null);
      callbacksRef.current.onPillChange({ visible: false, x: 0, y: 0 });
      const nextWalkTh = pose.th + walkOffset;
      targetTh = nextWalkTh;
      const to = getWalkPose(nextWalkTh);
      if (prefersReducedMotion()) {
        Object.assign(pose, to);
        glide = null;
        applyCameraPose(pose);
      } else {
        glide = {
          startTime: performance.now(),
          duration: 950,
          from: { ...pose },
          to,
          mode: 'walk',
        };
      }
      requestRender();
    }

    function stepSlot(dir: 1 | -1) {
      if (focusedEntry) {
        stepBack();
      }
      if (glide?.mode === 'intro') {
        glide = null;
      }
      targetTh = (Math.round((targetTh - walkOffset) / STEP) - dir) * STEP + walkOffset;
      if (prefersReducedMotion()) {
        const wp = getWalkPose(targetTh);
        Object.assign(pose, wp);
        applyCameraPose(pose);
      }
      prioritizeNearbyPortraits();
      requestRender();
    }

    function focusPerson(personId: number) {
      const target = entries.find((e) => e.person.id === personId);
      if (target) focusEntry(target);
    }

    handleRef.current = {
      step: stepSlot,
      focusPerson,
      stepBack,
      getLastFocusedId: () => lastFocusedId,
      getProjectedRect: (personId: number) => {
        const target = entries.find((e) => e.person.id === personId);
        return target ? projectEntryRect(target) : null;
      },
    };

    // ── Input & Raycasting ────────────────────────────────────────────
    const raycaster = new THREE.Raycaster();
    let dragging = false;
    let dragged = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let downAngle = 0;
    let activePointerId: number | null = null;
    let lastHoverCheck = 0;
    let lastPriorityCheck = 0;

    function hitTest(clientX: number, clientY: number): PortraitEntry | null {
      _ndc.x = (clientX / window.innerWidth) * 2 - 1;
      _ndc.y = -(clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(_ndc, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length === 0) return null;
      return (hits[0].object.userData.entry as PortraitEntry) || null;
    }

    function onWheel(e: WheelEvent) {
      if (blockedRef.current) return;
      e.preventDefault();
      if (focusedEntry) stepBack();
      if (glide?.mode === 'intro') glide = null;
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      targetTh -= dy * 0.0016 * SPEED_SCALE;
      if (prefersReducedMotion()) {
        const wp = getWalkPose(targetTh);
        Object.assign(pose, wp);
        applyCameraPose(pose);
      }
      requestRender();
    }

    function onPointerDown(e: PointerEvent) {
      if (blockedRef.current) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      activePointerId = e.pointerId;
      dragging = true;
      dragged = false;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      downAngle = targetTh;
      containerEl.setPointerCapture?.(e.pointerId);
    }

    function onPointerMove(e: PointerEvent) {
      if (blockedRef.current) return;

      if (dragging && e.pointerId === activePointerId) {
        const dx = e.clientX - pointerDownX;
        const dy = e.clientY - pointerDownY;
        if (!dragged && Math.hypot(dx, dy) > 6) {
          dragged = true;
          containerEl.classList.add('dragging');
          containerEl.classList.remove('hovering');
          callbacksRef.current.onPillChange({ visible: false, x: 0, y: 0 });
          if (focusedEntry) {
            stepBack();
            downAngle = targetTh;
          }
          if (glide?.mode === 'intro') glide = null;
        }
        if (dragged) {
          const small = window.matchMedia(SMALL_SCREEN_QUERY).matches;
          const factor = (small ? 0.0042 : 0.0022) * SPEED_SCALE;
          const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
          targetTh = downAngle + delta * factor;
          if (prefersReducedMotion()) {
            const wp = getWalkPose(targetTh);
            Object.assign(pose, wp);
            applyCameraPose(pose);
          }
          requestRender();
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 28) return;
      lastHoverCheck = now;

      const hit = hitTest(e.clientX, e.clientY);
      if (hit) {
        containerEl.classList.add('hovering');
        if (focusedEntry && hit === focusedEntry && !window.matchMedia(SMALL_SCREEN_QUERY).matches) {
          callbacksRef.current.onPillChange({ visible: true, x: e.clientX, y: e.clientY });
        } else if (!window.matchMedia(SMALL_SCREEN_QUERY).matches) {
          callbacksRef.current.onPillChange({ visible: false, x: 0, y: 0 });
        }
      } else {
        containerEl.classList.remove('hovering');
        if (!window.matchMedia(SMALL_SCREEN_QUERY).matches) {
          callbacksRef.current.onPillChange({ visible: false, x: 0, y: 0 });
        }
      }
    }

    function onPointerUp(e: PointerEvent) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      const wasDragged = dragged;
      dragging = false;
      dragged = false;
      activePointerId = null;
      containerEl.classList.remove('dragging');
      if (blockedRef.current || wasDragged) return;

      const hit = hitTest(e.clientX, e.clientY);
      if (hit) {
        if (focusedEntry && hit === focusedEntry) {
          const rect = projectEntryRect(hit);
          callbacksRef.current.onPillChange({ visible: false, x: 0, y: 0 });
          callbacksRef.current.onOpenPerson(hit.person.id, rect);
        } else {
          focusEntry(hit);
        }
      } else if (focusedEntry) {
        stepBack();
      }
    }

    function onPointerLeave() {
      containerEl.classList.remove('hovering');
      if (!window.matchMedia(SMALL_SCREEN_QUERY).matches) {
        callbacksRef.current.onPillChange({ visible: false, x: 0, y: 0 });
      }
    }

    function onResize() {
      walkOffset = getWalkOffset();
      camera.fov = getFov();
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (!focusedEntry && !glide) {
        const wp = getWalkPose(pose.th);
        pose.r = wp.r;
        pose.yaw = wp.yaw;
        pose.y = wp.y;
        pose.pitch = wp.pitch;
      }
      applyCameraPose(pose);
      updateSmallScreenPill();
      requestRender();
    }

    function onContextLost(e: Event) {
      e.preventDefault();
    }

    function onContextRestored() {
      requestRender();
    }

    containerEl.addEventListener('wheel', onWheel, { passive: false });
    containerEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    containerEl.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    let frameId = 0;
    let lastTime = performance.now();
    let renderScheduled = false;
    let gpuBusy = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (destroyed) {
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

    function stepFrame(now: number) {
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let keepAnimating = false;

      if (glide) {
        const rawT = Math.min(1, (now - glide.startTime) / glide.duration);
        if (glide.mode === 'intro') {
          const k = easeOutExpo(rawT);
          pose.th = glide.from.th + (glide.to.th - glide.from.th) * k;
          pose.r = glide.from.r + (glide.to.r - glide.from.r) * k;
          pose.yaw = glide.to.yaw;
          pose.y = glide.to.y;
          pose.pitch = glide.to.pitch;
        } else {
          const kTh = easeOutQuart(rawT);
          const kYaw = easeOutQuad(rawT);
          const kOther = easeOutCubic(rawT);
          pose.th = glide.from.th + (glide.to.th - glide.from.th) * kTh;
          pose.yaw = glide.from.yaw + (glide.to.yaw - glide.from.yaw) * kYaw;
          pose.r = glide.from.r + (glide.to.r - glide.from.r) * kOther;
          pose.y = glide.from.y + (glide.to.y - glide.from.y) * kOther;
          pose.pitch = glide.from.pitch + (glide.to.pitch - glide.from.pitch) * kOther;
        }
        if (rawT >= 1) {
          Object.assign(pose, glide.to);
          const finishedMode = glide.mode;
          glide = null;
          if (finishedMode === 'focus') updateSmallScreenPill();
          prioritizeNearbyPortraits();
        } else {
          keepAnimating = true;
        }
      } else if (!focusedEntry) {
        const wp = getWalkPose(targetTh);
        const alpha = prefersReducedMotion() ? 1 : 1 - Math.exp(-dt / 0.36);
        pose.th += (targetTh - pose.th) * alpha;
        pose.r += (wp.r - pose.r) * Math.min(1, alpha * 2);
        pose.yaw += (wp.yaw - pose.yaw) * Math.min(1, alpha * 2);
        pose.y += (wp.y - pose.y) * Math.min(1, alpha * 2);
        pose.pitch += (wp.pitch - pose.pitch) * Math.min(1, alpha * 2);

        if (
          Math.abs(targetTh - pose.th) > 0.0001 ||
          Math.abs(wp.r - pose.r) > 0.001 ||
          Math.abs(wp.yaw - pose.yaw) > 0.0005
        ) {
          keepAnimating = true;
          if (now - lastPriorityCheck > 420) {
            lastPriorityCheck = now;
            prioritizeNearbyPortraits();
          }
        } else {
          pose.th = targetTh;
          Object.assign(pose, wp);
          prioritizeNearbyPortraits();
        }
      }

      applyCameraPose(pose);
      renderer.render(scene, camera);

      return keepAnimating;
    }

    function requestRender() {
      if (destroyed || renderScheduled || gpuBusy) return;
      renderScheduled = true;
      frameId = requestAnimationFrame((now) => {
        renderScheduled = false;
        if (destroyed) return;
        gpuBusy = true;
        const more = stepFrame(now);
        const finish = () => {
          gpuBusy = false;
          if (!destroyed && more) requestRender();
        };
        if (isSoftwareGl) afterDraw(finish);
        else finish();
      });
    }

    applyCameraPose(pose);
    prioritizeNearbyPortraits();
    requestRender();

    // Redraw labels cleanly once Google Fonts load
    const fontPromise = document.fonts ? document.fonts.ready : Promise.resolve();
    const finishBoot = () => {
      if (destroyed || introStarted) return;
      callbacksRef.current.onReady();
      startIntro();
    };

    const failsafeTimer = window.setTimeout(finishBoot, 2500);

    fontPromise.then(() => {
      if (destroyed) return;
      for (const e of entries) {
        drawLabelCanvas(e.labelCanvas, e.person);
        e.labelTex.needsUpdate = true;
        e.labelDrawnWithFonts = true;
        if (!e.photoLoaded) {
          drawFallbackPortraitCanvas(e.portraitCanvas, e.person);
          e.portraitTex.needsUpdate = true;
        }
      }
      requestRender();
      finishBoot();
    });

    return () => {
      destroyed = true;
      window.clearTimeout(failsafeTimer);
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      containerEl.removeEventListener('wheel', onWheel);
      containerEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      containerEl.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      outerWallGeo.dispose();
      outerWallTex.dispose();
      outerWallMat.dispose();
      innerWallGeo.dispose();
      innerWallTex.dispose();
      innerWallMat.dispose();
      floorGeo.dispose();
      floorTex.dispose();
      floorMat.dispose();
      ceilingGeo.dispose();
      ceilingMat.dispose();
      glowTex.dispose();
      glowMat.dispose();
      outerGlowGeo.dispose();
      innerGlowGeo.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      frameGeo.dispose();
      frameMat.dispose();
      printGeo.dispose();
      labelGeo.dispose();
      entries.forEach((e) => {
        e.portraitTex.dispose();
        e.labelTex.dispose();
      });
      printMaterials.forEach((m) => m.dispose());
      labelMaterials.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === containerEl) {
        containerEl.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <main id="gallery" ref={containerRef} aria-label="Mashhurlar zali 3D galereyasi" />;
});
