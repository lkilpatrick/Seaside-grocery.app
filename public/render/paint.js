// Paints a person: one small texture with their face, hair and clothes, in their own colours.
// The models (tools/blender/people.py) point each part at its place in this picture; the layout
// here and in tools/blender/atlas.py must stay the same. Plain canvas drawing: no Babylon.
export const SIZE = { w: 512, h: 256 };
const FACE = { x: 0, y: 0, w: 232, h: 256 }, SLOT = { x: 240, y: 0, s: 34 };
const HAIR = { x: 240, y: 40, w: 128, h: 216 }, CLOTH = { x: 376, y: 40, w: 136, h: 216 };

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const css = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const blend = (a, b, t) => { const A = rgb(a), B = rgb(b); return css(A.map((v, i) => v + (B[i] - v) * t)); };
const light = hex => { const [r, g, b] = rgb(hex); return (r * .3 + g * .59 + b * .11) / 255; };

// Eye colours; a person's own comes from their look number, so they always keep it.
export const EYES = ['#3E9BD6', '#3FA66B', '#9A5B2E', '#7A5BC7', '#C9772B', '#2FA7A0', '#5B4636'];
// How each face is drawn: eye height and lash weight, brow, mouth.
const STYLES = {
  bright: { tall: 1, wide: 1, lash: 1, wing: 1, brow: 3.4, mouth: 'open' },
  sweet: { tall: .95, wide: 1.02, lash: 1, wing: .8, brow: 3, mouth: 'smile' },
  cool: { tall: .86, wide: 1, lash: .8, wing: .5, brow: 4.6, mouth: 'grin' },
  gentle: { tall: .84, wide: .96, lash: .74, wing: .25, brow: 4.4, mouth: 'smile' },
  kind: { tall: 0, wide: .92, lash: .8, wing: .3, brow: 7, mouth: 'none' },
};

function eye(c, cx, side, iris, dark, skin, st) {
  // side: -1 on the left of the picture, 1 on the right; the outer corner is away from the nose.
  const w = 27 * st.wide, h = 34 * st.tall, cy = 153, X = v => cx + side * v;
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (!st.tall) { // happy closed eyes
    c.strokeStyle = dark; c.lineWidth = 6; c.beginPath(); c.moveTo(X(-w * .85), cy + 6); c.quadraticCurveTo(X(0), cy - 21, X(w * .95), cy + 5); c.stroke();
    c.lineWidth = 3; for (const [a, b] of [[.95, 5], [.72, -5]]) { c.beginPath(); c.moveTo(X(w * a), cy + b); c.lineTo(X(w * a + 8), cy + b - 5); c.stroke(); }
    return;
  }
  const white = () => { c.beginPath(); c.moveTo(X(-w * .86), cy + h * .1); c.bezierCurveTo(X(-w * .8), cy - h * .78, X(-w * .1), cy - h * 1.02, X(w * .42), cy - h * .86); c.bezierCurveTo(X(w * .92), cy - h * .66, X(w * 1.05), cy - h * .2, X(w * .9), cy + h * .3); c.bezierCurveTo(X(w * .7), cy + h * .92, X(-w * .5), cy + h * 1.0, X(-w * .86), cy + h * .1); c.closePath(); };
  c.save(); white(); c.fillStyle = '#FFFDFB'; c.fill(); c.clip();
  // Iris: dark at the top, bright at the bottom.
  const ix = X(w * .04), iy = cy + h * .02, rw = w * .66, rh = h * .86;
  const g = c.createLinearGradient(0, iy - rh, 0, iy + rh);
  g.addColorStop(0, blend(iris, '#1E1430', .72)); g.addColorStop(.45, iris); g.addColorStop(1, blend(iris, '#FFFFFF', .45));
  c.fillStyle = g; c.beginPath(); c.ellipse(ix, iy, rw, rh, 0, 0, 7); c.fill();
  c.strokeStyle = blend(iris, '#1E1430', .7); c.lineWidth = 3; c.stroke();
  c.fillStyle = blend(iris, '#1E1430', .86); c.beginPath(); c.ellipse(ix, iy - h * .06, rw * .42, rh * .44, 0, 0, 7); c.fill();
  c.fillStyle = blend(iris, '#FFFFFF', .62); c.globalAlpha = .75; c.beginPath(); c.ellipse(ix, iy + rh * .66, rw * .55, rh * .2, 0, 0, 7); c.fill(); c.globalAlpha = 1;
  // Shade from the upper lid.
  c.fillStyle = 'rgba(96,78,150,.26)'; c.fillRect(cx - w * 1.2, cy - h * 1.1, w * 2.4, h * .52);
  // Two highlights, on the same side of both eyes.
  c.fillStyle = '#FFFFFF'; c.beginPath(); c.ellipse(ix - w * .26, iy - h * .4, w * .25, h * .25, -.25, 0, 7); c.fill();
  c.beginPath(); c.ellipse(ix + w * .3, iy + h * .38, w * .12, h * .12, 0, 0, 7); c.fill();
  c.restore();
  // Upper lash: a thick tapering line with a little wing.
  c.fillStyle = dark; c.beginPath(); c.moveTo(X(-w * .95), cy + h * .06);
  c.bezierCurveTo(X(-w * .86), cy - h * .86, X(-w * .12), cy - h * 1.12, X(w * .44), cy - h * .96);
  c.bezierCurveTo(X(w * .92), cy - h * .8, X(w * 1.1), cy - h * .42, X(w * (1.06 + .22 * st.wing)), cy - h * (.02 + .16 * st.wing));
  c.bezierCurveTo(X(w * 1.0), cy - h * .2, X(w * .92), cy - h * .5, X(w * .42), cy - h * (.96 - .22 * st.lash));
  c.bezierCurveTo(X(-w * .1), cy - h * (1.1 - .24 * st.lash), X(-w * .74), cy - h * .62, X(-w * .95), cy + h * .06); c.fill();
  // Lower lash and the fold of the lid.
  c.strokeStyle = dark; c.lineWidth = 2.2; c.beginPath(); c.moveTo(X(w * .9), cy + h * .3); c.quadraticCurveTo(X(w * .7), cy + h * .84, X(w * .1), cy + h * .92); c.stroke();
  c.strokeStyle = blend(skin, '#8A3B3B', .42); c.lineWidth = 2; c.beginPath(); c.moveTo(X(-w * .5), cy - h * 1.12); c.quadraticCurveTo(X(w * .3), cy - h * 1.36, X(w * .92), cy - h * .98); c.stroke();
}

function face(c, col, st, iris) {
  const skin = col.Skin, dark = col.Face, mid = FACE.w / 2;
  c.save(); c.beginPath(); c.rect(FACE.x, FACE.y, FACE.w, FACE.h); c.clip();
  c.fillStyle = skin; c.fillRect(FACE.x, FACE.y, FACE.w, FACE.h);
  const warm = blend(skin, light(skin) > .55 ? '#FF6F61' : '#D2453F', .42), line = blend(skin, '#7A2E35', .55);
  // The fringe casts a soft-edged shade on the forehead.
  c.fillStyle = blend(skin, '#8E5FA8', .2); c.beginPath(); c.moveTo(0, 0); c.lineTo(FACE.w, 0); c.lineTo(FACE.w, 104);
  for (let i = 6; i >= 0; i--) c.quadraticCurveTo((i + .5) * FACE.w / 7, 126, i * FACE.w / 7, 98); c.fill();
  for (const s of [-1, 1]) { // blush
    const x = mid + s * 66, g = c.createRadialGradient(x, 192, 2, x, 192, 25); g.addColorStop(0, warm); g.addColorStop(1, warm + '00');
    c.globalAlpha = .62; c.fillStyle = g; c.fillRect(x - 27, 166, 54, 54); c.globalAlpha = .7;
    c.strokeStyle = blend(warm, '#C2323F', .3); c.lineWidth = 2; c.lineCap = 'round';
    for (const d of [-7, 1, 9]) { c.beginPath(); c.moveTo(x + d + 3, 188); c.lineTo(x + d - 2, 197); c.stroke(); }
    c.globalAlpha = 1;
  }
  for (const s of [-1, 1]) {
    eye(c, mid + s * 45, s, iris, dark, skin, st);
    // Brows in a darker hair colour, so they show through a light fringe.
    c.strokeStyle = blend(col.Hair, '#3A2230', light(col.Hair) > .6 ? .35 : .45); c.lineWidth = st.brow; c.lineCap = 'round';
    c.beginPath(); c.moveTo(mid + s * 25, 105); c.quadraticCurveTo(mid + s * 46, 92, mid + s * 69, 104); c.stroke();
  }
  c.strokeStyle = line; c.lineWidth = 2.6; c.beginPath(); c.moveTo(mid - 2, 188); c.lineTo(mid + 3, 190); c.stroke(); // nose
  const y = 212;
  if (st.mouth === 'open') {
    c.fillStyle = '#B5394A'; c.beginPath(); c.moveTo(mid - 16, y - 2); c.quadraticCurveTo(mid, y + 5, mid + 16, y - 2); c.quadraticCurveTo(mid + 11, y + 20, mid, y + 20); c.quadraticCurveTo(mid - 11, y + 20, mid - 16, y - 2); c.fill();
    c.save(); c.clip(); c.fillStyle = '#FF9A9A'; c.beginPath(); c.ellipse(mid, y + 19, 9, 6, 0, 0, 7); c.fill(); c.fillStyle = '#FFFFFF'; c.fillRect(mid - 11, y - 2, 22, 5.5); c.restore();
    c.strokeStyle = blend(line, dark, .5); c.lineWidth = 2.8; c.beginPath(); c.moveTo(mid - 18, y - 3); c.quadraticCurveTo(mid, y + 5, mid + 18, y - 3); c.stroke();
  } else if (st.mouth !== 'none') {
    c.strokeStyle = blend(line, dark, .5); c.lineWidth = 3.2; c.beginPath();
    if (st.mouth === 'grin') { c.moveTo(mid - 14, y + 3); c.quadraticCurveTo(mid + 4, y + 11, mid + 17, y - 3); } else { c.moveTo(mid - 13, y); c.quadraticCurveTo(mid, y + 11, mid + 13, y); }
    c.stroke();
  }
  c.restore();
}

function hair(c, base) {
  const { x, y, w, h } = HAIR, deep = blend(base, '#3B2150', .3), hi = light(base) < .25 ? blend(base, '#A9B8F2', .42) : blend(base, '#FFFFFF', light(base) > .7 ? .75 : .42);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, base); g.addColorStop(.55, base); g.addColorStop(1, blend(base, deep, .75));
  c.fillStyle = g; c.fillRect(x, y, w, h);
  // Painted strands, then the band of shine: a zigzag ring round the crown.
  c.strokeStyle = deep; c.globalAlpha = .3; c.lineWidth = 1.2;
  for (let i = 0; i < 22; i++) { const px = x + (i + .5) * w / 22; c.beginPath(); c.moveTo(px, y + 26 + (i * 37) % 30); c.lineTo(px + ((i * 13) % 5) - 2, y + h); c.stroke(); }
  c.globalAlpha = .92; c.fillStyle = hi; const top = y + 37, n = 16;
  c.beginPath(); c.moveTo(x, top);
  for (let i = 0; i < n; i++) { const a = x + i * w / n, d = w / n; c.lineTo(a + d * .5, top - 6 - (i * 7) % 4); c.lineTo(a + d, top); }
  for (let i = n - 1; i >= 0; i--) { const a = x + i * w / n, d = w / n; c.lineTo(a + d * .5, top + 9 + (i * 5) % 8); c.lineTo(a, top + 3); }
  c.fill(); c.globalAlpha = 1; c.restore();
}

function cloth(c, base, print) {
  const { x, y, w, h } = CLOTH, pale = light(base) > .8, trim = pale ? blend(base, '#3E8FC4', .75) : blend(base, '#FFFFFF', .82);
  const Z = z => y + (1.22 - z) / .72 * h, X = m => x + (m + .27) / .54 * w;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = base; c.fillRect(x, y, w, h); c.fillStyle = trim;
  if (print === 'stripes') for (let z = .82; z < 1.14; z += .062) c.fillRect(x, Z(z + .024), w, .024 / .72 * h);
  else if (print === 'hem') { c.fillRect(x, Z(.578), w, 5); c.fillRect(x, Z(.552), w, 2.5);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(X(-.24 + k * .06 + (r % 2) * .03), Z(.63 + r * .065), 2.6, 0, 7); c.fill(); } }
  else if (print === 'wave') { c.strokeStyle = trim; c.lineWidth = 5; c.lineCap = 'round'; for (const d of [0, .034]) { c.beginPath(); for (let k = 0; k <= 24; k++) { const m = -.07 + k * .14 / 24; c[k ? 'lineTo' : 'moveTo'](X(m), Z(1.0 - d + Math.sin(k / 24 * Math.PI * 4) * .011)); } c.stroke(); } }
  else if (print === 'leaves') { for (let k = 0; k < 26; k++) { const px = x + (k * 53) % w, py = y + 10 + (k * 71) % (h - 20); c.save(); c.translate(px, py); c.rotate(k * 1.3); c.beginPath(); c.ellipse(0, 0, 9, 3.4, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(4, 6, 7, 2.8, .9, 0, 7); c.fill(); c.restore(); } }
  c.restore();
}

// slots: [[name, colour], ...] in the model's palette order. art: { face, print, eyes }.
export function paintPicture(c, slots, { face: style = 'sweet', print = 'plain', eyes = 0 } = {}) {
  const col = { Skin: '#F1C7A3', Hair: '#7A4A38', Face: '#4A2C36', Shirt: '#FF8FB4', ...Object.fromEntries(slots) };
  c.fillStyle = col.Skin; c.fillRect(0, 0, SIZE.w, SIZE.h);
  slots.forEach(([, hex], i) => { c.fillStyle = hex; c.fillRect(SLOT.x + i * SLOT.s, SLOT.y, SLOT.s, SLOT.s); });
  hair(c, col.Hair); cloth(c, col.Shirt, print); face(c, col, STYLES[style] || STYLES.sweet, EYES[eyes % EYES.length]);
}
