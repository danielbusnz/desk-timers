import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { U, makeStage, makeEnvironment } from './studio.js';
import { Flow, FLOW_FINISH } from './flow.js';
import { Zone, ZONE_FINISH, cubeRise } from './zone.js';
import { sfx, audio, unlock } from './audio.js';

const $ = s => document.querySelector(s), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp;
const params = new URLSearchParams(location.search);
Flow.speed = Zone.speed = +params.get('speed') || 1; // ?speed=60 runs an hour in a minute

// ---------- renderer, camera ----------
const canvas = $('#view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('#fault').hidden = false; throw e; }
renderer.toneMapping = THREE.CustomToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 1, 700);
const key = new THREE.DirectionalLight(0xfff6ea, 2.2); key.position.copy(U.uKeyDir.value).multiplyScalar(30); scene.add(key);
scene.add(makeStage()); scene.environment = makeEnvironment(renderer);

const flow = new Flow(), zone = new Zone(); scene.add(flow.root, zone.root);
const devices = { flow, zone };
const spring = () => ({ pos: new V3(), to: new V3(), vel: new V3(), yaw: 0, yawTo: 0, lift: 0, liftTo: 0, tx: 0, tz: 0, q: new THREE.Quaternion(), qTo: new THREE.Quaternion(), land: false });
flow.m = spring(); zone.m = spring();
// each device turns about its own centre; the box is used to keep it clear of the desk
const boxOf = (x0, x1, y0, y1, z0, z1) => [x0, x1].flatMap(x => [y0, y1].flatMap(y => [z0, z1].map(z => new V3(x, y, z))));
flow.m.c = new V3(0, 4, -0.4); flow.m.box = boxOf(-5.36, 5.36, 0, 8.2, -3.45, 2.2); flow.m.base = new V3();
zone.m.c = new V3(0, 3, 0); zone.m.box = boxOf(-2.75, 2.75, 0.25, 5.75, -2.75, 2.75); zone.m.base = new V3(0, 3, 0);
const ONE = new THREE.Quaternion(), floating = d => d.m.qTo.angleTo(ONE) > 0.03;
let mode = 'turn';
function spin(d, dx, dy) { // screen-space drag -> rotation about the viewer's axes
  const inv = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -d.m.yaw);
  const up = new V3(0, 1, 0).applyQuaternion(camera.quaternion).applyQuaternion(inv), right = new V3(1, 0, 0).applyQuaternion(camera.quaternion).applyQuaternion(inv);
  d.m.qTo.premultiply(new THREE.Quaternion().setFromAxisAngle(up, dx * 0.009)).premultiply(new THREE.Quaternion().setFromAxisAngle(right, dy * 0.009)).normalize(); d.m.land = false;
}
function setDown(d) {
  const m = d.m; if (!floating(d) && m.q.angleTo(ONE) < 0.03) return;
  if (d === zone) { // come to rest on whichever face is nearest
    const R = m.q.clone().multiply(zone.cube.quaternion), up = new V3(0, 1, 0);
    const best = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].flatMap(a => [new V3(...a), new V3(...a).negate()]).map(a => a.applyQuaternion(R)).sort((a, b) => b.y - a.y)[0];
    const flat = new THREE.Quaternion().setFromUnitVectors(best, up).multiply(R);
    const side = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => new V3(...a).applyQuaternion(flat)).sort((a, b) => Math.abs(a.y) - Math.abs(b.y))[0];
    let th = Math.atan2(-side.z, side.x); th -= Math.round(th / (Math.PI / 2)) * Math.PI / 2;
    const un = new THREE.Quaternion().setFromAxisAngle(up, -th), S = snap(un.clone().multiply(flat));
    m.q.copy(un.multiply(R).multiply(S.clone().invert())); zone.cube.quaternion.copy(S); m.yaw += th; m.yawTo = m.yaw;
  }
  m.qTo.identity(); m.land = true; wake(2500);
}

// ---------- pointer: grab devices, press buttons, turn the dial; empty space orbits ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hitP = new V3();
let grab = null, dirtyUntil = 0, active = flow;
const wake = (ms = 700) => { dirtyUntil = Math.max(dirtyUntil, performance.now() + ms); };
const aim = e => { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, camera); };
function pickAt(e) { aim(e); const list = Object.values(devices).filter(d => d.root.visible).flatMap(d => d.picks); return ray.intersectObjects(list, false)[0]; }
const dialAngle = e => { const c = flow.dial.getWorldPosition(new V3()).project(camera); return Math.atan2(e.clientY - (1 - c.y) / 2 * innerHeight, e.clientX - (c.x + 1) / 2 * innerWidth); };
const press = (d, a, down) => d.presses.forEach(p => { if (p.action === a) p.down = down; });

canvas.addEventListener('pointerdown', e => {
  unlock(); wake(); const h = pickAt(e);
  if (!h || grab || e.button === 2 && h.object.userData.action !== 'body') { return; }
  controls.enabled = false; canvas.setPointerCapture(e.pointerId);
  const { device: d, action: a } = h.object.userData; setActive(d);
  grab = { id: e.pointerId, d, a, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, trail: [] };
  if (a === 'body' || a === 'screen') {
    plane.set(new V3(0, 1, 0), -h.point.y); grab.off = d.m.to.clone().sub(h.point); grab.turn = (mode === 'turn') !== (e.shiftKey || e.button === 2); grab.rest = !floating(d) && !d.m.land; grab.lx = e.clientX; grab.ly = e.clientY;
  } else { press(d, a, true); if (a === 'dial') { grab.ang = dialAngle(e); grab.acc = 0; } else sfx.press(); }
}, true);
canvas.addEventListener('pointermove', e => {
  if (!grab) { const h = e.pointerType === 'mouse' && !e.buttons && pickAt(e); canvas.style.cursor = h ? { body: 'grab', screen: h.object.userData.device === zone ? 'pointer' : 'grab', dial: 'pointer' }[h.object.userData.action] ?? 'pointer' : ''; return; }
  if (e.pointerId !== grab.id) return; wake();
  const g = grab; g.moved = Math.max(g.moved, Math.hypot(e.clientX - g.x, e.clientY - g.y));
  if (g.a === 'dial') {
    const a = dialAngle(e); let da = a - g.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; g.ang = a;
    if (g.moved > 5) { press(flow, 'dial', false); g.acc += da; flow.dialAngle += da; const D = Math.PI / 15; while (Math.abs(g.acc) >= D) { const s = Math.sign(g.acc); g.acc -= s * D; flow.step(s); sfx.detent(); } }
  } else if ((g.a === 'body' || g.a === 'screen') && g.moved > 4) {
    canvas.style.cursor = 'grabbing';
    if (g.turn) { const dx = e.clientX - g.lx, dy = e.clientY - g.ly; g.lx = e.clientX; g.ly = e.clientY; spin(g.d, dx, dy); g.trail.push([performance.now(), dx, dy]); if (g.trail.length > 6) g.trail.shift(); return; }
    aim(e); if (ray.ray.intersectPlane(plane, hitP)) {
      const p = hitP.clone().add(g.off); p.y = 0; if (p.length() > 17) p.setLength(17);
      g.d.m.to.copy(p); g.d.m.liftTo = 0.55; g.trail.push([performance.now(), e.clientX, e.clientY]); if (g.trail.length > 8) g.trail.shift();
    }
  }
}, true);
const end = e => {
  if (!grab || e.pointerId !== grab.id) return; const g = grab; grab = null; controls.enabled = true; wake(1500); canvas.style.cursor = '';
  if (g.a === 'body' || g.a === 'screen') {
    g.d.m.liftTo = 0; const dt = performance.now() - g.t;
    if (g.moved < 5) { if (g.a === 'screen' && g.d === zone) { sfx.tap(); zone.toggle(); sync(); } return; }
    const flick = e.type === 'pointerup' && g.d === zone && dt < 260 && g.moved > 34 && (!g.turn || g.rest);
    if (g.turn && !flick) { // carry a little momentum, then hold the pose
      const t = performance.now(), late = g.trail.filter(p => t - p[0] < 90), k = late.length ? 0.9 : 0; spin(g.d, k * late.reduce((a, p) => a + p[1], 0), k * late.reduce((a, p) => a + p[2], 0));
      if (g.d.m.qTo.angleTo(ONE) < 0.12) setDown(g.d); if (g.moved > 40) did('turn');
    }
    if (flick) { // a quick flick rolls the cube
      if (g.turn) zone.m.qTo.identity();
      const dx = e.clientX - g.x, dy = e.clientY - g.y; if (!g.turn) zone.m.to.copy(zone.m.pos.clone().lerp(zone.m.to, 0.25));
      roll(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'front' : 'back'));
    }
  } else {
    press(g.d, g.a, false); if (e.type !== 'pointerup') return; if (g.a === 'dial') did('dial');
    if (g.a === 'dial') { if (g.moved <= 5) { sfx.press(); flow.act('dial'); } } else { sfx.release(); const h = pickAt(e); if (h?.object.userData.action === g.a) g.d.act(g.a); }
  }
  sync();
};
canvas.addEventListener('pointerup', end, true); canvas.addEventListener('pointercancel', end, true);
canvas.addEventListener('contextmenu', e => e.preventDefault());
let wheelAcc = 0;
canvas.addEventListener('wheel', e => {
  const h = pickAt(e); wake(); if (h?.object.userData.action !== 'dial') return;
  e.preventDefault(); e.stopImmediatePropagation(); wheelAcc -= e.deltaY; const s = Math.trunc(wheelAcc / 24); if (s) { wheelAcc -= s * 24; turnDial(clamp(s, -3, 3)); }
}, { capture: true, passive: false });
canvas.addEventListener('dblclick', e => { const h = pickAt(e); if (h?.object.userData.action === 'body') { const d = h.object.userData.device; floating(d) || d.m.land ? setDown(d) : d.m.yawTo += Math.PI; wake(1500); sync(); } });
function turnDial(s) { flow.dialAngle += s * Math.PI / 15; flow.step(s); sfx.detent(); wake(); sync(); }

const controls = new OrbitControls(camera, canvas); // registered after the handlers above, so they win
Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, minPolarAngle: 0.15, maxPolarAngle: 1.52, minDistance: 17, maxDistance: 80, rotateSpeed: 0.75 });
controls.addEventListener('change', () => wake(200));

// ---------- rolling the cube ----------
let rolling = null;
function roll(dir) {
  if (rolling || !zone.root.visible) return;
  setActive(zone); wake(2500); setDown(zone); zone.m.land = false;
  // directions are relative to the viewer, snapped to the cube's own edges
  const right = new V3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize(), toward = new V3(right.z, 0, -right.x).negate();
  const want = { right: toward.clone().negate(), left: toward.clone(), front: right.clone(), back: right.clone().negate() }[dir];
  const inv = zone.root.quaternion.clone().invert(); want.applyQuaternion(inv);
  const axis = Math.abs(want.x) > Math.abs(want.z) ? new V3(Math.sign(want.x), 0, 0) : new V3(0, 0, Math.sign(want.z));
  zone.pause(); rolling = { t: 0, from: zone.cube.quaternion.clone(), axis };
}
function snap(q) { // clean up drift to an exact 90-degree orientation
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q), e = m.elements; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] = Math.round(e[i]); return q.setFromRotationMatrix(m);
}

// ---------- interface ----------
let shown = 'both', view = 'whole', xray = 0, apart = 0, night = 0, nightTo = 0;
const setActive = d => { if (active !== d) { active = d; sync(); } };
const ACTIONS = {
  flow: [['start', 'Start', () => flow.act('dial')], ['reset', 'Reset', () => flow.act('reset')], ['minus', '−', () => turnDial(-1), 'One minute less'], ['plus', '+', () => turnDial(1), 'One minute more'], ['swap', 'Break', () => flow.act('swap')], ['loop', 'Flow mode', () => flow.act('loop')], ['clock', 'Clock', () => flow.act('clock')]],
  zone: [['start', 'Start', () => zone.act('play')], ['left', '↺', () => roll('left'), 'Roll left'], ['right', '↻', () => roll('right'), 'Roll right'], ['face', 'Screen up', () => roll(zone.lying ? 'front' : 'back')], ['turn', 'Turn round', () => { zone.m.yawTo += Math.PI; }], ['plus', '+1 min', () => zone.act('plus')], ['glass', 'Hourglass', () => zone.act('heart')]],
};
let built = '', near = null;
function sync() {
  giveRoom();
  const id = active === flow ? 'flow' : 'zone', box = $('#acts');
  if (built !== id) {
    built = id; box.replaceChildren(...ACTIONS[id].map(([k, t, fn, title]) => { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.onclick = () => { unlock(); sfx.tap(0.6); fn(); wake(1500); sync(); }; return b; }));
    const F = id === 'flow' ? FLOW_FINISH : ZONE_FINISH;
    $('#chips').replaceChildren(...Object.entries(F).map(([k, f]) => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.f = k; b.title = f.name; b.setAttribute('aria-label', f.name); b.style.setProperty('--c', f.chip); b.onclick = () => { active.setFinish(k); wake(); sync(); }; return b; }));
  }
  const b = k => box.querySelector(`[data-k=${k}]`), on = (k, v) => b(k).setAttribute('aria-pressed', v);
  b('start').textContent = active.running ? 'Pause' : active.left != null ? 'Resume' : 'Start';
  if (id === 'flow') { b('swap').textContent = flow.phase === 'focus' ? 'Break' : 'Focus'; on('loop', flow.loop); on('clock', flow.mode === 'clock'); }
  else { on('glass', zone.hourglass); b('face').textContent = zone.lying ? 'Stand up' : 'Screen up'; }
  document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.f === active.finish));
  document.querySelectorAll('[data-view]').forEach(c => c.setAttribute('aria-pressed', c.dataset.view === view));
  document.querySelectorAll('[data-show]').forEach(c => c.setAttribute('aria-current', c.dataset.show === shown));
  document.querySelectorAll('[data-mode]').forEach(c => c.setAttribute('aria-pressed', c.dataset.mode === mode)); $('#down').disabled = !floating(active);
  $('#sound').setAttribute('aria-pressed', audio.on); $('#lamp').setAttribute('aria-pressed', nightTo === 0);
}
function show(which, instant) {
  for (const d of [flow, zone]) setDown(d); near = null;
  shown = which; active = which === 'zone' ? zone : which === 'flow' ? flow : active;
  const both = which === 'both';
  flow.root.visible = which !== 'zone'; zone.root.visible = which !== 'flow';
  flow.m.to.set(both ? -4.7 : 0, 0, 0); zone.m.to.set(both ? 6 : 0, 0, both ? 0.9 : 0);
  flow.m.yawTo = Math.round(flow.m.yawTo / (2 * Math.PI)) * 2 * Math.PI + (both ? 0.2 : -0.42); zone.m.yawTo = Math.round(zone.m.yawTo / (2 * Math.PI)) * 2 * Math.PI + (both ? -0.42 : -0.5);
  if (instant) for (const d of [flow, zone]) { d.m.pos.copy(d.m.to); d.m.yaw = d.m.yawTo; }
  frame(instant); sync(); wake(2500);
}
let camTo = null;
function frame(instant) {
  const w = (shown === 'both' ? 23 : shown === 'flow' ? 14.5 : 11) * (view === 'apart' ? 1.35 : 1), h = (shown === 'zone' ? 9.4 : 11.4) * (view === 'apart' ? 1.25 : 1);
  const t = Math.tan(camera.fov * Math.PI / 360), dist = Math.max(h / 2 / t / 0.78, w / 2 / t / camera.aspect / 0.92) + 3;
  const target = new V3(0, shown === 'zone' ? 2.5 : 3.5, 0), dir = new V3(0, 0.36, 1).normalize();
  controls.maxDistance = Math.max(80, dist * 1.4);
  if (instant) { controls.target.copy(target); camera.position.copy(target).addScaledVector(dir, dist); controls.update(); } else camTo = { p: target.clone().addScaledVector(dir, dist), t: target, k: 0 };
}
controls.addEventListener('start', () => { camTo = null; });
// step back while the Flow Timer is held up, return once it is down
function giveRoom() {
  const up = flow.root.visible && floating(flow); if (up === !!near) return;
  const dir = camera.position.clone().sub(controls.target), d = dir.length(); dir.normalize();
  if (up) near = { d, y: controls.target.y };
  const need = 15.5 / 2 / Math.tan(camera.fov * Math.PI / 360) / 0.78, t = controls.target.clone().setY(up ? 5.6 : near.y), dist = up ? Math.max(d, need) : near.d;
  if (!up) near = null; camTo = { p: t.clone().addScaledVector(dir, dist), t, k: 0 };
}
const setView = v => { view = v; frame(); wake(2500); sync(); };
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
document.querySelectorAll('[data-show]').forEach(b => b.onclick = () => show(b.dataset.show));
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; sync(); });
$('#down').onclick = () => { unlock(); setDown(active); sync(); };
$('#sound').onclick = () => { audio.on = !audio.on; if (audio.on) { unlock(); sfx.detent(); } sync(); };
$('#lamp').onclick = () => { nightTo = nightTo ? 0 : 1; unlock(); sfx.press(); wake(2500); sync(); };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Escape' && tip >= 0) return setTip(TIPS.length); const onBtn = e.target.closest?.('button');
  const k = { ArrowLeft: () => roll('left'), ArrowRight: () => roll('right'), ArrowUp: () => roll('back'), ArrowDown: () => roll('front'), ' ': onBtn ? null : () => active.toggle(), 1: () => setView('whole'), 2: () => setView('xray'), 3: () => setView('apart'), l: () => $('#lamp').click(), s: () => $('#sound').click(), r: () => { mode = 'turn'; }, m: () => { mode = 'move'; }, d: () => setDown(active), '+': () => active === flow ? turnDial(1) : zone.act('plus'), '=': () => active === flow ? turnDial(1) : zone.act('plus'), '-': () => active === flow && turnDial(-1) }[e.key];
  if (k) { e.preventDefault(); unlock(); k(); wake(1500); sync(); }
});

// ---------- tips: a short walkthrough that moves on when the visitor does the thing ----------
const touch = matchMedia('(pointer: coarse)').matches, tipBox = $('#tip');
const TIPS = [
  { did: 'turn', at: () => over(flow, 'below'), t: 'Drag a timer to turn it', p: 'Any direction works, even upside down. Set down puts it back.', i: '<g class="t-turn"><rect x="10" y="10" width="28" height="20" rx="4"/></g><g class="t-slide"><circle class="d" cx="24" cy="41" r="3.5"/></g>' },
  { did: 'dial', at: () => { const p = toScreen(flow.dial.getWorldPosition(new V3())); const e = toScreen(flow.dial.localToWorld(new V3(1.3, 0, 0))); return { x: p.x + Math.hypot(e.x - p.x, e.y - p.y) + 6, y: p.y, top: p.y - Math.hypot(e.x - p.x, e.y - p.y), mid: p.x, side: 'right' }; }, t: 'Turn the dial to set the minutes', p: 'Press it to start, and press again to pause.', i: '<circle cx="24" cy="24" r="17"/><circle class="o" cx="24" cy="24" r="12"/><g class="t-dial"><path d="M24 3v6"/></g>' },
  { did: 'roll', at: () => over(zone, 'above'), t: 'Flick the cube to roll it', p: 'The side on top sets the time: 5, 10, 25 or 60 minutes.' + (touch ? '' : ' Arrow keys work too.'), i: '<path d="M4 36.8h40"/><g class="t-roll"><rect x="14" y="18" width="18" height="18" rx="3"/><circle class="d" cx="23" cy="27" r="3"/></g>' },
  { did: 'look', at: () => ({ x: innerWidth > 900 ? innerWidth - 172 : innerWidth / 2, y: 62, side: 'free' }), t: 'Drag the background to look around', p: (touch ? 'Pinch' : 'Scroll') + ' to move closer or further away.', i: '<rect x="18" y="16" width="12" height="12" rx="2"/><path d="M7 33a24 24 0 0 0 34 0"/><g class="t-look"><circle class="d" cx="24" cy="40" r="3.5"/></g>' },
  { at: () => { const r = $('#help').getBoundingClientRect(); return { x: r.x + r.width / 2, y: $('#strip').getBoundingClientRect().y - 4, side: 'above' }; }, t: 'There’s more in this bar', p: 'See inside with X-ray, change the color, or switch the lamp off. Tips brings this back.', i: '<rect x="4" y="16" width="40" height="16" rx="6"/><circle cx="12" cy="24" r="2"/><circle cx="24" cy="24" r="2"/><circle cx="36" cy="24" r="2"/><g class="t-pick"><circle class="d" cx="12" cy="24" r="3.5"/></g>' },
];
let tip = -1, tipTimer = 0;
const toScreen = v => { v.project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; };
function over(d, side) { // a point just above or below a device, as seen now
  const P = d.m.box.map(p => toScreen(d.tilt.localToWorld(p.clone().sub(d.m.base)))), xs = P.map(p => p.x), ys = P.map(p => p.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: side === 'above' ? Math.min(...ys) - 6 : Math.max(...ys) + 2, side };
}
function placeTip() {
  if (tip < 0) return; let { x, y, side, top, mid } = TIPS[tip].at(); const w = tipBox.offsetWidth, h = tipBox.offsetHeight, m = 12, floor = $('#strip').getBoundingClientRect().top - m;
  if (side === 'right' && x + 16 + w + m > innerWidth) { side = 'above'; x = mid; y = top - 6; }
  let l = side === 'right' ? x + 14 : x - w / 2, t = side === 'right' ? y - h / 2 : side === 'above' ? y - h - 12 : y + 12;
  const t0 = t; l = clamp(l, m, innerWidth - w - m); t = clamp(t, 62, Math.max(62, (tip === TIPS.length - 1 ? innerHeight : floor) - h));
  tipBox.style.transform = `translate(${Math.round(l)}px,${Math.round(t)}px)`;
  tipBox.style.setProperty('--ax', side === 'right' ? '0px' : clamp(x - l, 18, w - 18) + 'px'); tipBox.style.setProperty('--ay', side === 'right' ? clamp(y - t, 18, h - 18) + 'px' : side === 'above' ? '100%' : '0px');
  tipBox.classList.toggle('free', side === 'free' || side !== 'right' && Math.abs(t - t0) > 8); tipBox.classList.toggle('busy', !!grab);
}
function setTip(i) {
  clearTimeout(tipTimer); tipTimer = 0; tip = i < TIPS.length ? i : -1; tipBox.hidden = tip < 0;
  if (tip < 0) { try { localStorage.setItem('desk-timers-tips', 'seen'); } catch {} return; }
  const s = TIPS[tip]; if (shown !== 'both' || view !== 'whole') { view = 'whole'; show('both'); }
  setDown(flow); setDown(zone); sync();
  tipBox.querySelector('svg').innerHTML = s.i; tipBox.querySelector('b').textContent = s.t; tipBox.querySelector('p').textContent = s.p; tipBox.querySelector('span').textContent = `${tip + 1} of ${TIPS.length}`;
  $('#next').textContent = tip === TIPS.length - 1 ? 'Done' : 'Next'; $('#skip').hidden = tip === TIPS.length - 1; placeTip(); wake(1500);
}
function did(what) { if (tip >= 0 && TIPS[tip].did === what && !tipTimer) tipTimer = setTimeout(() => setTip(tip + 1), 1100); }
$('#next').onclick = () => setTip(tip + 1); $('#skip').onclick = () => setTip(TIPS.length); $('#help').onclick = () => setTip(0);
const seen = () => { try { return localStorage.getItem('desk-timers-tips'); } catch { return null; } };
let eye = null; controls.addEventListener('start', () => { eye = camera.position.clone(); }); controls.addEventListener('end', () => { if (eye && camera.position.distanceTo(eye) > 1) did('look'); });

// ---------- timekeeping (a worker keeps ticking when the tab is in the background) ----------
function tick() {
  const a = flow.tick(), b = zone.tick(); if (a || b) wake(60); if (zone.shake > 0) wake(1600);
  const s = [flow.status(), zone.status()].filter(Boolean).join(' · '); const t = s ? s : 'Desk timers'; if (document.title !== t) document.title = t;
}
flow.onDone = zone.onDone = () => { wake(1500); sync(); };
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),100)']))); w.onmessage = tick; w.onerror = () => setInterval(tick, 100); } catch { setInterval(tick, 100); }

// ---------- frame ----------
const FAR = new THREE.Matrix4().makeTranslation(0, -900, 0), tmpQ = new THREE.Quaternion(), wpos = new V3();
const lerpExp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const lean = new THREE.Quaternion(), eul = new THREE.Euler(), cor = new V3();
function move(d, dt) {
  const m = d.m, held = grab?.d === d && !grab.turn && grab.moved > 4, k = held ? 260 : 150, c = held ? 30 : 23;
  const ax = (m.to.x - m.pos.x) * k - m.vel.x * c, az = (m.to.z - m.pos.z) * k - m.vel.z * c;
  m.vel.x += ax * dt; m.vel.z += az * dt; m.pos.x += m.vel.x * dt; m.pos.z += m.vel.z * dt;
  const was = m.lift; m.lift = lerpExp(m.lift, m.liftTo, m.liftTo ? 14 : 20, dt); if (was > 0.05 && m.lift <= 0.05 && !m.liftTo) sfx.tap(1);
  m.yaw = lerpExp(m.yaw, m.yawTo, 7, dt);
  const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), lx = m.vel.x * cy - m.vel.z * sy, lz = m.vel.x * sy + m.vel.z * cy, g = Math.min(1, m.lift * 3);
  m.tz = lerpExp(m.tz, clamp(-lx * 0.009, -0.16, 0.16) * g, 12, dt); m.tx = lerpExp(m.tx, clamp(lz * 0.009, -0.16, 0.16) * g, 12, dt);
  d.root.position.set(m.pos.x, m.lift, m.pos.z); d.root.rotation.y = m.yaw;
  m.q.slerp(m.qTo, 1 - Math.exp(-(grab?.d === d ? 26 : 8) * dt)); const off = m.q.angleTo(m.qTo), ang = m.q.angleTo(ONE); if (off > 0.003) wake(120);
  if (m.land && ang < 0.02 && !rolling) { m.land = false; m.q.identity(); sfx.thud(0.8); if (d === zone) zone.settle(false); sync(); }
  d.tilt.quaternion.copy(m.q).multiply(lean.setFromEuler(eul.set(m.tx, 0, m.tz)));
  d.tilt.position.copy(m.base).sub(m.c).applyQuaternion(m.q).add(m.c);
  let low = 9; for (const p of m.box) low = Math.min(low, cor.copy(p).sub(m.c).applyQuaternion(m.q).y + m.c.y); // stay above the desk
  if (ang > 0.001) d.root.position.y += Math.max(0, m.box[0].y - low) + 0.45 * Math.min(1, ang * 2.2);
}
function collide() { // the two devices nudge each other instead of overlapping
  if (shown !== 'both') return; const f = flow.m, z = zone.m, dx = new V3(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
  for (const s of [-2.9, 0, 2.9]) {
    const c = f.pos.clone().addScaledVector(dx, s), n = z.pos.clone().sub(c).setY(0), l = n.length(), min = 6 + 1.4 * Math.min(1, f.q.angleTo(ONE)) + 0.6 * Math.min(1, z.q.angleTo(ONE)); if (l >= min || l < 1e-3) continue;
    n.multiplyScalar((min - l) / l); if (grab?.d === zone) { f.pos.sub(n); f.to.copy(f.pos); } else { z.pos.add(n); z.to.copy(z.pos); }
  }
}
const COL = { bg: [new THREE.Color(0x8d8d8d), new THREE.Color(0x121316)], amb: [new THREE.Color(0.6, 0.6, 0.61), new THREE.Color(0.085, 0.09, 0.108)], key: [new THREE.Color(0.5, 0.49, 0.475), new THREE.Color(0.07, 0.078, 0.1)] };
function light() {
  const n = night; U.uBg.value.lerpColors(COL.bg[0], COL.bg[1], n); U.uFloor.value.set(0x8d8d8d).multiplyScalar(1 - 0.15 * n);
  U.uAmb.value.lerpColors(COL.amb[0], COL.amb[1], n); U.uKeyCol.value.lerpColors(COL.key[0], COL.key[1], n);
  key.intensity = 2.6 * (1 - n) + 0.5 * n; key.color.set(0xfff6ea).lerp(new THREE.Color(0x9db4e0), n); scene.environmentIntensity = 1.12 * (1 - n) + 0.17 * n;
  document.body.classList.toggle('night', nightTo === 1);
  [[flow, flow.glassMesh, 1.5, 0, 0], [zone, zone.cube, 1, 3.1, 1]].forEach(([d, o, w, z, i]) => {
    o.updateWorldMatrix(true, false); U.uGP.value[i].set(i ? 0 : -1.39, 0, i ? 3.1 : 1.1).applyMatrix4(o.matrixWorld); U.uGN.value[i].set(0, 0, 1).transformDirection(o.matrixWorld);
    U.uGC.value[i].setRGB(0.95, 0.97, 1).multiplyScalar(d.root.visible ? w * (3 + 38 * n) : 0);
  });
}
let last = performance.now(), warm = Infinity;
function loop(now) {
  requestAnimationFrame(loop); const raw = now - last, dt = Math.min(0.034, raw / 1000); last = now;
  const busy = now <= dirtyUntil || grab;
  if (!busy) { if (quality < 1) { setQuality(1); renderer.render(scene, camera); } return; }
  if (raw > 21 && raw < 120 && now > warm) { if (++slow > 8 && quality > 0.5) { setQuality(Math.max(0.5, quality - 0.17)); slow = 0; } } else slow = Math.max(0, slow - 1);
  move(flow, dt); move(zone, dt); collide();
  for (const d of [flow, zone]) for (const p of d.presses) { p.v += ((p.down ? 1 : 0) - p.x) * 1400 * dt - p.v * 46 * dt; p.x += p.v * dt; p.o.position.z = (p.base ?? 0) - p.travel * p.x; }
  flow.dialShown = lerpExp(flow.dialShown, flow.dialAngle, 30, dt); flow.dial.rotation.z = -flow.dialShown;
  // roll: lift, turn a quarter, drop
  const cube = zone.cube;
  if (rolling) {
    rolling.t = Math.min(1, rolling.t + dt / 0.46); const t = rolling.t, e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
    cube.quaternion.copy(tmpQ.setFromAxisAngle(rolling.axis, e * Math.PI / 2)).multiply(rolling.from);
    zone.hop = Math.sin(Math.PI * Math.min(1, t * 1.04)) * 0.9; if (t === 1) { snap(cube.quaternion); rolling = null; zone.hop = 0; zone.bounce = 1; sfx.thud(); zone.settle(); sync(); did('roll'); }
  }
  zone.bounce = lerpExp(zone.bounce ?? 0, 0, 14, dt); zone.shake = Math.max(0, zone.shake - dt);
  cube.position.set(zone.shake ? Math.sin(now * 0.19) * 0.035 : 0, cubeRise(cube.quaternion) - 3 + Math.max(0, zone.hop ?? 0) + Math.abs(Math.sin(now * 0.02)) * 0.05 * zone.bounce + apart * 1.6, 0);
  xray = lerpExp(xray, view === 'xray' ? 1 : 0, 8, dt); apart = lerpExp(apart, view === 'apart' ? 1 : 0, 6, dt); if (Math.abs(apart) < 1e-3) apart = 0; if (xray < 2e-3) xray = 0;
  for (const d of [flow, zone]) { d.setXray(xray); d.setApart(apart); }
  U.uSelf.value = 1 - Math.max(xray * 0.8, Math.min(1, apart * 1.4) * 0.92);
  U.uSolid.value = 1 - 0.55 * xray - 0.25 * apart;
  night = lerpExp(night, nightTo, 6, dt);
  if (camTo) { camTo.k += dt; camera.position.lerp(camTo.p, 1 - Math.exp(-6 * dt)); controls.target.lerp(camTo.t, 1 - Math.exp(-6 * dt)); if (camTo.k > 1.6) camTo = null; }
  controls.update(); scene.updateMatrixWorld(); light();
  if (flow.root.visible) { U.uFlowInv.value.copy(flow.tilt.matrixWorld).invert(); U.uBodyInv.value.copy(flow.body.matrixWorld).invert(); } else { U.uFlowInv.value.copy(FAR); U.uBodyInv.value.copy(FAR); }
  if (zone.root.visible) U.uZoneInv.value.copy(cube.matrixWorld).invert(); else U.uZoneInv.value.copy(FAR);
  renderer.render(scene, camera); placeTip();
}
// Full resolution at rest; if the GPU falls behind while moving, trade pixels for smoothness.
let quality = 1, slow = 0;
function setQuality(q) { quality = q; renderer.setPixelRatio(Math.max(Math.min(devicePixelRatio, 2) * q, 0.75)); renderer.setSize(innerWidth, innerHeight, false); renderer.getDrawingBufferSize(U.uRes.value); }
function resize() { setQuality(1); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); frame(true); wake(300); }
addEventListener('resize', resize); document.addEventListener('visibilitychange', () => wake(500));

resize(); show(['flow', 'zone'].includes(params.get('show')) ? params.get('show') : 'both', true);
document.fonts.load('600 26px FlowLabel', 'FOCUS').finally(() => { flow.draw(true); wake(300); });
// compile shaders off the main thread, then fade in
renderer.compileAsync(scene, camera).catch(() => {}).then(() => { last = performance.now(); performance.mark('ready'); warm = last + 2500; wake(1500); requestAnimationFrame(loop); document.body.classList.add('ready'); if (params.has('tips') || !seen()) setTimeout(() => { if (tip < 0) setTip(0); }, 900); });
window.timers = { flow, zone, roll, show, setView, camera, controls, wake, renderer };
