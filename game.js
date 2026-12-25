(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = 960;
  const H = 540;

  // HUD & Overlay Elements
  const atticSubtitleEl = document.getElementById("atticSubtitle");
  const resonatorCountEl = document.getElementById("resonatorCount");
  const chimeTimerEl = document.getElementById("chimeTimer");
  const atticProgressEl = document.getElementById("atticProgress");
  const levelSelectEl = document.getElementById("levelSelect");
  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const resetBtn = document.getElementById("resetBtn");

  const startOverlay = document.getElementById("startOverlay");
  const levelClearOverlay = document.getElementById("levelClearOverlay");
  const failOverlay = document.getElementById("failOverlay");
  const victoryOverlay = document.getElementById("victoryOverlay");

  const clearTitleEl = document.getElementById("clearTitle");
  const clearStatsEl = document.getElementById("clearStats");
  const failReasonEl = document.getElementById("failReason");
  const victoryStatsEl = document.getElementById("victoryStats");

  const startBtn = document.getElementById("startBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const replayLevelBtn = document.getElementById("replayLevelBtn");
  const retryBtn = document.getElementById("retryBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");

  // =========================================================================
  // Web Audio API Synthesizer (Clockwork ticks, brass ratchets, cuckoo chime)
  // =========================================================================
  class ClockAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    unlock() {
      if (!this.enabled) return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    playTone(freq, duration, type = "sine", gainVal = 0.08, slideTo = null, delay = 0) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playTick(urgent = false) {
      this.playTone(urgent ? 980 : 640, 0.035, "triangle", urgent ? 0.055 : 0.025, 280);
    }

    playRatchet() {
      this.playTone(420, 0.045, "square", 0.035, 680);
    }

    playJump() {
      this.playTone(210, 0.11, "sine", 0.055, 390);
    }

    playBump() {
      this.playTone(150, 0.18, "sawtooth", 0.06, 65);
    }

    playResonatorLit() {
      this.playTone(587.33, 0.35, "sine", 0.07);
      this.playTone(880, 0.45, "triangle", 0.045, null, 0.05);
    }

    playCuckoo() {
      // Classic two-note wooden cuckoo call + warm brass chime
      this.playTone(659.25, 0.2, "sine", 0.11, 645, 0.0);
      this.playTone(523.25, 0.32, "sine", 0.11, 510, 0.24);
      this.playTone(1046.5, 0.65, "triangle", 0.05, null, 0.48);
    }
  }

  const audio = new ClockAudio();

  // =========================================================================
  // Attic Level Definitions
  // =========================================================================
  const LEVELS = [
    {
      name: "Attic I · The Dormer Beam",
      timeLimit: 75,
      spawn: { x: 96, y: 428 },
      emitter: { x: 112, y: 58, angle: 0.56 }, // ~32 deg down-right
      cuckooHouse: { x: 828, y: 120 },
      platforms: [
        // Main attic floor
        { x: 0, y: 484, w: 960, h: 56 },
        // Left stepped beams
        { x: 170, y: 392, w: 170, h: 20 },
        { x: 380, y: 318, w: 180, h: 20 },
        // Right upper gallery
        { x: 620, y: 264, w: 230, h: 20 },
        // Decorative carved divider beam
        { x: 510, y: 140, w: 24, h: 120 }
      ],
      movingPlatforms: [],
      pendulums: [],
      mirrors: [
        { x: 315, y: 204, angle: -0.25, length: 68, kind: "mirror" },
        { x: 700, y: 224, angle: 0.78, length: 68, kind: "mirror" }
      ],
      resonators: [
        { x: 780, y: 416, r: 22 }
      ],
      bgGears: [
        { x: 210, y: 210, r: 84, teeth: 14, speed: 0.22 },
        { x: 740, y: 360, r: 105, teeth: 18, speed: -0.16 }
      ]
    },
    {
      name: "Attic II · Twin Escapement",
      timeLimit: 90,
      spawn: { x: 72, y: 428 },
      emitter: { x: 88, y: 66, angle: 0.44 },
      cuckooHouse: { x: 842, y: 108 },
      platforms: [
        { x: 0, y: 484, w: 960, h: 56 },
        { x: 130, y: 398, w: 150, h: 20 },
        { x: 290, y: 300, w: 140, h: 20 },
        // Partition wall forcing upper beam bounce
        { x: 472, y: 260, w: 24, h: 224 },
        { x: 560, y: 220, w: 165, h: 20 },
        { x: 740, y: 356, w: 160, h: 20 }
      ],
      movingPlatforms: [
        { x: 525, y: 368, w: 110, h: 18, dx: 0, dy: -115, speed: 1.05 }
      ],
      pendulums: [
        { pivotX: 484, pivotY: 54, length: 205, maxAngle: 0.52, speed: 1.85, phase: 0, bobRadius: 20 }
      ],
      mirrors: [
        { x: 230, y: 155, angle: 0.2, length: 68, kind: "mirror" },
        { x: 365, y: 262, angle: -0.65, length: 68, kind: "mirror" },
        { x: 660, y: 178, angle: 0.65, length: 68, kind: "mirror" }
      ],
      resonators: [
        { x: 840, y: 432, r: 22 }
      ],
      bgGears: [
        { x: 160, y: 240, r: 72, teeth: 12, speed: 0.26 },
        { x: 484, y: 170, r: 112, teeth: 20, speed: -0.14 },
        { x: 810, y: 280, r: 68, teeth: 12, speed: 0.3 }
      ]
    },
    {
      name: "Attic III · Prism Belfry",
      timeLimit: 105,
      spawn: { x: 88, y: 428 },
      emitter: { x: 480, y: 46, angle: Math.PI / 2 }, // Straight down from center skylight
      cuckooHouse: { x: 480, y: 116 },
      platforms: [
        { x: 0, y: 484, w: 960, h: 56 },
        { x: 110, y: 388, w: 175, h: 20 },
        { x: 675, y: 388, w: 175, h: 20 },
        { x: 260, y: 280, w: 150, h: 20 },
        { x: 550, y: 280, w: 150, h: 20 },
        { x: 405, y: 378, w: 150, h: 20 }
      ],
      movingPlatforms: [],
      pendulums: [
        { pivotX: 250, pivotY: 50, length: 190, maxAngle: 0.45, speed: 1.9, phase: 0.4, bobRadius: 18 },
        { pivotX: 710, pivotY: 50, length: 190, maxAngle: 0.45, speed: 1.9, phase: 2.1, bobRadius: 18 }
      ],
      mirrors: [
        // Central crystal splitter divides the vertical sunbeam
        { x: 480, y: 334, angle: 0.785, length: 70, kind: "splitter" },
        { x: 195, y: 344, angle: -0.45, length: 66, kind: "mirror" },
        { x: 765, y: 344, angle: 0.45, length: 66, kind: "mirror" }
      ],
      resonators: [
        { x: 120, y: 180, r: 22 },
        { x: 840, y: 180, r: 22 }
      ],
      bgGears: [
        { x: 480, y: 260, r: 125, teeth: 22, speed: 0.12 },
        { x: 180, y: 250, r: 64, teeth: 12, speed: -0.24 },
        { x: 780, y: 250, r: 64, teeth: 12, speed: 0.24 }
      ]
    },
    {
      name: "Attic IV · Grand Carillon",
      timeLimit: 120,
      spawn: { x: 70, y: 428 },
      emitter: { x: 94, y: 64, angle: 0.35 },
      cuckooHouse: { x: 480, y: 102 },
      platforms: [
        { x: 0, y: 484, w: 960, h: 56 },
        { x: 110, y: 394, w: 140, h: 20 },
        { x: 280, y: 308, w: 145, h: 20 },
        { x: 535, y: 308, w: 145, h: 20 },
        { x: 710, y: 394, w: 140, h: 20 },
        { x: 390, y: 215, w: 180, h: 20 }
      ],
      movingPlatforms: [
        { x: 425, y: 410, w: 110, h: 18, dx: 0, dy: -86, speed: 1.25 }
      ],
      pendulums: [
        { pivotX: 350, pivotY: 46, length: 185, maxAngle: 0.42, speed: 2.05, phase: 0, bobRadius: 18 },
        { pivotX: 610, pivotY: 46, length: 185, maxAngle: 0.42, speed: 2.05, phase: Math.PI, bobRadius: 18 }
      ],
      mirrors: [
        { x: 185, y: 350, angle: -0.35, length: 66, kind: "mirror" },
        { x: 355, y: 266, angle: 0.72, length: 68, kind: "splitter" },
        { x: 605, y: 266, angle: -0.72, length: 68, kind: "splitter" },
        { x: 780, y: 350, angle: 0.35, length: 66, kind: "mirror" }
      ],
      resonators: [
        { x: 135, y: 155, r: 21 },
        { x: 480, y: 432, r: 21 },
        { x: 825, y: 155, r: 21 }
      ],
      bgGears: [
        { x: 480, y: 270, r: 140, teeth: 24, speed: -0.1 },
        { x: 240, y: 180, r: 72, teeth: 14, speed: 0.22 },
        { x: 720, y: 180, r: 72, teeth: 14, speed: -0.22 }
      ]
    }
  ];

  // =========================================================================
  // Game State
  // =========================================================================
  const state = {
    mode: "title", // 'title' | 'playing' | 'cleared' | 'failed' | 'victory'
    levelIndex: 0,
    timeRemaining: 75,
    elapsed: 0,
    lastTickSecond: -1,
    totalTimeSaved: 0,
    cuckooProgress: 0, // 0..1 animation when solved
    beams: [],
    sparks: [],
    dustMotes: [],
    activeMirrorIndex: -1,
    hoverMirrorIndex: -1,
    dragMirrorIndex: -1,
    lastPointerAngle: 0,
    mouse: { x: -999, y: -999 },
    keys: new Set(),
    jumpBuffer: 0,
    coyoteTimer: 0,
    player: {
      x: 96,
      y: 428,
      w: 24,
      h: 36,
      vx: 0,
      vy: 0,
      onGround: false,
      facing: 1,
      walkCycle: 0,
      stunTimer: 0
    },
    level: null
  };

  // Initialize floating dust motes
  for (let i = 0; i < 48; i++) {
    state.dustMotes.push({
      x: Math.random() * W,
      y: Math.random() * (H - 60),
      r: 1 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 10,
      vy: -4 - Math.random() * 8,
      phase: Math.random() * Math.PI * 2
    });
  }

  // =========================================================================
  // Level Loader
  // =========================================================================
  function cloneLevel(idx) {
    const src = LEVELS[idx];
    return {
      name: src.name,
      timeLimit: src.timeLimit,
      spawn: { ...src.spawn },
      emitter: { ...src.emitter },
      cuckooHouse: { ...src.cuckooHouse },
      platforms: src.platforms.map((p) => ({ ...p })),
      movingPlatforms: src.movingPlatforms.map((m) => ({
        ...m,
        baseX: m.x,
        baseY: m.y,
        prevX: m.x,
        prevY: m.y
      })),
      pendulums: src.pendulums.map((p) => ({ ...p, bobX: p.pivotX, bobY: p.pivotY + p.length })),
      mirrors: src.mirrors.map((m) => ({ ...m })),
      resonators: src.resonators.map((r) => ({ ...r, charge: 0, litThisFrame: false, wasLit: false })),
      bgGears: src.bgGears.map((g) => ({ ...g }))
    };
  }

  function loadLevel(idx, keepMode = false) {
    state.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, idx));
    state.level = cloneLevel(state.levelIndex);
    state.timeRemaining = state.level.timeLimit;
    state.elapsed = 0;
    state.lastTickSecond = Math.ceil(state.timeRemaining);
    state.cuckooProgress = 0;
    state.beams = [];
    state.sparks = [];
    state.activeMirrorIndex = -1;
    state.dragMirrorIndex = -1;

    const p = state.player;
    p.x = state.level.spawn.x;
    p.y = state.level.spawn.y;
    p.vx = 0;
    p.vy = 0;
    p.onGround = false;
    p.facing = 1;
    p.stunTimer = 0;

    levelSelectEl.value = String(state.levelIndex);
    atticSubtitleEl.textContent = state.level.name;
    atticProgressEl.textContent = `${state.levelIndex + 1} / ${LEVELS.length}`;
    updateHudMetrics();

    if (!keepMode) {
      state.mode = "playing";
      hideAllOverlays();
    }
  }

  function hideAllOverlays() {
    startOverlay.classList.remove("is-visible");
    levelClearOverlay.classList.remove("is-visible");
    failOverlay.classList.remove("is-visible");
    victoryOverlay.classList.remove("is-visible");
  }

  function updateHudMetrics() {
    if (!state.level) return;
    const litCount = state.level.resonators.filter((r) => r.charge >= 1).length;
    resonatorCountEl.textContent = `${litCount} / ${state.level.resonators.length}`;
    chimeTimerEl.textContent = `${Math.max(0, state.timeRemaining).toFixed(1)}s`;
    chimeTimerEl.classList.toggle("is-urgent", state.timeRemaining <= 15);
  }

  // =========================================================================
  // Geometry & Raycasting Engine
  // =========================================================================
  function raySegmentIntersect(ox, oy, dx, dy, x1, y1, x2, y2) {
    const sx = x2 - x1;
    const sy = y2 - y1;
    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-7) return null;

    const qpx = x1 - ox;
    const qpy = y1 - oy;
    const t = (qpx * sy - qpy * sx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;

    if (t > 1.5 && u >= 0 && u <= 1) {
      return { t, u, x: ox + dx * t, y: oy + dy * t };
    }
    return null;
  }

  function rayCircleIntersect(ox, oy, dx, dy, cx, cy, r) {
    const fx = ox - cx;
    const fy = oy - cy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) return null;
    const sqrtD = Math.sqrt(disc);
    const t1 = (-b - sqrtD) / 2;
    if (t1 > 1.5) {
      return { t: t1, x: ox + dx * t1, y: oy + dy * t1 };
    }
    return null;
  }

  function rayRectIntersect(ox, oy, dx, dy, rx, ry, rw, rh) {
    const edges = [
      [rx, ry, rx + rw, ry],
      [rx + rw, ry, rx + rw, ry + rh],
      [rx + rw, ry + rh, rx, ry + rh],
      [rx, ry + rh, rx, ry]
    ];
    let best = null;
    for (let i = 0; i < 4; i++) {
      const hit = raySegmentIntersect(ox, oy, dx, dy, edges[i][0], edges[i][1], edges[i][2], edges[i][3]);
      if (hit && (!best || hit.t < best.t)) {
        best = hit;
      }
    }
    return best;
  }

  function traceBeam(ox, oy, angle, depth, outSegments) {
    if (depth > 10) return;

    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const lvl = state.level;

    let closest = { t: 1800, x: ox + dx * 1800, y: oy + dy * 1800, type: "bounds" };

    // Canvas bounds
    const boundsHit = rayRectIntersect(ox, oy, dx, dy, 0, 0, W, H);
    if (boundsHit && boundsHit.t < closest.t) {
      closest = { ...boundsHit, type: "bounds" };
    }

    // Static platforms
    for (const p of lvl.platforms) {
      const hit = rayRectIntersect(ox, oy, dx, dy, p.x, p.y, p.w, p.h);
      if (hit && hit.t < closest.t) {
        closest = { ...hit, type: "wall" };
      }
    }

    // Moving platforms
    for (const m of lvl.movingPlatforms) {
      const hit = rayRectIntersect(ox, oy, dx, dy, m.x, m.y, m.w, m.h);
      if (hit && hit.t < closest.t) {
        closest = { ...hit, type: "wall" };
      }
    }

    // Swinging pendulum bobs block the beam
    for (const pend of lvl.pendulums) {
      const hit = rayCircleIntersect(ox, oy, dx, dy, pend.bobX, pend.bobY, pend.bobRadius);
      if (hit && hit.t < closest.t) {
        closest = { ...hit, type: "pendulum" };
      }
    }

    // Solar Resonators
    for (const res of lvl.resonators) {
      const hit = rayCircleIntersect(ox, oy, dx, dy, res.x, res.y, res.r);
      if (hit && hit.t < closest.t) {
        closest = { ...hit, type: "resonator", resonator: res };
      }
    }

    // Heliostat Mirrors & Crystal Splitters
    for (const mir of lvl.mirrors) {
      const half = mir.length * 0.5;
      const mx = Math.cos(mir.angle) * half;
      const my = Math.sin(mir.angle) * half;
      const hit = raySegmentIntersect(ox, oy, dx, dy, mir.x - mx, mir.y - my, mir.x + mx, mir.y + my);
      if (hit && hit.t < closest.t) {
        closest = { ...hit, type: "mirror", mirror: mir };
      }
    }

    outSegments.push({ x1: ox, y1: oy, x2: closest.x, y2: closest.y, depth });

    if (closest.type === "resonator") {
      closest.resonator.litThisFrame = true;
    } else if (closest.type === "mirror") {
      const mir = closest.mirror;
      // Normal perpendicular to mirror segment
      let nx = -Math.sin(mir.angle);
      let ny = Math.cos(mir.angle);
      const dot = dx * nx + dy * ny;
      if (dot > 0) {
        nx = -nx;
        ny = -ny;
      }
      const dDotN = dx * nx + dy * ny;
      const rx = dx - 2 * dDotN * nx;
      const ry = dy - 2 * dDotN * ny;
      const reflectAngle = Math.atan2(ry, rx);

      traceBeam(closest.x + rx * 0.5, closest.y + ry * 0.5, reflectAngle, depth + 1, outSegments);

      if (mir.kind === "splitter") {
        // Transmit straight through as well
        traceBeam(closest.x + dx * 2.5, closest.y + dy * 2.5, angle, depth + 1, outSegments);
      }
    }
  }

  // =========================================================================
  // Player & World Update
  // =========================================================================
  function getAllPlatforms() {
    return state.level.platforms.concat(state.level.movingPlatforms);
  }

  function resolvePlayerCollisions(dx, dy) {
    const p = state.player;
    const plats = getAllPlatforms();

    p.x += dx;
    if (p.x < 6) {
      p.x = 6;
      p.vx = 0;
    } else if (p.x + p.w > W - 6) {
      p.x = W - 6 - p.w;
      p.vx = 0;
    }

    for (const plat of plats) {
      if (p.x < plat.x + plat.w && p.x + p.w > plat.x && p.y < plat.y + plat.h && p.y + p.h > plat.y) {
        if (dx > 0) {
          p.x = plat.x - p.w;
          p.vx = 0;
        } else if (dx < 0) {
          p.x = plat.x + plat.w;
          p.vx = 0;
        }
      }
    }

    p.y += dy;
    p.onGround = false;
    for (const plat of plats) {
      if (p.x < plat.x + plat.w && p.x + p.w > plat.x && p.y < plat.y + plat.h && p.y + p.h > plat.y) {
        if (dy > 0) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
          p.standingPlatform = plat;
        } else if (dy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      }
    }
    if (!p.onGround) {
      p.standingPlatform = null;
    }
  }

  function findNearestMirror(px, py, maxDist = 92) {
    let bestIdx = -1;
    let bestDist = maxDist;
    state.level.mirrors.forEach((m, idx) => {
      const d = Math.hypot(m.x - px, m.y - py);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  function rotateMirror(idx, deltaRad) {
    if (idx < 0 || idx >= state.level.mirrors.length) return;
    state.level.mirrors[idx].angle += deltaRad;
    audio.playRatchet();
  }

  function spawnSpark(x, y, color = "#ffd86b") {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 90;
      state.sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color
      });
    }
  }

  function update(dt) {
    if (!state.level) return;

    state.elapsed += dt;

    // Update dust motes
    for (const m of state.dustMotes) {
      m.x += (m.vx + Math.sin(state.elapsed * 0.8 + m.phase) * 6) * dt;
      m.y += m.vy * dt;
      if (m.y < -10) {
        m.y = H - 55;
        m.x = Math.random() * W;
      }
      if (m.x < 0) m.x += W;
      if (m.x > W) m.x -= W;
    }

    // Update sparks
    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const s = state.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 240 * dt;
      s.life -= dt;
      if (s.life <= 0) state.sparks.splice(i, 1);
    }

    // Animate cuckoo when cleared
    if (state.mode === "cleared" || state.mode === "victory") {
      state.cuckooProgress = Math.min(1, state.cuckooProgress + dt * 2.4);
      return;
    }

    if (state.mode !== "playing") return;

    const lvl = state.level;

    // Update moving platforms
    for (const m of lvl.movingPlatforms) {
      m.prevX = m.x;
      m.prevY = m.y;
      const wave = (Math.sin(state.elapsed * m.speed) + 1) * 0.5;
      m.x = m.baseX + m.dx * wave;
      m.y = m.baseY + m.dy * wave;
    }

    // Carry player if standing on a moving platform
    const p = state.player;
    if (p.onGround && p.standingPlatform && p.standingPlatform.prevX !== undefined) {
      p.x += p.standingPlatform.x - p.standingPlatform.prevX;
      p.y += p.standingPlatform.y - p.standingPlatform.prevY;
    }

    // Update pendulums
    for (const pend of lvl.pendulums) {
      const ang = Math.sin(state.elapsed * pend.speed + pend.phase) * pend.maxAngle;
      pend.currentAngle = ang;
      pend.bobX = pend.pivotX + Math.sin(ang) * pend.length;
      pend.bobY = pend.pivotY + Math.cos(ang) * pend.length;
    }

    // Player movement
    if (p.stunTimer > 0) {
      p.stunTimer -= dt;
    } else {
      const left = state.keys.has("ArrowLeft") || state.keys.has("KeyA");
      const right = state.keys.has("ArrowRight") || state.keys.has("KeyD");
      const moveDir = (right ? 1 : 0) - (left ? 1 : 0);

      const maxSpeed = 245;
      if (moveDir !== 0) {
        p.vx += moveDir * 1800 * dt;
        if (Math.abs(p.vx) > maxSpeed) p.vx = moveDir * maxSpeed;
        p.facing = moveDir;
        if (p.onGround) p.walkCycle += dt * 11;
      } else {
        p.vx *= Math.pow(0.0008, dt);
        if (Math.abs(p.vx) < 4) p.vx = 0;
      }
    }

    // Coyote & Jump Buffer
    if (p.onGround) {
      state.coyoteTimer = 0.1;
    } else {
      state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
    }

    if (state.jumpBuffer > 0) {
      state.jumpBuffer = Math.max(0, state.jumpBuffer - dt);
      if (state.coyoteTimer > 0 && p.stunTimer <= 0) {
        p.vy = -515;
        p.onGround = false;
        state.coyoteTimer = 0;
        state.jumpBuffer = 0;
        audio.playJump();
      }
    }

    // Gravity
    p.vy = Math.min(820, p.vy + 1280 * dt);
    resolvePlayerCollisions(p.vx * dt, p.vy * dt);

    // Check pendulum collision with player
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    for (const pend of lvl.pendulums) {
      const dist = Math.hypot(pcx - pend.bobX, pcy - pend.bobY);
      if (dist < pend.bobRadius + 13 && p.stunTimer <= 0) {
        const pushDir = pcx >= pend.bobX ? 1 : -1;
        p.vx = pushDir * 290;
        p.vy = -260;
        p.stunTimer = 0.32;
        audio.playBump();
        spawnSpark(pcx, pcy, "#e06a4b");
      }
    }

    // Nearest mirror to apprentice
    state.activeMirrorIndex = findNearestMirror(pcx, pcy, 96);

    // Hover mirror under mouse
    state.hoverMirrorIndex = findNearestMirror(state.mouse.x, state.mouse.y, 44);

    // Raycast sunbeams
    for (const res of lvl.resonators) {
      res.litThisFrame = false;
    }
    state.beams = [];
    traceBeam(lvl.emitter.x, lvl.emitter.y, lvl.emitter.angle, 0, state.beams);

    // Charge resonators
    let allLit = true;
    for (const res of lvl.resonators) {
      if (res.litThisFrame) {
        res.charge = Math.min(1, res.charge + dt * 2.2);
        if (res.charge >= 1 && !res.wasLit) {
          res.wasLit = true;
          audio.playResonatorLit();
          spawnSpark(res.x, res.y, "#ffd86b");
        }
      } else {
        res.charge = Math.max(0, res.charge - dt * 1.6);
        if (res.charge < 0.2) res.wasLit = false;
      }
      if (res.charge < 1) allLit = false;
    }

    // Countdown timer
    state.timeRemaining -= dt;
    const secCeil = Math.ceil(state.timeRemaining);
    if (secCeil !== state.lastTickSecond && state.timeRemaining > 0) {
      state.lastTickSecond = secCeil;
      if (secCeil <= 15 || secCeil % 2 === 0) {
        audio.playTick(secCeil <= 12);
      }
    }

    if (allLit) {
      audio.playCuckoo();
      state.totalTimeSaved += Math.max(0, state.timeRemaining);
      if (state.levelIndex === LEVELS.length - 1) {
        state.mode = "victory";
        victoryStatsEl.textContent = `All ${LEVELS.length} carved attics synchronized! Total chime time spared: ${state.totalTimeSaved.toFixed(1)}s.`;
        victoryOverlay.classList.add("is-visible");
      } else {
        state.mode = "cleared";
        clearTitleEl.textContent = `${lvl.name} Synchronized`;
        clearStatsEl.textContent = `Chime remaining: ${state.timeRemaining.toFixed(1)}s`;
        levelClearOverlay.classList.add("is-visible");
      }
    } else if (state.timeRemaining <= 0) {
      state.timeRemaining = 0;
      state.mode = "failed";
      failReasonEl.textContent = `The chime pendulum ran down in ${lvl.name}.`;
      failOverlay.classList.add("is-visible");
    }

    updateHudMetrics();
  }

  // =========================================================================
  // Rendering (Polished 2D Clockmaker Attic + Warm Golden Lighting)
  // =========================================================================
  function drawGear(x, y, radius, teeth, angle, fill, stroke, brassFinish = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    const innerR = radius * 0.84;
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * radius, Math.sin(a1) * radius);
      ctx.lineTo(Math.cos(a2) * radius, Math.sin(a2) * radius);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();

    if (brassFinish) {
      const gGrad = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, radius * 0.1, 0, 0, radius);
      gGrad.addColorStop(0, "rgba(248, 212, 122, 0.52)");
      gGrad.addColorStop(0.55, "rgba(176, 122, 42, 0.38)");
      gGrad.addColorStop(1, "rgba(86, 54, 18, 0.42)");
      ctx.fillStyle = gGrad;
    } else {
      ctx.fillStyle = fill;
    }
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    // Inner recessed ring & spokes
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.64, 0, Math.PI * 2);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    const spokeCount = teeth >= 16 ? 5 : 4;
    for (let s = 0; s < spokeCount; s++) {
      const sa = (s * Math.PI * 2) / spokeCount;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * radius * 0.26, Math.sin(sa) * radius * 0.26);
      ctx.lineTo(Math.cos(sa) * radius * 0.64, Math.sin(sa) * radius * 0.64);
      ctx.lineWidth = Math.max(2, radius * 0.07);
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }

    // Center hub & brass rivet
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = "#1a1009";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
    ctx.restore();
  }

  function drawAntiqueClock(x, y, r, phaseOffset = 0) {
    ctx.save();
    ctx.translate(x, y);

    // Subtle hanging brass chains & weights
    ctx.strokeStyle = "rgba(182, 134, 58, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, r * 0.9);
    ctx.lineTo(-r * 0.38, r * 1.9);
    ctx.moveTo(r * 0.38, r * 0.9);
    ctx.lineTo(r * 0.38, r * 1.9);
    ctx.stroke();

    ctx.fillStyle = "rgba(154, 108, 39, 0.55)";
    ctx.fillRect(-r * 0.46, r * 1.85, r * 0.16, r * 0.35);
    ctx.fillRect(r * 0.3, r * 1.65, r * 0.16, r * 0.35);

    // Carved wooden outer housing
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = "#2b1a0e";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(199, 147, 59, 0.45)";
    ctx.stroke();

    // Aged parchment clock face
    const faceGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 2, 0, 0, r);
    faceGrad.addColorStop(0, "rgba(245, 226, 186, 0.28)");
    faceGrad.addColorStop(1, "rgba(178, 136, 82, 0.18)");
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = faceGrad;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "rgba(218, 168, 78, 0.52)";
    ctx.stroke();

    // Roman-style hour ticks
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const inner = i % 3 === 0 ? r * 0.72 : r * 0.82;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * (r * 0.92), Math.sin(a) * (r * 0.92));
      ctx.strokeStyle = "rgba(245, 226, 186, 0.45)";
      ctx.lineWidth = i % 3 === 0 ? 2 : 1;
      ctx.stroke();
    }

    // Ticking hands
    const secAngle = (state.elapsed + phaseOffset) * 0.45 - Math.PI / 2;
    const hourAngle = secAngle * 0.12;
    ctx.strokeStyle = "rgba(245, 226, 186, 0.65)";
    ctx.lineCap = "round";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(hourAngle) * r * 0.48, Math.sin(hourAngle) * r * 0.48);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(secAngle) * r * 0.72, Math.sin(secAngle) * r * 0.72);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "#f2c96d";
    ctx.fill();
    ctx.restore();
  }

  function drawAtticBackdrop(lvl) {
    // Deep warm walnut gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#1c120b");
    bgGrad.addColorStop(0.5, "#2b1b11");
    bgGrad.addColorStop(1, "#140c07");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Wooden wall planks + subtle grain seams
    for (let x = 0; x < W; x += 64) {
      ctx.fillStyle = (x / 64) % 2 === 0 ? "rgba(62, 38, 22, 0.22)" : "rgba(24, 14, 8, 0.22)";
      ctx.fillRect(x, 0, 64, H);

      ctx.strokeStyle = "rgba(10, 5, 2, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();

      // Subtle wood grain lines
      ctx.strokeStyle = "rgba(110, 72, 40, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 20, 12);
      ctx.lineTo(x + 22, H - 60);
      ctx.moveTo(x + 44, 30);
      ctx.lineTo(x + 42, H - 60);
      ctx.stroke();
    }

    // Carved wainscoting & horizontal timber dado rail
    ctx.fillStyle = "rgba(22, 13, 8, 0.55)";
    ctx.fillRect(0, H - 128, W, 72);
    ctx.fillStyle = "#4d311d";
    ctx.fillRect(0, H - 132, W, 6);
    ctx.strokeStyle = "rgba(242, 201, 109, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H - 132);
    ctx.lineTo(W, H - 132);
    ctx.stroke();

    // Warm golden ambient lantern pools on the wooden walls
    const lanternSpots = [
      { x: 180, y: 310, r: 190 },
      { x: 780, y: 300, r: 210 }
    ];
    for (const spot of lanternSpots) {
      const glow = ctx.createRadialGradient(spot.x, spot.y, 10, spot.x, spot.y, spot.r);
      glow.addColorStop(0, "rgba(255, 194, 92, 0.14)");
      glow.addColorStop(0.55, "rgba(220, 140, 52, 0.06)");
      glow.addColorStop(1, "rgba(220, 140, 52, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Antique wall clocks
    drawAntiqueClock(340, 128, 32, 0);
    drawAntiqueClock(640, 134, 28, 4.2);

    // Background interlocking brass clockwork gears
    for (const g of lvl.bgGears) {
      drawGear(
        g.x,
        g.y,
        g.r,
        g.teeth,
        state.elapsed * g.speed,
        "rgba(96, 64, 28, 0.36)",
        "rgba(228, 174, 82, 0.28)",
        true
      );
    }

    // Top ceiling timber beam & sloped attic roof rafters
    ctx.fillStyle = "#24150c";
    ctx.fillRect(0, 0, W, 18);
    ctx.strokeStyle = "#5c3b22";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, W, 18);

    ctx.fillStyle = "#1b1009";
    ctx.strokeStyle = "#54361f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(230, 0);
    ctx.lineTo(0, 152);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(W, 0);
    ctx.lineTo(W - 230, 0);
    ctx.lineTo(W, 152);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Volumetric golden sunbeam shaft from the dormer skylight
    const em = lvl.emitter;
    const shaftLen = 520;
    const shaftAngle = em.angle;
    const sx = Math.cos(shaftAngle);
    const sy = Math.sin(shaftAngle);
    const px = -sy;
    const py = sx;

    const shaftGrad = ctx.createLinearGradient(em.x, em.y, em.x + sx * shaftLen, em.y + sy * shaftLen);
    shaftGrad.addColorStop(0, "rgba(255, 224, 130, 0.24)");
    shaftGrad.addColorStop(0.55, "rgba(255, 198, 86, 0.08)");
    shaftGrad.addColorStop(1, "rgba(255, 198, 86, 0)");

    ctx.save();
    ctx.fillStyle = shaftGrad;
    ctx.beginPath();
    ctx.moveTo(em.x + px * 16, em.y + py * 16);
    ctx.lineTo(em.x + sx * shaftLen + px * 105, em.y + sy * shaftLen + py * 105);
    ctx.lineTo(em.x + sx * shaftLen - px * 105, em.y + sy * shaftLen - py * 105);
    ctx.lineTo(em.x - px * 16, em.y - py * 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Dormer skylight halo & leaded brass window frame
    const skyGlow = ctx.createRadialGradient(em.x, em.y, 4, em.x, em.y, 96);
    skyGlow.addColorStop(0, "rgba(255, 236, 160, 0.96)");
    skyGlow.addColorStop(0.35, "rgba(255, 198, 86, 0.36)");
    skyGlow.addColorStop(1, "rgba(255, 198, 86, 0)");
    ctx.fillStyle = skyGlow;
    ctx.beginPath();
    ctx.arc(em.x, em.y, 96, 0, Math.PI * 2);
    ctx.fill();

    // Carved dormer window ring + crossbars
    ctx.fillStyle = "#ffe596";
    ctx.strokeStyle = "#8a5c20";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(em.x, em.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#7a501a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(em.x - 13, em.y);
    ctx.lineTo(em.x + 13, em.y);
    ctx.moveTo(em.x, em.y - 13);
    ctx.lineTo(em.x, em.y + 13);
    ctx.stroke();
  }

  function drawCuckooHouse(house) {
    const x = house.x;
    const y = house.y;
    ctx.save();
    ctx.translate(x, y);

    // Hanging pine-cone weights on brass chains
    ctx.strokeStyle = "#9a6c27";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-12, 44);
    ctx.lineTo(-12, 74);
    ctx.moveTo(12, 44);
    ctx.lineTo(12, 66);
    ctx.stroke();

    ctx.fillStyle = "#8a5a24";
    ctx.beginPath();
    ctx.ellipse(-12, 78, 4, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(12, 70, 4, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Carved wooden chalet house
    const wallGrad = ctx.createLinearGradient(0, -14, 0, 46);
    wallGrad.addColorStop(0, "#4a2e1b");
    wallGrad.addColorStop(1, "#2d1a0e");
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = "#9c6d38";
    ctx.lineWidth = 2;
    ctx.fillRect(-28, -12, 56, 56);
    ctx.strokeRect(-28, -12, 56, 56);

    // Pitched shingled roof
    ctx.beginPath();
    ctx.moveTo(-38, -8);
    ctx.lineTo(0, -40);
    ctx.lineTo(38, -8);
    ctx.closePath();
    ctx.fillStyle = "#5c3921";
    ctx.fill();
    ctx.strokeStyle = "#c7933b";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Little cuckoo arch doorway
    ctx.fillStyle = "#120a05";
    ctx.beginPath();
    ctx.arc(0, 6, 12, Math.PI, 0);
    ctx.lineTo(12, 24);
    ctx.lineTo(-12, 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#b88435";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Miniature clock dial below cuckoo door
    ctx.fillStyle = "#f2dfb8";
    ctx.beginPath();
    ctx.arc(0, 34, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c7933b";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = "#2b1a0e";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.lineTo(Math.cos(state.elapsed * 0.6 - 1.5) * 5, 34 + Math.sin(state.elapsed * 0.6 - 1.5) * 5);
    ctx.stroke();

    // Animated Cuckoo Bird popping out when solved
    if (state.cuckooProgress > 0.02) {
      const pop = state.cuckooProgress;
      ctx.save();
      ctx.translate(0, 12 - pop * 6);
      ctx.scale(0.6 + pop * 0.5, 0.6 + pop * 0.5);
      // Bird body
      ctx.fillStyle = "#f4cf6e";
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Wing & beak
      ctx.fillStyle = "#c7862b";
      ctx.beginPath();
      ctx.moveTo(8, -2);
      ctx.lineTo(17, 1);
      ctx.lineTo(8, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#1b1109";
      ctx.beginPath();
      ctx.arc(4, -2, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawPlatforms(lvl) {
    for (const p of lvl.platforms) {
      const isFloor = p.h >= 40;
      const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      grad.addColorStop(0, "#684327");
      grad.addColorStop(0.35, "#4d301b");
      grad.addColorStop(1, "#2a180d");
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Beveled golden-oak top plank highlight
      ctx.fillStyle = "#8a5c38";
      ctx.fillRect(p.x, p.y, p.w, 4);
      ctx.fillStyle = "rgba(255, 216, 130, 0.2)";
      ctx.fillRect(p.x, p.y, p.w, 1.5);

      // Wood grain lines
      ctx.strokeStyle = "rgba(24, 12, 5, 0.35)";
      ctx.lineWidth = 1;
      for (let gy = p.y + 9; gy < p.y + p.h - 4; gy += 7) {
        ctx.beginPath();
        ctx.moveTo(p.x + 6, gy);
        ctx.lineTo(p.x + p.w - 6, gy);
        ctx.stroke();
      }

      // Carved wooden corbel brackets under floating platforms
      if (!isFloor && p.w >= 90 && p.h <= 26) {
        ctx.fillStyle = "#3a2213";
        ctx.beginPath();
        ctx.moveTo(p.x + 12, p.y + p.h);
        ctx.lineTo(p.x + 28, p.y + p.h);
        ctx.lineTo(p.x + 12, p.y + p.h + 12);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(p.x + p.w - 12, p.y + p.h);
        ctx.lineTo(p.x + p.w - 28, p.y + p.h);
        ctx.lineTo(p.x + p.w - 12, p.y + p.h + 12);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = "#1c0f08";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x, p.y, p.w, p.h);

      // Brass corner straps & rivets
      ctx.fillStyle = "#d4a048";
      for (let rx = p.x + 14; rx < p.x + p.w - 10; rx += 46) {
        ctx.beginPath();
        ctx.arc(rx, p.y + 10, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Moving gear platforms
    for (const m of lvl.movingPlatforms) {
      drawGear(m.x + 14, m.y + m.h * 0.5, 13, 8, state.elapsed * 2.2, "#9a6c27", "#f2c96d", true);
      drawGear(m.x + m.w - 14, m.y + m.h * 0.5, 13, 8, -state.elapsed * 2.2, "#9a6c27", "#f2c96d", true);

      const mGrad = ctx.createLinearGradient(m.x, m.y, m.x, m.y + m.h);
      mGrad.addColorStop(0, "#7c5330");
      mGrad.addColorStop(1, "#442a16");
      ctx.fillStyle = mGrad;
      ctx.fillRect(m.x, m.y, m.w, m.h);
      ctx.strokeStyle = "#f2c96d";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(m.x, m.y, m.w, m.h);
    }
  }

  function drawPendulums(lvl) {
    for (const pend of lvl.pendulums) {
      // Carved ceiling escutcheon bracket
      ctx.fillStyle = "#4d311c";
      ctx.strokeStyle = "#d4a048";
      ctx.lineWidth = 1.5;
      ctx.fillRect(pend.pivotX - 12, pend.pivotY - 8, 24, 10);
      ctx.strokeRect(pend.pivotX - 12, pend.pivotY - 8, 24, 10);

      // Brass pivot
      ctx.fillStyle = "#f2c96d";
      ctx.beginPath();
      ctx.arc(pend.pivotX, pend.pivotY, 6, 0, Math.PI * 2);
      ctx.fill();

      // Gleaming brass rod
      ctx.strokeStyle = "#d4a048";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(pend.pivotX, pend.pivotY);
      ctx.lineTo(pend.bobX, pend.bobY);
      ctx.stroke();

      // Subtle warm glow behind bob
      const aura = ctx.createRadialGradient(pend.bobX, pend.bobY, 4, pend.bobX, pend.bobY, pend.bobRadius * 1.9);
      aura.addColorStop(0, "rgba(255, 206, 98, 0.25)");
      aura.addColorStop(1, "rgba(255, 206, 98, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(pend.bobX, pend.bobY, pend.bobRadius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Brass bob with inner sunburst ring
      const bobGrad = ctx.createRadialGradient(
        pend.bobX - 5,
        pend.bobY - 5,
        2,
        pend.bobX,
        pend.bobY,
        pend.bobRadius
      );
      bobGrad.addColorStop(0, "#fff0ba");
      bobGrad.addColorStop(0.55, "#d49a3a");
      bobGrad.addColorStop(1, "#6b4816");
      ctx.fillStyle = bobGrad;
      ctx.beginPath();
      ctx.arc(pend.bobX, pend.bobY, pend.bobRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#3a250b";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 240, 186, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pend.bobX, pend.bobY, pend.bobRadius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBeams() {
    if (!state.beams.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const seg of state.beams) {
      // Outer warm amber aura
      ctx.strokeStyle = "rgba(255, 196, 68, 0.24)";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Mid golden beam
      ctx.strokeStyle = "rgba(255, 224, 118, 0.65)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Crisp bright core
      ctx.strokeStyle = "rgba(255, 250, 220, 0.95)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Contact flare
      ctx.fillStyle = "rgba(255, 234, 150, 0.85)";
      ctx.beginPath();
      ctx.arc(seg.x2, seg.y2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawMirrors(lvl) {
    lvl.mirrors.forEach((m, idx) => {
      const isNear = idx === state.activeMirrorIndex;
      const isHover = idx === state.hoverMirrorIndex;
      const isDrag = idx === state.dragMirrorIndex;

      ctx.save();
      ctx.translate(m.x, m.y);

      // Brass protractor ring when in reach or hovered
      if (isNear || isHover || isDrag) {
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.strokeStyle = isNear ? "rgba(242, 201, 109, 0.72)" : "rgba(224, 106, 75, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Mount post
      ctx.fillStyle = "#5b3b1e";
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d9a94e";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Mirror / Splitter blade
      ctx.rotate(m.angle);
      const half = m.length * 0.5;
      if (m.kind === "splitter") {
        ctx.fillStyle = "rgba(170, 236, 255, 0.75)";
        ctx.strokeStyle = "#d8f6ff";
        ctx.lineWidth = 2;
        ctx.fillRect(-half, -4, m.length, 8);
        ctx.strokeRect(-half, -4, m.length, 8);
      } else {
        // Polished brass-backed heliostat mirror
        ctx.fillStyle = "#8a5f22";
        ctx.fillRect(-half, -4.5, m.length, 9);
        ctx.fillStyle = "#fff2c6";
        ctx.fillRect(-half + 2, -2, m.length - 4, 4);
      }

      ctx.restore();

      // Small contextual prompt if near mirror
      if (isNear && state.mode === "playing") {
        ctx.fillStyle = "rgba(20, 12, 7, 0.82)";
        ctx.fillRect(m.x - 36, m.y - 62, 72, 18);
        ctx.strokeStyle = "rgba(242, 201, 109, 0.65)";
        ctx.lineWidth = 1;
        ctx.strokeRect(m.x - 36, m.y - 62, 72, 18);
        ctx.fillStyle = "#f5e6c8";
        ctx.font = "11px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText("Q / E", m.x, m.y - 49);
      }
    });
  }

  function drawResonators(lvl) {
    for (const res of lvl.resonators) {
      ctx.save();
      ctx.translate(res.x, res.y);

      // Outer brass housing
      ctx.fillStyle = "#3a2512";
      ctx.strokeStyle = res.charge >= 1 ? "#ffe48f" : "#b88435";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, res.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Charge arc
      if (res.charge > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, res.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * res.charge);
        ctx.strokeStyle = "#ffd86b";
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }

      // Inner solar crystal
      const innerGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, res.r * 0.72);
      if (res.charge >= 1) {
        innerGrad.addColorStop(0, "#ffffff");
        innerGrad.addColorStop(0.5, "#ffd86b");
        innerGrad.addColorStop(1, "#c7821c");
      } else {
        innerGrad.addColorStop(0, "#755125");
        innerGrad.addColorStop(1, "#26180c");
      }
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.arc(0, 0, res.r * 0.68, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawPlayer() {
    const p = state.player;
    ctx.save();
    ctx.translate(p.x + p.w * 0.5, p.y + p.h * 0.5);
    if (p.stunTimer > 0 && Math.floor(state.elapsed * 20) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    const stride = p.onGround ? Math.sin(p.walkCycle) * 4 : 3;

    // Boots
    ctx.fillStyle = "#1b1008";
    ctx.fillRect(-7 + stride * 0.5, 11, 5, 7);
    ctx.fillRect(2 - stride * 0.5, 11, 5, 7);

    // Apprentice coat
    ctx.fillStyle = "#7a4424";
    ctx.strokeStyle = "#d9a94e";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-9, -4, 18, 17, 4);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = "#f0d3b0";
    ctx.beginPath();
    ctx.arc(0, -10, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Brass clockmaker goggles
    ctx.fillStyle = "#f2c96d";
    ctx.fillRect(p.facing > 0 ? -1 : -6, -13, 7, 4);
    ctx.fillStyle = "#6de2ff";
    ctx.fillRect(p.facing > 0 ? 1 : -5, -12, 4, 2);

    ctx.restore();
  }

  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-4) return (px - x1) ** 2 + (py - y1) ** 2;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return (px - projX) ** 2 + (py - projY) ** 2;
  }

  function drawDustAndSparks() {
    for (const m of state.dustMotes) {
      let inBeam = false;
      for (const seg of state.beams) {
        if (pointToSegmentDistSq(m.x, m.y, seg.x1, seg.y1, seg.x2, seg.y2) < 420) {
          inBeam = true;
          break;
        }
      }
      ctx.fillStyle = inBeam ? "rgba(255, 242, 178, 0.78)" : "rgba(255, 226, 150, 0.24)";
      ctx.beginPath();
      ctx.arc(m.x, m.y, inBeam ? m.r * 1.25 : m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of state.sparks) {
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGoldenVignette() {
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.28, W * 0.5, H * 0.5, W * 0.68);
    vig.addColorStop(0, "rgba(255, 200, 96, 0.03)");
    vig.addColorStop(0.7, "rgba(18, 10, 4, 0.14)");
    vig.addColorStop(1, "rgba(8, 4, 1, 0.45)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(resizeCanvas).observe(canvas);
  }
  window.addEventListener("resize", resizeCanvas);

  function render() {
    if (!state.level) return;
    const lvl = state.level;

    ctx.save();
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);

    drawAtticBackdrop(lvl);
    drawCuckooHouse(lvl.cuckooHouse);
    drawPlatforms(lvl);
    drawPendulums(lvl);
    drawBeams();
    drawResonators(lvl);
    drawMirrors(lvl);
    drawPlayer();
    drawDustAndSparks();
    drawGoldenVignette();

    ctx.restore();
  }

  // =========================================================================
  // Input Handling (Keyboard + Mouse)
  // =========================================================================
  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H
    };
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    audio.unlock();
    state.keys.add(e.code);

    if (e.code === "KeyW" || e.code === "ArrowUp" || e.code === "Space") {
      state.jumpBuffer = 0.12;
    }

    if (e.code === "KeyR" && state.mode !== "title") {
      loadLevel(state.levelIndex);
    }

    if (state.mode === "playing" && state.activeMirrorIndex !== -1) {
      const step = e.shiftKey ? (5 * Math.PI) / 180 : (15 * Math.PI) / 180;
      if (e.code === "KeyQ") {
        rotateMirror(state.activeMirrorIndex, -step);
      } else if (e.code === "KeyE") {
        rotateMirror(state.activeMirrorIndex, step);
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys.delete(e.code);
  });

  canvas.addEventListener("mousemove", (e) => {
    const pt = getCanvasCoords(e);
    state.mouse.x = pt.x;
    state.mouse.y = pt.y;

    if (state.dragMirrorIndex !== -1 && state.mode === "playing") {
      const m = state.level.mirrors[state.dragMirrorIndex];
      const currentPointerAngle = Math.atan2(pt.y - m.y, pt.x - m.x);
      let delta = currentPointerAngle - state.lastPointerAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      m.angle += delta;
      state.lastPointerAngle = currentPointerAngle;
    }
  });

  canvas.addEventListener("mousedown", (e) => {
    audio.unlock();
    if (state.mode !== "playing") return;
    const pt = getCanvasCoords(e);
    const idx = findNearestMirror(pt.x, pt.y, 44);
    if (idx !== -1) {
      // Check apprentice reach
      const m = state.level.mirrors[idx];
      const pcx = state.player.x + state.player.w * 0.5;
      const pcy = state.player.y + state.player.h * 0.5;
      if (Math.hypot(m.x - pcx, m.y - pcy) <= 105) {
        state.dragMirrorIndex = idx;
        state.lastPointerAngle = Math.atan2(pt.y - m.y, pt.x - m.x);
        audio.playRatchet();
      }
    }
  });

  window.addEventListener("mouseup", () => {
    state.dragMirrorIndex = -1;
  });

  // Touch support for dragging mirrors on canvas
  canvas.addEventListener(
    "touchstart",
    (e) => {
      audio.unlock();
      if (state.mode !== "playing" || !e.touches.length) return;
      const pt = getCanvasCoords(e.touches[0]);
      const idx = findNearestMirror(pt.x, pt.y, 52);
      if (idx !== -1) {
        const m = state.level.mirrors[idx];
        const pcx = state.player.x + state.player.w * 0.5;
        const pcy = state.player.y + state.player.h * 0.5;
        if (Math.hypot(m.x - pcx, m.y - pcy) <= 115) {
          e.preventDefault();
          state.dragMirrorIndex = idx;
          state.lastPointerAngle = Math.atan2(pt.y - m.y, pt.x - m.x);
          audio.playRatchet();
        }
      }
    },
    { passive: false }
  );

  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (state.dragMirrorIndex === -1 || state.mode !== "playing" || !e.touches.length) return;
      e.preventDefault();
      const pt = getCanvasCoords(e.touches[0]);
      const m = state.level.mirrors[state.dragMirrorIndex];
      const currentPointerAngle = Math.atan2(pt.y - m.y, pt.x - m.x);
      let delta = currentPointerAngle - state.lastPointerAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      m.angle += delta;
      state.lastPointerAngle = currentPointerAngle;
    },
    { passive: false }
  );

  canvas.addEventListener("touchend", () => {
    state.dragMirrorIndex = -1;
  });

  // On-screen responsive touch buttons
  function bindTouchHold(btnId, keyCode) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const press = (e) => {
      e.preventDefault();
      audio.unlock();
      state.keys.add(keyCode);
      if (keyCode === "Space") state.jumpBuffer = 0.12;
    };
    const release = (e) => {
      e.preventDefault();
      state.keys.delete(keyCode);
    };
    btn.addEventListener("touchstart", press, { passive: false });
    btn.addEventListener("touchend", release, { passive: false });
    btn.addEventListener("touchcancel", release, { passive: false });
    btn.addEventListener("mousedown", press);
    btn.addEventListener("mouseup", release);
    btn.addEventListener("mouseleave", release);
  }

  bindTouchHold("touchLeftBtn", "ArrowLeft");
  bindTouchHold("touchRightBtn", "ArrowRight");
  bindTouchHold("touchJumpBtn", "Space");

  const touchRotLeftBtn = document.getElementById("touchRotLeftBtn");
  const touchRotRightBtn = document.getElementById("touchRotRightBtn");
  if (touchRotLeftBtn) {
    touchRotLeftBtn.addEventListener("click", () => {
      audio.unlock();
      if (state.mode === "playing" && state.activeMirrorIndex !== -1) {
        rotateMirror(state.activeMirrorIndex, (-15 * Math.PI) / 180);
      }
    });
  }
  if (touchRotRightBtn) {
    touchRotRightBtn.addEventListener("click", () => {
      audio.unlock();
      if (state.mode === "playing" && state.activeMirrorIndex !== -1) {
        rotateMirror(state.activeMirrorIndex, (15 * Math.PI) / 180);
      }
    });
  }

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (state.mode !== "playing") return;
      const pt = getCanvasCoords(e);
      const idx = findNearestMirror(pt.x, pt.y, 48);
      if (idx !== -1) {
        const m = state.level.mirrors[idx];
        const pcx = state.player.x + state.player.w * 0.5;
        const pcy = state.player.y + state.player.h * 0.5;
        if (Math.hypot(m.x - pcx, m.y - pcy) <= 105) {
          e.preventDefault();
          const step = e.shiftKey ? (5 * Math.PI) / 180 : (15 * Math.PI) / 180;
          rotateMirror(idx, e.deltaY > 0 ? step : -step);
        }
      }
    },
    { passive: false }
  );

  // UI Buttons
  startBtn.addEventListener("click", () => {
    audio.unlock();
    loadLevel(0);
    canvas.focus();
  });

  nextLevelBtn.addEventListener("click", () => {
    audio.unlock();
    loadLevel(state.levelIndex + 1);
    canvas.focus();
  });

  replayLevelBtn.addEventListener("click", () => {
    audio.unlock();
    loadLevel(state.levelIndex);
    canvas.focus();
  });

  retryBtn.addEventListener("click", () => {
    audio.unlock();
    loadLevel(state.levelIndex);
    canvas.focus();
  });

  playAgainBtn.addEventListener("click", () => {
    audio.unlock();
    state.totalTimeSaved = 0;
    loadLevel(0);
    canvas.focus();
  });

  resetBtn.addEventListener("click", () => {
    audio.unlock();
    loadLevel(state.levelIndex);
    canvas.focus();
  });

  levelSelectEl.addEventListener("change", () => {
    audio.unlock();
    loadLevel(Number(levelSelectEl.value));
    canvas.focus();
  });

  soundToggleBtn.addEventListener("click", () => {
    audio.enabled = !audio.enabled;
    soundToggleBtn.textContent = audio.enabled ? "Audio: On" : "Audio: Off";
    soundToggleBtn.setAttribute("aria-pressed", String(audio.enabled));
    if (audio.enabled) audio.unlock();
  });

  // =========================================================================
  // Main Loop
  // =========================================================================
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Boot onto Attic I behind the title overlay
  resizeCanvas();
  loadLevel(0, true);
  state.mode = "title";
  requestAnimationFrame(loop);
})();
