// ZONE: a soft silicone cube. Whichever cut-out faces up picks the time block.
import * as THREE from 'three';
import { rrect, circle, solid, zoneShell, ZH, ZR } from './geometry.js';
import { studio, microSurface, ghost } from './studio.js';
import { canvasTex, drawIcon } from './icons.js';
import { sfx } from './audio.js';

export const ZONE_FINISH = {
  midnight: { name: 'Midnight Focus', chip: '#474d56', c: 0x454b54, panel: 0x4b4d55 },
  moss: { name: 'Momentum Moss', chip: '#8c9a6c', c: 0x8b9b68, panel: 0x55594a },
  blue: { name: 'Blue Flow', chip: '#a9c2d6', c: 0xa3bfd6, panel: 0x51565f },
  daylight: { name: 'Daylight Clarity', chip: '#eae8e0', c: 0xe6e5df, panel: 0x53545c },
};
// 7x7 pixel type: 5 rows, proportional width, exactly as on the device
const F = { 0: ['111', '101', '101', '101', '111'], 1: ['1', '1', '1', '1', '1'], 2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'], 6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '001', '001', '001'], 8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111'] };
const GLYPH = { chime: ['0001100', '0001010', '0001000', '0001000', '0111000', '0111000', '0000000'], vibrate: ['0000000', '1010101', '1010101', '1010101', '1010101', '1010101', '0000000'], silent: ['1000001', '0100010', '0010100', '0001000', '0010100', '0100010', '1000001'] };
const WIN = 4.68;

export class Zone {
  constructor() {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.tilt.position.y = ZH;
    const cube = this.cube = new THREE.Group(); this.tilt.add(cube);
    this.picks = []; this.presses = []; this.parts = [];
    this.min = { top: 25, right: 60, bottom: 5, left: 10 }; this.side = 'top'; this.running = false; this.left = null; this.up = [0, 1]; this.hourglass = false; this.alert = 'chime'; this.flash = 0; this.shake = 0;
    const part = (o, z) => { this.parts.push({ o, base: o.position.clone(), z }); return o; };
    const add = (g, m, p = cube) => { const o = new THREE.Mesh(g, m); p.add(o); return o; };
    const [n1, r1] = microSurface(512, 1, 1.6, 23); n1.repeat.set(0.35, 0.35); r1.repeat.set(0.35, 0.35);

    this.silicone = studio(new THREE.MeshPhysicalMaterial({ roughness: 0.68, sheen: 0.35, sheenRoughness: 0.55, normalMap: n1, normalScale: new THREE.Vector2(0.09, 0.09), roughnessMap: r1, specularIntensity: 0.75 }), { cavity: true });
    this.siliconeIn = studio(new THREE.MeshPhysicalMaterial({ roughness: 0.75, side: THREE.DoubleSide }));
    const shell = add(zoneShell(), this.silicone);
    add(solid(rrect(4.62, 4.62, 0.86), { z0: -2.68, z1: 2.68, front: 0, back: 0, holes: [rrect(4.5, 4.5, 0.8)] }), this.siliconeIn);

    // window
    const S = this.screen = canvasTex(1024, 1024);
    this.glass = studio(new THREE.MeshPhysicalMaterial({ color: 0x010102, roughness: 0.06, specularIntensity: 0.5, emissive: 0xffffff, emissiveMap: S.t }), { parallax: 0.1, uvPerCm: [1 / WIN, 1 / WIN] });
    part(add(solid(rrect(WIN, WIN, 0.8, 0, 0, 24), { z0: 2.5, z1: 2.915, front: 0.13, back: 0, seg: 8, uv: (x, y) => [x / WIN + 0.5, y / WIN + 0.5] }), this.glass), 3.6);

    // back panel
    this.panel = studio(new THREE.MeshPhysicalMaterial({ roughness: 0.5, normalMap: n1.clone(), normalScale: new THREE.Vector2(0.14, 0.14) }));
    const back = new THREE.Group(); back.rotation.y = Math.PI; cube.add(back); part(back, -2.2);
    const usb = rrect(0.96, 0.36, 0.175, 0, -0.95, 10), slot = rrect(0.92, 0.07, 0.034, 1.12, -1.1, 6), pin = circle(0.06, -1.13, -1.08, 20);
    const at = { play: [-1.13, 1.33], plus: [1.13, 1.33], note: [-1.13, -0.05], heart: [1.13, -0.05] }, r = 0.56;
    add(solid(rrect(4.44, 4.44, 0.75), { z0: 2.2, z1: 2.82, front: 0.03, back: 0, holes: [usb, slot, pin, ...Object.values(at).map(([x, y]) => circle(r + 0.022, x, y, 64))] }), this.panel, back);
    const dark = studio(new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.7 })), steel = studio(new THREE.MeshStandardMaterial({ color: 0xa9acb2, metalness: 0.95, roughness: 0.3 }));
    add(solid(rrect(4.2, 4.2, 0.6), { z0: 2.12, z1: 2.5, front: 0, back: 0 }), dark, back);
    add(solid(rrect(0.96, 0.36, 0.175, 0, -0.95, 10), { z0: 2.4, z1: 2.78, front: 0.01, back: 0, holes: [rrect(0.86, 0.26, 0.125, 0, -0.95, 10)] }), steel, back);
    add(solid(rrect(0.6, 0.07, 0.02, 0, -0.95, 3), { z0: 2.4, z1: 2.72, front: 0, back: 0 }), dark, back);
    const label = canvasTex(1024, 96); label.g.fillStyle = '#b9bbc4'; label.g.font = '700 62px Helvetica, Arial, sans-serif'; label.g.textAlign = 'center'; label.g.textBaseline = 'middle';
    if ('letterSpacing' in label.g) label.g.letterSpacing = '9px'; label.g.fillText('NEW THINGS LAB', 512, 48);
    const lb = add(new THREE.PlaneGeometry(3.4, 0.32), new THREE.MeshBasicMaterial({ map: label.t, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), back); lb.position.set(0, -1.5, 2.824);
    for (const [icon, [x, y]] of Object.entries(at)) {
      const g = new THREE.Group(); g.position.set(x, y, 2.2); back.add(g); part(g, 0); this.parts.at(-1).local = 1.3;
      const cap = new THREE.Group(); g.add(cap);
      const b = canvasTex(512, 512, false); b.g.fillStyle = '#808080'; b.g.fillRect(0, 0, 512, 512); b.g.lineCap = 'butt';
      if (icon === 'play') { const gr = b.g.createRadialGradient(256, 256, 0, 256, 256, 250); gr.addColorStop(0, '#303030'); gr.addColorStop(1, '#a0a0a0'); b.g.fillStyle = gr; b.g.fillRect(0, 0, 512, 512); }
      if (icon === 'plus') { b.g.strokeStyle = '#585858'; b.g.lineWidth = 9; for (let k = -600; k < 900; k += 46) { b.g.beginPath(); b.g.moveTo(-20, k); b.g.lineTo(532, k - 150); b.g.stroke(); } b.g.fillStyle = '#808080'; }
      b.g.shadowColor = '#fff'; b.g.shadowBlur = 5; drawIcon(b.g, icon, 256, 256, 440, '#f4f4f4', 0.045);
      const m = studio(new THREE.MeshPhysicalMaterial({ roughness: 0.46, bumpMap: b.t, bumpScale: 3 })); this.btnMats = [...(this.btnMats ?? []), m];
      add(solid(circle(r, 0, 0, 64), { z0: 0, z1: 0.63, front: 0.03, back: 0, uv: (u, v) => [u / (2 * r) + 0.5, v / (2 * r) + 0.5] }), m, cap);
      this.presses.push(cap.userData.press = { o: cap, travel: 0.1, v: 0, x: 0, down: false, action: icon });
      this.pick(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 0.9, 20).rotateX(Math.PI / 2).translate(0, 0, 0.42), g, icon);
    }

    // internals (illustrative)
    const pcbMat = studio(new THREE.MeshPhysicalMaterial({ color: 0x101317, roughness: 0.4, clearcoat: 0.4 })), green = studio(new THREE.MeshPhysicalMaterial({ color: 0x0c3b2a, roughness: 0.42, clearcoat: 0.5 }));
    const led = new THREE.Group(); cube.add(led); part(led, 2.2);
    add(solid(rrect(4.1, 4.1, 0.5), { z0: 2.2, z1: 2.32, front: 0.01, back: 0.01 }), pcbMat, led);
    const ledMat = this.ledMat = studio(new THREE.MeshStandardMaterial({ color: 0xf2eedd, roughness: 0.4 })), lg = solid(rrect(0.2, 0.2, 0.03, 0, 0, 2), { z0: 2.32, z1: 2.42, front: 0.02, back: 0 });
    for (let i = 0; i < 49; i++) add(lg, ledMat, led).position.set((i % 7 - 3) * 0.424, ((i / 7 | 0) - 3) * 0.424, 0);
    const core = new THREE.Group(); cube.add(core); part(core, -0.2);
    add(solid(rrect(3.9, 3.9, 0.3), { z0: 0.7, z1: 0.86, front: 0.01, back: 0.01 }), green, core);
    for (const [x, y, w, h] of [[-0.8, 0.8, 1, 1], [0.9, 0.9, 0.6, 0.6], [0.8, -0.7, 0.8, 0.5], [-1, -1, 0.5, 0.7]]) add(solid(rrect(w, h, 0.03, x, y, 3), { z0: 0.86, z1: 1, front: 0.015, back: 0 }), dark, core);
    add(solid(rrect(3.4, 2.8, 0.2, 0, 0.3), { z0: -0.9, z1: 0.35, front: 0.14, back: 0.14 }), steel, core);
    const motor = add(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 32), steel, core); motor.rotation.x = Math.PI / 2; motor.position.set(0.9, -1.6, 0);

    this.pick(new THREE.BoxGeometry(6, 6, 6), cube, 'body');
    this.pick(new THREE.BoxGeometry(WIN, WIN, 0.2).translate(0, 0, 2.95), cube, 'screen');
    this.setFinish('midnight'); this.draw();
  }
  pick(geo, parent, action) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); m.visible = false; m.userData = { device: this, action }; parent.add(m); this.picks.push(m); }
  setFinish(k) {
    const f = ZONE_FINISH[this.finish = k]; this.silicone.color.set(f.c); this.siliconeIn.color.set(f.c); this.silicone.sheenColor.set(f.c).lerp(new THREE.Color(1, 1, 1), 0.35);
    this.panel.color.set(f.panel); this.btnMats.forEach(m => m.color.set(f.panel));
  }
  setApart(k) { for (const p of this.parts) p.o.position.set(p.base.x, p.base.y, p.base.z + (p.local ?? p.z) * k); this.apartK = k; }
  setXray(k) { ghost([this.silicone, this.siliconeIn, this.panel, this.glass, ...this.btnMats], k); }

  // ---------- behaviour ----------
  get total() { return this.min[this.side] * 60 + (this.extra ?? 0); }
  remaining() { return this.running ? Math.max(0, (this.end - Date.now()) / 1000 * Zone.speed) : this.left ?? this.total; }
  start() { if (this.left == null) this.left = this.total; this.end = Date.now() + this.left * 1000 / Zone.speed; this.running = true; this.flash = 0; this.draw(); }
  pause() { if (this.running) { this.left = this.remaining(); this.running = false; this.draw(); } }
  toggle() { this.running ? this.pause() : this.start(); }
  act(a) {
    if (a === 'play') this.toggle();
    if (a === 'plus') { if (this.remaining() <= 98 * 60) { if (this.running) this.end += 60000 / Zone.speed; else if (this.left != null) this.left += 60; this.extra = (this.extra ?? 0) + 60; } }
    if (a === 'heart') this.hourglass = !this.hourglass;
    if (a === 'note') { this.alert = { chime: 'vibrate', vibrate: 'silent', silent: 'chime' }[this.alert]; this.glyphUntil = Date.now() + 1100; if (this.alert === 'chime') sfx.chime(); if (this.alert === 'vibrate') { this.shake = 0.35; sfx.buzz(); } }
    this.draw();
  }
  /** Read which face is up; a side starts its block, screen-up pauses. Called after every roll. */
  settle(always = true) {
    const was = this.lying;
    const v = new THREE.Vector3(0, 1, 0).applyQuaternion(this.cube.quaternion.clone().invert());
    const ax = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)], m = ax.indexOf(Math.max(...ax));
    if (m === 2) { this.lying = true; this.pause(); return this.draw(); }
    this.lying = false;
    const side = m === 0 ? (v.x > 0 ? 'right' : 'left') : (v.y > 0 ? 'top' : 'bottom');
    this.up = m === 0 ? [Math.sign(v.x), 0] : [0, Math.sign(v.y)];
    const changed = side !== this.side || was; if (side !== this.side) { this.side = side; this.left = null; this.extra = 0; }
    always || changed || this.running ? this.start() : this.draw();
  }
  tick() {
    if (this.running && this.remaining() <= 0) {
      this.running = false; this.left = null; this.extra = 0; this.flash = Date.now() + 7000;
      if (this.alert === 'chime') sfx.chime(); if (this.alert === 'vibrate') { this.shake = 1.4; sfx.buzz(); }
      this.onDone?.();
    }
    return this.draw();
  }
  status() { return this.running ? `${Math.ceil(this.remaining() / 60)} min` : null; }
  draw(force) {
    const now = Date.now(), rem = this.remaining(), grid = Array.from({ length: 7 }, () => Array(7).fill(0));
    const put = (rows, x, y, v = 1) => rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '1') grid[y + j][x + i] = v; }));
    const dim = !this.running && this.left != null ? 0.45 : 1;
    if (this.glyphUntil > now) put(GLYPH[this.alert], 0, 0);
    else if (this.flash > now) { if ((now / 420 | 0) % 2) grid.forEach(r => r.fill(1)); }
    else if (this.lying && !this.running) put(['111', '111', '111'], 2, 2);
    else if (this.hourglass) { const n = Math.ceil(49 * rem / this.total - 1e-6); for (let k = 0; k < n; k++) grid[6 - (k / 7 | 0)][k % 7] = dim; }
    else { const ds = [...String(Math.min(99, Math.ceil(rem / 60 - 1e-4)))].map(d => F[d]), w = ds.reduce((a, d) => a + d[0].length, ds.length - 1); let x = Math.round((7 - w) / 2); for (const d of ds) { put(d, x, 1, dim); x += d[0].length + 1; } }
    const key = grid.flat().join() + this.up; if (key === this.key && !force) return false; this.key = key;
    const { g, t } = this.screen, s = 1024 / WIN, pitch = 0.424 * s, sz = 0.37 * s; g.shadowBlur = 0; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
    const [ux, uy] = this.up; // content "up" in cube space, so digits always read upright
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      const a = c - 3, b = 3 - r, x = a * uy + b * ux, y = -a * ux + b * uy, px = 512 + x * pitch, py = 512 - y * pitch, v = grid[r][c];
      g.shadowColor = 'rgba(225,235,255,.35)'; g.shadowBlur = v ? 20 : 0; g.fillStyle = v ? `rgba(240,241,243,${v})` : 'rgba(255,255,255,.028)'; g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    }
    t.needsUpdate = true; return true;
  }
}
Zone.speed = 1;
export const cubeRise = (q) => { // height of the cube's centre so its lowest point rests on the desk
  const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements, i = ZH - ZR; return i * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) + ZR;
};
