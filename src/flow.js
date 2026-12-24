// Flow Timer: 106.4 x 71.4 x 21.5 mm metal body, dial, two front buttons, three side buttons, dock.
import * as THREE from 'three';
import { rrect, circle, line, arc, path, solid, knurledDial } from './geometry.js';
import { studio, microSurface } from './studio.js';
import { canvasTex, drawIcon } from './icons.js';
import { sfx } from './audio.js';
import { ghost } from './studio.js';

const W = 10.64, H = 7.14, D = 2.15, R = 1.15, DIAL = [4.03, 2.32], LEAN = -0.24;
const SW = 7.03, SH = 6.24, SX = -1.39, SY = 0.01; // display window
export const FLOW_FINISH = {
  charcoal: { name: 'Charcoal Grey', chip: '#5d575a', body: 0x6d676a, metal: 0.62, rough: 0.52, grain: 0.3, btn: 0x17171a, icon: '#b9bcc4', ring: '#e8542f' },
  black: { name: 'Midnight Black', chip: '#1e1f24', body: 0x25272d, metal: 0.45, rough: 0.46, grain: 0.16, btn: 0x17171a, icon: '#9a9da6', ring: '#7d828e' },
  white: { name: 'Frost White', chip: '#eceef2', body: 0xd9dde3, metal: 0.0, rough: 0.42, grain: 0.1, btn: 0xf06a08, icon: '#fff3e6', ring: '#d9592f' },
};

export class Flow {
  constructor() {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt);
    const body = this.body = new THREE.Group(); body.position.y = 4.47; body.rotation.x = LEAN; this.tilt.add(body);
    this.picks = []; this.presses = []; this.parts = []; this.shells = [];
    const part = (o, x, y, z) => { this.parts.push({ o, base: o.position.clone(), off: new THREE.Vector3(x, y, z) }); return o; };
    this.mode = 'timer'; this.min = { focus: 25, break: 5 }; this.phase = 'focus'; this.left = null; this.running = false; this.loop = false; this.sound = true; this.dialAngle = 0; this.dialShown = 0; this.flash = 0;
    const [n1, r1] = microSurface(512, 1, 2.2, 11), [n2, r2] = microSurface(512, 2, 3, 5);
    this.grain = [n1, r1, n2, r2];
    const rep = (t, k) => { const q = t.clone(); q.repeat.set(k, k); q.needsUpdate = true; return q; };
    const paint = this.paint = studio(new THREE.MeshPhysicalMaterial({ normalMap: rep(n1, 1.0), roughnessMap: rep(r1, 1.0) }));
    const satin = this.satin = studio(new THREE.MeshPhysicalMaterial({ color: 0x0e0e10, roughness: 0.5, normalMap: rep(n2, 0.7), normalScale: new THREE.Vector2(0.09, 0.09) }));
    const dark = studio(new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.8 }));
    this.btnMat = studio(new THREE.MeshPhysicalMaterial({ roughness: 0.55, normalMap: rep(n2, 0.8), normalScale: new THREE.Vector2(0.3, 0.3) }));
    const add = (g, m, p = body) => { const o = new THREE.Mesh(g, m); p.add(o); return o; };

    // ---- front shell, with the dial notch cut from its top-right corner
    const x0 = -W / 2, x1 = W / 2, y0 = -H / 2, y1 = H / 2, nr = 1.31, P = Math.PI;
    const a0 = Math.atan2(Math.sqrt(nr * nr - (3.17 - DIAL[0]) ** 2), 3.17 - DIAL[0]);
    const a1 = Math.atan2(1.49 - DIAL[1], Math.sqrt(nr * nr - (1.49 - DIAL[1]) ** 2)) + 2 * P;
    const ex = DIAL[0] + nr * Math.cos(a1), sy = DIAL[1] + nr * Math.sin(a0);
    const front = path([
      line(3.17, y1, x0 + R, y1), arc(x0 + R, y1 - R, R, P / 2, P), line(x0, y1 - R, x0, y0 + R), arc(x0 + R, y0 + R, R, P, P * 1.5),
      line(x0 + R, y0, x1 - R, y0), arc(x1 - R, y0 + R, R, P * 1.5, P * 2), line(x1, y0 + R, x1, 1.49), line(x1, 1.49, ex, 1.49),
      { ...arc(DIAL[0], DIAL[1], nr, a1, a0, 60) }, line(3.17, sy, 3.17, y1),
    ], [0, 0, 0, 0, 0, 0, 0.09, 0.07, 0.07, 0.09]);
    const win = rrect(SW, SH, 0.86, SX, SY, 24), pill = rrect(1.4, 2.86, 0.7, 3.68, -0.99, 28);
    // hollow out the front shell behind the bezel by using a thin face plus a side wall
    part(add(solid(front, { z0: 0, z1: D / 2, front: 0.07, back: 0, holes: [win, pill] }), paint), 0, 0, 2.6);
    part(add(solid(rrect(1.6, 3.06, 0.8, 3.68, -0.99, 24), { z0: 0.8, z1: D / 2 - 0.1, front: 0, back: 0 }), paint), 0, 0, 2.6);
    const rear = new THREE.Group(); body.add(rear); part(rear, 0, 0, -2.4);
    add(solid(rrect(W, H, R, 0, 0, 24), { z0: -D / 2, z1: 0.004, front: 0.05, back: 0.12, holes: [rrect(W - 0.5, H - 0.5, 0.92, 0, 0, 20)] }), paint, rear);
    add(solid(rrect(W - 0.44, H - 0.44, 0.94), { z0: -D / 2 + 0.03, z1: -0.92, front: 0, back: 0 }), satin, rear);
    add(solid(rrect(3.3, 3.0, 1.14, W / 2 - 1.66, H / 2 - 1.51), { z0: -0.12, z1: 0.002, front: 0, back: 0 }), paint, rear);
    // internals (illustrative: seen in X-ray and Apart)
    const pcbMat = studio(new THREE.MeshPhysicalMaterial({ color: 0x0c3b2a, roughness: 0.42, clearcoat: 0.5 })), chip = studio(new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.6 }));
    const steel = studio(new THREE.MeshStandardMaterial({ color: 0xb9bcc2, metalness: 0.9, roughness: 0.32 })), gold = studio(new THREE.MeshStandardMaterial({ color: 0xd8a94a, metalness: 1, roughness: 0.3 }));
    const pcb = new THREE.Group(); body.add(pcb); part(pcb, 0, 0, 0.2);
    add(solid(rrect(W - 1.1, H - 1.0, 0.7), { z0: -0.34, z1: -0.2, front: 0.01, back: 0.01, holes: [circle(0.12, -4.3, 2.6, 20), circle(0.12, -4.3, -2.6, 20), circle(0.12, 4.3, -2.6, 20)] }), pcbMat, pcb);
    for (const [x, y, w, h] of [[-2.6, 1.2, 1.3, 1.3], [-0.4, 1.4, 0.7, 0.9], [-0.5, -1.2, 1.0, 0.6], [1.3, -0.4, 0.5, 0.5], [-3.2, -1.4, 0.8, 0.5], [1.2, 1.9, 0.9, 0.35]]) add(solid(rrect(w, h, 0.03, x, y, 3), { z0: -0.2, z1: -0.07, front: 0.015, back: 0 }), chip, pcb);
    for (let i = 0; i < 26; i++) add(solid(rrect(0.16, 0.09, 0.01, -3.9 + (i * 1.37) % 6.6, -2.4 + (i * 0.93) % 4.7, 2), { z0: -0.2, z1: -0.13, front: 0, back: 0 }), i % 3 ? steel : gold, pcb);
    add(solid(circle(0.5, DIAL[0], DIAL[1], 32), { z0: -0.2, z1: 0.0, front: 0.03, back: 0 }), steel, pcb);
    const cell = part(add(solid(rrect(5.4, 3.6, 0.18, -1, 0), { z0: -0.86, z1: -0.4, front: 0.1, back: 0.1 }), steel), 0, 0, -1.0);
    this.inner = [pcb, cell];

    // ---- display
    const S = this.screen = canvasTex(1560, 1384);
    const glassMat = this.glass = studio(new THREE.MeshPhysicalMaterial({ color: 0x010102, roughness: 0.07, specularIntensity: 0.4, emissive: 0xffffff, emissiveMap: S.t, emissiveIntensity: 1 }), { parallax: 0.09, uvPerCm: [1 / SW, 1 / SH] });
    this.glassMesh = part(add(solid(rrect(SW + 0.1, SH + 0.1, 0.9, SX, SY, 24), { z0: 0.6, z1: D / 2 - 0.035, front: 0.02, back: 0, uv: (x, y) => [(x - SX) / SW + 0.5, (y - SY) / SH + 0.5] }), glassMat), 0, 0, 5);

    // ---- front buttons
    this.iconMats = [];
    const button = (r, icon, pos, rotY, action, travel, mat = this.btnMat) => {
      const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = rotY; body.add(g); part(g, rotY ? -1.6 : 0, 0, rotY ? 0 : 4.6);
      const well = add(solid(circle(r + 0.045), { z0: -0.2, z1: 0.005, front: 0, back: 0 }), dark, g); well.renderOrder = 0;
      const cap = new THREE.Group(); g.add(cap); add(solid(circle(r), { z0: -0.2, z1: 0.1, front: 0.045, back: 0 }), mat, cap);
      const t = canvasTex(256, 256); const im = new THREE.MeshBasicMaterial({ map: t.t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
      const ic = add(new THREE.PlaneGeometry(r * 1.9, r * 1.9), im, cap); ic.position.z = 0.104; this.iconMats.push({ t, icon, im, side: rotY !== 0 });
      this.pick(new THREE.CylinderGeometry(r * 1.08, r * 1.08, 0.5, 20).rotateX(P / 2), g, action);
      this.presses.push(cap.userData.press = { o: cap, travel, v: 0, x: 0, down: false, action });
      return cap;
    };
    button(0.575, 'reset', [3.68, -0.25, D / 2 - 0.09], 0, 'reset', 0.09);
    this.loopBtn = button(0.575, 'loop', [3.68, -1.73, D / 2 - 0.09], 0, 'loop', 0.09);
    const sideMat = this.satin;
    button(0.41, 'updown', [-W / 2 + 0.07, 0.95, 0], -P / 2, 'swap', 0.06, sideMat);
    button(0.41, 'clock', [-W / 2 + 0.07, -0.22, 0], -P / 2, 'clock', 0.06, sideMat);
    button(0.41, 'gear', [-W / 2 + 0.07, -1.39, 0], -P / 2, 'sound', 0.06, sideMat);
    // USB-C slot on the right flank
    const usb = add(solid(rrect(0.32, 0.92, 0.155), { z0: -0.1, z1: 0.006, front: 0, back: 0 }), dark); usb.position.set(W / 2, -1.75, -0.1); usb.rotation.y = P / 2; part(usb, 0, 0, -2.4);

    // ---- dial
    const dial = this.dial = new THREE.Group(); const dialMount = new THREE.Group(); dialMount.position.set(DIAL[0], DIAL[1], 0); body.add(dialMount); dialMount.add(dial); dial.position.z = 0.02; part(dialMount, 0, 0, 5.4);
    const dialMat = studio(new THREE.MeshPhysicalMaterial({ color: 0x131315, roughness: 0.38, metalness: 0.35 }));
    add(knurledDial(), dialMat, dial);
    const face = this.dialFace = canvasTex(1024, 1024);
    const faceMat = studio(new THREE.MeshPhysicalMaterial({ map: face.t, roughness: 0.56, normalMap: rep(n1, 1), normalScale: new THREE.Vector2(0.18, 0.18) }));
    faceMat.normalMap.repeat.set(2, 2);
    const f = add(new THREE.CircleGeometry(1.1, 96), faceMat, dial); f.position.z = 1.3;
    this.presses.push(dial.userData.press = { o: dial, base: 0.02, travel: 0.09, v: 0, x: 0, down: false, action: 'dial' });
    this.pick(new THREE.CylinderGeometry(1.24, 1.24, 1.4, 32).rotateX(P / 2).translate(0, 0, 0.66), dial, 'dial');

    // ---- magnetic dock: cradle that follows the body's lower contour, backrest, foot
    const cx = 5.36, g0 = R + 0.03, top = -3.07, iy = y0 + R, ang = Math.asin((iy - top) / g0);
    const cradle = solid(path([
      line(-cx, -5.3, cx, -5.3), line(cx, -5.3, cx, top), line(cx, top, x1 - R + g0 * Math.cos(ang), top),
      arc(x1 - R, iy, g0, 2 * P - ang, 1.5 * P), line(x1 - R, iy - g0, x0 + R, iy - g0), arc(x0 + R, iy, g0, 1.5 * P, P + ang),
      line(x0 + R - g0 * Math.cos(ang), top, -cx, top), line(-cx, top, -cx, -5.3),
    ], [0.12, 0.05, 0.03, 0, 0, 0.03, 0.05, 0.12]), { z0: -1.2, z1: 1.13, front: 0.07, back: 0.05 });
    const dock = new THREE.Group(); this.tilt.add(dock);
    // bake the lean, then flatten whatever would sit below the desk
    cradle.applyMatrix4(new THREE.Matrix4().makeRotationX(LEAN).setPosition(0, 4.47, 0));
    const cp = cradle.attributes.position; for (let i = 0; i < cp.count; i++) if (cp.getY(i) < 0.03) cp.setY(i, 0.03);
    add(cradle, satin, dock);
    const slab = add(solid(rrect(2 * cx, 4.7, 0.3), { z0: 0.02, z1: 0.94, front: 0.12, back: 0.04 }), satin, dock); slab.rotation.x = -P / 2; slab.position.z = -1.1;
    // one clean rubber foot across the whole underside
    const foot = add(solid(rrect(10.5, 5.35, 0.3, 0, 0.62), { z0: 0, z1: 0.08, front: 0, back: 0.02 }), studio(new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.85 })), dock); foot.rotation.x = -P / 2;
    add(solid(rrect(10.4, 5.3, 0.55, 0, -1.55), { z0: -1.5, z1: -1.13, front: 0.06, back: 0.1 }), satin, dock).applyMatrix4(new THREE.Matrix4().makeRotationX(LEAN).setPosition(0, 4.47, 0));
    for (const x of [-0.25, 0.25]) { const pin = add(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 16), new THREE.MeshStandardMaterial({ color: 0xd8a94a, metalness: 1, roughness: 0.25 })); pin.position.set(x, y0 - 0.04, 0); }

    this.pick(new THREE.BoxGeometry(W, H, D), body, 'body');
    this.pick(new THREE.BoxGeometry(2 * cx, 1.6, 5.6).translate(0, 0.8, -0.65), this.tilt, 'body');
    this.lift = { o: body, k: 1.9 };
    this.setFinish('charcoal'); this.draw();
  }
  pick(geo, parent, action) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); m.visible = false; m.userData = { device: this, action }; parent.add(m); this.picks.push(m); }
  setFinish(k) {
    const f = FLOW_FINISH[this.finish = k];
    this.paint.color.set(f.body); this.paint.metalness = f.metal; this.paint.roughness = f.rough; this.paint.normalScale.setScalar(f.grain);
    this.btnMat.color.set(f.btn); this.drawIcons();
    const { g, t } = this.dialFace; g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = f.ring; g.lineWidth = 34; g.beginPath(); g.arc(512, 512, 448, 0, 7); g.stroke(); t.needsUpdate = true;
  }
  drawIcons() {
    const f = FLOW_FINISH[this.finish];
    for (const { t, icon, side } of this.iconMats) {
      t.g.clearRect(0, 0, 256, 256);
      const lit = icon === 'loop' && this.loop;
      drawIcon(t.g, icon, 128, 128, side ? 262 : 218, lit ? '#ffffff' : side ? '#a9adb8' : f.icon, side ? 0.06 : 0.066); t.t.needsUpdate = true;
    }
  }
  setApart(k) { for (const p of this.parts) p.o.position.copy(p.base).addScaledVector(p.off, k); this.body.position.y = 4.47 + 1.5 * k; }
  setXray(k) { ghost([this.paint, this.satin, this.btnMat, this.glass], k); }
  // ---------- behaviour ----------
  get total() { return this.min[this.phase] * 60; }
  act(a) {
    if (a === 'dial') return this.toggle();
    if (a === 'reset') { if (this.mode === 'clock') this.mode = 'timer'; this.running = false; this.left = null; this.flash = 0; }
    if (a === 'loop') { this.loop = !this.loop; this.drawIcons(); }
    if (a === 'swap') { if (this.mode === 'clock') this.mode = 'timer'; else { this.running = false; this.left = null; this.phase = this.phase === 'focus' ? 'break' : 'focus'; } }
    if (a === 'clock') this.mode = this.mode === 'clock' ? 'timer' : 'clock';
    if (a === 'sound') { this.sound = !this.sound; if (this.sound) setTimeout(() => sfx.detent(), 90); }
    this.draw();
  }
  toggle() {
    if (this.mode === 'clock') { this.mode = 'timer'; return this.draw(); }
    this.flash = 0;
    if (this.running) { this.left = this.remaining(); this.running = false; }
    else { if (this.left == null) this.left = this.total; this.end = Date.now() + this.left * 1000 / Flow.speed; this.running = true; }
    this.draw();
  }
  remaining() { return this.running ? Math.max(0, (this.end - Date.now()) / 1000 * Flow.speed) : this.left ?? this.total; }
  step(n) { // one detent = one minute
    if (this.mode === 'clock') return;
    if (this.left != null) { const v = THREE.MathUtils.clamp(this.remaining() + n * 60, 60, 99 * 60); this.left = v; if (this.running) this.end = Date.now() + v * 1000 / Flow.speed; }
    else this.min[this.phase] = THREE.MathUtils.clamp(this.min[this.phase] + n, 1, 99);
    this.draw();
  }
  tick() {
    if (this.running && this.remaining() <= 0) {
      if (this.sound) sfx.tones();
      this.phase = this.phase === 'focus' ? 'break' : 'focus'; this.left = null; this.running = false; this.flash = Date.now() + 4000;
      if (this.loop) { this.left = this.total; this.end = Date.now() + this.left * 1000 / Flow.speed; this.running = true; }
      this.onDone?.();
    }
    return this.draw();
  }
  status() { if (!this.running) return null; const s = Math.ceil(this.remaining()); return `${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} ${this.phase === 'focus' ? 'Focus' : 'Break'}`; }
  draw(force) {
    const fmt = s => { s = Math.ceil(s - 1e-3); return [s / 60 | 0, s % 60]; }, now = new Date();
    const rows = this.mode === 'clock'
      ? [['TIME', now.getHours(), now.getMinutes(), now.getSeconds() % 2 === 0], ['DATE', now.getMonth() + 1, now.getDate(), null]]
      : ['focus', 'break'].map(p => { const [m, s] = fmt(p === this.phase ? this.remaining() : this.min[p] * 60); return [p.toUpperCase(), m, s, p !== this.phase || !this.running || s % 2 === 0]; });
    const hide = this.flash > Date.now() && (Date.now() / 350 | 0) % 2;
    const key = JSON.stringify([rows, this.phase, this.mode, this.sound, this.loop, hide]); if (key === this.key && !force) return false; this.key = key;
    const { g, t } = this.screen; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, 1560, 1384); g.scale(2, 2);
    const on = '#f1f0e9';
    rows.forEach(([label, a, b, colon], i) => {
      const y = i * 319, act = this.mode === 'clock' ? i === 0 : (i === 0) === (this.phase === 'focus');
      g.fillStyle = on; g.font = '600 26px FlowLabel, Poppins, "Avenir Next", sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(label, 56, 68 + y);
      if (act && this.mode !== 'clock') { const lx = 56 + g.measureText(label).width + 33; g.beginPath(); g.moveTo(lx, 52 + y); g.lineTo(lx + 8, 66 + y); g.lineTo(lx - 8, 66 + y); g.closePath(); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = on; g.stroke(); g.fill(); }
      const digs = [a / 10 | 0, a % 10, b / 10 | 0, b % 10];
      [99, 243, 417, 562].forEach((x, k) => this.digit(g, x, 97 + y, (hide && act) ? -1 : (k === 0 && digs[0] === 0 && this.mode === 'clock') ? -1 : digs[k], on));
      if (colon === null) { g.fillStyle = on; g.fillRect(383, 211 + y, 18, 8); }
      else for (const cy of [187, 240]) { g.fillStyle = colon && !(hide && act) ? on : 'rgba(255,255,255,.02)'; g.beginPath(); g.arc(391, cy + y, 9, 0, 7); g.fill(); }
    });
    // speaker, and the flow-mode mark
    g.save(); g.translate(726, 259); g.fillStyle = g.strokeStyle = this.sound ? on : 'rgba(255,255,255,.16)'; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-10, -5); g.lineTo(-4, -5); g.lineTo(5, -12); g.lineTo(5, 12); g.lineTo(-4, 5); g.lineTo(-10, 5); g.closePath(); g.fill(); g.beginPath(); g.arc(6, 0, 7, -0.9, 0.9); g.stroke();
    if (!this.sound) { g.strokeStyle = on; g.beginPath(); g.moveTo(-12, -13); g.lineTo(14, 13); g.stroke(); } g.restore();
    if (this.loop) drawIcon(g, 'loop', 726, 578, 46, on, 0.09);
    t.needsUpdate = true; return true;
  }
  digit(g, x, y, d, on) {
    const S = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'][d] ?? '0000000';
    const poly = [
      [[16, 0], [106, 0], [97, 16], [24, 16]], [[122, 15], [122, 102], [105, 88], [105, 28]], [[122, 128], [122, 215], [105, 202], [105, 142]],
      [[24, 214], [97, 214], [106, 230], [16, 230]], [[0, 128], [17, 142], [17, 202], [0, 215]], [[0, 15], [17, 28], [17, 88], [0, 102]], [[18, 120], [26, 112], [97, 112], [104, 120], [97, 127], [26, 127]]];
    poly.forEach((p, i) => {
      const lit = S[i] === '1'; g.save(); g.translate(x, y); g.fillStyle = lit ? on : 'rgba(255,255,255,.018)';
      if (lit) { g.shadowColor = 'rgba(235,240,255,.30)'; g.shadowBlur = 22; }
      g.beginPath(); p.forEach(([a, b], k) => k ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fill(); g.restore();
    });
  }
}
Flow.speed = 1;
