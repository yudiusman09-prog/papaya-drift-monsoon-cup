// Papaya Drift: Monsoon Cup — an original pseudo-3D kart racer.
// Eight karts, three laps of Monsoon Bay Circuit, item crates, drift boosts,
// coconut hazards and a finish line worth crossing first. Everything is
// drawn and synthesized in code; the game runs offline from static files.
import { SoundBank } from "./audio.js";
import { drawKart, drawCrate, drawPapaya, drawCoconut, drawScenery } from "./sprites.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const $ = (id) => document.getElementById(id);
const sound = new SoundBank();

const SEG = 200;                 // segment length in world units
const RUMBLE = 3;
const ROAD_W = 2100;
const CAM_H = 1120;
const CAM_DEPTH = 0.84;
const PLAYER_Z = CAM_H * CAM_DEPTH;
const DRAW_DIST = 150;
const MAX_SPEED = 11200;
const ACCEL = 6800, BRAKE = -9800, DECEL = -2600, OFFROAD_DECEL = -8200;
const OFFROAD_LIMIT = MAX_SPEED * 0.34;
const TOTAL_LAPS = 3;
const CENTRIFUGAL = 0.105;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const overlap = (x1, w1, x2, w2, pct = 1) => {
  const half = pct / 2;
  return !(x1 + w1 * half < x2 - w2 * half || x1 - w1 * half > x2 + w2 * half);
};
const ordinal = (n) => ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n - 1] || `${n}th`;
const fmtTime = (s) => {
  if (!isFinite(s)) return "--:--.-";
  const m = Math.floor(s / 60), sec = s - m * 60;
  return `${m}:${sec.toFixed(1).padStart(4, "0")}`;
};

// Deterministic RNG so screenshot setups and item rolls are reproducible.
let rngState = 1234567;
function rand() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// ---------------------------------------------------------------- track ---
const segments = [];
let trackLength = 0;

function lastY() { return segments.length ? segments[segments.length - 1].p2.world.y : 0; }

function addSegment(curve, y, theme) {
  const n = segments.length;
  segments.push({
    index: n, curve, theme,
    p1: { world: { y: lastY(), z: n * SEG }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEG }, camera: {}, screen: {} },
    sprites: [], crates: [], papayas: [], boost: false, arch: false, finish: false,
    clip: H, fog: 0,
  });
}

function addRoad(enter, hold, leave, curve, dy, theme) {
  const startY = lastY();
  const endY = startY + dy * SEG;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++)
    addSegment(curve * (n / enter), lerp(startY, endY, n / total), theme);
  for (let n = 0; n < hold; n++)
    addSegment(curve, lerp(startY, endY, (enter + n) / total), theme);
  for (let n = 0; n < leave; n++)
    addSegment(curve * (1 - n / leave), lerp(startY, endY, (enter + hold + n) / total), theme);
}

const THEMES = {
  grass:  { groundA: "#57a773", groundB: "#4c9a66", roadA: "#5b6070", roadB: "#545968", rumbleA: "#e8e4da", rumbleB: "#d9534f", lane: "#f5f0dc" },
  sand:   { groundA: "#e8cf9a", groundB: "#dec088", roadA: "#625f66", roadB: "#5a5760", rumbleA: "#f5f0dc", rumbleB: "#2a9d8f", lane: "#fff7e0" },
  harbour:{ groundA: "#7d8aa0", groundB: "#72809a", roadA: "#4e5464", roadB: "#474d5c", rumbleA: "#ffd166", rumbleB: "#26304d", lane: "#ffe9a8" },
  jungle: { groundA: "#3e8e5a", groundB: "#357d4e", roadA: "#565b68", roadB: "#4f5462", rumbleA: "#e8e4da", rumbleB: "#e07a2e", lane: "#f5f0dc" },
};

function buildTrack() {
  segments.length = 0;
  addRoad(16, 16, 16, 0, 0, "harbour");       // start straight under the arch
  addRoad(14, 14, 14, 2, 6, "grass");         // gentle right, climbing
  addRoad(14, 14, 14, -3, 10, "jungle");      // left sweep through palms
  addRoad(12, 12, 12, 0, -8, "jungle");       // crest and drop
  addRoad(16, 16, 16, 4.5, 14, "grass");      // the Papaya Hairpin
  addRoad(14, 14, 14, -2, -22, "sand");       // downhill to the beach
  addRoad(14, 14, 14, 0, 0, "sand");          // beach straight, boost pads
  addRoad(14, 14, 14, -4, 8, "harbour");      // harbour esses
  addRoad(14, 14, 14, 3, -6, "harbour");
  addRoad(12, 12, 12, 0, -2, "grass");        // run to the finish
  // Close the loop smoothly back to y=0.
  const y = lastY();
  for (let i = 0; i < segments.length; i++) {
    const t = i / segments.length;
    segments[i].p1.world.y -= y * t;
    segments[i].p2.world.y -= y * ((i + 1) / segments.length);
  }
  trackLength = segments.length * SEG;

  segments[2].arch = true;
  for (let i = 0; i < 4; i++) segments[i].finish = i < 2;

  // Roadside scenery, denser where it reads well in screenshots.
  const kinds = ["palm", "lantern", "palm", "house", "stall", "palm", "rock", "lantern", "sign", "buoy"];
  for (let i = 6; i < segments.length; i += 3) {
    const seg = segments[i];
    const side = (i / 3) % 2 === 0 ? -1 : 1;
    seg.sprites.push({ kind: kinds[(i / 3 | 0) % kinds.length], offset: side * (2.1 + rand() * 1.6), variant: i });
    if (i % 12 === 0)
      seg.sprites.push({ kind: pick(["palm", "lantern", "house", "stall"]), offset: -side * (2.4 + rand() * 1.4), variant: i + 1 });
  }
  // Item crate rows across the road.
  for (let i = 40; i < segments.length; i += 52) {
    segments[i].crates = [-0.62, 0, 0.62];
    segments[i + 1].crates = [-0.62, 0, 0.62];
  }
  // Papaya trails on the racing line of a few corners.
  for (const start of [70, 150, 235, 320]) {
    for (let k = 0; k < 6; k++) {
      const seg = segments[(start + k * 2) % segments.length];
      seg.papayas.push({ offset: Math.sin(k * 0.9) * 0.55, takenLap: -1 });
    }
  }
  // Boost pads on the beach straight and after the hairpin.
  for (const start of [196, 262]) {
    for (let k = 0; k < 5; k++) segments[(start + k) % segments.length].boost = true;
  }
}
buildTrack();
const RACE_DIST = trackLength * TOTAL_LAPS;
const findSegment = (z) => segments[Math.floor(((z % trackLength) + trackLength) % trackLength / SEG) % segments.length];

// Minimap outline: integrate heading from curvature once.
const mapPoints = (() => {
  let heading = 0, x = 0, z = 0;
  const pts = [];
  for (const seg of segments) {
    heading += seg.curve * 0.0048;
    x += Math.sin(heading); z += Math.cos(heading);
    pts.push([x, z]);
  }
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  return pts.map(([px, pz]) => [(px - minX) / (maxX - minX || 1), (pz - minZ) / (maxZ - minZ || 1)]);
})();

// ---------------------------------------------------------------- racers --
const RIVALS = [
  { name: "Rani",  body: "#e63946", suit: "#26304d", helmet: "#f1fa8c", skill: 0.985 },
  { name: "Bimo",  body: "#4361ee", suit: "#ffd166", helmet: "#ffffff", skill: 0.972 },
  { name: "Sari",  body: "#9b5de5", suit: "#00f5d4", helmet: "#fee440", skill: 0.965 },
  { name: "Joko",  body: "#2a9d8f", suit: "#e76f51", helmet: "#264653", skill: 0.955 },
  { name: "Dewi",  body: "#f15bb5", suit: "#3a0ca3", helmet: "#ffffff", skill: 0.947 },
  { name: "Agus",  body: "#606c38", suit: "#dda15e", helmet: "#283618", skill: 0.938 },
  { name: "Maya",  body: "#118ab2", suit: "#ef476f", helmet: "#ffd166", skill: 0.930 },
];

const ITEMS = {
  sambal:    { label: "Sambal Boost", icon: "🌶", blurb: "Fiery speed!" },
  coconut:   { label: "Coconut",      icon: "🥥", blurb: "Dropped behind you" },
  starfruit: { label: "Starfruit Shield", icon: "⭐", blurb: "Shield + pace" },
  gust:      { label: "Monsoon Gust", icon: "🌧", blurb: "Rivals ahead slow down" },
};

const game = {
  state: "title",            // title | countdown | racing | paused | finished
  time: 0, raceTime: 0, countdown: 0, countShown: 4,
  skyOffset: 0, hillOffset: 0,
  banner: "", bannerSub: "", bannerUntil: 0,
  particles: [], hazards: [], confetti: [],
  finishShownAt: 0, resultShown: false,
  muted: false,
};

const player = {
  name: "You", number: 7, body: "#ff8c2e", suit: "#14655a", helmet: "#ffd166",
  total: 0, x: 0, speed: 0, steerVis: 0,
  item: null, roulette: 0, boostUntil: 0, shieldUntil: 0, spinUntil: 0,
  drifting: false, driftCharge: 0, papayas: 0, lap: 1, position: 8,
  bestLap: Infinity, lapStart: 0, finishTime: Infinity, lastCrateSeg: -1,
};
let rivals = [];

function resetRace() {
  rngState = 987654321;
  player.total = 0; player.x = -0.45; player.speed = 0; player.steerVis = 0;
  player.item = null; player.roulette = 0; player.boostUntil = 0;
  player.shieldUntil = 0; player.spinUntil = 0; player.drifting = false;
  player.driftCharge = 0; player.papayas = 0; player.lap = 1; player.position = 8;
  player.bestLap = Infinity; player.lapStart = 0; player.finishTime = Infinity;
  player.lastCrateSeg = -1;
  game.raceTime = 0; game.hazards = []; game.particles = []; game.confetti = [];
  game.resultShown = false;
  for (const seg of segments) for (const p of seg.papayas) p.takenLap = -1;
  rivals = RIVALS.map((r, i) => ({
    ...r, number: i + 1,
    total: 700 + i * 620,                       // staggered grid ahead of you
    x: (i % 2 === 0 ? 0.45 : -0.45) + (rand() - 0.5) * 0.2,
    speed: 0, phase: rand() * Math.PI * 2,
    boostUntil: 0, spinUntil: 0, slowUntil: 0, finishTime: Infinity,
    itemTimer: 6 + rand() * 10,
  }));
  updatePositions();
}

function updatePositions() {
  const all = [player, ...rivals].sort((a, b) => b.total - a.total);
  player.position = all.indexOf(player) + 1;
  return all;
}

function banner(text, sub = "", seconds = 2.2) {
  game.banner = text; game.bannerSub = sub;
  game.bannerUntil = game.time + seconds;
}

// ----------------------------------------------------------------- input --
const keys = {};
const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ShiftLeft: "drift", ShiftRight: "drift", Space: "item", KeyE: "item",
};
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  sound.ensure();
  if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = true;
  if (e.code === "KeyM") { game.muted = sound.toggleMute(); banner(game.muted ? "Muted" : "Sound on", "", 1); }
  if (e.code === "KeyP" || e.code === "Escape") togglePause();
  if (e.code === "Enter") {
    if (game.state === "title") startRace();
    else if (game.state === "finished" && game.resultShown) startRace();
  }
  if (e.code === "KeyR" && (game.state === "racing" || game.state === "paused")) startRace();
});
window.addEventListener("keyup", (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });

document.querySelectorAll("#touch button").forEach((btn) => {
  const name = btn.dataset.hold;
  const on = (e) => { e.preventDefault(); sound.ensure(); keys[name] = true; btn.classList.add("held"); };
  const off = () => { keys[name] = false; btn.classList.remove("held"); };
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointerleave", off);
  btn.addEventListener("pointercancel", off);
});

function showCard(id) {
  for (const c of ["titleCard", "pauseCard", "resultCard"])
    $(c).classList.toggle("hidden", c !== id);
  document.getElementById("stage").classList.toggle("racing",
    game.state === "racing" || game.state === "countdown");
}

function startRace() {
  sound.ensure();
  resetRace();
  game.state = "countdown";
  game.countdown = 3.4; game.countShown = 4;
  showCard(null);
  banner("Monsoon Cup", "3 laps · Monsoon Bay Circuit", 2.6);
}

function togglePause() {
  if (game.state === "racing") { game.state = "paused"; showCard("pauseCard"); }
  else if (game.state === "paused") { game.state = "racing"; showCard(null); }
}

$("startBtn").addEventListener("click", startRace);
$("resumeBtn").addEventListener("click", togglePause);
$("restartBtn").addEventListener("click", startRace);
$("againBtn").addEventListener("click", startRace);

// ----------------------------------------------------------------- items --
function rollItem() {
  // Catch-up flavour: trailing racers draw stronger items.
  const pos = player.position;
  const pool = pos <= 2
    ? ["coconut", "coconut", "sambal", "starfruit"]
    : pos <= 5
      ? ["sambal", "coconut", "starfruit", "gust"]
      : ["sambal", "sambal", "gust", "starfruit"];
  return pick(pool);
}

let itemWasHeld = false;
function useItem() {
  if (!player.item || player.roulette > 0) return;
  const item = player.item;
  player.item = null;
  if (item === "sambal") {
    player.boostUntil = game.time + 2.4;
    sound.boost(); banner("🌶 Sambal Boost!", "", 1.4);
  } else if (item === "coconut") {
    game.hazards.push({ total: player.total - 500, x: player.x, born: game.time });
    sound.pickup(); banner("🥥 Coconut dropped!", "Mind the racers behind…", 1.4);
  } else if (item === "starfruit") {
    player.shieldUntil = game.time + 6;
    player.boostUntil = Math.max(player.boostUntil, game.time + 1.2);
    sound.pickup(); banner("⭐ Starfruit Shield!", "", 1.4);
  } else if (item === "gust") {
    let hit = 0;
    for (const r of rivals) {
      if (r.total > player.total && r.total - player.total < trackLength * 0.45) {
        r.slowUntil = game.time + 3.2; hit++;
      }
    }
    sound.gust(); banner("🌧 Monsoon Gust!", hit ? `${hit} rival${hit > 1 ? "s" : ""} soaked and slowed` : "No one ahead to soak", 1.8);
  }
}

function slip(racer, isPlayer) {
  if (isPlayer && game.time < player.shieldUntil) {
    banner("⭐ Shield saved you!", "", 1.4);
    return;
  }
  racer.spinUntil = game.time + 1.5;
  racer.speed *= 0.25;
  if (isPlayer) { sound.slip(); banner("🥥 Coconut!", "You spun out", 1.6); }
}

// ---------------------------------------------------------------- update --
function updatePlayer(dt) {
  const seg = findSegment(player.total + PLAYER_Z);
  const speedPct = player.speed / MAX_SPEED;
  const boosting = game.time < player.boostUntil;
  const spinning = game.time < player.spinUntil;
  const maxNow = boosting ? MAX_SPEED * 1.28 : MAX_SPEED;

  const steerInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  player.steerVis = lerp(player.steerVis, steerInput, 1 - Math.pow(0.001, dt));

  // Drift: hold Shift while steering at speed, release for a mini-boost.
  const wantDrift = keys.drift && steerInput !== 0 && speedPct > 0.42 && !spinning;
  if (wantDrift) {
    if (!player.drifting) { player.drifting = true; player.driftCharge = 0; }
    player.driftCharge += dt;
    spawnSpray(2, "rgba(240,248,255,.75)");
  } else if (player.drifting) {
    player.drifting = false;
    if (player.driftCharge > 0.55) {
      player.boostUntil = Math.max(player.boostUntil, game.time + (player.driftCharge > 1.25 ? 1.5 : 0.85));
      sound.boost();
      banner("Drift boost!", "", 0.9);
    }
    player.driftCharge = 0;
  }

  const dx = dt * (player.drifting ? 2.7 : 2.0) * speedPct;
  if (!spinning) player.x += steerInput * dx;
  player.x -= dx * speedPct * seg.curve * CENTRIFUGAL;
  player.x = clamp(player.x, -2.6, 2.6);

  if (spinning) {
    player.speed = Math.max(0, player.speed + DECEL * 1.6 * dt);
  } else if (keys.up) {
    player.speed += ACCEL * (boosting ? 1.5 : 1) * dt;
  } else if (keys.down) {
    player.speed += BRAKE * dt;
  } else {
    player.speed += DECEL * dt;
  }
  if (Math.abs(player.x) > 1 && player.speed > OFFROAD_LIMIT) {
    player.speed += OFFROAD_DECEL * dt;
    if (speedPct > 0.3) spawnSpray(3, "rgba(120,200,140,.8)");
  }
  if (seg.boost && Math.abs(player.x) < 0.85 && player.speed > MAX_SPEED * 0.3) {
    if (game.time >= player.boostUntil) { sound.boost(); banner("Boost pad!", "", 0.8); }
    player.boostUntil = Math.max(player.boostUntil, game.time + 1.1);
  }
  player.speed = clamp(player.speed, 0, maxNow);

  const prevTotal = player.total;
  player.total += player.speed * dt;
  game.skyOffset += seg.curve * speedPct * dt * 0.55;
  game.hillOffset += seg.curve * speedPct * dt * 0.18;

  // Item crates
  const segNow = findSegment(player.total + PLAYER_Z);
  if (segNow.crates.length && segNow.index !== player.lastCrateSeg) {
    for (const cx of segNow.crates) {
      if (overlap(player.x, 0.55, cx, 0.5) && !player.item && player.roulette <= 0) {
        player.lastCrateSeg = segNow.index;
        player.roulette = 0.85;
        sound.pickup();
        break;
      }
    }
  }
  if (player.roulette > 0) {
    player.roulette -= dt;
    if (player.roulette <= 0) {
      player.item = rollItem();
      banner(`${ITEMS[player.item].icon} ${ITEMS[player.item].label}`, "Space to use", 1.6);
    }
  }
  if (keys.item && !itemWasHeld) useItem();
  itemWasHeld = !!keys.item;

  // Papayas
  for (const p of segNow.papayas) {
    if (p.takenLap !== player.lap && overlap(player.x, 0.5, p.offset, 0.4)) {
      p.takenLap = player.lap;
      player.papayas++;
      player.boostUntil = Math.max(player.boostUntil, game.time + 0.35);
      sound.papaya();
    }
  }

  // Coconut hazards (yours can bite you next lap; rivals drop their own)
  for (const hz of game.hazards) {
    if (prevTotal < hz.total && player.total >= hz.total && overlap(player.x, 0.55, hz.x, 0.45)) {
      slip(player, true);
      hz.total = -Infinity;
    }
  }
  game.hazards = game.hazards.filter((h) => h.total > -Infinity && player.total - h.total < trackLength * 1.2);

  // Bumping rivals
  for (const r of rivals) {
    const dz = r.total - player.total;
    if (Math.abs(dz) < 260 && overlap(player.x, 0.62, r.x, 0.62)) {
      if (dz > 0 && player.speed > r.speed) {
        player.speed = r.speed * 0.94;
        player.x += (player.x < r.x ? -1 : 1) * dt * 1.6;
        sound.bump();
        spawnSpray(4, "rgba(255,220,150,.9)");
      }
    }
  }

  // Laps and finish
  const lapNow = Math.floor(player.total / trackLength) + 1;
  if (lapNow > player.lap && player.total < RACE_DIST) {
    const lapTime = game.raceTime - player.lapStart;
    player.bestLap = Math.min(player.bestLap, lapTime);
    player.lapStart = game.raceTime;
    player.lap = lapNow;
    sound.lap();
    banner(lapNow === TOTAL_LAPS ? "🏁 Final lap!" : `Lap ${lapNow} of ${TOTAL_LAPS}`,
           `${ordinal(player.position)} place · lap ${fmtTime(lapTime)}`, 2.4);
  }
  if (player.total >= RACE_DIST && game.state === "racing") finishRace();
}

function updateRivals(dt) {
  for (const r of rivals) {
    const seg = findSegment(r.total + PLAYER_Z + 900);
    const spinning = game.time < r.spinUntil;
    let target = MAX_SPEED * r.skill;
    target *= 1 - Math.min(0.30, Math.abs(seg.curve) * 0.045);
    if (game.time < r.slowUntil) target *= 0.55;
    if (game.time < r.boostUntil) target = MAX_SPEED * 1.22;
    // Gentle rubber-banding keeps the pack honest but beatable.
    const gap = r.total - player.total;
    target *= clamp(1 - gap / (trackLength * 2.6), 0.93, 1.06);
    if (r.finishTime < Infinity) target = MAX_SPEED * 0.5;
    if (spinning) target = MAX_SPEED * 0.12;
    const rate = r.speed < target ? ACCEL * 0.82 : BRAKE * 0.55;
    r.speed = clamp(r.speed + rate * dt, 0, MAX_SPEED * 1.25);
    if (Math.abs(r.speed - target) < 60) r.speed = target;

    // Racing line: lean into corners, wander a little, avoid your coconut.
    let desiredX = clamp(-seg.curve * 0.13, -0.62, 0.62) + Math.sin(game.time * 0.7 + r.phase) * 0.22;
    for (const hz of game.hazards) {
      if (hz.total > r.total && hz.total - r.total < 1400 && Math.abs(hz.x - r.x) < 0.5)
        desiredX = hz.x + (r.x < hz.x ? -0.75 : 0.75);
    }
    r.x += clamp(desiredX - r.x, -dt * 0.9, dt * 0.9);
    r.x = clamp(r.x, -0.92, 0.92);

    const prev = r.total;
    r.total += r.speed * dt;
    for (const hz of game.hazards) {
      if (prev < hz.total && r.total >= hz.total && overlap(r.x, 0.55, hz.x, 0.45)) {
        slip(r, false);
        hz.total = -Infinity;
        if (Math.abs(r.total - player.total) < trackLength * 0.3)
          banner(`🥥 ${r.name} slipped!`, "", 1.5);
      }
    }
    // Rivals occasionally find a sambal of their own, or drop a coconut.
    r.itemTimer -= dt;
    if (r.itemTimer <= 0 && r.finishTime === Infinity && game.state === "racing") {
      r.itemTimer = 9 + rand() * 12;
      if (rand() < 0.62) r.boostUntil = game.time + 1.8;
      else if (r.total > player.total) game.hazards.push({ total: r.total - 500, x: r.x, born: game.time });
    }
    if (r.total >= RACE_DIST && r.finishTime === Infinity) r.finishTime = game.raceTime;
  }
}

function finishRace() {
  player.finishTime = game.raceTime;
  const lapTime = game.raceTime - player.lapStart;
  player.bestLap = Math.min(player.bestLap, lapTime);
  game.state = "finished";
  game.finishShownAt = game.time;
  updatePositions();
  sound.fanfare();
  banner(`🏁 FINISH — ${ordinal(player.position)}!`,
         player.position === 1 ? "Monsoon Cup champion!" : `${fmtTime(player.finishTime)} · best lap ${fmtTime(player.bestLap)}`, 3.2);
  for (let i = 0; i < 160; i++) {
    game.confetti.push({
      x: rand() * W, y: -20 - rand() * H * 0.5,
      vx: (rand() - 0.5) * 60, vy: 90 + rand() * 150,
      rot: rand() * Math.PI, vr: (rand() - 0.5) * 9,
      color: pick(["#ff5964", "#ffd166", "#4fe0c0", "#ff9f2e", "#9b5de5", "#ffffff"]),
      w: 6 + rand() * 7,
    });
  }
  document.getElementById("stage").classList.remove("racing");
}

function showResults() {
  game.resultShown = true;
  const order = updatePositions();
  $("resultKicker").textContent = player.position === 1 ? "🏆 MONSOON CUP CHAMPION" : "FINISH";
  $("resultTitle").textContent = `${ordinal(player.position)} place!`;
  $("resultList").innerHTML = order.map((r) => {
    const t = r === player ? player.finishTime : r.finishTime;
    const label = t < Infinity ? fmtTime(t) : (r.total > player.total ? "ahead" : "still racing");
    return `<li class="${r === player ? "me" : ""}">${r.name} <span style="float:right">${label}</span></li>`;
  }).join("");
  $("resultStats").textContent =
    `Your time ${fmtTime(player.finishTime)} · best lap ${fmtTime(player.bestLap)} · ` +
    `${player.papayas} papayas collected.`;
  showCard("resultCard");
}

function spawnSpray(n, color) {
  for (let i = 0; i < n; i++) {
    game.particles.push({
      x: W / 2 + (rand() - 0.5) * 190, y: H - 88 + rand() * 26,
      vx: (rand() - 0.5) * 260 - player.steerVis * 180, vy: -40 - rand() * 130,
      life: 0.45 + rand() * 0.3, color, r: 3 + rand() * 6,
    });
  }
}

// ---------------------------------------------------------------- render --
function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = CAM_DEPTH / p.camera.z;
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function renderBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, "#2b4a7f"); sky.addColorStop(0.45, "#7fb2d9");
  sky.addColorStop(0.78, "#f7c98b"); sky.addColorStop(1, "#ffd9a0");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  // Sun low over the harbour, plus a post-monsoon rainbow.
  const sunX = W * 0.72 - (game.skyOffset * 30 % (W * 1.4));
  const glow = ctx.createRadialGradient(sunX, H * 0.34, 8, sunX, H * 0.34, 190);
  glow.addColorStop(0, "rgba(255,236,170,.95)"); glow.addColorStop(0.25, "rgba(255,200,110,.55)");
  glow.addColorStop(1, "rgba(255,200,110,0)");
  ctx.fillStyle = glow; ctx.fillRect(sunX - 200, H * 0.34 - 200, 400, 400);
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath(); ctx.arc(sunX, H * 0.34, 34, 0, Math.PI * 2); ctx.fill();

  ctx.save(); ctx.globalAlpha = 0.34; ctx.lineWidth = 13;
  const rainbow = ["#ff5964", "#ff9f2e", "#ffd166", "#7ed957", "#4fb8e0", "#9b5de5"];
  rainbow.forEach((c, i) => {
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.arc(W * 0.30 - (game.skyOffset * 12 % 300), H * 0.66, 330 - i * 14, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
  });
  ctx.restore();

  // Clouds drifting with parallax.
  ctx.fillStyle = "rgba(255,250,240,.88)";
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 263 - game.skyOffset * 46 - game.time * 6) % (W + 340) + W + 340) % (W + 340) - 170;
    const cy = 42 + (i % 4) * 44, s = 0.7 + (i % 3) * 0.35;
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [8, -14, 26]]) {
      ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, r * s * 1.5, r * s * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Volcano and layered hills.
  const horizon = H * 0.575;
  const vx = W * 0.20 - (game.hillOffset * 26 % (W * 1.2));
  ctx.fillStyle = "#5d6f96";
  ctx.beginPath();
  ctx.moveTo(vx - 300, horizon); ctx.lineTo(vx - 40, horizon - 190);
  ctx.lineTo(vx + 30, horizon - 205); ctx.lineTo(vx + 300, horizon);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#e8eef7";
  ctx.beginPath();
  ctx.moveTo(vx - 40, horizon - 190); ctx.lineTo(vx + 30, horizon - 205);
  ctx.lineTo(vx + 62, horizon - 168); ctx.lineTo(vx + 18, horizon - 158);
  ctx.lineTo(vx - 16, horizon - 170); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.beginPath(); ctx.ellipse(vx + 6, horizon - 232, 42, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(vx + 38, horizon - 248, 30, 12, 0, 0, Math.PI * 2); ctx.fill();

  for (const [color, amp, base, speed] of [
    ["#4a7d8c", 46, horizon - 38, 60], ["#35685e", 34, horizon - 8, 120],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, horizon + 4);
    for (let x = 0; x <= W; x += 32) {
      const y = base - Math.abs(Math.sin((x + game.hillOffset * speed) * 0.006)) * amp
                - Math.sin((x + game.hillOffset * speed) * 0.017) * amp * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, horizon + 4); ctx.closePath(); ctx.fill();
  }
  // Sea glitter at the horizon edges.
  ctx.fillStyle = "#3f8fb5";
  ctx.fillRect(0, horizon - 4, W, 10);
  ctx.fillStyle = "rgba(255,240,200,.8)";
  for (let i = 0; i < 26; i++) {
    const gx = (i * 97 + Math.sin(game.time * 2 + i) * 14) % W;
    ctx.fillRect(gx, horizon - 2 + (i % 3) * 3, 22, 2);
  }
}

function renderSegment(seg) {
  const theme = THEMES[seg.theme];
  const alt = Math.floor(seg.index / RUMBLE) % 2 === 0;
  const { p1, p2 } = seg;
  const x1 = p1.screen.x, y1 = p1.screen.y, w1 = p1.screen.w;
  const x2 = p2.screen.x, y2 = p2.screen.y, w2 = p2.screen.w;
  ctx.fillStyle = alt ? theme.groundA : theme.groundB;
  ctx.fillRect(0, y2, W, y1 - y2);
  const r1 = w1 / 7, r2 = w2 / 7;
  polygon(x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, alt ? theme.rumbleA : theme.rumbleB);
  polygon(x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, alt ? theme.rumbleA : theme.rumbleB);
  polygon(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, alt ? theme.roadA : theme.roadB);
  if (seg.finish) {
    // Chequered start/finish band.
    const cols = 8;
    for (let c = 0; c < cols; c++) {
      const t1 = c / cols, t2 = (c + 1) / cols;
      polygon(lerp(x1 - w1, x1 + w1, t1), y1, lerp(x1 - w1, x1 + w1, t2), y1,
              lerp(x2 - w2, x2 + w2, t2), y2, lerp(x2 - w2, x2 + w2, t1), y2,
              (c + seg.index) % 2 ? "#141824" : "#f5f0dc");
    }
  } else if (alt) {
    const l1 = w1 / 36, l2 = w2 / 36;
    for (const laneX of [-1 / 3, 1 / 3]) {
      polygon(x1 + laneX * w1 - l1, y1, x1 + laneX * w1 + l1, y1,
              x2 + laneX * w2 + l2, y2, x2 + laneX * w2 - l2, y2, theme.lane);
    }
  }
  if (seg.boost) {
    // Glowing chevrons of a boost pad.
    const pulse = 0.65 + Math.sin(game.time * 9 + seg.index) * 0.35;
    ctx.fillStyle = `rgba(79,224,192,${pulse})`;
    for (const cx of [-0.45, 0, 0.45]) {
      polygon(x1 + cx * w1 - w1 * 0.13, y1, x1 + cx * w1, y1 - (y1 - y2) * 0.7,
              x1 + cx * w1 + w1 * 0.13, y1, x1 + cx * w1, y1 - (y1 - y2) * 0.25,
              `rgba(79,224,192,${pulse})`);
    }
  }
  if (seg.fog > 0) {
    ctx.fillStyle = `rgba(214,230,240,${seg.fog})`;
    ctx.fillRect(0, y2, W, y1 - y2);
  }
}

function renderArch(seg) {
  const scale = seg.p1.screen.scale;
  const roadHalf = seg.p1.screen.w;
  const cx = seg.p1.screen.x, baseY = seg.p1.screen.y;
  const postH = roadHalf * 0.66, postW = Math.max(3, roadHalf * 0.055);
  if (postH < 26 || roadHalf > 440) return;
  for (const side of [-1, 1]) {
    const px = cx + side * roadHalf * 1.13;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? "#141824" : "#f5f0dc";
      ctx.fillRect(px - postW / 2, baseY - postH + (postH / 6) * i, postW, postH / 6 + 1);
    }
  }
  const bannerH = postH * 0.24, bannerY = baseY - postH;
  const grad = ctx.createLinearGradient(cx - roadHalf, 0, cx + roadHalf, 0);
  grad.addColorStop(0, "#b34a1e"); grad.addColorStop(0.5, "#ff9f2e"); grad.addColorStop(1, "#14655a");
  ctx.fillStyle = grad;
  ctx.fillRect(cx - roadHalf * 1.16, bannerY, roadHalf * 2.32, bannerH);
  ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = Math.max(1.5, postW * 0.22);
  ctx.strokeRect(cx - roadHalf * 1.16, bannerY, roadHalf * 2.32, bannerH);
  ctx.fillStyle = "#fff7e8";
  ctx.font = `italic 900 ${Math.max(9, bannerH * 0.52)}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("🏁 MONSOON CUP 🏁", cx, bannerY + bannerH * 0.54);
  // Pennant string under the banner.
  const cols = ["#ff5964", "#ffd166", "#4fe0c0", "#9b5de5"];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const px = cx + (t - 0.5) * roadHalf * 2.2;
    const py = bannerY + bannerH + Math.sin(t * Math.PI) * postH * 0.07;
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath();
    ctx.moveTo(px - roadHalf * 0.045, py); ctx.lineTo(px + roadHalf * 0.045, py);
    ctx.lineTo(px, py + postH * 0.09); ctx.closePath(); ctx.fill();
  }
  void scale;
}

function spriteX(seg, offset) {
  return seg.p1.screen.x + seg.p1.screen.scale * offset * ROAD_W * W / 2;
}

function renderWorld() {
  renderBackground();
  const baseSeg = findSegment(player.total);
  const basePct = ((player.total % SEG) + SEG) % SEG / SEG;
  const playerSeg = findSegment(player.total + PLAYER_Z);
  const playerPct = (((player.total + PLAYER_Z) % SEG) + SEG) % SEG / SEG;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);

  let maxY = H;
  let x = 0, dx = -(baseSeg.curve * basePct);
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(baseSeg.index + n) % segments.length];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2.4) * 0.82;
    seg.clip = maxY;
    const camZ = ((player.total % trackLength) + trackLength) % trackLength - (seg.looped ? trackLength : 0);
    project(seg.p1, player.x * ROAD_W - x, playerY + CAM_H, camZ);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + CAM_H, camZ);
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    renderSegment(seg);
    maxY = seg.p1.screen.y;
  }

  // Sprites and karts back to front.
  for (let n = DRAW_DIST - 1; n >= 0; n--) {
    const seg = segments[(baseSeg.index + n) % segments.length];
    if (seg.p1.camera.z <= CAM_DEPTH) continue;
    const scale = seg.p1.screen.scale;
    for (const spr of seg.sprites) {
      const sx = spriteX(seg, spr.offset);
      const w = seg.p1.screen.w * 0.55;
      if (w < 4 || w > 560 || sx < -w || sx > W + w) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
      drawScenery(ctx, spr.kind, sx, seg.p1.screen.y, w, game.time, spr.variant);
      ctx.restore();
    }
    for (const cx of seg.p1.camera.z > 1300 ? seg.crates : []) {
      const sx = spriteX(seg, cx);
      const w = seg.p1.screen.w * 0.15;
      if (w > 5) drawCrate(ctx, sx, seg.p1.screen.y - w * 0.55, w, game.time);
    }
    for (const p of seg.p1.camera.z > 1300 ? seg.papayas : []) {
      if (p.takenLap === player.lap) continue;
      const w = seg.p1.screen.w * 0.10;
      if (w > 4) drawPapaya(ctx, spriteX(seg, p.offset), seg.p1.screen.y - w * 0.5, w, game.time);
    }
    for (const hz of game.hazards) {
      if (findSegment(hz.total).index === seg.index) {
        const w = seg.p1.screen.w * 0.11;
        if (w > 4) drawCoconut(ctx, spriteX(seg, hz.x), seg.p1.screen.y, w);
      }
    }
    if (seg.arch) renderArch(seg);
    for (const r of rivals) {
      if (findSegment(r.total).index !== seg.index) continue;
      const dz = r.total - player.total;
      if (dz < -400 || dz > DRAW_DIST * SEG) continue;
      const w = seg.p1.screen.w * 0.20;
      if (w < 6) continue;
      const sx = spriteX(seg, r.x);
      const spinning = game.time < r.spinUntil;
      drawKart(ctx, sx, seg.p1.screen.y, w, {
        body: r.body, suit: r.suit, helmet: r.helmet, number: r.number,
        steer: clamp(-seg.curve * 0.2, -1, 1), boost: game.time < r.boostUntil,
        spin: spinning ? (game.time * 9 + r.number) % (Math.PI * 2) : 0, t: game.time,
      });
      if (w > 46 && w < 280) {
        ctx.font = `800 ${Math.max(11, w * 0.11)}px 'Trebuchet MS', sans-serif`;
        ctx.textAlign = "center";
        const label = r.name;
        const tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = "rgba(16,24,46,.72)";
        ctx.beginPath(); ctx.roundRect(sx - tw / 2, seg.p1.screen.y - w * 0.98, tw, w * 0.17, 8); ctx.fill();
        ctx.fillStyle = "#fff7e8";
        ctx.fillText(label, sx, seg.p1.screen.y - w * 0.98 + w * 0.125);
      }
    }
  }

  // Player kart, big and centre-bottom, with speed shake and drift lean.
  const speedPct = player.speed / MAX_SPEED;
  const shake = (Math.abs(player.x) > 1 && speedPct > 0.3) ? (rand() - 0.5) * 7 : 0;
  const kartW = 228 + speedPct * 22;
  const kartX = W / 2 + player.steerVis * 26 + shake;
  const kartY = H - 26 + Math.abs(Math.sin(game.time * 26)) * speedPct * 3;
  if (game.state !== "title") {
    const spinning = game.time < player.spinUntil;
    drawKart(ctx, kartX, kartY, kartW, {
      body: player.body, suit: player.suit, helmet: player.helmet, number: player.number,
      steer: player.steerVis + (player.drifting ? player.steerVis * 0.7 : 0),
      boost: game.time < player.boostUntil,
      spin: spinning ? (game.time * 9) % (Math.PI * 2) : 0,
      t: game.time, shield: game.time < player.shieldUntil,
    });
    if (player.drifting) {
      const charge = clamp(player.driftCharge / 1.25, 0, 1);
      ctx.fillStyle = "rgba(16,24,46,.65)";
      ctx.beginPath(); ctx.roundRect(kartX - 80, kartY - kartW * 0.92, 160, 14, 7); ctx.fill();
      ctx.fillStyle = charge >= 1 ? "#ff5964" : charge > 0.44 ? "#ffd166" : "#4fe0c0";
      ctx.beginPath(); ctx.roundRect(kartX - 77, kartY - kartW * 0.92 + 3, 154 * charge, 8, 4); ctx.fill();
    }
  } else {
    drawKart(ctx, W * 0.74, H - 30, 205, {
      body: player.body, suit: player.suit, helmet: player.helmet, number: player.number,
      steer: Math.sin(game.time * 0.8) * 0.4, t: game.time,
    });
  }

  // Particles and confetti.
  for (const p of game.particles) {
    ctx.globalAlpha = clamp(p.life * 2, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const c of game.confetti) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillStyle = c.color; ctx.fillRect(-c.w / 2, -c.w / 4, c.w, c.w / 2);
    ctx.restore();
  }

  // Light monsoon drizzle streaks.
  ctx.strokeStyle = "rgba(220,240,255,.20)"; ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 46; i++) {
    const rx = (i * 173 + game.time * 620) % (W + 80) - 40;
    const ry = (i * 211 + game.time * 880) % H;
    ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 22);
  }
  ctx.stroke();
}

function hudPanel(x, y, w, h) {
  ctx.fillStyle = "rgba(16,24,46,.68)";
  ctx.strokeStyle = "rgba(255,196,86,.55)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
}

function renderHUD() {
  if (game.state === "title") return;
  ctx.textBaseline = "alphabetic";

  // Position + lap + clock, top left.
  hudPanel(18, 16, 252, 104);
  ctx.fillStyle = "#ffc456";
  ctx.font = "italic 900 58px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(ordinal(player.position), 36, 76);
  const posW = ctx.measureText(ordinal(player.position)).width;
  ctx.fillStyle = "#d9e4f5"; ctx.font = "700 19px 'Trebuchet MS', sans-serif";
  ctx.fillText("/ 8", 40 + posW, 76);
  ctx.fillStyle = "#fff7e8"; ctx.font = "800 21px 'Trebuchet MS', sans-serif";
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 106);
  ctx.textAlign = "right";
  ctx.fillText(fmtTime(game.raceTime), 254, 106);

  // Item slot, top right.
  hudPanel(W - 150, 16, 132, 104);
  ctx.textAlign = "center";
  ctx.fillStyle = "#d9e4f5"; ctx.font = "700 14px 'Trebuchet MS', sans-serif";
  ctx.fillText("ITEM · SPACE", W - 84, 40);
  if (player.roulette > 0) {
    const icons = Object.values(ITEMS).map((i) => i.icon);
    ctx.font = "52px serif";
    ctx.fillText(icons[Math.floor(game.time * 14) % icons.length], W - 84, 96);
  } else if (player.item) {
    ctx.font = "52px serif";
    ctx.fillText(ITEMS[player.item].icon, W - 84, 92);
    ctx.fillStyle = "#ffc456"; ctx.font = "800 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(ITEMS[player.item].label, W - 84, 112);
  } else {
    ctx.strokeStyle = "rgba(255,247,232,.4)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(W - 112, 52, 56, 48, 10); ctx.stroke();
    ctx.fillStyle = "rgba(255,247,232,.55)"; ctx.font = "900 30px 'Trebuchet MS', sans-serif";
    ctx.fillText("?", W - 84, 88);
  }

  // Speedometer, bottom right.
  const kmh = Math.round(player.speed / (MAX_SPEED * 1.28) * 168);
  hudPanel(W - 196, H - 118, 178, 100);
  ctx.textAlign = "center";
  ctx.fillStyle = game.time < player.boostUntil ? "#ff5964" : "#fff7e8";
  ctx.font = "italic 900 54px 'Trebuchet MS', sans-serif";
  ctx.fillText(String(kmh), W - 118, H - 56);
  ctx.fillStyle = "#d9e4f5"; ctx.font = "700 15px 'Trebuchet MS', sans-serif";
  ctx.fillText("km/h", W - 52, H - 56);
  const barW = 146, pct = clamp(player.speed / (MAX_SPEED * 1.28), 0, 1);
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.beginPath(); ctx.roundRect(W - 180, H - 42, barW, 12, 6); ctx.fill();
  const grad = ctx.createLinearGradient(W - 180, 0, W - 34, 0);
  grad.addColorStop(0, "#4fe0c0"); grad.addColorStop(0.7, "#ffd166"); grad.addColorStop(1, "#ff5964");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.roundRect(W - 180, H - 42, barW * pct, 12, 6); ctx.fill();

  // Minimap + papayas, bottom left.
  hudPanel(18, H - 196, 178, 178);
  const mx = 38, my = H - 182, mw = 138, mh = 128;
  ctx.strokeStyle = "rgba(255,247,232,.85)"; ctx.lineWidth = 5; ctx.lineJoin = "round";
  ctx.beginPath();
  mapPoints.forEach(([px, pz], i) => {
    const X = mx + px * mw, Y = my + (1 - pz) * mh;
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  });
  ctx.closePath(); ctx.stroke();
  const dot = (total, color, r) => {
    const idx = findSegment(total).index;
    const [px, pz] = mapPoints[idx];
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(mx + px * mw, my + (1 - pz) * mh, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#10182e"; ctx.lineWidth = 1.6; ctx.stroke();
  };
  for (const r of rivals) dot(r.total, r.body, 4.5);
  dot(player.total, "#ffd166", 6.5);
  ctx.fillStyle = "#fff7e8"; ctx.font = "800 17px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`🥭 × ${player.papayas}`, 36, H - 30);
  ctx.fillStyle = "#d9e4f5"; ctx.font = "700 13px 'Trebuchet MS', sans-serif";
  ctx.fillText("MONSOON BAY", 104, H - 30);

  // Countdown numerals.
  if (game.state === "countdown") {
    const n = Math.ceil(game.countdown - 0.4);
    ctx.textAlign = "center";
    ctx.font = "italic 900 170px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 14; ctx.strokeStyle = "rgba(16,24,46,.85)";
    const label = n >= 1 ? String(n) : "GO!";
    ctx.strokeText(label, W / 2, H * 0.46);
    ctx.fillStyle = n >= 1 ? "#ffd166" : "#4fe0c0";
    ctx.fillText(label, W / 2, H * 0.46);
    // Start lights.
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = (3 - n) > i || n < 1 ? (n < 1 ? "#4fe0c0" : "#ff5964") : "rgba(20,24,36,.8)";
      ctx.beginPath(); ctx.arc(W / 2 - 64 + i * 64, H * 0.20, 25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#10182e"; ctx.lineWidth = 5; ctx.stroke();
    }
  }

  // Centre banner.
  if (game.time < game.bannerUntil && game.state !== "countdown") {
    const remain = game.bannerUntil - game.time;
    ctx.save();
    ctx.globalAlpha = clamp(remain / 0.4, 0, 1);
    ctx.textAlign = "center";
    ctx.font = "italic 900 56px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 10; ctx.strokeStyle = "rgba(16,24,46,.85)";
    ctx.strokeText(game.banner, W / 2, H * 0.30);
    ctx.fillStyle = "#ffd166";
    ctx.fillText(game.banner, W / 2, H * 0.30);
    if (game.bannerSub) {
      ctx.font = "800 24px 'Trebuchet MS', sans-serif";
      ctx.lineWidth = 6;
      ctx.strokeText(game.bannerSub, W / 2, H * 0.30 + 40);
      ctx.fillStyle = "#fff7e8";
      ctx.fillText(game.bannerSub, W / 2, H * 0.30 + 40);
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------- main loop --
let lastTs = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (game.state === "paused") { renderWorld(); renderHUD(); return; }
  game.time += dt;
  if (game.frozen) {
    for (const c of game.confetti) { c.y += c.vy * dt; c.rot += c.vr * dt; if (c.y > H + 24) c.y = -24; }
    renderWorld(); renderHUD(); return;
  }

  if (game.state === "title") {
    // Attract mode: cruise the circuit behind the title card.
    player.total += 4200 * dt;
    player.speed = 4200;
    player.x = Math.sin(game.time * 0.35) * 0.4;
    const seg = findSegment(player.total + PLAYER_Z);
    game.skyOffset += seg.curve * dt * 0.2;
    game.hillOffset += seg.curve * dt * 0.07;
    rivals.forEach((r, i) => { r.total = player.total + 1600 + i * 1500; r.speed = 4200; });
  } else if (game.state === "countdown") {
    game.countdown -= dt;
    const n = Math.ceil(game.countdown - 0.4);
    if (n !== game.countShown && n >= 0) { game.countShown = n; sound.beep(n === 0); }
    if (keys.up) spawnSpray(1, "rgba(200,210,225,.6)");
    if (game.countdown <= 0) {
      game.state = "racing";
      banner("GO!", "First to the finish wins the Monsoon Cup", 1.6);
      document.getElementById("stage").classList.add("racing");
    }
  } else if (game.state === "racing") {
    game.raceTime += dt;
    updatePlayer(dt);
    updateRivals(dt);
    updatePositions();
  } else if (game.state === "finished") {
    // Victory cruise while confetti falls, then the results card.
    player.speed = Math.max(3200, player.speed - 2600 * dt);
    player.total += player.speed * dt;
    updateRivals(dt);
    if (!game.resultShown && game.time - game.finishShownAt > 2.6) showResults();
  }

  for (const p of game.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt; p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const c of game.confetti) {
    c.x += c.vx * dt + Math.sin(game.time * 3 + c.rot) * 30 * dt;
    c.y += c.vy * dt; c.rot += c.vr * dt;
    if (c.y > H + 24) { c.y = -24; c.x = rand() * W; }
  }

  sound.engine(player.speed / MAX_SPEED,
    game.state === "racing" || game.state === "countdown" || game.state === "finished");
  sound.music(dt, game.state === "racing");
  renderWorld();
  renderHUD();
}

// ------------------------------------------------------- screenshot modes --
// ?shot=grid|race|finish stages a deterministic moment of the real game so
// screenshots/ are honest renders of this code.
function stageShot(kind) {
  resetRace();
  game.frozen = true;
  showCard(null);
  document.getElementById("stage").classList.remove("racing");
  if (kind === "grid") {
    game.state = "countdown";
    game.countdown = 3.0; game.countShown = 3;
    player.total = -5600; player.x = -0.45;
    rivals.forEach((r, i) => { r.total = -4000 + i * 800; r.x = i % 2 ? 0.45 : -0.45; });
    // Shift everyone so totals stay positive for segment lookup.
    player.total += trackLength; rivals.forEach((r) => { r.total += trackLength; });
    banner("", "", 0);
  } else if (kind === "race") {
    game.state = "racing";
    // Just before a crate row on lap 2, third place, sambal burning.
    const crateSeg = segments.find((s) => s.crates.length && s.index > 150);
    player.total = trackLength + crateSeg.index * SEG - 3000;
    player.x = -0.28; player.speed = MAX_SPEED * 1.12;
    player.lap = 2; player.item = "sambal"; player.papayas = 5;
    player.boostUntil = game.time + 99;
    game.raceTime = 38.4;
    const gaps = [4200, 2100, -1700, -4000, -6800, -9600, -12600];
    rivals.forEach((r, i) => {
      r.total = player.total + gaps[i];
      r.speed = MAX_SPEED * 0.95;
      r.x = [0.42, -0.5, 0.3, -0.35, 0.55, -0.15, 0.2][i];
    });
    game.hazards = [{ total: player.total + 7600, x: 0.35, born: game.time }];
    updatePositions();
    banner("Lap 2 of 3", "3rd place · sambal boost burning", 99);
    for (let i = 0; i < 26; i++) spawnSpray(1, "rgba(240,248,255,.75)");
  } else if (kind === "finish") {
    game.state = "racing";
    player.total = RACE_DIST - 2900;
    player.x = 0.1; player.speed = MAX_SPEED * 1.08;
    player.lap = 3; player.item = "starfruit"; player.papayas = 11;
    player.boostUntil = game.time + 99;
    player.shieldUntil = game.time + 99;
    game.raceTime = 71.2;
    const gaps = [-2600, -5400, -8200, -11500, -15000, -19000, -23500];
    rivals.forEach((r, i) => {
      r.total = player.total + gaps[i];
      r.speed = MAX_SPEED * 0.94;
      r.x = [-0.5, 0.45, -0.25, 0.3, -0.55, 0.15, -0.4][i];
    });
    updatePositions();
    banner("🏁 Final lap!", "1st place · the arch is yours", 99);
    for (let i = 0; i < 90; i++) {
      game.confetti.push({
        x: rand() * W, y: rand() * H * 0.55,
        vx: (rand() - 0.5) * 60, vy: 90 + rand() * 150,
        rot: rand() * Math.PI, vr: (rand() - 0.5) * 9,
        color: pick(["#ff5964", "#ffd166", "#4fe0c0", "#ff9f2e", "#9b5de5", "#ffffff"]),
        w: 6 + rand() * 7,
      });
    }
  }
  game.bannerUntil = game.time + 99;
}

resetRace();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");
if (shot) stageShot(shot);
else showCard("titleCard");
requestAnimationFrame(frame);

// Small handle for automated play-testing.
window.__papaya = {
  game, player, get rivals() { return rivals; },
  startRace, useItem, trackLength, RACE_DIST,
  press(name, down = true) { keys[name] = down; },
};
