// Geometry helpers. 1 unit = 1 cm.
import * as THREE from 'three';

// ---------- 2D outlines: arrays of {x, y, nx, ny}, counter-clockwise ----------
export function rrect(w, h, r, cx = 0, cy = 0, seg = 20) {
  const out = [], hw = w / 2 - r, hh = h / 2 - r;
  const corners = [[hw, hh, 0], [-hw, hh, 1], [-hw, -hh, 2], [hw, -hh, 3]];
  for (const [x, y, q] of corners)
    for (let i = 0; i <= seg; i++) {
      const a = (q + i / seg) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      out.push({ x: cx + x + r * c, y: cy + y + r * s, nx: c, ny: s });
    }
  return out;
}
export const circle = (r, cx = 0, cy = 0, seg = 96) =>
  Array.from({ length: seg }, (_, i) => {
    const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return { x: cx + r * c, y: cy + r * s, nx: c, ny: s };
  });

// Path pieces joined with small fillets, so every corner catches a highlight.
export const line = (x0, y0, x1, y1) => {
  const L = Math.hypot(x1 - x0, y1 - y0);
  return { L, n: 1, at: s => [x0 + (x1 - x0) * s / L, y0 + (y1 - y0) * s / L, (x1 - x0) / L, (y1 - y0) / L] };
};
export const arc = (cx, cy, r, a0, a1, n = 28) => {
  const L = Math.abs(a1 - a0) * r, d = Math.sign(a1 - a0);
  return { L, n, at: s => { const a = a0 + d * s / r; return [cx + r * Math.cos(a), cy + r * Math.sin(a), -d * Math.sin(a), d * Math.cos(a)]; } };
};
export function path(pieces, fillets) { // fillets[i] = radius of joint between piece i and i+1
  const out = [], N = pieces.length;
  const push = (x, y, tx, ty) => { const l = Math.hypot(tx, ty); out.push({ x, y, nx: ty / l, ny: -tx / l }); };
  for (let i = 0; i < N; i++) {
    const p = pieces[i], q = pieces[(i + 1) % N], f0 = fillets[(i + N - 1) % N], f1 = fillets[i];
    for (let k = 0; k <= p.n; k++) push(...p.at(f0 + (p.L - f0 - f1) * k / p.n));
    if (f1 > 0) {
      const [ax, ay] = p.at(p.L - f1), [cx, cy] = p.at(p.L), [bx, by] = q.at(f1);
      for (let k = 1; k < 8; k++) {
        const t = k / 8, u = 1 - t;
        push(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by,
          u * (cx - ax) + t * (bx - cx), u * (cy - ay) + t * (by - cy));
      }
    }
  }
  return out;
}

// Extrusion with rounded edges and exact normals (ExtrudeGeometry facets its bevels).
export function solid(outline, { z0 = 0, z1 = 1, front = 0.05, back = 0.05, holes = [], seg = 5, uv = null } = {}) {
  const P = [], N = [], U = [], I = [];
  const v = (x, y, z, nx, ny, nz, u, w) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(u, w); return P.length / 3 - 1; };
  const rings = [];
  if (back > 0) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI / 2; rings.push([back * (1 - Math.sin(a)), z0 + back * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)]); }
  else rings.push([0, z0, 1, 0]);
  if (front > 0) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI / 2; rings.push([front * (1 - Math.cos(a)), z1 - front * (1 - Math.sin(a)), Math.cos(a), Math.sin(a)]); }
  else rings.push([0, z1, 1, 0]);
  const loops = [outline, ...holes.map(h => [...h].reverse().map(p => ({ x: p.x, y: p.y, nx: -p.nx, ny: -p.ny })))];
  for (const lp of loops) {
    const M = lp.length, len = [0];
    for (let j = 1; j <= M; j++) len.push(len[j - 1] + Math.hypot(lp[j % M].x - lp[j - 1].x, lp[j % M].y - lp[j - 1].y));
    const base = P.length / 3;
    for (const [ins, z, nr, nz] of rings)
      for (let j = 0; j <= M; j++) { const p = lp[j % M]; v(p.x - p.nx * ins, p.y - p.ny * ins, z, p.nx * nr, p.ny * nr, nz, uv ? -1 : len[j], uv ? -1 : z); }
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < M; j++) {
      const a = base + k * (M + 1) + j, b = a + 1, d = a + M + 1, c = d + 1;
      I.push(a, b, c, a, c, d);
    }
  }
  for (const [z, b, dir] of [[z1, front, 1], [z0, back, -1]]) {
    const pts = loops.map(lp => lp.map(p => new THREE.Vector2(p.x - p.nx * b, p.y - p.ny * b)));
    const tri = THREE.ShapeUtils.triangulateShape(pts[0], pts.slice(1));
    const base = P.length / 3;
    for (const lp of pts) for (const p of lp) { const [u, w] = uv && dir > 0 ? uv(p.x, p.y) : [p.x, p.y]; v(p.x, p.y, z, 0, 0, dir, u, w); }
    for (const [a, c, d] of tri) dir > 0 ? I.push(base + a, base + c, base + d) : I.push(base + a, base + d, base + c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

// Knurled dial: a revolved profile whose radius is modulated by teeth.
export function knurledDial() {
  // [radius, z, knurl amount]
  const prof = [[1.0, 0, 0], [1.13, 0.02, 0], [1.13, 0.06, 1], [1.13, 0.86, 1], [1.13, 0.9, 0], [1.1, 0.92, 0], [1.1, 0.95, 0],
    [1.17, 0.97, 0], [1.19, 1.0, 0], [1.19, 1.2, 0], [1.18, 1.25, 0], [1.155, 1.285, 0], [1.12, 1.3, 0], [1.09, 1.302, 0]];
  const T = 84, S = T * 8, P = [], I = [];
  for (const [r, z, k] of prof) for (let j = 0; j <= S; j++) {
    const a = j / S * Math.PI * 2, tooth = Math.pow(Math.abs(Math.cos(a * T / 2)), 0.7);
    const R = r + k * 0.06 * (tooth - 0.5);
    P.push(R * Math.cos(a), R * Math.sin(a), z);
  }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < S; j++) {
    const a = i * (S + 1) + j, b = a + 1, d = a + S + 1, c = d + 1; I.push(a, b, c, a, c, d);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

// ---------- ZONE silicone shell: a grid projected onto a signed distance field ----------
export const ZH = 3, ZR = 0.72;
const WINDOW = [2.37, 2.25, 0.82, 0.77]; // half-size front/back, corner radius front/back
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const rbox2 = (x, y, h, r) => { const qx = Math.abs(x) - h + r, qy = Math.abs(y) - h + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const extr = (d2, dz) => Math.min(Math.max(d2, dz), 0) + Math.hypot(Math.max(d2, 0), Math.max(dz, 0));
function zoneSDF(x, y, z) {
  const c = 0.06 / (ZH * ZH), X = x * x, Y = y * y, Z = z * z;
  const qx = Math.abs(x) + c * (Y + Z) - ZH + ZR, qy = Math.abs(y) + c * (X + Z) - ZH + ZR, qz = Math.abs(z) + c * (X + Y) - ZH + ZR;
  let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - ZR;
  // front window, back panel
  d = smax(d, -extr(rbox2(x, y, WINDOW[0], WINDOW[2]), ZH - 0.34 - z), 0.16);
  d = smax(d, -extr(rbox2(x, y, WINDOW[1], WINDOW[3]), z + ZH - 0.3), 0.16);
  // time cut-outs: diamond 25 (top), square 60 (right), circle 5 (bottom), capsule 10 (left)
  const s = Math.SQRT1_2, F = ZH - 0.36, draft = 0.55;
  d = smax(d, -smax((rbox2((x + z) * s, (x - z) * s, 0.98, 0.36) - draft * (y - F)) * 0.88, F - y, 0.26), 0.3);
  d = smax(d, -smax((rbox2(y, z, 1.8, 0.46) - draft * (x - F)) * 0.88, F - x, 0.26), 0.3);
  d = smax(d, -(Math.hypot(x, y + ZH + 0.1, z) - 0.62), 0.16);
  d = smax(d, -(Math.hypot(x + ZH + 0.1, Math.max(Math.abs(y) - 0.68, 0), z) - 0.62), 0.16);
  return d;
}
export function zoneShell(n = 150) {
  const P = [], N = [], C = [], U = [], I = [];
  const ax = [[0, 1, 2, 1], [1, 0, 2, -1], [1, 2, 0, 1], [2, 1, 0, -1], [2, 0, 1, 1], [0, 2, 1, -1]]; // u, v, w axes, sign
  const p = [0, 0, 0], q = [0, 0, 0], g = [0, 0, 0], inn = ZH - ZR;
  for (const [ua, va, wa, sg] of ax) {
    const base = P.length / 3;
    const vertex = (u, w) => {
      p[ua] = u; p[va] = w; p[wa] = sg * ZH;
      for (let k = 0; k < 3; k++) q[k] = Math.max(-inn, Math.min(inn, p[k]));
      const l = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const dx = (p[0] - q[0]) / l, dy = (p[1] - q[1]) / l, dz = (p[2] - q[2]) / l;
      let x = q[0] + dx * (ZR + 0.05), y = q[1] + dy * (ZR + 0.05), z = q[2] + dz * (ZR + 0.05);
      for (let k = 0; k < 40; k++) { const d = zoneSDF(x, y, z); if (Math.abs(d) < 1e-4) break; x -= dx * d * 0.9; y -= dy * d * 0.9; z -= dz * d * 0.9; }
      const e = 0.004;
      g[0] = zoneSDF(x + e, y, z) - zoneSDF(x - e, y, z); g[1] = zoneSDF(x, y + e, z) - zoneSDF(x, y - e, z); g[2] = zoneSDF(x, y, z + e) - zoneSDF(x, y, z - e);
      const gl = Math.hypot(...g) || 1, nx = g[0] / gl, ny = g[1] / gl, nz = g[2] / gl;
      let o = 0; // cavity occlusion, baked per vertex
      for (const [h, m] of [[0.06, 0.12], [0.16, 0.24], [0.36, 0.3], [0.7, 0.28]]) o += m * Math.max(0, Math.min(1, (h - zoneSDF(x + nx * h, y + ny * h, z + nz * h)) / h));
      P.push(x, y, z); N.push(nx, ny, nz); C.push(1 - 0.62 * o); U.push(u, w);
    };
    if (wa === 2) { // window faces: concentric rings that follow the opening, so its lip is crisp
      const half = sg > 0 ? WINDOW[0] : WINDOW[1], r = sg > 0 ? WINDOW[2] : WINDOW[3], core = half - r, B = [];
      for (let k = 0; k < 4 * n; k++) { const e = k / n | 0, t = (k % n) / n * 2 - 1; B.push([[t, -1], [1, t], [-t, 1], [-1, -t]][e].map(v => v * ZH)); }
      const M = 46;
      for (let m = 0; m <= M; m++) for (let k = 0; k <= 4 * n; k++) {
        const [bx, by] = B[k % (4 * n)], cx = Math.max(-core, Math.min(core, bx)), cy = Math.max(-core, Math.min(core, by)), l = Math.hypot(bx - cx, by - cy);
        const rim = r + 0.16, t = m / 16, at = m <= 16 ? null : rim - 0.34 * (m - 16) / (M - 16);
        const ix = cx + (bx - cx) / l * (at ?? rim), iy = cy + (by - cy) / l * (at ?? rim);
        m <= 16 ? vertex(bx + (ix - bx) * t, by + (iy - by) * t) : vertex(ix, iy);
      }
      const W = 4 * n + 1;
      for (let m = 0; m < M; m++) for (let k = 0; k < 4 * n; k++) { const a = base + m * W + k, b = a + 1, d = a + W, c = d + 1; I.push(a, b, c, a, c, d); }
      continue;
    }
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) vertex((i / n * 2 - 1) * ZH, (j / n * 2 - 1) * ZH);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + 1, d = a + n + 1, c = d + 1; I.push(a, b, c, a, c, d); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('cavity', new THREE.Float32BufferAttribute(C, 1));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setIndex(I);
  return geo;
}
