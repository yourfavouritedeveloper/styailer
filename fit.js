// Styailer fitting room: a 3D mannequin that wears the clothes you pick.
import * as THREE from "./three.module.min.js";

const S = window.STY;
const $ = s => document.querySelector(s);
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

// ---------- Scene ----------
const canvas = $("#fitCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
camera.position.set(0, 1.02, 4.1);
camera.lookAt(0, 0.9, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d3f5, 1.15));
const key = new THREE.DirectionalLight(0xffffff, 2.0);
key.position.set(1.8, 3.6, 2.6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -1.2; key.shadow.camera.right = 1.2;
key.shadow.camera.top = 2.2; key.shadow.camera.bottom = -0.2;
key.shadow.radius = 6;
scene.add(key);
const rim = new THREE.DirectionalLight(0xb7a9ff, 1.1);
rim.position.set(-2.5, 2.2, -2.5);
scene.add(rim);
const fill = new THREE.DirectionalLight(0xffffff, 0.5);
fill.position.set(-2, 1, 3);
scene.add(fill);

const floor = new THREE.Mesh(new THREE.CircleGeometry(1.4, 64), new THREE.ShadowMaterial({ opacity: 0.14 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
disc.rotation.x = -Math.PI / 2; disc.position.y = 0.001; disc.receiveShadow = true;
scene.add(disc);

const rig = new THREE.Group();
scene.add(rig);
const body = new THREE.Group();
const clothes = new THREE.Group();
rig.add(body, clothes);

// ---------- Geometry helpers ----------
const UP = V(0, 1, 0);
function limb(a, b, r, mat, seg = 18) {
  const dir = b.clone().sub(a), len = dir.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(len, 0.001), 8, seg), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = true;
  return m;
}
function tube(a, b, r1, r2, mat, open = true) {
  const dir = b.clone().sub(a), len = dir.length();
  const g = new THREE.CylinderGeometry(r2, r1, len, 28, 1, open);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = true;
  return m;
}

// Body proportions (two presets)
const BODIES = {
  a: { name: "Body A", hip: 0.165, waist: 0.128, chest: 0.172, shoulder: 0.185, sx: 0.19 },
  b: { name: "Body B", hip: 0.158, waist: 0.145, chest: 0.19, shoulder: 0.205, sx: 0.215 }
};
let shape = BODIES.a;

// Torso radius at height y (lathe profile). Below the hips it flares (used by skirts, dresses and coats).
function rAt(y) {
  const P = [[0.86, shape.hip * 0.72], [0.9, shape.hip * 0.98], [0.95, shape.hip], [1.02, shape.hip * 0.93], [1.1, shape.waist],
    [1.2, (shape.waist + shape.chest) / 2], [1.3, shape.chest], [1.38, shape.shoulder], [1.43, shape.shoulder * 0.9], [1.47, 0.085], [1.5, 0.05]];
  if (y <= P[0][0]) return shape.hip * 0.72;
  for (let i = 1; i < P.length; i++) if (y <= P[i][0]) {
    const [y0, r0] = P[i - 1], [y1, r1] = P[i], t = (y - y0) / (y1 - y0);
    return r0 + (r1 - r0) * (t * t * (3 - 2 * t));
  }
  return 0.04;
}
function flareAt(y) { return y >= 0.9 ? rAt(y) : shape.hip + (0.9 - y) * 0.16; }

// A shell around the torso between y0 and y1. scale/add make it bigger than the body.
function shell(y0, y1, mat, { scale = 1.06, add = 0.006, flare = false, depth = 0.66, neck = 0.08 } = {}) {
  const pts = [];
  const steps = Math.max(8, Math.round((y1 - y0) / 0.015));
  for (let i = 0; i <= steps; i++) {
    const y = y0 + (y1 - y0) * i / steps;
    let r = (flare ? flareAt(y) : rAt(y)) * scale + add;
    if (y > 1.445) r = Math.max(r, neck);
    pts.push(new THREE.Vector2(r, y));
  }
  const g = new THREE.LatheGeometry(pts, 56);
  const m = new THREE.Mesh(g, mat);
  m.scale.z = depth;
  m.castShadow = true;
  return m;
}

// Joints
let J = {};
function joints() {
  const sx = shape.sx;
  J = {
    lS: V(-sx, 1.405), rS: V(sx, 1.405),
    lE: V(-sx - 0.045, 1.13, 0.01), rE: V(sx + 0.045, 1.13, 0.01),
    lW: V(-sx - 0.065, 0.875, 0.045), rW: V(sx + 0.065, 0.875, 0.045),
    lH: V(-0.088, 0.9), rH: V(0.088, 0.9),
    lK: V(-0.092, 0.5, 0.012), rK: V(0.092, 0.5, 0.012),
    lA: V(-0.094, 0.095), rA: V(0.094, 0.095)
  };
}

// ---------- Mannequin ----------
const skin = new THREE.MeshStandardMaterial({ color: 0xcfc6bd, roughness: 0.45, metalness: 0.02 });
function buildBody() {
  body.clear(); joints();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 40, 32), skin);
  head.scale.set(0.9, 1.18, 0.98); head.position.set(0, 1.63, 0.005); head.castShadow = true;
  body.add(head);
  body.add(limb(V(0, 1.46), V(0, 1.56), 0.046, skin));
  const torso = shell(0.84, 1.5, skin, { scale: 1, add: 0, depth: 0.62, neck: 0.04 });
  body.add(torso);
  for (const s of ["l", "r"]) {
    body.add(limb(J[s + "S"], J[s + "E"], 0.044, skin));
    body.add(limb(J[s + "E"], J[s + "W"], 0.036, skin));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 20, 16), skin);
    hand.scale.set(0.8, 1.5, 0.6); hand.position.copy(J[s + "W"]).add(V(s === "l" ? -0.006 : 0.006, -0.06, 0.004)); hand.castShadow = true;
    body.add(hand);
    body.add(limb(J[s + "H"], J[s + "K"], 0.074, skin));
    body.add(limb(J[s + "K"], J[s + "A"], 0.05, skin));
    body.add(limb(V(J[s + "A"].x, 0.04, -0.035), V(J[s + "A"].x, 0.04, 0.12), 0.034, skin));
  }
}

// ---------- Garments ----------
const fabric = (hex, rough = 0.85) => new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: rough, metalness: 0, side: THREE.DoubleSide });
const has = (it, ...w) => w.some(x => it.name.toLowerCase().includes(x));
const hexOf = it => (S.COLORS[it.color] || { hex: "#888888" }).hex;

function sleeves(g, mat, it, kind) {
  const r1 = kind === "outer" ? 0.064 : 0.054, r2 = kind === "outer" ? 0.056 : 0.045;
  for (const s of ["l", "r"]) {
    const sh = J[s + "S"].clone().add(V(0, 0.01)), el = J[s + "E"], wr = J[s + "W"];
    if (kind === "short") {
      g.add(tube(sh, sh.clone().lerp(el, 0.45), 0.062, 0.058, mat));
    } else {
      g.add(limb(sh, el, r1, mat)); g.add(limb(el, wr.clone().lerp(el, 0.12), r2, mat));
    }
  }
}

function makeTop(it, outerOver) {
  const g = new THREE.Group(), mat = fabric(hexOf(it), has(it, "silk", "satin") ? 0.45 : 0.85);
  const warm = it.warmth === "warm";
  g.add(shell(0.88, 1.49, mat, { scale: warm ? 1.17 : 1.145, add: 0.005, depth: 0.7, neck: warm ? 0.09 : 0.078 }));
  const sleeveless = has(it, "sleeveless", "tank", "cami");
  if (!sleeveless) sleeves(g, mat, it, it.warmth === "light" && !has(it, "shirt", "blouse") ? "short" : "long");
  if (has(it, "hoodie")) {
    const roll = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.03, 14, 40), mat);
    roll.position.set(0, 1.475, -0.005); roll.rotation.x = Math.PI / 2 - 0.15; roll.scale.y = 0.8; g.add(roll);
    const cord = fabric("#f2f2f2", 0.6);
    g.add(limb(V(-0.03, 1.44, 0.075), V(-0.035, 1.3, 0.1), 0.004, cord));
    g.add(limb(V(0.03, 1.44, 0.075), V(0.035, 1.3, 0.1), 0.004, cord));
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.5, 0.004), fabric("#d8d8d8", 0.4));
    zip.position.set(0, 1.2, rAt(1.2) * 0.7 * 1.17 + 0.008); g.add(zip);
  }
  if (has(it, "shirt", "blouse") && !has(it, "tee", "t-shirt")) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 32), mat);
    collar.position.set(0, 1.47, 0.005); collar.rotation.x = Math.PI / 2 - 0.25; collar.scale.y = 0.75; g.add(collar);
  }
  return g;
}

function makeOuter(it) {
  const g = new THREE.Group(), puffer = has(it, "puffer");
  const mat = fabric(hexOf(it), puffer ? 0.55 : 0.8);
  const long = has(it, "coat", "trench");
  const y0 = long ? 0.5 : 0.86;
  g.add(shell(y0, 1.5, mat, { scale: puffer ? 1.3 : 1.22, add: 0.01, depth: 0.72, flare: long, neck: 0.1 }));
  sleeves(g, mat, it, "outer");
  if (puffer) {
    const band = fabric(new THREE.Color(hexOf(it)).multiplyScalar(0.8), 0.6);
    for (let y = 0.95; y < 1.42; y += 0.11) {
      const r = rAt(y) * 1.3 + 0.012;
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 6, 48), band);
      t.position.y = y; t.rotation.x = Math.PI / 2; t.scale.y = 0.72; g.add(t);
    }
  }
  // collar / lapels
  const col = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 10, 36), mat);
  col.position.set(0, 1.46, 0.005); col.rotation.x = Math.PI / 2 - 0.3; col.scale.y = 0.72; g.add(col);
  // front opening line
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 1.48 - y0, 0.004), fabric(new THREE.Color(hexOf(it)).multiplyScalar(0.6)));
  seam.position.set(0, (1.48 + y0) / 2, rAt(1.2) * 0.72 * 1.22 + 0.012); g.add(seam);
  if (has(it, "trench")) {
    const belt = new THREE.Mesh(new THREE.TorusGeometry(rAt(1.1) * 1.22 + 0.016, 0.012, 8, 48), mat);
    belt.position.y = 1.1; belt.rotation.x = Math.PI / 2; belt.scale.y = 0.72; g.add(belt);
  }
  return g;
}

function makeBottom(it) {
  const g = new THREE.Group(), denim = it.color === "denim" || has(it, "jean");
  const mat = fabric(hexOf(it), denim ? 0.95 : 0.85);
  if (has(it, "skirt")) {
    g.add(shell(has(it, "mini") ? 0.7 : 0.5, 1.1, mat, { scale: 1.07, add: 0.008, flare: true }));
    if (has(it, "tulle", "pleat")) g.children[0].scale.x *= 1.05;
    return g;
  }
  g.add(shell(0.86, 1.12, mat, { scale: 1.12, add: 0.006, depth: 0.7 }));
  const wide = has(it, "wide", "drawstring", "trouser");
  const crotch = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), mat);
  crotch.scale.set(shape.hip * 1.05, 0.11, shape.hip * 0.7); crotch.position.set(0, 0.9, 0); crotch.castShadow = true; g.add(crotch);
  for (const s of ["l", "r"]) {
    const hip = J[s + "H"].clone().add(V(s === "l" ? -0.012 : 0.012, 0.06));
    const knee = J[s + "K"], ank = J[s + "A"].clone().add(V(0, 0.02));
    g.add(tube(hip, knee, 0.1, wide ? 0.078 : 0.068, mat, false));
    g.add(tube(knee, ank, wide ? 0.078 : 0.068, wide ? 0.082 : 0.058, mat, false));
  }
  if (denim) {
    const stitch = fabric("#c79a4a", 0.6);
    const wb = new THREE.Mesh(new THREE.TorusGeometry(rAt(1.09) * 1.06 + 0.008, 0.004, 6, 48), stitch);
    wb.position.y = 1.075; wb.rotation.x = Math.PI / 2; wb.scale.y = 0.66; g.add(wb);
  }
  return g;
}

function makeDress(it) {
  const g = new THREE.Group(), mat = fabric(hexOf(it), has(it, "slip", "satin", "silk") ? 0.4 : 0.8);
  g.add(shell(0.45, 1.44, mat, { scale: 1.05, add: 0.006, flare: true, neck: 0.12 }));
  for (const s of ["l", "r"]) {
    const x = s === "l" ? -0.075 : 0.075;
    g.add(limb(V(x, 1.43, 0.06), V(x * 1.1, 1.45, -0.05), 0.008, mat));
  }
  if (!has(it, "slip")) sleeves(g, mat, it, "short");
  return g;
}

function makeShoes(it) {
  const g = new THREE.Group(), c = hexOf(it);
  const leather = has(it, "loafer", "boot", "leather", "flat");
  const mat = fabric(c, leather ? 0.4 : 0.75);
  const sole = fabric(has(it, "sneaker") ? "#f4f4f4" : "#2a2522", 0.7);
  const boot = has(it, "boot");
  for (const s of ["l", "r"]) {
    const x = J[s + "A"].x;
    g.add(limb(V(x, 0.045, -0.04), V(x, 0.045, 0.13), 0.043, mat));
    const so = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.26), sole);
    so.position.set(x, 0.009, 0.045); so.castShadow = true; g.add(so);
    if (boot) g.add(tube(V(x, 0.05), V(x, 0.24, 0.005), 0.062, 0.058, mat, false));
  }
  return g;
}

function makeAcc(it) {
  const g = new THREE.Group(), mat = fabric(hexOf(it), 0.8);
  if (has(it, "scarf")) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.034, 14, 40), mat);
    wrap.position.set(0, 1.465, 0.01); wrap.rotation.x = Math.PI / 2 - 0.12; wrap.scale.set(1, 0.82, 1); g.add(wrap);
    const tail = (x, y, len, rz) => { const t = new THREE.Mesh(new THREE.BoxGeometry(0.075, len, 0.016), mat); t.position.set(x, y, rAt(y) * 0.72 * 1.3 + 0.03); t.rotation.z = rz; t.castShadow = true; g.add(t); };
    tail(0.045, 1.3, 0.28, -0.05); tail(-0.005, 1.33, 0.22, 0.06);
    return g;
  }
  const leather = has(it, "leather", "crossbody");
  const bmat = fabric(hexOf(it), leather ? 0.4 : 0.9);
  const cross = has(it, "crossbody");
  const w = cross ? 0.16 : 0.26, h = cross ? 0.12 : 0.28;
  const bag = new THREE.Mesh(new THREE.BoxGeometry(w, h, cross ? 0.05 : 0.04), bmat);
  const side = shape.sx + 0.11;
  const bagPos = cross ? V(side - 0.02, 0.98, 0.06) : V(side + 0.02, 0.92, 0.02);
  bag.position.copy(bagPos); bag.castShadow = true; g.add(bag);
  const strapTop = cross ? V(-shape.sx + 0.04, 1.42, 0.02) : V(shape.sx - 0.01, 1.42, 0.02);
  const strapMat = fabric(hexOf(it), 0.6);
  g.add(limb(strapTop, bagPos.clone().add(V(cross ? 0 : -0.06, h / 2, 0)), 0.008, strapMat));
  if (!cross) g.add(limb(strapTop.clone().add(V(0, 0, -0.03)), bagPos.clone().add(V(0.06, h / 2, 0)), 0.008, strapMat));
  return g;
}

// ---------- Outfit state ----------
let sel = { top: null, bottom: null, dress: null, outer: null, shoes: null, acc: null };
const byId = id => S.items.find(i => i.id === id);

function dress() {
  clothes.clear();
  const top = byId(sel.top), bottom = byId(sel.bottom), dr = byId(sel.dress), outer = byId(sel.outer), shoes = byId(sel.shoes), acc = byId(sel.acc);
  if (shoes) clothes.add(makeShoes(shoes));
  if (dr) clothes.add(makeDress(dr));
  else { if (bottom) clothes.add(makeBottom(bottom)); if (top) clothes.add(makeTop(top, !!outer)); }
  if (outer) clothes.add(makeOuter(outer));
  if (acc) clothes.add(makeAcc(acc));
  renderWearing(); renderPickers(); kick();
}

function choose(id) {
  const it = byId(id); if (!it) return;
  const c = it.cat;
  if (sel[c] === id) { sel[c] = null; }
  else {
    sel[c] = id;
    if (c === "dress") { sel.top = null; sel.bottom = null; }
    if (c === "top" || c === "bottom") sel.dress = null;
  }
  dress();
}

function load(ids) {
  sel = { top: null, bottom: null, dress: null, outer: null, shoes: null, acc: null };
  (ids || []).forEach(id => { const it = byId(id); if (it) sel[it.cat] = id; });
  dress();
}

// ---------- UI ----------
const ROWS = [["top", "Tops"], ["bottom", "Bottoms"], ["dress", "Dresses"], ["outer", "Outerwear"], ["shoes", "Shoes"], ["acc", "Accessories"]];
function renderPickers() {
  $("#fitPickers").innerHTML = ROWS.map(([c, label]) => {
    const list = S.items.filter(i => i.cat === c);
    if (!list.length) return "";
    return `<div class="pickRow"><h3>${label}<small>${list.length}</small></h3><div class="scroller">${list.map(i =>
      `<button class="pk ${sel[c] === i.id ? "on" : ""}" data-pick="${i.id}"><div class="ph"><img loading="lazy" src="${S.src(i)}" alt=""><span class="ok">${S.I.check}</span></div><span>${S.esc(i.name)}</span></button>`).join("")}</div></div>`;
  }).join("");
}
function renderWearing() {
  const on = Object.values(sel).filter(Boolean).map(byId).filter(Boolean);
  $("#wearing").innerHTML = on.length ? on.map(i => `<span>${S.esc(i.name)}</span>`).join("") : `<em>Pick clothes below to dress the model.</em>`;
  $("#fitWear").disabled = !on.length; $("#fitWear").style.opacity = on.length ? 1 : .45;
}
$("#fitPickers").addEventListener("click", e => { const b = e.target.closest("[data-pick]"); if (b) choose(b.dataset.pick); });
$("#fitToday").addEventListener("click", () => load(S.todaysLook()));
$("#fitClear").innerHTML = S.svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>');
$("#fitClear").addEventListener("click", () => load([]));
$("#fitBody").innerHTML = S.svg('<circle cx="12" cy="5" r="2.5"/><path d="M12 8v7M8 11h8M9 21l3-6 3 6"/>');
$("#fitBody").addEventListener("click", () => { shape = shape === BODIES.a ? BODIES.b : BODIES.a; buildBody(); dress(); S.toast(shape.name); });
$("#fitWear").innerHTML = S.I.check + "Wear this today";
$("#fitWear").addEventListener("click", () => { const ids = Object.values(sel).filter(Boolean); if (ids.length) S.log(ids); });

// ---------- Interaction & loop ----------
let dragging = false, lastX = 0, vel = 0, target = 0.35, active = false, idleT = 0, raf = 0, dirty = 6;
canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); $("#stageHint").style.opacity = 0; });
canvas.addEventListener("pointermove", e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; target += dx * 0.012; vel = dx * 0.012; kick(); });
const end = () => { dragging = false; };
canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
}
function kick() { dirty = 8; if (active && !raf) raf = requestAnimationFrame(loop); }
function loop(t) {
  raf = 0; if (!active) return;
  resize();
  if (!dragging) { target += vel; vel *= 0.92; if (Math.abs(vel) < 1e-4) vel = 0; }
  idleT = t / 1000;
  rig.rotation.y += (target - rig.rotation.y) * 0.18;
  rig.position.y = Math.sin(idleT * 1.6) * 0.003;
  renderer.render(scene, camera);
  raf = requestAnimationFrame(loop);
}
window.addEventListener("resize", kick);

window.FIT = {
  show() {
    active = true;
    const pending = window.__fitLoad; window.__fitLoad = null;
    if (pending) load(pending); else if (!Object.values(sel).some(Boolean)) load(S.todaysLook()); else { renderPickers(); renderWearing(); }
    kick();
  },
  hide() { active = false; },
  load
};

buildBody();
$("#stageLoading").remove();
if (window.__fitPending || !$("#tab-fit").hidden) window.FIT.show();
