import { PRNG } from '../core/prng';
import type { WorldLineEngine } from './engine';
import type {
  LandmarkKind,
  RuntimeNode,
  RuntimeRelic,
  ViewLayer,
  VisualProfile,
} from './types';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface HitTarget {
  kind: 'node' | 'relic';
  id: string;
}

interface MicroBuilding {
  nodeIdx: number;
  dx: number; // normalized offset
  dy: number;
  bw: number;
  bh: number;
  seed: number;
}

interface SwarmParticle {
  edgeIdx: number;
  t: number;
  speed: number;
  dir: 1 | -1;
  laneOffset: number;
  kind: 'surface' | 'patrol' | 'shadow';
  phase: number;
}

interface AshMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  ttl: number;
  maxTtl: number;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  phase: number;
}

function inferLandmark(n: RuntimeNode, stageType: string): LandmarkKind {
  if (n.landmark) return n.landmark;
  if (stageType === 'cosmic') {
    if (n.kind === 'military') return 'antenna_array';
    if (n.kind === 'secret') return 'secret_lab';
    return 'orbital_station';
  }
  switch (n.kind) {
    case 'hq':
      return 'megatower';
    case 'hub':
      return 'skyline';
    case 'military':
      return 'police_hq';
    case 'industrial':
      return 'port';
    case 'secret':
      return 'secret_lab';
    default:
      return 'housing';
  }
}

function getVisualProfile(engine: WorldLineEngine): VisualProfile {
  if (engine.scenario.visual) return engine.scenario.visual;
  const st = engine.scenario.meta.stageType;
  if (st === 'cosmic') {
    return {
      terrainPreset: 'orbital_sector',
      surfaceSwarm: 'fleets',
      shadowSwarm: 'probes',
      clashFx: 'orbital_strike',
      corruptFx: 'siren_lockdown',
      shadowHeatColor: '#f59e0b',
    };
  }
  if (st === 'geo') {
    return {
      terrainPreset: 'walled_realm',
      surfaceSwarm: 'citizens',
      shadowSwarm: 'miasma',
      clashFx: 'slash_beam',
      corruptFx: 'tide_surge',
      shadowHeatColor: '#a855f7',
    };
  }
  return {
    terrainPreset: 'coastal_metro',
    surfaceSwarm: 'traffic',
    shadowSwarm: 'prowlers',
    clashFx: 'slash_beam',
    corruptFx: 'window_corrupt',
    shadowHeatColor: '#f43f5e',
  };
}

export class TacticalRenderer {
  private shadowBlend = 0;
  private cachedScenarioId = '';
  private buildings: MicroBuilding[] = [];
  private swarm: SwarmParticle[] = [];
  private stars: StarDot[] = [];
  private motes: AshMote[] = [];
  private shakeIntensity = 0;
  private lastShockwaveCount = 0;

  // 1:1 Aspect-Preserving Virtual World Camera (zero horizontal squashing!)
  private readonly worldW = 1200;
  private readonly worldH = 740;
  private camX = 600;
  private camY = 370;
  private camZoom = 1;
  private targetCamX = 600;
  private targetCamY = 370;
  private targetCamZoom = 1;
  private cameraInitialized = false;

  resetCamera(viewW: number, viewH: number, leftInset = 0, rightInset = 0): void {
    const usableW = Math.max(420, viewW - leftInset - rightInset);
    const fitX = (usableW * 0.9) / this.worldW;
    const fitY = (viewH * 0.82) / this.worldH;
    this.targetCamZoom = Math.max(0.52, Math.min(1.42, Math.min(fitX, fitY)));
    const centerShiftX = ((rightInset - leftInset) * 0.5) / this.targetCamZoom;
    this.targetCamX = this.worldW * 0.5 + centerShiftX;
    this.targetCamY = this.worldH * 0.5;
    if (!this.cameraInitialized) {
      this.camX = this.targetCamX;
      this.camY = this.targetCamY;
      this.camZoom = this.targetCamZoom;
      this.cameraInitialized = true;
    }
  }

  /**
   * Smoothly pans the 1:1 map so the chosen normalized (nx, ny) target rests centered
   * inside the unobstructed space between open left/right panels without squashing aspect ratio!
   */
  focusNormalized(
    nx: number,
    ny: number,
    viewW: number,
    viewH: number,
    leftInset = 0,
    rightInset = 0
  ): void {
    const wx = nx * this.worldW;
    const wy = ny * this.worldH;
    const visualCenterOffsetX = (leftInset - rightInset) * 0.5;
    const usableW = Math.max(360, viewW - leftInset - rightInset);
    const fitX = (usableW * 0.88) / this.worldW;
    const fitY = (viewH * 0.84) / this.worldH;
    const minZoom = Math.max(0.62, Math.min(1.15, Math.min(fitX, fitY)));
    if (this.targetCamZoom < minZoom) {
      this.targetCamZoom = minZoom;
    }
    this.targetCamX = Math.max(120, Math.min(this.worldW - 120, wx - visualCenterOffsetX / Math.max(0.45, this.targetCamZoom)));
    this.targetCamY = Math.max(80, Math.min(this.worldH - 80, wy));
  }

  panByScreenDelta(dx: number, dy: number): void {
    this.camX = Math.max(-180, Math.min(this.worldW + 180, this.camX - dx / this.camZoom));
    this.camY = Math.max(-140, Math.min(this.worldH + 140, this.camY - dy / this.camZoom));
    this.targetCamX = this.camX;
    this.targetCamY = this.camY;
  }

  zoomAtScreenPoint(factor: number, sx: number, sy: number, viewW: number, viewH: number): void {
    const beforeWx = this.camX + (sx - viewW * 0.5) / this.camZoom;
    const beforeWy = this.camY + (sy - viewH * 0.5) / this.camZoom;
    this.camZoom = Math.max(0.5, Math.min(2.4, this.camZoom * factor));
    this.targetCamZoom = this.camZoom;
    const afterWx = this.camX + (sx - viewW * 0.5) / this.camZoom;
    const afterWy = this.camY + (sy - viewH * 0.5) / this.camZoom;
    this.camX += beforeWx - afterWx;
    this.camY += beforeWy - afterWy;
    this.targetCamX = this.camX;
    this.targetCamY = this.camY;
  }

  private ensureSceneCache(engine: WorldLineEngine): void {
    const key = `${engine.scenario.meta.id}_${engine.nodes.length}_${engine.scenario.edges.length}`;
    if (this.cachedScenarioId === key) return;
    this.cachedScenarioId = key;

    const rng = new PRNG(engine.scenario.meta.seed + 77);
    this.buildings = [];
    this.swarm = [];
    this.stars = [];
    this.motes = [];

    // 1. Procedural micro-buildings clustered organically around every metro/walled district
    engine.nodes.forEach((n, nodeIdx) => {
      const count = n.kind === 'hub' || n.kind === 'residential' ? 38 : n.kind === 'hq' ? 28 : 18;
      for (let i = 0; i < count; i++) {
        const angle = rng.range(0, Math.PI * 2);
        const dist = Math.pow(rng.next(), 0.72) * 0.088 + 0.016;
        this.buildings.push({
          nodeIdx,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist * 0.85,
          bw: rng.int(4, 11),
          bh: rng.int(4, 14),
          seed: rng.next(),
        });
      }
    });

    // 2. Ambient living swarm particles moving along edges
    const edgeCount = Math.max(1, engine.scenario.edges.length);
    for (let i = 0; i < 130; i++) {
      this.swarm.push({
        edgeIdx: i % edgeCount,
        t: rng.next(),
        speed: rng.range(0.06, 0.16),
        dir: rng.next() < 0.5 ? 1 : -1,
        laneOffset: rng.range(-3.5, 3.5),
        kind: i % 13 === 0 ? 'patrol' : 'surface',
        phase: rng.range(0, Math.PI * 2),
      });
    }
    for (let i = 0; i < 80; i++) {
      this.swarm.push({
        edgeIdx: i % edgeCount,
        t: rng.next(),
        speed: rng.range(0.09, 0.22),
        dir: rng.next() < 0.5 ? 1 : -1,
        laneOffset: rng.range(-10, 10),
        kind: 'shadow',
        phase: rng.range(0, Math.PI * 2),
      });
    }

    // 3. Deep space starfield
    for (let i = 0; i < 160; i++) {
      this.stars.push({
        x: rng.next(),
        y: rng.next(),
        r: rng.range(0.6, 1.8),
        phase: rng.range(0, Math.PI * 2),
      });
    }
  }

  private project(nx: number, ny: number, w: number, h: number): { x: number; y: number } {
    const wx = nx * this.worldW;
    const wy = ny * this.worldH;
    return {
      x: w * 0.5 + (wx - this.camX) * this.camZoom,
      y: h * 0.5 + (wy - this.camY) * this.camZoom,
    };
  }

  hitTest(
    sx: number,
    sy: number,
    w: number,
    h: number,
    engine: WorldLineEngine
  ): HitTarget | null {
    for (const r of engine.relics) {
      const pos = this.getRelicScreenPos(r, w, h, engine);
      if (Math.hypot(sx - pos.x, sy - pos.y) <= 22) {
        return { kind: 'relic', id: r.id };
      }
    }
    for (const n of engine.nodes) {
      const p = this.project(n.x, n.y, w, h);
      if (Math.hypot(sx - p.x, sy - p.y) <= 28) {
        return { kind: 'node', id: n.id };
      }
    }
    return null;
  }

  private getRelicScreenPos(
    r: RuntimeRelic,
    w: number,
    h: number,
    engine: WorldLineEngine
  ): { x: number; y: number } {
    const fromN = engine.nodes.find((n) => n.id === r.fromNodeId);
    const toN = engine.nodes.find((n) => n.id === r.targetNodeId);
    if (!fromN || !toN) return { x: w * 0.5, y: h * 0.5 };
    const p1 = this.project(fromN.x, fromN.y, w, h);
    const p2 = this.project(toN.x, toN.y, w, h);
    const t = r.moveProgress;
    const arc = Math.sin(t * Math.PI) * 24 * this.camZoom;
    const x = p1.x + (p2.x - p1.x) * t;
    const y = p1.y + (p2.y - p1.y) * t - arc;

    if (t >= 1) {
      const idx = engine.relics.indexOf(r);
      const angle = -Math.PI * 0.72 + idx * 1.15;
      return { x: x + Math.cos(angle) * 28, y: y + Math.sin(angle) * 24 };
    }
    return { x, y };
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: WorldLineEngine,
    w: number,
    h: number,
    nowSec: number,
    dt: number,
    viewLayer: ViewLayer,
    selectedNodeId: string | null,
    selectedRelicId: string | null,
    hoveredTarget: HitTarget | null
  ): void {
    if (!this.cameraInitialized) {
      this.resetCamera(w, h);
    }
    // Smoothly ease camera pan & uniform zoom
    const ease = 1 - Math.exp(-7 * dt);
    this.camX += (this.targetCamX - this.camX) * ease;
    this.camY += (this.targetCamY - this.camY) * ease;
    this.camZoom += (this.targetCamZoom - this.camZoom) * ease;

    this.ensureSceneCache(engine);
    const vis = getVisualProfile(engine);

    const targetBlend = viewLayer === 'shadow' ? 1 : 0;
    this.shadowBlend += (targetBlend - this.shadowBlend) * Math.min(1, dt * 6.5);
    const sb = this.shadowBlend;

    // Trigger subtle screen shake & sparks when a new major clash shockwave arrives
    if (engine.shockwaves.length > this.lastShockwaveCount) {
      const latest = engine.shockwaves[engine.shockwaves.length - 1];
      if (latest && latest.fxKind && latest.fxKind !== 'pulse') {
        this.shakeIntensity = 5.5;
        const p = this.project(latest.x, latest.y, w, h);
        this.spawnBurstMotes(p.x, p.y, latest.color, 22);
      }
    }
    this.lastShockwaveCount = engine.shockwaves.length;

    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 16);
    }

    ctx.save();
    if (this.shakeIntensity > 0.2) {
      ctx.translate(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity
      );
    }

    // 1. World Backdrop & Procedural Terrain Fabric
    this.drawTerrain(ctx, engine, vis, w, h, nowSec, sb);

    // 2. Shadow / Threat Heat Clouds (alive pulsing radial blooms)
    this.drawHeatClouds(ctx, engine, vis, w, h, nowSec, sb);

    const nodeById = new Map(engine.nodes.map((n) => [n.id, n]));
    const factionById = new Map(engine.factions.map((f) => [f.id, f]));

    // 3. Arteries / Highways / Starlanes
    this.drawArteries(ctx, engine, vis, nodeById, w, h, sb);

    // 4. Living Ambient Swarm (Traffic, Patrols, Fleets, Prowlers, Horde, Probes) + Ash Motes
    this.updateAndDrawSwarm(ctx, engine, vis, nodeById, w, h, nowSec, dt, sb);
    this.updateAndDrawMotes(ctx, dt);

    // 5. Relic Arc Trails
    for (const tr of engine.relicTrails) {
      const alpha = Math.max(0, tr.ttl / tr.maxTtl);
      const p1 = this.project(tr.fromX, tr.fromY, w, h);
      const p2 = this.project(tr.toX, tr.toY, w, h);
      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5 - 30;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(mx, my, p2.x, p2.y);
      ctx.strokeStyle = hexToRgba(tr.color, alpha * 0.9);
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Procedural Miniature Landmarks (no boring circles or big grey text boxes!)
    for (const n of engine.nodes) {
      const p = this.project(n.x, n.y, w, h);
      const fColor = factionById.get(n.dominantFactionId)?.color ?? '#38bdf8';
      const landmark = inferLandmark(n, engine.scenario.meta.stageType);
      this.drawLandmark(
        ctx,
        n,
        landmark,
        p.x,
        p.y,
        fColor,
        vis.shadowHeatColor,
        sb,
        nowSec,
        selectedNodeId === n.id,
        hoveredTarget?.kind === 'node' && hoveredTarget.id === n.id
      );
    }

    // 7. Relics (key chips / leverage / strategic assets)
    for (const r of engine.relics) {
      const pos = this.getRelicScreenPos(r, w, h, engine);
      this.drawRelic(
        ctx,
        r,
        pos.x,
        pos.y,
        nowSec,
        selectedRelicId === r.id,
        hoveredTarget?.kind === 'relic' && hoveredTarget.id === r.id
      );
    }

    // 8. Visceral Combat & Event VFX (Dual-Arc Collision, Hex Tactical Pulse, Bio Diffusion)
    this.drawVfx(ctx, engine, w, h, nowSec);

    ctx.restore();
  }

  private spawnBurstMotes(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 24 + Math.random() * 72;
      this.motes.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        size: 1.4 + Math.random() * 2.2,
        ttl: 0.7 + Math.random() * 0.7,
        maxTtl: 1.4,
      });
    }
    if (this.motes.length > 180) this.motes.splice(0, this.motes.length - 180);
  }

  private spawnAshMote(x: number, y: number): void {
    for (let i = 0; i < 6; i++) {
      this.motes.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 14,
        vy: -12 - Math.random() * 22,
        color: i % 2 === 0 ? '#e2e8f0' : '#93c5fd',
        size: 1.2 + Math.random() * 1.6,
        ttl: 1.2 + Math.random() * 0.8,
        maxTtl: 2.0,
      });
    }
  }

  private updateAndDrawMotes(ctx: CanvasRenderingContext2D, dt: number): void {
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.ttl -= dt;
      if (m.ttl <= 0) {
        this.motes.splice(i, 1);
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.vx *= 0.96;
      m.vy *= 0.97;
      const alpha = Math.max(0, m.ttl / m.maxTtl);
      ctx.fillStyle = hexToRgba(m.color, alpha * 0.9);
      ctx.fillRect(m.x - m.size / 2, m.y - m.size / 2, m.size, m.size);
    }
  }

  private drawTerrain(
    ctx: CanvasRenderingContext2D,
    engine: WorldLineEngine,
    vis: VisualProfile,
    w: number,
    h: number,
    nowSec: number,
    sb: number
  ): void {
    const preset = vis.terrainPreset;

    // Stark monochrome obsidian backdrop aligned with DESIGN.md
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    if (sb > 0.5) {
      bgGrad.addColorStop(0, '#140909');
      bgGrad.addColorStop(1, '#050505');
    } else if (preset === 'orbital_sector') {
      bgGrad.addColorStop(0, '#0d0d0d');
      bgGrad.addColorStop(1, '#040404');
    } else {
      bgGrad.addColorStop(0, '#0d0d0d');
      bgGrad.addColorStop(1, '#050505');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (preset === 'orbital_sector') {
      // Twinkling deep-space stars
      for (const s of this.stars) {
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(nowSec * 1.1 + s.phase));
        ctx.fillStyle = `rgba(226, 232, 240, ${tw * 0.65})`;
        ctx.fillRect(s.x * w, s.y * h, s.r, s.r);
      }
      // Glowing distant sun corona at top-left
      const sunGrad = ctx.createRadialGradient(w * 0.08, h * 0.14, 4, w * 0.08, h * 0.14, 150);
      sunGrad.addColorStop(0, 'rgba(250, 204, 21, 0.32)');
      sunGrad.addColorStop(0.4, 'rgba(56, 189, 248, 0.08)');
      sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, 260, 260);

      // Concentric planetary orbit rings anchored in 1:1 world space
      const oc = this.project(0.5, 0.52, w, h);
      ctx.save();
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.ellipse(
          oc.x,
          oc.y,
          this.worldW * 0.11 * i * this.camZoom,
          this.worldH * 0.125 * i * this.camZoom,
          0,
          0,
          Math.PI * 2
        );
        ctx.strokeStyle = sb > 0.5 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.13)';
        ctx.setLineDash([4, 9]);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Coastal Metro / Walled Realm urban grid & miniature lit city blocks (projected 1:1 with camera!)
    ctx.save();
    const gridGap = 44 * this.camZoom;
    const origin = this.project(0, 0, w, h);
    const offsetX = ((origin.x % gridGap) + gridGap) % gridGap;
    const offsetY = ((origin.y % gridGap) + gridGap) % gridGap;
    ctx.strokeStyle = sb > 0.5 ? hexToRgba(vis.shadowHeatColor, 0.06) : 'rgba(148, 163, 184, 0.045)';
    ctx.lineWidth = 1;
    for (let x = offsetX; x < w; x += gridGap) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = offsetY; y < h; y += gridGap) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Subtle concentric strategic telemetry rings for global/financial network topologies (zero clipped wedges!)
    if (preset === 'strategic_grid') {
      const center = this.project(0.5, 0.5, w, h);
      ctx.save();
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(center.x, center.y, 175 * i * this.camZoom, 0, Math.PI * 2);
        ctx.strokeStyle = sb > 0.5 ? hexToRgba(vis.shadowHeatColor, 0.08) : 'rgba(56, 189, 248, 0.065)';
        ctx.setLineDash([3, 8]);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Bay coastline water in bottom-right for coastal_metro (extends seamlessly off-screen, strokes shoreline only!)
    if (preset === 'coastal_metro') {
      const bStart = this.project(0.56, 1.18, w, h);
      const bC1 = this.project(0.68, 0.88, w, h);
      const bC2 = this.project(0.84, 0.75, w, h);
      const bEnd = this.project(1.22, 0.52, w, h);
      const farX = Math.max(w + 400, bEnd.x + 400);
      const farY = Math.max(h + 400, bStart.y + 400);

      ctx.beginPath();
      ctx.moveTo(bStart.x, farY);
      ctx.lineTo(bStart.x, bStart.y);
      ctx.bezierCurveTo(bC1.x, bC1.y, bC2.x, bC2.y, bEnd.x, bEnd.y);
      ctx.lineTo(farX, bEnd.y);
      ctx.lineTo(farX, farY);
      ctx.closePath();
      ctx.fillStyle = sb > 0.5 ? 'rgba(15, 8, 28, 0.65)' : 'rgba(12, 32, 58, 0.58)';
      ctx.fill();

      // Stroke ONLY the curved coastline (never the bounding box edges!)
      ctx.beginPath();
      ctx.moveTo(bStart.x, bStart.y);
      ctx.bezierCurveTo(bC1.x, bC1.y, bC2.x, bC2.y, bEnd.x, bEnd.y);
      ctx.strokeStyle = sb > 0.5 ? hexToRgba(vis.shadowHeatColor, 0.28) : 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Gentle animated water shimmer lines in world space
      for (let i = 0; i < 14; i++) {
        const sp = this.project(0.74 + ((i * 0.067) % 0.34), 0.76 + ((i * 0.053) % 0.3), w, h);
        const shimmer = 0.15 + 0.2 * Math.sin(nowSec * 2 + i);
        ctx.fillStyle = `rgba(125, 211, 252, ${shimmer * (1 - sb * 0.6)})`;
        ctx.fillRect(sp.x + Math.sin(nowSec + i) * 4, sp.y, 14 * this.camZoom, 1.5);
      }
    }

    // Render 300+ miniature procedural city blocks & glowing windows around districts (1:1 world scale!)
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      const n = engine.nodes[b.nodeIdx];
      if (!n) continue;
      // Skip buildings that fall deep into bay water (in normalized world coords)
      if (preset === 'coastal_metro' && n.x + b.dx > 0.84 && n.y + b.dy > 0.78) continue;

      const np = this.project(n.x, n.y, w, h);
      const bx = np.x + b.dx * this.worldW * this.camZoom;
      const by = np.y + b.dy * this.worldH * this.camZoom;
      const bw = Math.max(2.5, b.bw * this.camZoom);
      const bh = Math.max(2.5, b.bh * this.camZoom);

      const corrupted = n.shadow / 100 > b.seed * 1.1;
      const flick = Math.sin(nowSec * 1.8 + b.seed * 40) > -0.65;

      // Footprint shadow
      ctx.fillStyle = sb > 0.5 ? 'rgba(16, 12, 28, 0.78)' : 'rgba(20, 30, 50, 0.78)';
      ctx.fillRect(bx, by, bw, bh);

      // Tiny lit windows — warm gold in healthy areas, corrupted into neon threat color!
      if (flick) {
        if (corrupted) {
          ctx.fillStyle = hexToRgba(vis.shadowHeatColor, sb > 0.5 ? 0.72 : 0.42);
        } else {
          ctx.fillStyle = sb > 0.5 ? 'rgba(148, 163, 184, 0.16)' : 'rgba(253, 224, 71, 0.36)';
        }
        ctx.fillRect(bx + 1.5, by + 1.5, Math.max(1.5, bw - 3), 1.5);
        if (bh >= 7.5) {
          ctx.fillRect(bx + 1.5, by + 4.5, Math.max(1.5, bw - 3), 1.5);
        }
      }
    }

    // Shadow view infrared sweep scanline
    if (sb > 0.15) {
      const sweepY = ((nowSec * 72) % (h + 100)) - 50;
      const sGrad = ctx.createLinearGradient(0, sweepY - 36, 0, sweepY + 4);
      sGrad.addColorStop(0, 'rgba(0,0,0,0)');
      sGrad.addColorStop(1, hexToRgba(vis.shadowHeatColor, 0.14 * sb));
      ctx.fillStyle = sGrad;
      ctx.fillRect(0, sweepY - 36, w, 40);
    }

    ctx.restore();
  }

  private drawHeatClouds(
    ctx: CanvasRenderingContext2D,
    engine: WorldLineEngine,
    vis: VisualProfile,
    w: number,
    h: number,
    nowSec: number,
    sb: number
  ): void {
    const breath = 0.92 + Math.sin(nowSec * 2.2) * 0.08;
    for (const n of engine.nodes) {
      const heat = n.shadow / 100;
      if (heat < 0.14) continue;
      const p = this.project(n.x, n.y, w, h);
      const alpha = (sb * 0.52 + (1 - sb) * (heat > 0.5 ? 0.22 : 0.05)) * heat;
      const rad = (38 + heat * 96) * breath;
      const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, rad);
      grad.addColorStop(0, hexToRgba(vis.shadowHeatColor, alpha));
      grad.addColorStop(0.55, hexToRgba(vis.shadowHeatColor, alpha * 0.4));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawArteries(
    ctx: CanvasRenderingContext2D,
    engine: WorldLineEngine,
    vis: VisualProfile,
    nodeById: Map<string, RuntimeNode>,
    w: number,
    h: number,
    sb: number
  ): void {
    ctx.save();
    for (const e of engine.scenario.edges) {
      const a = nodeById.get(e.from);
      const b = nodeById.get(e.to);
      if (!a || !b) continue;
      const pa = this.project(a.x, a.y, w, h);
      const pb = this.project(b.x, b.y, w, h);
      const threatEdge = (a.shadow + b.shadow) * 0.5 > 50;

      // Outer road bed for metro highways
      if (vis.terrainPreset === 'coastal_metro' && (e.kind === 'highway' || e.kind === 'transit')) {
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = e.kind === 'transit' ? 5.5 : 4;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      if (e.kind === 'comms' || e.kind === 'sea') {
        ctx.setLineDash([4, 6]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.strokeStyle =
        sb > 0.4 && threatEdge
          ? hexToRgba(vis.shadowHeatColor, 0.48)
          : sb > 0.4
            ? 'rgba(148, 163, 184, 0.14)'
            : 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = e.kind === 'transit' ? 1.6 : 1.1;
      ctx.stroke();
    }
    ctx.restore();
  }

  private updateAndDrawSwarm(
    ctx: CanvasRenderingContext2D,
    engine: WorldLineEngine,
    vis: VisualProfile,
    nodeById: Map<string, RuntimeNode>,
    w: number,
    h: number,
    nowSec: number,
    dt: number,
    sb: number
  ): void {
    const edges = engine.scenario.edges;
    if (edges.length === 0) return;

    const paused = engine.paceMode === 'paused';

    for (let i = 0; i < this.swarm.length; i++) {
      const p = this.swarm[i];
      const e = edges[p.edgeIdx % edges.length];
      const a = nodeById.get(e.from);
      const b = nodeById.get(e.to);
      if (!a || !b) continue;

      if (!paused) {
        p.t += p.speed * p.dir * dt;
        if (p.t > 1) {
          p.t = 0;
          p.edgeIdx = (p.edgeIdx + 3) % edges.length;
        } else if (p.t < 0) {
          p.t = 1;
          p.edgeIdx = (p.edgeIdx + 5) % edges.length;
        }
      }

      const pa = this.project(a.x, a.y, w, h);
      const pb = this.project(b.x, b.y, w, h);
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      const x = pa.x + dx * p.t + nx * p.laneOffset;
      const y = pa.y + dy * p.t + ny * p.laneOffset;

      const edgeShadow = (a.shadow + b.shadow) * 0.5;
      const edgePanic = (a.panic + b.panic) * 0.5;

      if (p.kind === 'patrol') {
        // Flashing red/blue police or defense interceptor lights
        if (edgePanic < 14 && sb > 0.6) continue;
        const flashRed = Math.floor(nowSec * 8 + p.phase) % 2 === 0;
        ctx.fillStyle = flashRed ? '#ef4444' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(x, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (p.kind === 'surface') {
        const alpha = 0.85 - sb * 0.52;
        if (vis.surfaceSwarm === 'fleets') {
          ctx.fillStyle = `rgba(125, 211, 252, ${alpha})`;
          ctx.beginPath();
          ctx.arc(x, y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Warm headlights going one way, subtle crimson taillights the other
          ctx.fillStyle = p.dir > 0 ? `rgba(254, 240, 138, ${alpha * 0.8})` : `rgba(248, 113, 113, ${alpha * 0.55})`;
          ctx.fillRect(x - 1, y - 1, 2.2, 2.2);
        }
        continue;
      }

      // Shadow swarm (prowlers / horde / probes) — scales dynamically with local shadow level!
      if (edgeShadow < 22 && sb < 0.35) continue;
      const visAlpha = Math.min(1, (edgeShadow / 75) * (0.35 + sb * 0.65));

      if (vis.shadowSwarm === 'probes') {
        ctx.fillStyle = hexToRgba('#fde047', visAlpha);
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (vis.shadowSwarm === 'horde') {
        ctx.fillStyle = hexToRgba(vis.shadowHeatColor, visAlpha);
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      } else {
        // Prowlers (Orphnochs): silver-crimson glints + occasional ash burst!
        ctx.fillStyle = hexToRgba('#e2e8f0', visAlpha * 0.9);
        ctx.beginPath();
        ctx.arc(x, y, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(vis.shadowHeatColor, visAlpha * 0.8);
        ctx.lineWidth = 1;
        ctx.stroke();

        if (!paused && vis.corruptFx === 'ash_burst' && edgeShadow > 48 && Math.random() < 0.004) {
          this.spawnAshMote(x, y);
        }
      }
    }
  }

  private drawLandmark(
    ctx: CanvasRenderingContext2D,
    n: RuntimeNode,
    landmark: LandmarkKind,
    x: number,
    y: number,
    factionColor: string,
    shadowColor: string,
    sb: number,
    nowSec: number,
    selected: boolean,
    hovered: boolean
  ): void {
    ctx.save();

    // High panic flashing lockdown brackets (zero text!)
    if (n.panic >= 48) {
      const sirenRed = Math.floor(nowSec * 6) % 2 === 0;
      const bCol = sirenRed ? 'rgba(244, 63, 94, 0.85)' : 'rgba(56, 189, 248, 0.85)';
      const r = 22;
      ctx.strokeStyle = bCol;
      ctx.lineWidth = 1.6;
      // 4 tactical corner brackets
      const corners = [
        [-r, -r, 6, 0, 0, 6],
        [r, -r, -6, 0, 0, 6],
        [-r, r, 6, 0, 0, -6],
        [r, r, -6, 0, 0, -6],
      ];
      for (const [cx, cy, dx1, dy1, dx2, dy2] of corners) {
        ctx.beginPath();
        ctx.moveTo(x + cx + dx1, y + cy + dy1);
        ctx.lineTo(x + cx, y + cy);
        ctx.lineTo(x + cx + dx2, y + cy + dy2);
        ctx.stroke();
      }
    }

    // Selection / hover halo
    if (selected || hovered) {
      ctx.beginPath();
      ctx.arc(x, y, 25, 0, Math.PI * 2);
      ctx.strokeStyle = selected ? '#f8fafc' : 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = selected ? 1.8 : 1.2;
      ctx.stroke();
    }

    // Subtle ground pad
    ctx.fillStyle = 'rgba(8, 13, 24, 0.82)';
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sb > 0.5 && n.shadow > 50 ? hexToRgba(shadowColor, 0.8) : hexToRgba(factionColor, 0.65);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Draw distinct miniature architectural silhouette
    ctx.fillStyle = factionColor;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1;

    switch (landmark) {
      case 'megatower': {
        // Tall iconic corporate spire (Smart Brain HQ / Bio Tower)
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x - 6, y - 14, 12, 22);
        ctx.strokeStyle = factionColor;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 6, y - 14, 12, 22);
        ctx.fillStyle = factionColor;
        ctx.fillRect(x - 3, y - 19, 6, 5);
        // Spire beacon
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(x, y - 21, 2, 0, Math.PI * 2);
        ctx.fill();
        // Lit windows
        ctx.fillStyle = sb > 0.5 ? shadowColor : '#fde047';
        for (let wy = -11; wy <= 3; wy += 4) {
          ctx.fillRect(x - 3.5, y + wy, 2.5, 2);
          ctx.fillRect(x + 1, y + wy, 2.5, 2);
        }
        break;
      }
      case 'skyline': {
        // 4 miniature neon towers
        const bars = [
          [-9, -6, 4, 14],
          [-4, -12, 5, 20],
          [2, -9, 4, 17],
          [7, -4, 3, 12],
        ];
        for (const [bx, by, bw, bh] of bars) {
          ctx.fillStyle = '#131d33';
          ctx.fillRect(x + bx, y + by, bw, bh);
          ctx.strokeStyle = factionColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(x + bx, y + by, bw, bh);
          ctx.fillStyle = n.shadow > 52 ? shadowColor : '#fde047';
          ctx.fillRect(x + bx + 1, y + by + 2, Math.max(1, bw - 2), 1.5);
        }
        break;
      }
      case 'police_hq': {
        // Armored fortress + flashing red/blue beacon
        ctx.fillStyle = '#131d33';
        ctx.fillRect(x - 9, y - 6, 18, 13);
        ctx.strokeStyle = factionColor;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 9, y - 6, 18, 13);
        const redOn = Math.floor(nowSec * 6) % 2 === 0;
        ctx.fillStyle = redOn ? '#ef4444' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(x - 4, y - 9, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = redOn ? '#38bdf8' : '#ef4444';
        ctx.beginPath();
        ctx.arc(x + 4, y - 9, 2.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'port': {
        // Dock crane + cargo blocks
        ctx.strokeStyle = factionColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x - 7, y + 7);
        ctx.lineTo(x - 7, y - 8);
        ctx.lineTo(x + 8, y - 10);
        ctx.stroke();
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(x - 2, y + 1, 5, 4);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 4, y + 1, 5, 4);
        break;
      }
      case 'secret_lab': {
        // Hexagonal bio/tech bunker with pulsing core
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = x + Math.cos(a) * 10;
          const py = y + Math.sin(a) * 10;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = factionColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = n.shadow > 45 ? shadowColor : factionColor;
        ctx.beginPath();
        ctx.arc(x, y, 3.2 + Math.sin(nowSec * 5) * 0.9, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'antenna_array': {
        // Gravity-wave / radio lattice mast + expanding pulse wave
        ctx.strokeStyle = factionColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 6, y + 8);
        ctx.lineTo(x, y - 12);
        ctx.lineTo(x + 6, y + 8);
        ctx.moveTo(x - 4, y + 1);
        ctx.lineTo(x + 4, y + 1);
        ctx.stroke();
        const waveR = 5 + ((nowSec * 14) % 14);
        ctx.beginPath();
        ctx.arc(x, y - 12, waveR, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(factionColor, 1 - waveR / 20);
        ctx.lineWidth = 1;
        ctx.stroke();
        break;
      }
      case 'orbital_station': {
        // Rotating orbital ring station
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(nowSec * 0.5);
        ctx.strokeStyle = factionColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(12, 0);
        ctx.moveTo(0, -12);
        ctx.lineTo(0, 12);
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      default: {
        // Housing / Citadel rooftops
        const roofs = [
          [-8, -1, 6, 6],
          [-1, -6, 6, 7],
          [4, 0, 5, 6],
        ];
        for (const [rx, ry, rw, rh] of roofs) {
          ctx.fillStyle = '#162238';
          ctx.fillRect(x + rx, y + ry, rw, rh);
          ctx.fillStyle = n.shadow > 50 ? shadowColor : '#fde047';
          ctx.fillRect(x + rx + 1.5, y + ry + 2, 2, 2);
        }
        break;
      }
    }

    // Minimal floating name ONLY (zero big boxes, zero ugly percentages!) + sleek 30px dual hairline bar
    ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(4, 7, 14, 0.85)';
    ctx.fillText(n.name, x + 1, y + 27);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(n.name, x, y + 26);

    // 32px micro status bar under name
    const bw = 32;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(x - bw / 2, y + 30, bw, 2.5);
    const ratio = sb > 0.5 ? n.shadow / 100 : n.order / 100;
    ctx.fillStyle = sb > 0.5 ? shadowColor : factionColor;
    ctx.fillRect(x - bw / 2, y + 30, bw * ratio, 2.5);

    ctx.restore();
  }

  private drawRelic(
    ctx: CanvasRenderingContext2D,
    r: RuntimeRelic,
    x: number,
    y: number,
    nowSec: number,
    selected: boolean,
    hovered: boolean
  ): void {
    const pulse = 0.86 + Math.sin(nowSec * 6.5) * 0.14;
    ctx.save();

    // Glowing halo
    ctx.beginPath();
    ctx.arc(x, y, 17 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(r.color, selected || hovered ? 0.36 : 0.22);
    ctx.fill();

    // Sleek glowing diamond core
    const sz = selected || hovered ? 12.5 : 11;
    ctx.beginPath();
    ctx.moveTo(x, y - sz);
    ctx.lineTo(x + sz, y);
    ctx.lineTo(x, y + sz);
    ctx.lineTo(x - sz, y);
    ctx.closePath();
    ctx.fillStyle = '#070b14';
    ctx.fill();
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = r.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.shortCode, x, y + 0.5);

    // Only show holder caption on hover/selection so map stays super clean!
    if (selected || hovered) {
      const cap = `${r.name} · ${r.holderName}`;
      ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
      const tw = ctx.measureText(cap).width;
      ctx.fillStyle = 'rgba(7, 11, 20, 0.92)';
      ctx.fillRect(x - tw / 2 - 6, y - sz - 20, tw + 12, 16);
      ctx.strokeStyle = hexToRgba(r.color, 0.75);
      ctx.lineWidth = 1;
      ctx.strokeRect(x - tw / 2 - 6, y - sz - 20, tw + 12, 16);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(cap, x, y - sz - 12);
    }

    ctx.restore();
  }

  private drawVfx(
    ctx: CanvasRenderingContext2D,
    engine: WorldLineEngine,
    w: number,
    h: number,
    nowSec: number
  ): void {
    for (const sw of engine.shockwaves) {
      const alpha = Math.max(0, sw.ttl / sw.maxTtl);
      const progress = 1 - alpha;
      const p = this.project(sw.x, sw.y, w, h);
      const secColor = sw.secondaryColor || '#38bdf8';

      ctx.save();

      // Luminous radial core flash (subtle, crisp, zero harsh lines)
      const coreR = Math.max(10, sw.radius * 0.62);
      const coreGrad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, coreR);
      coreGrad.addColorStop(0, hexToRgba('#ffffff', alpha * 0.55));
      coreGrad.addColorStop(0.35, hexToRgba(sw.color, alpha * 0.38));
      coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, coreR, 0, Math.PI * 2);
      ctx.fill();

      // 1. Dual-Arc Kinetic Collision & Segmented Resonance Ring (replaces crude X!)
      if (sw.fxKind === 'slash_beam') {
        const spin = nowSec * 2.8 + progress * 2.4;
        const arcR = 16 + progress * 46;

        // Attacker luminous arc
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexToRgba(sw.color, alpha * 0.95);
        ctx.lineWidth = 3.2 * alpha + 1.1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, arcR, spin, spin + Math.PI * 0.72);
        ctx.stroke();

        // Defender opposing counter-arc
        ctx.strokeStyle = hexToRgba(secColor, alpha * 0.92);
        ctx.lineWidth = 2.8 * alpha + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, arcR, spin + Math.PI, spin + Math.PI * 1.72);
        ctx.stroke();

        // Contact resonance nodes on the colliding arc heads
        const h1x = p.x + Math.cos(spin + Math.PI * 0.72) * arcR;
        const h1y = p.y + Math.sin(spin + Math.PI * 0.72) * arcR;
        const h2x = p.x + Math.cos(spin + Math.PI * 1.72) * arcR;
        const h2y = p.y + Math.sin(spin + Math.PI * 1.72) * arcR;
        ctx.fillStyle = hexToRgba('#ffffff', alpha * 0.95);
        ctx.beginPath();
        ctx.arc(h1x, h1y, 2.8 * alpha + 0.8, 0, Math.PI * 2);
        ctx.arc(h2x, h2y, 2.8 * alpha + 0.8, 0, Math.PI * 2);
        ctx.fill();

        // Precision 4-point diamond telemetry ticks radiating outward
        const tickInner = arcR + 5;
        const tickOuter = arcR + 13 * alpha + 4;
        ctx.strokeStyle = hexToRgba(sw.color, alpha * 0.7);
        ctx.lineWidth = 1.4;
        for (let k = 0; k < 4; k++) {
          const ang = -spin * 0.6 + (Math.PI / 2) * k;
          ctx.beginPath();
          ctx.moveTo(p.x + Math.cos(ang) * tickInner, p.y + Math.sin(ang) * tickInner);
          ctx.lineTo(p.x + Math.cos(ang) * tickOuter, p.y + Math.sin(ang) * tickOuter);
          ctx.stroke();
        }
      }

      // 2. Hexagonal Tactical Radar Lock & Capital Pulse Wave (refined war-room / Bloomberg aesthetic!)
      if (sw.fxKind === 'orbital_strike') {
        const hexR = 14 + progress * 44;
        const rot = nowSec * 1.4 - progress * 0.9;

        // Rotating hexagonal holographic frame
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = rot + (Math.PI / 3) * i;
          const vx = p.x + Math.cos(a) * hexR;
          const vy = p.y + Math.sin(a) * hexR;
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.strokeStyle = hexToRgba(sw.color, alpha * 0.85);
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Glowing vertex nodes on hexagon
        ctx.fillStyle = hexToRgba('#ffffff', alpha * 0.9);
        for (let i = 0; i < 6; i++) {
          const a = rot + (Math.PI / 3) * i;
          ctx.beginPath();
          ctx.arc(p.x + Math.cos(a) * hexR, p.y + Math.sin(a) * hexR, 2.2 * alpha + 0.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Counter-rotating dual telemetry sweep arcs (attacker vs defender color)
        const sweepR = hexR * 0.72;
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.6 * alpha + 0.8;
        ctx.strokeStyle = hexToRgba(sw.color, alpha * 0.95);
        ctx.beginPath();
        ctx.arc(p.x, p.y, sweepR, -rot * 1.6, -rot * 1.6 + Math.PI * 0.58);
        ctx.stroke();

        ctx.strokeStyle = hexToRgba(secColor, alpha * 0.9);
        ctx.beginPath();
        ctx.arc(p.x, p.y, sweepR, -rot * 1.6 + Math.PI, -rot * 1.6 + Math.PI * 1.58);
        ctx.stroke();
      }

      // 3. Organic Diffusion Bloom + Dashed Contagion Frontier
      if (sw.fxKind === 'bio_bloom') {
        ctx.fillStyle = hexToRgba(sw.color, alpha * 0.18);
        ctx.beginPath();
        ctx.arc(p.x, p.y, sw.radius * 0.88, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, sw.radius * 1.08, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(secColor, alpha * 0.72);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // Crisp concentric pulse rings
      ctx.beginPath();
      ctx.arc(p.x, p.y, sw.radius, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(sw.color, alpha * 0.72);
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, sw.radius * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(secColor, alpha * 0.36);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Refined floating tactical pill callout
      if (sw.label) {
        ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(sw.label).width;
        const ly = p.y - sw.radius * 0.42 - 24;
        const px = p.x - tw / 2 - 8;
        const py = ly - 10;
        const pw = tw + 16;
        const ph = 19;
        ctx.fillStyle = hexToRgba('#070b14', Math.min(0.92, alpha * 1.25));
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 9);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(sw.color, alpha * 0.82);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = hexToRgba('#f8fafc', Math.min(1, alpha * 1.3));
        ctx.fillText(sw.label, p.x, ly + 3.5);
      }

      ctx.restore();
    }
  }
}
