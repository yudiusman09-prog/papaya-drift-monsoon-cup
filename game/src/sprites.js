// Every sprite is drawn with canvas paths at render time: karts with drivers,
// harbour scenery, item crates and fruit. Nothing is loaded from a file.

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 255) + amt), b = clamp((n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

// A kart seen from behind, w pixels wide, anchored at its ground contact
// point (x, y). steer leans the body, boost adds exhaust flames, spin
// rotates it while slipping on a coconut.
export function drawKart(ctx, x, y, w, opts = {}) {
  const { body = "#ff8c2e", suit = "#14655a", helmet = "#ffd166", number = 1,
          steer = 0, boost = false, spin = 0, t = 0, shield = false } = opts;
  const h = w * 0.78;
  ctx.save();
  ctx.translate(x, y);
  // ground shadow
  ctx.fillStyle = "rgba(10,20,30,.35)";
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  if (spin) ctx.rotate(spin);
  ctx.rotate(steer * 0.05);
  const bounce = Math.sin(t * 31 + number * 2.1) * h * 0.006;
  ctx.translate(0, bounce);

  // rear wheels
  for (const side of [-1, 1]) {
    const wx = side * w * 0.40, wy = -h * 0.17, ww = w * 0.20, wh = h * 0.34;
    ctx.fillStyle = "#191d26"; rr(ctx, wx - ww / 2, wy - wh / 2, ww, wh, ww * 0.32); ctx.fill();
    ctx.fillStyle = "#39415a"; rr(ctx, wx - ww * 0.30, wy - wh * 0.30, ww * 0.6, wh * 0.6, ww * 0.2); ctx.fill();
    ctx.fillStyle = "#cfd8ea";
    ctx.beginPath(); ctx.arc(wx, wy, ww * 0.16, 0, Math.PI * 2); ctx.fill();
  }
  // front wheels peeking out
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#191d26";
    rr(ctx, side * w * 0.34 - w * 0.055, -h * 0.30, w * 0.11, h * 0.20, w * 0.04); ctx.fill();
  }
  // chassis and side pods
  ctx.fillStyle = shade(body, -38);
  rr(ctx, -w * 0.42, -h * 0.34, w * 0.84, h * 0.22, h * 0.08); ctx.fill();
  ctx.fillStyle = body;
  rr(ctx, -w * 0.38, -h * 0.44, w * 0.76, h * 0.24, h * 0.09); ctx.fill();
  ctx.fillStyle = shade(body, 42);
  rr(ctx, -w * 0.38, -h * 0.44, w * 0.76, h * 0.07, h * 0.035); ctx.fill();
  // rear wing
  ctx.fillStyle = shade(body, -55);
  rr(ctx, -w * 0.34, -h * 0.62, w * 0.10, h * 0.20, 3); ctx.fill();
  rr(ctx, w * 0.24, -h * 0.62, w * 0.10, h * 0.20, 3); ctx.fill();
  ctx.fillStyle = body;
  rr(ctx, -w * 0.44, -h * 0.70, w * 0.88, h * 0.11, h * 0.04); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.font = `800 ${Math.max(7, h * 0.085)}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(String(number), 0, -h * 0.642);
  // exhausts + flames
  for (const side of [-1, 1]) {
    const ex = side * w * 0.17, ey = -h * 0.13;
    if (boost) {
      const fl = h * (0.30 + Math.random() * 0.16);
      const grad = ctx.createLinearGradient(0, ey, 0, ey + fl);
      grad.addColorStop(0, "#fff3b0"); grad.addColorStop(0.4, "#ff9f2e"); grad.addColorStop(1, "rgba(255,60,30,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ex - w * 0.045, ey); ctx.lineTo(ex + w * 0.045, ey); ctx.lineTo(ex, ey + fl);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#565f78";
    ctx.beginPath(); ctx.arc(ex, ey, w * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#141824";
    ctx.beginPath(); ctx.arc(ex, ey, w * 0.028, 0, Math.PI * 2); ctx.fill();
  }
  // seat, driver torso and arms to the wheel
  ctx.fillStyle = "#26304d";
  rr(ctx, -w * 0.20, -h * 0.72, w * 0.40, h * 0.34, h * 0.09); ctx.fill();
  ctx.fillStyle = suit;
  rr(ctx, -w * 0.175, -h * 0.80, w * 0.35, h * 0.34, h * 0.12); ctx.fill();
  ctx.strokeStyle = suit; ctx.lineWidth = w * 0.068; ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.14, -h * 0.72);
    ctx.quadraticCurveTo(side * w * 0.30, -h * 0.66, side * w * 0.24 + steer * w * 0.03, -h * 0.52);
    ctx.stroke();
  }
  // scarf fluttering behind
  ctx.strokeStyle = "#ff5964"; ctx.lineWidth = w * 0.045;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.84);
  const wave = Math.sin(t * 13 + number) * w * 0.05;
  ctx.quadraticCurveTo(-steer * w * 0.10 + wave, -h * 0.74, -steer * w * 0.16 + wave * 1.6, -h * 0.60);
  ctx.stroke();
  // helmet with stripe and visor shadow
  const hy = -h * 0.92, hr = w * 0.148;
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = shade(helmet, -70);
  ctx.fillRect(-hr * 0.28, hy - hr, hr * 0.56, hr * 2);
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.beginPath(); ctx.ellipse(-hr * 0.42, hy - hr * 0.45, hr * 0.34, hr * 0.18, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(20,24,36,.35)"; ctx.lineWidth = Math.max(1, w * 0.012);
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, Math.PI * 2); ctx.stroke();

  if (shield) {
    ctx.strokeStyle = "rgba(120,240,255,.85)"; ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = "rgba(120,240,255,.14)";
    ctx.beginPath(); ctx.ellipse(0, -h * 0.48, w * 0.58, h * 0.58, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

export function drawCrate(ctx, x, y, w, t) {
  const bob = Math.sin(t * 3.2 + x * 0.01) * w * 0.08;
  ctx.save(); ctx.translate(x, y + bob);
  ctx.fillStyle = "rgba(10,20,30,.30)";
  ctx.beginPath(); ctx.ellipse(0, w * 0.62 - bob, w * 0.42, w * 0.10, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createLinearGradient(-w / 2, -w / 2, w / 2, w / 2);
  const hue = (t * 90 + x) % 360;
  grad.addColorStop(0, `hsl(${hue} 90% 68%)`);
  grad.addColorStop(1, `hsl(${(hue + 70) % 360} 90% 52%)`);
  ctx.fillStyle = grad;
  rr(ctx, -w / 2, -w / 2, w, w, w * 0.16); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = Math.max(1.5, w * 0.05);
  rr(ctx, -w * 0.36, -w * 0.36, w * 0.72, w * 0.72, w * 0.10); ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = `900 ${w * 0.62}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("?", 0, w * 0.04);
  ctx.restore();
}

export function drawPapaya(ctx, x, y, w, t) {
  const bob = Math.sin(t * 4 + x * 0.02) * w * 0.07;
  ctx.save(); ctx.translate(x, y + bob); ctx.rotate(0.5);
  ctx.fillStyle = "#ff9f2e";
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.34, w * 0.52, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.22, w * 0.40, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#5b3a1e";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.arc((i % 2) * w * 0.07, i * w * 0.13, w * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "#2e7d4f"; ctx.lineWidth = w * 0.07; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, -w * 0.5); ctx.quadraticCurveTo(w * 0.16, -w * 0.66, w * 0.3, -w * 0.6); ctx.stroke();
  ctx.restore();
}

export function drawCoconut(ctx, x, y, w) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = "rgba(10,20,30,.3)";
  ctx.beginPath(); ctx.ellipse(0, w * 0.08, w * 0.5, w * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#6b4a2b";
  ctx.beginPath(); ctx.arc(0, -w * 0.32, w * 0.46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#86603a";
  ctx.beginPath(); ctx.ellipse(-w * 0.14, -w * 0.48, w * 0.2, w * 0.13, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3d2812";
  for (const [dx, dy] of [[-0.13, -0.36], [0.13, -0.36], [0, -0.2]]) {
    ctx.beginPath(); ctx.arc(dx * w, dy * w, w * 0.07, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Roadside scenery. kind: palm | lantern | house | rock | sign | stall | buoy
export function drawScenery(ctx, kind, x, y, w, t, variant = 0) {
  ctx.save(); ctx.translate(x, y);
  const u = w / 100;
  if (kind === "palm") {
    ctx.strokeStyle = "#7a5a36"; ctx.lineWidth = 7 * u; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(10 * u, -55 * u, 26 * u, -92 * u); ctx.stroke();
    ctx.strokeStyle = "#2e9e5b"; ctx.lineWidth = 5 * u;
    for (let i = 0; i < 7; i++) {
      const a = -0.25 - i * 0.42 + Math.sin(t * 1.6 + i) * 0.03;
      ctx.beginPath(); ctx.moveTo(26 * u, -92 * u);
      ctx.quadraticCurveTo(26 * u + Math.cos(a) * 34 * u, -92 * u + Math.sin(a) * 30 * u - 8 * u,
                           26 * u + Math.cos(a) * 58 * u, -92 * u + Math.sin(a) * 30 * u + 16 * u);
      ctx.stroke();
    }
    ctx.fillStyle = "#6b4a2b";
    for (const dx of [18, 30]) { ctx.beginPath(); ctx.arc(dx * u, -84 * u, 6 * u, 0, Math.PI * 2); ctx.fill(); }
  } else if (kind === "lantern") {
    ctx.fillStyle = "#37415c"; ctx.fillRect(-2.5 * u, -78 * u, 5 * u, 78 * u);
    ctx.fillRect(-2.5 * u, -80 * u, 26 * u, 4 * u);
    const sway = Math.sin(t * 2 + variant) * 3 * u;
    ctx.strokeStyle = "#37415c"; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(22 * u, -76 * u); ctx.lineTo(22 * u + sway, -64 * u); ctx.stroke();
    const glow = ctx.createRadialGradient(22 * u + sway, -52 * u, 2, 22 * u + sway, -52 * u, 30 * u);
    glow.addColorStop(0, "rgba(255,190,80,.55)"); glow.addColorStop(1, "rgba(255,190,80,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(22 * u + sway, -52 * u, 30 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = variant % 2 ? "#ff5964" : "#ffb340";
    ctx.beginPath(); ctx.ellipse(22 * u + sway, -52 * u, 11 * u, 13 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.5)";
    ctx.beginPath(); ctx.ellipse(18 * u + sway, -57 * u, 4 * u, 6 * u, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "house") {
    const wall = ["#ffe3b3", "#ffd1dc", "#c9ecdf", "#d6e4ff"][variant % 4];
    ctx.fillStyle = wall; ctx.fillRect(-42 * u, -52 * u, 84 * u, 52 * u);
    ctx.fillStyle = "#b34a1e";
    ctx.beginPath();
    ctx.moveTo(-52 * u, -52 * u); ctx.lineTo(0, -88 * u); ctx.lineTo(52 * u, -52 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#7a3b16"; ctx.fillRect(-52 * u, -56 * u, 104 * u, 6 * u);
    ctx.fillStyle = "#5b3a1e"; ctx.fillRect(-9 * u, -34 * u, 18 * u, 34 * u);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillRect(-34 * u, -42 * u, 16 * u, 16 * u); ctx.fillRect(18 * u, -42 * u, 16 * u, 16 * u);
    ctx.strokeStyle = "#5b3a1e"; ctx.lineWidth = 2 * u;
    ctx.strokeRect(-34 * u, -42 * u, 16 * u, 16 * u); ctx.strokeRect(18 * u, -42 * u, 16 * u, 16 * u);
  } else if (kind === "stall") {
    ctx.fillStyle = "#8a5a33"; ctx.fillRect(-40 * u, -34 * u, 80 * u, 34 * u);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? "#fff3d6" : "#ff5964";
      ctx.beginPath();
      ctx.moveTo((-48 + i * 16) * u, -58 * u); ctx.lineTo((-32 + i * 16) * u, -58 * u);
      ctx.lineTo((-36 + i * 16) * u, -36 * u); ctx.lineTo((-44 + i * 16) * u, -36 * u);
      ctx.closePath(); ctx.fill();
    }
    const fruits = ["#ff9f2e", "#ff5964", "#ffd166", "#7ed957", "#ff9f2e", "#c77dff"];
    fruits.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc((-30 + i * 12) * u, -40 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill();
    });
  } else if (kind === "rock") {
    ctx.fillStyle = "#6e7a8f";
    ctx.beginPath();
    ctx.moveTo(-44 * u, 0); ctx.lineTo(-30 * u, -34 * u); ctx.lineTo(-6 * u, -52 * u);
    ctx.lineTo(24 * u, -40 * u); ctx.lineTo(44 * u, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8b98b0";
    ctx.beginPath();
    ctx.moveTo(-30 * u, -34 * u); ctx.lineTo(-6 * u, -52 * u); ctx.lineTo(8 * u, -30 * u);
    ctx.lineTo(-12 * u, -18 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#3f9e63";
    ctx.beginPath(); ctx.ellipse(-4 * u, -50 * u, 16 * u, 6 * u, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === "sign") {
    ctx.fillStyle = "#37415c"; ctx.fillRect(-3 * u, -62 * u, 6 * u, 62 * u);
    ctx.fillStyle = variant % 2 ? "#14655a" : "#b34a1e";
    rr(ctx, -46 * u, -96 * u, 92 * u, 36 * u, 8 * u); ctx.fill();
    ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = 3 * u;
    rr(ctx, -42 * u, -92 * u, 84 * u, 28 * u, 6 * u); ctx.stroke();
    ctx.fillStyle = "#fff3d6";
    ctx.font = `800 ${15 * u}px 'Trebuchet MS', sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(variant % 2 ? "DRIFT →" : "← HARBOUR", 0, -77 * u);
  } else if (kind === "buoy") {
    ctx.fillStyle = "#ff5964";
    ctx.beginPath();
    ctx.moveTo(-16 * u, 0); ctx.lineTo(-8 * u, -46 * u); ctx.lineTo(8 * u, -46 * u); ctx.lineTo(16 * u, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff3d6"; ctx.fillRect(-12 * u, -28 * u, 24 * u, 9 * u);
    const blink = (Math.sin(t * 3 + variant * 2) > 0.4);
    ctx.fillStyle = blink ? "#ffe66d" : "#8a7a3a";
    ctx.beginPath(); ctx.arc(0, -54 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
