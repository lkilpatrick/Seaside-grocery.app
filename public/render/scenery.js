// Painted scenery in flat anime colours: summer clouds, a sparkling sea in clear bands and the
// sunlit beach. Only draws on canvases, so the windows, the door and the beach all match.
export const PAINT = {
  skyTop: '#3FA9E6', sky: '#8FD6F2', skyLow: '#DDF4FB', cloud: '#FFFFFF', cloudShade: '#C9DDF5',
  seaDeep: '#2584C4', sea: '#2F9FD8', seaMid: '#56C7E8', seaPale: '#A8E6F2', foam: '#FFFFFF',
  sand: '#FCE8C6', sandShade: '#EFD3A6', sandWet: '#DDBB8C',
};
// A tall summer cloud with a flat bottom: white puffs over cool shaded ones.
export function cloud(ctx, x, y, s) {
  const puffs = [[-1.5, -0.22, 0.4], [-0.95, -0.45, 0.58], [-0.2, -0.85, 0.82], [0.6, -0.6, 0.66], [1.2, -0.32, 0.46], [1.65, -0.15, 0.28]];
  ctx.save(); ctx.beginPath(); ctx.rect(x - 3 * s, y - 3 * s, 6 * s, 3 * s); ctx.clip();
  for (const [color, dx, dy, k] of [[PAINT.cloudShade, 0, 0, 1], [PAINT.cloud, -0.09, -0.16, 0.93]]) {
    ctx.fillStyle = color;
    for (const [px, py, r] of puffs) { ctx.beginPath(); ctx.arc(x + (px + dx) * s, y + (py + dy) * s, r * s * k, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}
export function paintSky(ctx, W, horizon) {
  const g = ctx.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, PAINT.skyTop); g.addColorStop(0.6, PAINT.sky); g.addColorStop(1, PAINT.skyLow);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon);
}
// The sea from the horizon down to `bottom`: clear bands with wavy edges, then little glints.
export function paintSea(ctx, W, horizon, bottom, rnd) {
  const deep = bottom - horizon;
  ctx.fillStyle = PAINT.seaDeep; ctx.fillRect(0, horizon, W, deep);
  for (const [at, color, wave] of [[0.12, PAINT.sea, 1.5], [0.42, PAINT.seaMid, 3], [0.74, PAINT.seaPale, 5]]) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, bottom);
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, horizon + deep * at + Math.sin(x / 38 + at * 20) * wave + Math.sin(x / 17) * wave * 0.4);
    ctx.lineTo(W, bottom); ctx.fill();
  }
  ctx.fillStyle = PAINT.foam;
  for (let k = 0; k < 46; k++) {
    const t = rnd(), y = horizon + deep * (0.05 + t * 0.85), w = 6 + t * 26, h = 1 + t * 2.4;
    ctx.beginPath(); ctx.ellipse(rnd() * W, y, w, h, 0, 0, Math.PI * 2); ctx.fill();
  }
}
// The view through the shop windows.
export function paintSeaView(ctx, W, H, rnd) {
  const horizon = H * 0.56;
  paintSky(ctx, W, horizon);
  cloud(ctx, W * 0.24, horizon - H * 0.02, H * 0.2); cloud(ctx, W * 0.7, horizon - H * 0.1, H * 0.13); cloud(ctx, W * 0.94, horizon - 2, H * 0.1);
  ctx.fillStyle = '#FFF6D8'; ctx.beginPath(); ctx.arc(W * 0.77, H * 0.16, H * 0.075, 0, Math.PI * 2); ctx.fill();
  paintSea(ctx, W, horizon, H, rnd);
  // A far headland and a sailing boat.
  ctx.fillStyle = '#6FBF9A'; ctx.beginPath(); ctx.moveTo(W * 0.84, horizon); ctx.quadraticCurveTo(W * 0.93, horizon - H * 0.09, W, horizon - H * 0.07); ctx.lineTo(W, horizon); ctx.fill();
  const bx = W * 0.5, by = horizon + H * 0.07;
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(bx, by - 46); ctx.lineTo(bx + 24, by - 6); ctx.lineTo(bx, by - 6); ctx.fill();
  ctx.fillStyle = '#FF7F6B'; ctx.beginPath(); ctx.moveTo(bx - 4, by - 40); ctx.lineTo(bx - 4, by - 6); ctx.lineTo(bx - 20, by - 6); ctx.fill();
  ctx.fillStyle = '#7A4C82'; ctx.beginPath(); ctx.moveTo(bx - 24, by - 3); ctx.lineTo(bx + 28, by - 3); ctx.lineTo(bx + 18, by + 7); ctx.lineTo(bx - 16, by + 7); ctx.fill();
  // The beach, with a line of foam where it meets the water.
  const beach = (lift) => { ctx.beginPath(); ctx.moveTo(0, H * 0.88 - lift); ctx.quadraticCurveTo(W * 0.36, H * 0.78 - lift, W * 0.64, H * 0.95 - lift); ctx.lineTo(W * 0.74, H); ctx.lineTo(0, H); ctx.fill(); };
  ctx.fillStyle = PAINT.foam; beach(7); ctx.fillStyle = PAINT.sandShade; beach(0); ctx.fillStyle = PAINT.sand; beach(-9);
}
// The ground round the shop, seen from above. X and Z turn metres into canvas pixels (the top of the canvas
// lands behind the shop, so the sea is what the back windows look out on).
export function paintBeach(ctx, W, H, X, Z, rnd) {
  const px = X(1) - X(0);
  ctx.fillStyle = PAINT.sand; ctx.fillRect(0, 0, W, H);
  // Wind ripples and a few pebbles and shells.
  ctx.strokeStyle = PAINT.sandShade; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, px * 0.09);
  for (let k = 0; k < 420; k++) {
    const x = rnd() * W, y = rnd() * H, l = px * (0.5 + rnd() * 1.1);
    ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - px * 0.22, x + l, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let k = 0; k < 260; k++) { ctx.fillStyle = ['#FFFFFF', '#FFB9A8', '#D9B98C'][k % 3]; ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, px * (0.05 + rnd() * 0.05), 0, Math.PI * 2); ctx.fill(); }
  // The coast runs behind the shop, turns the corner and goes up the west side. `out` moves it seawards.
  const coast = out => {
    const p = [];
    for (let x = 66; x >= -12; x -= 1.5) p.push([x, -15 - Math.sin(x * 0.35) * 0.9 - out - Math.sin(x * 0.9 + out * 2) * 0.18]);
    for (let k = 1; k < 6; k++) { const a = k / 6 * Math.PI / 2; p.push([-12 - Math.sin(a) * (4.6 + out), -9.9 - Math.cos(a) * (4.6 + out)]); }
    for (let z = -9.9; z <= 66; z += 1.5) p.push([-16.6 - Math.sin((z + 9.9) * 0.4) * 0.8 - out - Math.sin((z + 9.9) * 0.95) * 0.18, z]);
    return p;
  };
  const trace = out => { ctx.beginPath(); coast(out).forEach(([x, z], i) => i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z))); };
  const fill = (out, color) => { trace(out); ctx.lineTo(0, H); ctx.lineTo(0, 0); ctx.lineTo(W, 0); ctx.fillStyle = color; ctx.fill(); };
  fill(-1.1, PAINT.sandShade); fill(-0.45, PAINT.sandWet); fill(0, PAINT.foam);
  fill(0.4, PAINT.seaPale); fill(2.6, PAINT.foam); fill(2.8, PAINT.seaMid); fill(7, PAINT.sea); fill(15, PAINT.seaDeep);
  // Broken lines of foam further out.
  ctx.strokeStyle = PAINT.foam; ctx.lineWidth = px * 0.16;
  for (const [out, a, dash] of [[1.4, 0.9, [3, 2]], [4.6, 0.8, [2.4, 4]], [9.5, 0.6, [2, 6]], [13, 0.45, [1.6, 8]]]) { ctx.globalAlpha = a; ctx.setLineDash(dash.map(v => v * px)); trace(out); ctx.stroke(); }
  ctx.setLineDash([]); ctx.globalAlpha = 1;
}
