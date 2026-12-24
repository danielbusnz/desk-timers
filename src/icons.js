import * as THREE from 'three';
export function canvasTex(w, h, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { c, g: c.getContext('2d'), t };
}
// Every icon draws into a unit square centred on 0,0
export const icons = {
  reset(g) { const r = 0.27; g.beginPath(); g.arc(0, 0, r, -Math.PI * 0.5, Math.PI * 1.16); g.stroke(); g.save(); g.translate(0, -r); g.beginPath(); g.moveTo(-0.13, 0); g.lineTo(0.05, -0.11); g.lineTo(0.05, 0.11); g.closePath(); g.fill(); g.restore(); },
  loop(g) { g.beginPath(); for (let i = 0; i <= 80; i++) { const t = i / 80 * Math.PI * 2, d = 1 + Math.sin(t) ** 2, x = 0.32 * Math.cos(t) / d, y = 0.42 * Math.sin(t) * Math.cos(t) / d; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke(); },
  updown(g) { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-0.17, s * 0.12); g.lineTo(0, s * 0.29); g.lineTo(0.17, s * 0.12); g.stroke(); } },
  clock(g) { g.beginPath(); g.arc(0, 0, 0.28, -0.15, Math.PI * 1.72); g.stroke(); g.beginPath(); g.moveTo(0, -0.15); g.lineTo(0, 0.02); g.lineTo(0.11, 0.09); g.stroke(); g.beginPath(); g.moveTo(0.12, -0.22); g.lineTo(0.31, -0.2); g.lineTo(0.24, -0.03); g.closePath(); g.fill(); },
  gear(g) { g.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, r = 0.245 + 0.055 * Math.tanh(4 * Math.cos(a * 8)); g.lineTo(r * Math.cos(a), r * Math.sin(a)); } g.closePath(); g.stroke(); g.beginPath(); g.arc(0, 0, 0.095, 0, 7); g.stroke(); },
  play(g) { g.beginPath(); g.moveTo(-0.12, -0.19); g.lineTo(0.2, 0); g.lineTo(-0.12, 0.19); g.closePath(); g.fill(); g.stroke(); },
  plus(g) { g.beginPath(); g.moveTo(-0.17, 0); g.lineTo(0.17, 0); g.moveTo(0, -0.17); g.lineTo(0, 0.17); g.stroke(); },
  note(g) { g.beginPath(); g.ellipse(-0.06, 0.14, 0.08, 0.06, -0.3, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0.02, 0.13); g.lineTo(0.02, -0.2); g.lineTo(0.14, -0.13); g.stroke(); },
  heart(g) { g.beginPath(); g.moveTo(0, 0.2); g.bezierCurveTo(-0.32, -0.02, -0.17, -0.27, 0, -0.1); g.bezierCurveTo(0.17, -0.27, 0.32, -0.02, 0, 0.2); g.closePath(); g.stroke(); },
};
export function drawIcon(g, name, x, y, size, color, lw = 0.06) {
  g.save(); g.translate(x, y); g.scale(size, size); g.strokeStyle = g.fillStyle = color; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; icons[name](g); g.restore();
}
