// 3D battle scene (Three.js, low-poly "indie diorama" look).
// The simulation runs on a flat 2D field in "px" units (x = distance from the wall, y = lane depth),
// and every frame the 3D objects are moved to match it. 1 world unit = 30 px.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from '../vendor/jsm/utils/SkeletonUtils.js';
import { ENEMIES, computeSynergies, JOBS, MONSTER_TRAITS } from './data.js';
import { heroStats } from './state.js';
import { fortParams, GADGETS } from './economy.js';
import { HEROES } from './heroes.js';
import { play as sfx } from './sfx.js';
import { BOSS_SKILLS, BREAK_PTS } from './bossSkills.js';

const W = 960, WALL_X = 90, MID = 365, FIELD_TOP = 230, FIELD_BOT = 500;
const S = 1 / 30, WALL_H = 3.2;
const wx = x => (x - WALL_X) * S, wz = y => (y - MID) * S;
// Ranged heroes stand on the wall walkway, melee heroes on the ground in front of it.
const TOP_Z = [-4.5, -1.5, 1.5, 4.5], GROUND_Z = [-3, 0, 3];
const ULT_MAX = 14;
const CAM = { x: 8.6, y: 13, z: 21, lx: 9.2, lz: -1 };
const MODELS = new Set(['webRunner', 'webBreaker', 'hollowMail', 'bogBat', 'bogGhoul', 'shadowWolf', 'mistWraith', 'ashwebQueen',
  'boneBishop', 'runeGolem', 'mireWyvern', 'selvira', 'gargoyle', 'werewolf', 'goblin', 'vampire', 'dragonkin']);
// Heroes with a rigged, animated model (attack clip inside; idle + ultimate clips shared from anim_shared.glb)
const RIGGED = new Set(['rowan', 'brannoc', 'ilsa', 'merrow', 'calla', 'pip', 'tamsin', 'oskar']);
const HERO_DEF = Object.fromEntries(HEROES.map(h => [h.id, h]));
const rarityColor = r => ({ N: '#9aa3ad', R: '#4fa3ff', SR: '#b56cff', SSR: '#ffb431', EX: '#ff4f6d' }[r]);

// ---------- asset cache ----------
const loader = new GLTFLoader();
const modelCache = {}, texCache = {};
function loadModel(id) {
  if (!MODELS.has(id)) return Promise.resolve(null);
  if (!modelCache[id]) modelCache[id] = new Promise(res => loader.load(`assets/models/${id}.glb`, g => res(prepModel(g.scene)), undefined, () => res(null)));
  return modelCache[id];
}
// Generated models carry their colour as an unlit (emissive) texture; switch to a lit material so they get light and shadow.
function prepModel(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material, map = m.map || m.emissiveMap;
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    o.material = new THREE.MeshLambertMaterial({ map, color: map ? 0xffffff : m.color });
    o.castShadow = true;
  });
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  root.position.set(-c.x, -box.min.y, -c.z);
  const g = new THREE.Group(); g.add(root); g.scale.setScalar(1 / size.y); g.userData.aspect = Math.max(size.x, size.z) / size.y;
  return g;
}
function loadRig(id) {
  const k = 'rig:' + id;
  if (!modelCache[k]) modelCache[k] = new Promise(res => loader.load(`assets/models/${id}_rig.glb`, g => res({ tpl: prepModel(g.scene), attack: g.animations[0] }), undefined, () => res(null)));
  return modelCache[k];
}
let sharedClips = null;
function loadShared() {
  if (!sharedClips) sharedClips = new Promise(res => loader.load('assets/models/anim_shared.glb', g => res(Object.fromEntries(g.animations.map(a => [a.name, a]))), undefined, () => res({})));
  return sharedClips;
}
const texReady = {};
function tex(src) {
  if (!texCache[src]) { let done; texReady[src] = new Promise(r => { done = r; }); texCache[src] = new THREE.TextureLoader().load(src, done, undefined, done); texCache[src].colorSpace = THREE.SRGBColorSpace; }
  return texCache[src];
}
// Art style: '2d' = 2.5D sprites (default), '3d' = rigged / low-poly models. Chosen on the title screen.
export const artMode = () => localStorage.getItem('pte-art') || '2d';
const FLIP = new Set(['goblinBomber', 'shadowWolf']); // monster sprites drawn facing right
// Camera-facing sprite standing on its feet, `h` world units tall, width from the image's aspect ratio.
export function spriteObj(src, h, flip) {
  const t = tex(src), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
  sp.center.set(0.5, 0.02);
  const set = () => { const im = t.image, a = im?.width ? im.width / im.height : 0.75; sp.scale.set(h * a * (flip ? -1 : 1), h, 1); };
  set(); texReady[src].then(set);
  return sp;
}
// Variant monsters reuse a model with a colour tint (materials are cloned so the original stays untouched)
export function tintModel(m, tint) {
  if (!tint) return m;
  const c = new THREE.Color(tint);
  m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.copy(c); } });
  return m;
}
export function preloadArt() { for (const id of MODELS) loadModel(id); for (const id of RIGGED) loadRig(id); loadShared(); }

// ---------- renderer & static world (built once) ----------
let R = null;
function makeCanvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; return m; }

function buildWorld(scene) {
  const r = rng(7);
  // Ground: an open green meadow in front of the wall (no trees on the battlefield), soft hills further out
  const geo = new THREE.PlaneGeometry(110, 60, 110, 60); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [];
  const grass = new THREE.Color('#5f9a43'), grass2 = new THREE.Color('#7db352'), worn = new THREE.Color('#6f9445');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 14, z = pos.getZ(i) - 2; pos.setX(i, x); pos.setZ(i, z);
    const flat = x > -14 && x < 40 && Math.abs(z) < 12;
    const edge = Math.max(0, Math.abs(z) - 12) + Math.max(0, x - 40) + Math.max(0, -x - 14);
    pos.setY(i, flat ? (x > -1 ? r() * 0.06 : 0) : Math.min(2.2, edge * 0.14) * (0.75 + r() * 0.4));
    // Gentle light/dark stripes so the meadow is not one flat color; the lane is only slightly trampled
    const stripe = 0.5 + 0.5 * Math.sin(x * 0.55 + z * 0.25);
    const lane = Math.max(0, 1 - Math.max(0, Math.abs(z) - 4.8) / 1.6) * (x > -0.5 && x < 34 ? 1 : 0);
    const c = grass.clone().lerp(grass2, stripe * 0.5 + r() * 0.35).lerp(worn, lane * 0.25 * r());
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  ground.receiveShadow = true; ground.name = 'ground'; scene.add(ground);

  // The wall: brick texture, crenellations, wooden walkway, two round towers
  const brick = makeCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5e5a62'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
      const bx = col * 64 + (row % 2) * 32, by = row * 32, v = 105 + Math.floor(Math.random() * 40);
      g.fillStyle = `rgb(${v},${v - 4},${v + 8})`; g.fillRect(bx + 2, by + 2, 60, 28);
    }
  }, [4, 2]);
  const stone = new THREE.MeshLambertMaterial({ map: brick });
  const wall = new THREE.Group();
  wall.add(mesh(new THREE.BoxGeometry(2.8, WALL_H, 19), stone, -1.4, WALL_H / 2, 0));
  const merlon = new THREE.BoxGeometry(0.45, 0.55, 0.7), mStone = lam('#8a8590');
  for (let z = -9.2; z <= 9.2; z += 1.15) { wall.add(mesh(merlon, mStone, -0.2, WALL_H + 0.27, z)); wall.add(mesh(merlon, mStone, -2.6, WALL_H + 0.2, z)); }
  wall.add(mesh(new THREE.BoxGeometry(2.1, 0.08, 19), lam('#8a6239'), -1.4, WALL_H + 0.04, 0, false));
  for (const z of [-10.5]) {
    wall.add(mesh(new THREE.CylinderGeometry(1.7, 1.9, WALL_H + 2.2, 10), stone, -1.4, (WALL_H + 2.2) / 2, z));
    wall.add(mesh(new THREE.ConeGeometry(2.1, 2.2, 10), lam('#9c3b32'), -1.4, WALL_H + 3.3, z));
    const flag = mesh(new THREE.PlaneGeometry(0.9, 0.5), lam('#d9b44a', { side: THREE.DoubleSide }), -0.95, WALL_H + 4.7, z, false);
    wall.add(flag); wall.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2), lam('#3a2a1a'), -1.4, WALL_H + 4.6, z, false));
  }
  // Banners on the wall face
  for (const z of [-6, 0, 6]) { const bn = mesh(new THREE.PlaneGeometry(0.9, 1.6), lam('#6b2d8a', { side: THREE.DoubleSide }), 0.02, WALL_H - 1, z, false); bn.rotation.y = Math.PI / 2; wall.add(bn); }
  scene.add(wall);

  // A few town houses behind the wall
  const roofG = new THREE.ConeGeometry(1.5, 1.2, 4); roofG.rotateY(Math.PI / 4);
  for (let i = 0; i < 9; i++) {
    const x = -5 - r() * 9, z = -8 + i * 2 + r(), hgt = 1.4 + r() * 1.4;
    scene.add(mesh(new THREE.BoxGeometry(2, hgt, 1.8), lam(['#cdb894', '#b9a27c', '#d8c7a2'][i % 3]), x, hgt / 2, z));
    scene.add(mesh(roofG, lam(['#7d3b2c', '#5d4a3a', '#8a4a2c'][i % 3]), x, hgt + 0.6, z));
  }
  // Green trees inside the wall, around the town (the battlefield itself stays an empty meadow)
  const trunk = new THREE.CylinderGeometry(0.15, 0.2, 0.8, 6), crown = new THREE.ConeGeometry(0.9, 2, 7), bush = new THREE.IcosahedronGeometry(0.9, 0);
  const leaf = [lam('#3f8a3c'), lam('#4f9c42'), lam('#357a38')], trunkM = lam('#5a3d25');
  for (let i = 0; i < 55; i++) {
    const x = -4 - r() * 12, z = -12 + r() * 22;
    if (x > -14.5 && x < -4 && z > -8.5 && z < 9 && r() < 0.6) continue; // keep the streets between houses mostly open
    const t = new THREE.Group(); t.position.set(x, 0, z);
    const s = 0.8 + r() * 0.7; t.scale.setScalar(s);
    t.add(mesh(trunk, trunkM, 0, 0.4, 0));
    if (i % 3 === 0) { const b = mesh(bush, leaf[i % 3], 0, 1.5, 0); b.scale.set(1, 1.1, 1); t.add(b); }
    else { t.add(mesh(crown, leaf[i % 3], 0, 1.6, 0)); const top = mesh(crown, leaf[(i + 1) % 3], 0, 2.4, 0); top.scale.setScalar(0.75); t.add(top); }
    scene.add(t);
  }
  // Cannon on the walkway
  const cannon = new THREE.Group(); cannon.position.set(-1.1, WALL_H, 0);
  const barrel = mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.1, 10), lam('#2c2c30'), 0.3, 0.45, 0); barrel.rotation.z = -Math.PI / 2.6; cannon.add(barrel);
  cannon.add(mesh(new THREE.BoxGeometry(0.7, 0.3, 0.5), lam('#6b4a2a'), 0, 0.2, 0));
  scene.add(cannon);
  return { cannon };
}

function ensureRenderer(container) {
  if (R && R.container === container) return R;
  const canvas = container.querySelector('#field'), overlay = container.querySelector('#overlay');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200);
  camera.position.set(CAM.x, CAM.y, CAM.z); camera.lookAt(CAM.lx, 0.6, CAM.lz);
  const hemi = new THREE.HemisphereLight('#cfe3ff', '#5a4630', 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.0); sun.position.set(-8, 22, 14); sun.target.position.set(12, 0, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, near: 1, far: 70 });
  scene.add(sun, sun.target);
  const world = buildWorld(scene);
  const dyn = new THREE.Group(); scene.add(dyn);
  R = { container, canvas, overlay, renderer, scene, camera, hemi, sun, dyn, world, ctx: overlay.getContext('2d'), raycaster: new THREE.Raycaster(), w: 0, h: 0 };
  if (location.search.includes('debug')) window.__R = R;
  return R;
}
function fit() {
  const w = R.container.clientWidth || 960, h = Math.round(w * 9 / 16), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (w === R.w && h === R.h) return;
  R.w = w; R.h = h;
  R.renderer.setPixelRatio(dpr); R.renderer.setSize(w, h, false);
  R.overlay.width = w * dpr; R.overlay.height = h * dpr; R.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  R.camera.aspect = w / h; R.camera.updateProjectionMatrix();
}
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), X_AXIS = new THREE.Vector3(1, 0, 0);
function toScreen(x, y, z) { _v.set(x, y, z).project(R.camera); return [(_v.x + 1) / 2 * R.w, (1 - _v.y) / 2 * R.h, _v.z]; }

// ---------- small 3D helpers ----------
const G = {
  sphere: new THREE.SphereGeometry(1, 12, 8), arrow: new THREE.CylinderGeometry(0.03, 0.03, 0.6, 5).rotateZ(Math.PI / 2),
  ring: new THREE.TorusGeometry(1, 0.08, 6, 32).rotateX(Math.PI / 2), disc: new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
  pillar: new THREE.CylinderGeometry(1, 1, 14, 16, 1, true), gem: new THREE.OctahedronGeometry(0.18),
  log: new THREE.CylinderGeometry(0.16, 0.16, 1, 7), spike: new THREE.ConeGeometry(0.12, 0.6, 6),
  arc: new THREE.TorusGeometry(1, 0.11, 6, 28, Math.PI * 0.85), shell: new THREE.CylinderGeometry(0.55, 0.75, 2.2, 18, 1, true),
  spear: new THREE.ConeGeometry(0.16, 1.6, 8).rotateZ(-Math.PI / 2),
};
const basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

function buildBarricade(len) {
  const g = new THREE.Group(), wood = lam('#8b5e34'), dark = lam('#5d3d22');
  const l = len * S;
  for (const [y, rot] of [[0.35, 0.1], [0.75, -0.08]]) { const m = mesh(G.log, wood, 0, y, 0); m.scale.set(1, l, 1); m.rotation.x = Math.PI / 2 + rot; g.add(m); }
  for (let z = -l / 2 + 0.2; z <= l / 2 - 0.1; z += 0.45) { const p = mesh(G.log, dark, 0.1, 0.5, z); p.scale.set(0.7, 1.1, 0.7); p.rotation.z = -0.5; g.add(p);
    const sp = mesh(G.spike, lam('#c9b48a'), 0.5, 0.85, z); sp.rotation.z = -Math.PI / 2 + 0.5; g.add(sp); }
  return g;
}
function buildTower(gid) {
  const g = new THREE.Group(), mage = gid === 'mageTower';
  g.add(mesh(new THREE.CylinderGeometry(0.45, 0.6, 1.8, 8), lam(mage ? '#8d8aa0' : '#8b6a45'), 0, 0.9, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.62, 0.55, 0.25, 8), lam(mage ? '#6d6a80' : '#6b4f33'), 0, 1.9, 0));
  if (mage) { const c = mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshLambertMaterial({ color: '#b48cff', emissive: '#6a3cff' }), 0, 2.4, 0); c.name = 'crystal'; g.add(c); }
  else g.add(mesh(new THREE.ConeGeometry(0.7, 0.8, 8), lam('#3f7a3a'), 0, 2.4, 0));
  return g;
}
function buildGolem() {
  const g = new THREE.Group(), rock = lam('#8f8a80'), dk = lam('#6f6a62');
  const d = new THREE.DodecahedronGeometry(0.5);
  const parts = [[0, 0.9, 0, 1.1, rock], [0, 1.75, 0, 0.7, dk], [0, 0.35, -0.4, 0.5, dk], [0, 0.35, 0.4, 0.5, dk], [0.1, 1.1, -0.85, 0.55, rock], [0.1, 1.1, 0.85, 0.55, rock]];
  for (const [x, y, z, s, m] of parts) { const p = mesh(d, m, x, y, z); p.scale.setScalar(s); g.add(p); }
  for (const z of [-0.15, 0.15]) g.add(mesh(new THREE.SphereGeometry(0.07, 6, 4), basic('#7fe6ff'), 0.32, 1.85, z, false));
  return g;
}

// ---------- the battle ----------
// heroes: wall party (max 6); bench: other healthy heroes that can be swapped in during battle.
export function runBattle({ container, ui, stage, heroes, bench: benchHeroes = [], event, blessing, fort, gadgets, spells = [], wallStartFrac = 1, onEnd }) {
  const spv = k => spells.reduce((a, x) => a + (x[k] || 0), 0);
  ensureRenderer(container); fit();
  const { scene, camera, dyn, ctx } = R;
  while (dyn.children.length) dyn.remove(dyn.children[0]);
  const fp = fortParams(fort);
  const syn = computeSynergies(heroes);
  const sum = k => syn.reduce((a, s) => a + (s[k] || 0), 0);
  const atkBonus = sum('atk') + spv('atk'), defBonus = sum('def') + sum('physDef'), rateBonus = sum('rate'), splashBonus = sum('splash');
  const fearImmune = syn.some(s => s.fearImmune);
  const ev = event?.id, bl = blessing?.id, night = ev === 'nightRaid';

  // Lighting per battle (night raid is darker)
  R.hemi.intensity = night ? (bl === 'owlSight' ? 0.7 : 0.45) : 1.1; R.sun.intensity = night ? 0.6 : 2.0;
  R.sun.color.set(night ? '#9fb4ff' : '#fff1d6');
  const sky = new THREE.Color(night ? '#1a2140' : '#9cc3e6');
  scene.background = sky; scene.fog = new THREE.Fog(sky, 38, 80);

  let rangeMult = 1;
  if (ev === 'nightRaid' && bl !== 'owlSight') rangeMult *= 0.65;
  if (bl === 'owlSight') rangeMult *= 1.2;
  let rateMult = 1 + rateBonus + spv('rate');
  if (ev === 'terror' && !fearImmune) rateMult *= 0.7;
  let countMult = 1;
  if (ev === 'brood') countMult *= 1.4;
  if (bl === 'narrowFront') countMult *= 0.75;

  // ----- hero slots -----
  const slots = [...TOP_Z.map(z => ({ row: 'top', x: WALL_X - 39, y: MID + z * 30, z })), ...GROUND_Z.map(z => ({ row: 'ground', x: WALL_X + 42, y: MID + z * 30, z }))];
  const rowOf = h => heroStats(h).melee ? 'ground' : 'top';
  const bench = benchHeroes.map(h => ({ h, down: false }));
  const units = [], fought = new Set();
  function heroObject(h) {
    const g = new THREE.Group();
    const hid = h.heroId;
    if (hid && RIGGED.has(hid) && artMode() === '3d') {
      Promise.all([loadRig(hid), loadShared()]).then(([rig, sh]) => {
        if (!rig || ended) return;
        const m = skClone(rig.tpl); m.scale.multiplyScalar(1.9); m.rotation.y = Math.PI / 2 - 0.45; g.add(m);
        const mixer = new THREE.AnimationMixer(m), act = c => c ? mixer.clipAction(c) : null;
        const a = { mixer, idle: act(sh.idle), attack: act(rig.attack), ult: act(['mage', 'healer', 'recruit'].includes(h.job) ? sh.ultCast : sh.ultMelee) };
        for (const k of ['attack', 'ult']) if (a[k]) { a[k].setLoop(THREE.LoopOnce, 1); a[k].clampWhenFinished = true; }
        if (a.idle) { a.idle.time = Math.random() * 3; a.idle.play(); }
        mixer.addEventListener('finished', () => { a.cur?.fadeOut(0.25); a.idle?.reset().fadeIn(0.25).play(); a.cur = null; });
        g.userData.anim = a;
      });
    } else if (hid) {
      const sp = spriteObj(`assets/heroes/${hid}.png`, 1.75); sp.name = 'spr'; g.add(sp);
    } else {
      g.add(mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 8), lam(JOBS[h.job].color), 0, 0.65, 0));
      g.add(mesh(new THREE.SphereGeometry(0.22, 8, 6), lam('#f0c9a0'), 0, 1.35, 0));
    }
    const ring = new THREE.Mesh(G.ring, basic('#ffd84f', 0.9)); ring.scale.setScalar(0.65); ring.position.y = 0.05; ring.visible = false; ring.name = 'ult'; g.add(ring);
    const base = new THREE.Mesh(G.disc, basic(rarityColor(h.rarity), 0.55)); base.scale.setScalar(0.5); base.position.y = 0.03; g.add(base);
    return g;
  }
  function deploy(h, slot, hp) {
    const s = heroStats(h), max = s.melee ? 90 + s.def * 14 + s.atk * 4 : 0;
    const u = { h, s, slot, x: slot.x, y: slot.y, cd: 0.4 + Math.random() * 0.4, ult: 0, hp: hp ?? max, max, lunge: 0, obj: heroObject(h) };
    u.obj.position.set(wx(u.x), slot.row === 'top' ? WALL_H + 0.08 : 0, wz(u.y));
    dyn.add(u.obj); slot.unit = u; units.push(u); fought.add(h);
    return u;
  }
  function undeploy(u) { dyn.remove(u.obj); u.slot.unit = null; units.splice(units.indexOf(u), 1); }
  // Play a one-shot clip ('attack' | 'ult') squeezed into `within` seconds; returns seconds until the hit frame.
  function animate(u, kind, within) {
    const a = u.obj.userData.anim, act = a?.[kind];
    if (!act) return Math.min(0.25, within * 0.3);
    const dur = act.getClip().duration, ts = Math.min(4, Math.max(1, dur / within));
    a.idle?.fadeOut(0.08); a.cur && a.cur !== act && a.cur.fadeOut(0.08);
    act.reset().setEffectiveTimeScale(ts).setEffectiveWeight(1).fadeIn(0.08).play(); a.cur = act;
    return Math.min(0.6, dur / ts * (kind === 'ult' ? 0.5 : 0.42));
  }
  for (const h of heroes) {
    const slot = slots.find(s => !s.unit && s.row === rowOf(h));
    if (slot) deploy(h, slot); else bench.unshift({ h, down: false });
  }

  const totalDef = (units.reduce((a, u) => a + u.s.def, 0) + fp.wallDef) * (1 + defBonus);
  const defRed = Math.min(0.75, totalDef / (totalDef + 160));
  const healPerSec = () => units.reduce((a, u) => a + u.s.heal, 0) * (1 + atkBonus);
  let wallMax = stage.tutorial ? 5000 : (600 + stage.n * 70) * fp.wallHpMult;
  if (bl === 'solenneGrace') wallMax *= 1.3;
  wallMax *= 1 + spv('wallHp');
  let wallHp = wallMax * wallStartFrac;

  const queue = [];
  for (const sp of stage.spawns) {
    const cnt = ENEMIES[sp.type].boss ? sp.count : Math.max(1, Math.round(sp.count * countMult));
    for (let i = 0; i < cnt; i++) queue.push({ type: sp.type, t: (sp.delay || 0) + i * (sp.every || 1) + Math.random() * 0.4, scale: sp.scale });
  }
  queue.sort((a, b) => a.t - b.t);
  const totalEnemies = queue.length;

  const enemies = [], shots = [], fx = [], texts = [], pits = [], barricades = [], towers = [], golems = [];
  const towerStock = [...(gadgets?.towers || [])];
  let golemStock = gadgets?.golems || 0;
  let time = 0, kills = 0, xpPool = 0, stones = { small: 0, large: 0 }, ended = false, last = performance.now();
  let speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
  let orderTime = 0, orderCd = 0, pitCd = 0, cannonCd = 0, mode = null, benchSel = null;
  let phase = 'prep';
  // tap-to-focus target, timed buffs/debuffs, ult zones and mines
  let focusE = null, wallInvT = 0, lightT = 0, fearT = 0, atkBuffT = 0, rateBuffT = 0, rangeDebT = 0, healDebT = 0;
  const zones = [], mines = [];
  const healF = () => healDebT > 0 ? 0.5 : 1;
  const atkMul = () => atkBuffT > 0 ? 1.25 : 1;
  const isFlying = e => e.d.flying && !(e.groundT > 0);
  const rangeNow = u => u.s.range * rangeMult * (night && bl !== 'owlSight' && lightT > 0 ? 1 / 0.65 : 1) * (!u.s.melee && rangeDebT > 0 ? 0.8 : 1);
  // optional lesson mission (stage 1-5)
  const mission = stage.mission; let mProg = 0, mDone = false; const pitSeen = new Set();
  function mHit(id, n = 1) {
    if (!mission || mDone || mission.id !== id) return;
    mProg += n; if (mProg >= mission.goal) { mDone = true; flash(`★ Mission complete: ${mission.text}!`, 2.5); sfx('gem'); }
  }
  const hasCommander = () => units.some(u => u.h.job === 'commander');

  // ----- effects -----
  const pending = [], parts = [];
  const later = (t, fn) => pending.push({ t, fn });
  let shake = 0, flashA = 0, flashC = '#ffffff';
  function addFx(obj, dur, upd) { dyn.add(obj); fx.push({ obj, t: dur, dur, upd }); }
  const addMat = {};
  const glow = c => addMat[c] || (addMat[c] = new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  // particles: small additive spheres with velocity, gravity and a shrinking life
  function burst(X, Y, Z, color, n, spd = 4, size = 0.12, life = 0.6, grav = -6, up = 1) {
    for (let i = 0; i < n; i++) {
      if (parts.length > 900) break;
      const m = new THREE.Mesh(G.sphere, glow(color)); m.position.set(X, Y, Z); m.scale.setScalar(size * (0.6 + Math.random() * 0.8)); dyn.add(m);
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.2) * up;
      const v = new THREE.Vector3(Math.cos(a) * (1 - Math.abs(e) * 0.5), e + 0.4 * up, Math.sin(a)).multiplyScalar(spd * (0.4 + Math.random() * 0.8));
      parts.push({ m, v, t: life * (0.6 + Math.random() * 0.6), life, s: m.scale.x, grav });
    }
  }
  function rainFx(X, Z, r, color, n, shape = 'arrow') {
    for (let i = 0; i < n; i++) later(Math.random() * 0.5, () => {
      const m = new THREE.Mesh(shape === 'arrow' ? G.arrow : G.sphere, glow(color)); if (shape !== 'arrow') m.scale.setScalar(0.15); else m.rotation.z = Math.PI / 2;
      const x = X + (Math.random() - 0.5) * r * 2, z = Z + (Math.random() - 0.5) * r * 2; m.position.set(x - 1.5, 9, z); dyn.add(m);
      parts.push({ m, v: new THREE.Vector3(3, -22, 0), t: 0.42, life: 0.42, s: m.scale.x, grav: 0, keep: true, onEnd: () => burst(x, 0.2, z, color, 4, 2.5, 0.08, 0.35) });
    });
  }
  function meteorFx(X, Z, color, onHit) {
    const m = new THREE.Mesh(G.sphere, glow(color)); m.scale.setScalar(0.9); m.position.set(X - 6, 16, Z - 2); dyn.add(m);
    const from = m.position.clone(), to = new THREE.Vector3(X, 0.5, Z);
    addFx(m, 0.6, (f, k) => { m.position.lerpVectors(to, from, k); burst(m.position.x, m.position.y, m.position.z, '#ffb347', 2, 1, 0.25, 0.4, 0, 0.3); if (f.t <= 0.02 && !f.hit) { f.hit = true; onHit(); } });
  }
  function domeFx(color) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(-1.4, 0, 0);
    addFx(m, 1.4, (f, k) => { const s = 11 * Math.min(1, (1 - k) * 3); m.scale.set(s * 0.45, s * 0.55, s); m.material.opacity = 0.35 * Math.min(1, k * 2); });
    for (let i = 0; i < 40; i++) later(Math.random() * 0.8, () => burst(-1.4 + (Math.random() - 0.5) * 3, WALL_H, (Math.random() - 0.5) * 18, color, 2, 1.2, 0.12, 1, 2.5, 2));
  }
  function boom(X, Y, Z, r, color, dur = 0.35) {
    const m = new THREE.Mesh(G.sphere, basic(color, 0.7)); m.position.set(X, Y, Z);
    addFx(m, dur, (f, k) => { m.scale.setScalar(r * (0.3 + 0.7 * (1 - k))); m.material.opacity = 0.7 * k; });
  }
  function ringFx(X, Z, r, color, y = 0.1) {
    const m = new THREE.Mesh(G.ring, basic(color, 0.9)); m.position.set(X, y, Z);
    addFx(m, 0.6, (f, k) => { m.scale.setScalar(r * (1 - k * 0.8)); m.material.opacity = 0.9 * k; });
  }
  function pillarFx(X, Z, r, color) {
    const m = new THREE.Mesh(G.pillar, basic(color, 0.6)); m.position.set(X, 7, Z); m.material.side = THREE.DoubleSide;
    addFx(m, 0.9, (f, k) => { m.scale.set(r * (0.4 + k), 1, r * (0.4 + k)); m.material.opacity = 0.6 * k; });
  }
  function slashFx(X, Y, Z, color = '#ffffff') {
    const m = new THREE.Mesh(G.ring, basic(color, 1)); m.position.set(X, Y, Z); m.rotation.set(0.3, 0, Math.PI / 2.4);
    addFx(m, 0.18, (f, k) => { m.scale.setScalar(0.5 + (1 - k) * 0.4); m.material.opacity = k; });
  }
  // Melee aura: every hit flares a colored aura around the hero, a big weapon arc (or spear thrust streak)
  // and a shockwave on the target.
  const fadeMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const auraTex = makeCanvasTex(64, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    for (let x = 0; x < w; x += 2) { g.fillStyle = `rgba(0,0,0,${0.35 + Math.random() * 0.65})`; g.fillRect(x, 0, 2, h); }
  });
  const glowTex = makeCanvasTex(64, 64, (g, w, h) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  const auraColor = u => { const c = new THREE.Color(HERO_DEF[u.h.heroId]?.color || JOBS[u.h.job].color), hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.max(0.8, hsl.s), 0.55); return '#' + c.getHexString(); };
  function auraFx(u, tp, color, thrust) {
    const P = u.obj.position;
    const sm = fadeMat(color, 1); sm.map = auraTex;
    const shell = new THREE.Mesh(G.shell, sm); shell.position.set(P.x, P.y + 1.1, P.z);
    addFx(shell, 0.45, (f, k) => { shell.scale.set(1 + (1 - k) * 0.5, 0.6 + (1 - k) * 0.6, 1 + (1 - k) * 0.5); shell.position.y = P.y + 0.66 * shell.scale.y + 0.05; shell.material.opacity = k; shell.rotation.y += 0.25; });
        const gm = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    const gs = new THREE.Sprite(gm); gs.position.set(P.x, P.y + 1, P.z); gs.renderOrder = 5;
    addFx(gs, 0.5, (f, k) => { gs.scale.setScalar(2.4 + (1 - k) * 1.4); gm.opacity = k; });
    const gr = new THREE.Mesh(G.ring, fadeMat(color, 0.9)); gr.position.set(P.x, P.y + 0.08, P.z);
    addFx(gr, 0.45, (f, k) => { gr.scale.setScalar(0.4 + (1 - k) * 1.3); gr.material.opacity = 0.9 * k; });
    for (let i = 0; i < 10; i++) { // sparks spiralling up around the hero
      if (parts.length > 900) break;
      const a = i / 10 * Math.PI * 2, m = new THREE.Mesh(G.sphere, glow(color)); m.scale.setScalar(0.07 + Math.random() * 0.05);
      m.position.set(P.x + Math.cos(a) * 0.6, P.y + 0.2, P.z + Math.sin(a) * 0.6); dyn.add(m);
      parts.push({ m, v: new THREE.Vector3(-Math.sin(a) * 1.5, 3 + Math.random() * 2, Math.cos(a) * 1.5), t: 0.5, life: 0.5, s: m.scale.x, grav: 0 });
    }
    const dir = new THREE.Vector3(tp.x - P.x, 0, tp.z - P.z), dist = Math.max(0.6, dir.length()); dir.normalize();
    const yaw = Math.atan2(-dir.z, dir.x);
    if (thrust) { // long glowing spear streak shooting toward the target
      const st = new THREE.Mesh(G.spear, fadeMat(color, 0.9)), mid = P.clone().addScaledVector(dir, 0.6); mid.y = tp.y;
      st.position.copy(mid); st.rotation.y = yaw;
      addFx(st, 0.25, (f, k) => { st.position.copy(mid).addScaledVector(dir, (1 - k) * (dist - 0.4)); st.scale.set(0.6 + (1 - k) * 1.2, 1, 1); st.material.opacity = 0.9 * k; });
    } else { // sweeping crescent in front of the hero
      const arc = new THREE.Mesh(G.arc, fadeMat(color, 0.95)); arc.position.set(P.x + dir.x * 0.7, tp.y, P.z + dir.z * 0.7);
      arc.rotation.set(Math.PI / 2 - 0.35, 0, yaw - Math.PI * 0.42); arc.scale.setScalar(1.1);
      const w = new THREE.Mesh(G.arc, fadeMat('#ffffff', 0.8)); w.scale.setScalar(0.92); arc.add(w);
      const r0 = arc.rotation.z;
      addFx(arc, 0.26, (f, k) => { arc.rotation.z = r0 - (1 - k) * 1.6; arc.scale.setScalar(1.1 + (1 - k) * 0.5); arc.material.opacity = 0.95 * k; w.material.opacity = 0.8 * k; });
    }
    const sw = new THREE.Mesh(G.ring, fadeMat(color, 0.9)); sw.position.copy(tp); sw.rotation.set(0, 0, Math.PI / 2); sw.rotation.y = yaw;
    addFx(sw, 0.3, (f, k) => { sw.scale.setScalar(0.25 + (1 - k) * 1.1); sw.material.opacity = 0.9 * k; });
    burst(tp.x, tp.y, tp.z, color, 12, 4.5, 0.09, 0.35); burst(tp.x, tp.y, tp.z, '#ffffff', 5, 3, 0.06, 0.25);
  }
  // ===== Magic attack: charge -> core -> trail -> burst + sparks -> reaction -> sound -> damage number =====
  const spriteMats = {};
  const glowMat = c => spriteMats[c] || (spriteMats[c] = new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const ringV = new THREE.TorusGeometry(1, 0.045, 6, 40); // ring in the XY plane, turned to face the camera
  const lighter = (c, l = 0.85) => { const k = new THREE.Color(c), hsl = {}; k.getHSL(hsl); k.setHSL(hsl.h, hsl.s, Math.max(hsl.l, l)); return '#' + k.getHexString(); };
  function glowSprite(color, size, own) {
    const sp = new THREE.Sprite(own ? new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }) : glowMat(color));
    sp.scale.setScalar(size); return sp;
  }
  // 1. CHARGE: energy gathers at the caster's hand while the cast animation winds up.
  function chargeFx(P, dur, color) {
    const orb = glowSprite(color, 0.1, true); orb.position.copy(P);
    addFx(orb, dur, (f, k) => { const g = 1 - k; orb.scale.setScalar(0.15 + g * 0.9 + Math.sin(time * 60) * 0.06); orb.material.opacity = 0.4 + g * 0.6; });
    const core = glowSprite('#ffffff', 0.1, true); core.position.copy(P);
    addFx(core, dur, (f, k) => { core.scale.setScalar(0.05 + (1 - k) * 0.35); });
    const rune = new THREE.Mesh(ringV, fadeMat(color, 0.9)); rune.position.copy(P); rune.quaternion.copy(camera.quaternion);
    addFx(rune, dur, (f, k) => { rune.scale.setScalar(0.25 + k * 0.6); rune.material.opacity = 0.9 * (1 - k * 0.6); rune.rotateZ(0.15); });
    const waves = 3, n = 6;
    for (let w = 0; w < waves; w++) later(dur * w / waves * 0.8, () => {
      const life = Math.max(0.12, dur * 0.45);
      for (let i = 0; i < n; i++) {
        if (parts.length > 900) break;
        const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(0.7 + Math.random() * 0.5);
        const m = new THREE.Mesh(G.sphere, glow(i % 2 ? color : lighter(color))); m.position.copy(P).add(d); m.scale.setScalar(0.06); dyn.add(m);
        parts.push({ m, v: d.clone().multiplyScalar(-1 / life), t: life, life, s: 0.06, grav: 0, grow: true });
      }
    });
  }
  // 2. CORE: white-hot centre + coloured glow + a small spinning ring.
  function magicCore(color, big) {
    const g = new THREE.Group(), k = big ? 1.25 : 1;
    const c = new THREE.Mesh(G.sphere, basic('#ffffff')); c.scale.setScalar(0.11 * k); g.add(c);
    g.add(glowSprite(color, 0.95 * k), glowSprite(lighter(color), 0.45 * k));
    const r = new THREE.Mesh(ringV, fadeMat(lighter(color, 0.7), 0.9)); r.scale.setScalar(0.28 * k); r.name = 'spin'; g.add(r);
    return g;
  }
  // 3. TRAIL: shrinking glow sprites left behind + a few drifting sparkles.
  function magicTrail(s) {
    const p = s.obj.position;
    if (parts.length < 900) {
      const sp = glowSprite(s.color, 0.75); sp.position.copy(p); dyn.add(sp);
      parts.push({ m: sp, v: new THREE.Vector3(), t: 0.28, life: 0.28, s: 0.75, grav: 0 });
      if (s.last) { // fill the gap between frames so the trail stays continuous at high speed
        const mid = glowSprite(s.color, 0.5); mid.position.lerpVectors(p, s.last, 0.5); dyn.add(mid);
        parts.push({ m: mid, v: new THREE.Vector3(), t: 0.2, life: 0.2, s: 0.5, grav: 0 });
      }
    }
    if (Math.random() < 0.6) burst(p.x, p.y, p.z, lighter(s.color), 1, 0.8, 0.05, 0.4, -1, 0.5);
    s.last = p.clone();
  }
  // 4. BURST + SPARKS: white flash, coloured bloom, camera-facing shockwave, ground ring, flying spark streaks, embers.
  function sparks(P, color, n, spd = 9) {
    for (let i = 0; i < n; i++) {
      if (parts.length > 900) break;
      const m = new THREE.Mesh(G.arrow, glow(i % 3 ? color : '#ffffff')); m.position.copy(P); dyn.add(m);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 - 0.15, Math.random() - 0.5).normalize().multiplyScalar(spd * (0.5 + Math.random() * 0.7));
      parts.push({ m, v, t: 0.35 + Math.random() * 0.2, life: 0.5, s: 1, grav: -14, streak: true });
    }
  }
  function magicHitFx(P, color, r = 1, big = false) {
    const fl = glowSprite('#ffffff', 0.1, true); fl.position.copy(P); fl.renderOrder = 6;
    addFx(fl, 0.14, (f, k) => { fl.scale.setScalar(r * (1.2 + (1 - k) * 1.8)); fl.material.opacity = k; });
    const bl = glowSprite(color, 0.1, true); bl.position.copy(P);
    addFx(bl, 0.38, (f, k) => { bl.scale.setScalar(r * (1.5 + (1 - k) * 2.2)); bl.material.opacity = k * 0.9; });
    const sw = new THREE.Mesh(ringV, fadeMat(lighter(color), 1)); sw.position.copy(P); sw.quaternion.copy(camera.quaternion);
    addFx(sw, 0.32, (f, k) => { sw.scale.setScalar(r * (0.3 + (1 - k) * 1.9)); sw.material.opacity = k; });
    const gr = new THREE.Mesh(G.ring, fadeMat(color, 0.8)); gr.position.set(P.x, 0.08, P.z);
    addFx(gr, 0.45, (f, k) => { gr.scale.setScalar(r * (0.3 + (1 - k) * 1.6)); gr.material.opacity = 0.8 * k; });
    sparks(P, lighter(color), big ? 18 : 11, big ? 11 : 8);
    burst(P.x, P.y, P.z, color, big ? 14 : 8, 2.5, 0.09, 0.7, 1.2, 1); // embers floating up
  }
  // 5. REACTION: enemy flashes the spell colour, gets knocked back and squashed; a tiny hit-stop sells the impact.
  let hitStop = 0, hitStopCd = 0;
  function react(e, color) {
    e.numC = lighter(color, 0.72);
  }
  function doHitStop(t) { if (hitStopCd <= 0 || t > hitStop + 0.02) { hitStop = Math.max(hitStop, t); hitStopCd = 0.3; } }
  // Particles blasted out in the direction of the hit: a cone of spark streaks, a few heavier chunks, a white puff.
  function hitBlast(P, dir, color, big) {
    const n = big ? 14 : 8;
    for (let i = 0; i < n; i++) {
      if (parts.length > 900) break;
      const v = dir.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(0.9)).normalize()
        .multiplyScalar((big ? 12 : 9) * (0.5 + Math.random() * 0.7));
      const m = new THREE.Mesh(G.arrow, glow(i % 3 ? color : '#ffffff')); m.position.copy(P); dyn.add(m);
      parts.push({ m, v, t: 0.25 + Math.random() * 0.2, life: 0.4, s: 1, grav: -16, streak: true });
    }
    for (let i = 0; i < (big ? 5 : 3); i++) {
      if (parts.length > 900) break;
      const v = dir.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.6 + 0.3, Math.random() - 0.5)).normalize().multiplyScalar(4 + Math.random() * 3);
      const m = new THREE.Mesh(G.sphere, glow(color)); m.position.copy(P); m.scale.setScalar(0.08 + Math.random() * 0.06); dyn.add(m);
      parts.push({ m, v, t: 0.5, life: 0.5, s: m.scale.x, grav: -14 });
    }
    const puff = glowSprite('#ffffff', 0.1, true); puff.position.copy(P).addScaledVector(dir, 0.25);
    addFx(puff, 0.12, (f, k) => { puff.scale.setScalar((big ? 1.6 : 1.1) * (0.6 + (1 - k))); puff.material.opacity = k; });
  }
  function gemFx(X, Y, Z) {
    const m = new THREE.Mesh(G.gem, basic('#c77dff', 1)); m.position.set(X, Y, Z);
    addFx(m, 0.7, (f, k) => { m.position.y = Y + (1 - k) * 1.4; m.rotation.y += 0.2; m.material.opacity = k; });
  }
  // Floating numbers: pop in big, settle, drift up in a small arc and fade. size>1 for big hits.
  function floatText(X, Y, Z, txt, color, size = 1, glow = false) {
    texts.push({ X, Y, Z, txt, color, size, glow, t: 0, life: 0.85 + size * 0.15, vx: (Math.random() - 0.5) * 0.9, tilt: (Math.random() - 0.5) * 0.25 });
  }
  let banner = '', bannerT = 0;
  function flash(m, t = 2) { banner = m; bannerT = t; }

  // ----- enemies -----
  const eHeight = d => d.r * 2.8 * S * 1.35;
  function spawn(q) {
    const d = ENEMIES[q.type], sc = stage.scale * (q.scale || 1);
    const band = bl === 'narrowFront' ? [MID - 55, MID + 55] : [FIELD_TOP + 12, FIELD_BOT - 12];
    const e = { type: q.type, d, x: W + 20 + Math.random() * 30, y: band[0] + Math.random() * (band[1] - band[0]),
      hp: d.hp * sc, max: d.hp * sc, atk: d.atk * sc, atkCd: 1, dir: 0, phase: Math.random() * 6, hitT: 0, flash: 0, flashC: new THREE.Color('#ffffff'), kb: 0, mats: [], obj: new THREE.Group() };
    const hgt = eHeight(d);
    e.obj.position.set(wx(e.x), 0, wz(e.y));
    const shadow = new THREE.Mesh(G.disc, basic('#000000', 0.25)); shadow.scale.setScalar(d.r * S * 1.2); shadow.position.y = 0.02; e.obj.add(shadow);
    const body = new THREE.Group(); body.name = 'body'; e.obj.add(body);
    if (artMode() === '2d') { const sp = spriteObj(`assets/monsters/${q.type}.png`, hgt * (d.boss ? 1.15 : 1.3), FLIP.has(q.type)); body.add(sp); e.mats.push(sp.material); }
    else loadModel(d.model || q.type).then(t => {
      if (!t) { const fm = lam('#3a2f40'); e.mats.push(fm); body.add(mesh(new THREE.DodecahedronGeometry(hgt / 2), fm, 0, hgt / 2, 0)); return; }
      const m = tintModel(t.clone(), d.tint); m.scale.multiplyScalar(hgt); m.rotation.y = -Math.PI / 2 + 0.45; body.add(m);
      m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); e.mats.push(o.material); } }); // own materials so hits can flash this enemy only
    });
    e.trait = d.trait; e.tt = 1 + Math.random() * 2; e.first = true;
    Object.assign(e, { root: 0, freeze: 0, shield: 0, shieldT: 0, coverT: 0, mistT: 0, groundT: 0, hasteT: 0, hexT: 0, hatch: 0 });
    if (d.boss) bossInit(e);
    if (q.at) { e.x = q.at.x + (Math.random() - 0.5) * 40; e.y = Math.max(FIELD_TOP + 12, Math.min(FIELD_BOT - 12, q.at.y + (Math.random() - 0.5) * 60)); }
    dyn.add(e.obj); enemies.push(e);
  }
  function kill(e, noLoot) {
    if (e.dead) return;
    e.dead = true; kills++;
    if (!noLoot) { xpPool += e.d.xp; if (e.d.boss) stones.large += 3; else stones.small += 1; }
    if (e.type === 'webBreaker' && focusE === e) mHit('markBreaker');
    if (focusE === e) focusE = null;
    for (const b of enemies) if (b !== e && !b.dead) b.ai?.cast?.onDeath?.(e);
    if (e.hexT > 0 && e.hex) { const v = Math.min(e.hex.pool.left, wallRaw(e.hex.v)); e.hex.pool.left -= v; wallTake(v); floatText(wx(e.x), 1.5, wz(e.y), 'OSSUARY!', '#b06bff'); }
    if (e.ai?.cast) bossEnd(e, false);
    const o = e.obj, y0 = o.position.y;
    gemFx(o.position.x, y0 + eHeight(e.d), o.position.z); sfx('enemyDie'); sfx('gem', 0.05);
    fx.push({ obj: o, t: 0.4, dur: 0.4, upd: (f, k) => { o.scale.setScalar(Math.max(0.01, k)); o.position.y = y0 - (1 - k) * 0.5; } });
  }
  // Base hit feel for EVERY hit (heroes, towers, golems, cannon, spells): white flash, sound, particles blasted
  // away from the attacker, knockback, screen shake + a tiny freeze. src = attacker/blast point in field px.
  // tag = what dealt the hit ({ k: 'basic' | 'tower' | 'golem' | 'ult' | 'cannon', id }) for boss break points and missions
  function damage(e, amount, type, src, color, tag) {
    if (e.dead) return;
    if (e.trait === 'ethereal' && type !== 'magic' && Math.random() < 0.35) { if (Math.random() < 0.3) floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.4, e.obj.position.z, 'MISS', '#aab'); return; }
    let res = type === 'magic' ? e.d.magRes : e.d.physRes;
    if (e.resO) res = type === 'magic' ? e.resO.mag : e.resO.phys;
    let dmg = amount * (1 - res) * (e.stone ? 0.15 : 1);
    if (type !== 'magic' && e.mistT > 0) dmg *= 0.45;
    if (type === 'magic' && e.mistT > 0) { e.mistT = 0; floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.8, e.obj.position.z, 'MIST CLEARED', '#fff6c0'); }
    if (e.coverT > 0) dmg *= e.coverF;
    if (e.groundT > 0) dmg *= 1.15;
    if (e.ai) bossPoints(e, tag, type);
    if (tag?.k === 'ult' && tag.hero !== 'ilsa' && e.root > 0) mHit('rootCombo');
    if (e.shield > 0) { const a = Math.min(e.shield, dmg); e.shield -= a; dmg -= a; if (a > 0 && Math.random() < 0.4) floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.4, e.obj.position.z, 'SHIELD', '#9fd8ff'); }
    e.hp -= dmg;
    const big = dmg >= e.max * 0.2 || e.hp <= 0;
    let dx = e.x - (src ? src.x : WALL_X), dy = e.y - (src ? src.y : e.y); const dl = Math.hypot(dx, dy);
    if (dl < 1) { dx = 1; dy = 0; } else { dx /= dl; dy /= dl; }
    e.hitT = 0.22; e.flash = 1; e.flashC.set('#ffffff');
    if (!e.d.boss) {
      const kb = (big ? 16 : 8) * (e.d.flying ? 1.3 : 1);
      e.x = Math.min(W + 40, e.x + dx * kb); e.y = Math.max(FIELD_TOP + 8, Math.min(FIELD_BOT - 8, e.y + dy * kb * 0.7)); e.kb = 0.18;
    } else e.kb = 0.1;
    const P = ePos(e), c = color || (type === 'magic' ? '#ffb070' : '#fff1c9');
    hitBlast(P, new THREE.Vector3(dx, 0.25, dy).normalize(), c, big);
    sfx(big ? 'hitBig' : 'hit');
    shake = Math.max(shake, big ? 0.2 : 0.07); doHitStop(big ? 0.07 : 0.035);
    floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.4, e.obj.position.z, Math.round(dmg) + (big ? '!' : ''),
      type === 'magic' ? (e.numC || '#ffb070') : '#ffffff', big ? 1.5 : 1, type === 'magic');
    if (e.hp <= 0) kill(e);
  }
  const ePos = e => new THREE.Vector3(e.obj.position.x, e.obj.position.y + eHeight(e.d) * 0.5, e.obj.position.z);

  // ----- input -----
  const btn = id => ui.querySelector(id);
  btn('#sk-order').onclick = () => { if (phase === 'fight' && orderCd <= 0 && hasCommander()) { sfx('order'); orderTime = 8; orderCd = 30; ringFx(-1.4, 0, 6, '#ffd84f', WALL_H + 0.2); } };
  btn('#sk-pit').onclick = () => { if (pitCd <= 0) mode = mode === 'pit' ? null : 'pit'; };
  btn('#sk-cannon').onclick = () => { if (phase === 'fight' && cannonCd <= 0) mode = mode === 'cannon' ? null : 'cannon'; };
  btn('#sk-barricade').onclick = () => { mode = mode === 'barricade' ? null : 'barricade'; };
  btn('#sk-tower').onclick = () => { if (towerStock.length) mode = mode === 'tower' ? null : 'tower'; };
  btn('#sk-golem').onclick = () => { if (golemStock > 0) mode = mode === 'golem' ? null : 'golem'; };
  btn('#sk-speed').onclick = () => { speed = speed >= 3 ? 1 : speed + 1; };
  btn('#sk-start').onclick = () => { if (phase !== 'fight') { sfx('wave'); spellIntro(); } phase = 'fight'; mode = null; };

  const benchEl = btn('#bench');
  function renderBench() {
    benchEl.innerHTML = '';
    const lbl = document.createElement('span'); lbl.className = 'blabel';
    lbl.textContent = bench.length ? (benchSel ? 'Now tap a matching spot on the field →' : 'Reserve (tap to swap in):') : 'No reserve heroes.';
    benchEl.append(lbl);
    bench.forEach(b => {
      const el = document.createElement('button'); el.className = 'bh' + (b === benchSel ? ' sel' : '') + (b.down ? ' down' : '');
      el.disabled = b.down;
      el.innerHTML = (b.h.heroId ? `<img src="assets/heroes/${b.h.heroId}.png">` : `<i style="background:${JOBS[b.h.job].color}">${b.h.name[0]}</i>`) +
        `<span>${b.h.name}<small>${JOBS[b.h.job].name} · ${rowOf(b.h) === 'top' ? 'ranged' : 'melee'}${b.down ? ' · down' : ''}</small></span>`;
      el.onclick = () => { benchSel = benchSel === b ? null : b; mode = null; renderBench(); };
      benchEl.append(el);
    });
  }
  renderBench();

  function slotScreen(s) { return toScreen(wx(s.x), (s.row === 'top' ? WALL_H : 0) + 0.9, wz(s.y)); }
  function swapInto(slot) {
    const b = benchSel; if (!b) return;
    if (rowOf(b.h) !== slot.row) return flash(slot.row === 'top' ? 'The wall top is for ranged heroes only' : 'The ground spots are for melee heroes only');
    bench.splice(bench.indexOf(b), 1);
    if (slot.unit) { const old = slot.unit; bench.push({ h: old.h, down: false, hp: old.hp }); undeploy(old); }
    deploy(b.h, slot, b.hp);
    ringFx(wx(slot.x), wz(slot.y), 1, '#7fe6ff', (slot.row === 'top' ? WALL_H : 0) + 0.1);
    flash(`${b.h.name} moves to ${slot.row === 'top' ? 'the wall top' : 'the front of the wall'}!`, 1.5);
    benchSel = null; renderBench();
  }
  // ----- Magic Academy spells -----
  let starfallDone = !spv('starfall');
  function spellIntro() {
    if (!spells.length) return;
    flash(`🔮 Academy spells: ${spells.map(x => x.name).join(', ')}`, 2.2); sfx('heal');
    spells.forEach((x, i) => later(i * 0.25, () => {
      ringFx(-1.4, 0, 5 + i * 1.5, x.color, WALL_H + 0.3);
      for (let k = 0; k < 8; k++) burst(-1.4, WALL_H + 0.3, (Math.random() - 0.5) * 16, x.color, 3, 1.5, 0.1, 1.1, 2, 2);
    }));
    flashA = 0.3; flashC = spells[0].color;
  }
  function starfall() {
    starfallDone = true; flash('☄ Opening Starfall!', 1.6); sfx('ultCharge');
    const live = enemies.filter(e => !e.dead && e.x < W).sort(() => Math.random() - 0.5).slice(0, 8), dmg = 70 + stage.n * 18;
    live.forEach((t, i) => later(0.3 + i * 0.18, () => {
      const X = wx(t.x), Z = wz(t.y), tx = t.x, ty = t.y;
      meteorFx(X, Z, '#ffd84f', () => {
        for (const e of [...enemies]) if (!e.dead && Math.hypot(e.x - tx, e.y - ty) < 80 + e.d.r) damage(e, dmg, 'magic', { x: tx - 20, y: ty }, '#ffd84f');
        boom(X, 0.8, Z, 2.2, '#ffd84f', 0.5); ringFx(X, Z, 2.6, '#fff1a0'); burst(X, 0.5, Z, '#ffd84f', 24, 6, 0.12, 0.7);
        shake = Math.max(shake, 0.3); sfx('explosion');
      });
    }));
  }
  // JRPG-style ultimate cut-in: hero portrait slides across a diagonal band with speed lines, time slows briefly.
  let slowT = 0;
  function cutIn(u, name, color) {
    const el = document.createElement('div'); el.className = 'cutin'; el.style.setProperty('--cc', color);
    const pic = u.h.heroId ? `<img src="assets/heroes/${u.h.heroId}.png" alt="">` : '';
    el.innerHTML = `<div class="ci-band"><div class="ci-lines"></div>${pic}<div class="ci-txt"><small>${u.h.name}</small><b>${name}</b></div></div>`;
    container.appendChild(el); setTimeout(() => el.remove(), 1300);
    slowT = 0.55;
  }
  const runeTex = makeCanvasTex(256, 256, (g, w, h) => {
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 4; const c = w / 2;
    for (const r of [122, 100, 62]) { g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
    g.lineWidth = 3; for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = k * Math.PI / 3 + i * Math.PI * 2 / 3 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * 100, c + Math.sin(a) * 100); } g.stroke(); }
    g.font = 'bold 15px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.save(); g.translate(c + Math.cos(a) * 111, c + Math.sin(a) * 111); g.rotate(a + Math.PI / 2); g.fillText(glyphs[i], 0, 0); g.restore(); }
  });
  function runeCircle(X, Y, Z, r, color, dur = 1.2) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), fadeMat(color, 1)); m.material.map = runeTex;
    m.position.set(X, Y + 0.06, Z);
    addFx(m, dur, (f, k) => { const g = Math.min(1, (1 - k) * 5); m.scale.setScalar(r * (0.3 + 0.7 * g)); m.rotation.y += 0.04; m.material.opacity = Math.min(1, k * 2.5); });
  }
  // ===== Hero ultimates: every hero has its own mechanic (heroes.js has the names / descriptions) =====
  let castSeq = 0;
  const SUPPORT_ULT = new Set(['rowan', 'liora', 'calla', 'isadora', 'odile', 'mira', 'torvald', 'hobb']);
  const inR = (x, y, r) => enemies.filter(e => !e.dead && e.x < W + 10 && Math.hypot(e.x - x, e.y - y) < r + e.d.r);
  const liveFoes = () => enemies.filter(e => !e.dead && e.x < W);
  function healWall(frac) {
    const v = wallMax * frac * healF(); wallHp = Math.min(wallMax, wallHp + v);
    floatText(-1.4, WALL_H + 2, 0, `+${Math.round(v)}`, '#7fffb0');
  }
  function zoneFx(x, y, r, color, dur) {
    const m = new THREE.Mesh(G.disc, basic(color, 0.4)); m.position.set(wx(x), 0.06, wz(y)); m.scale.setScalar(r * S);
    addFx(m, dur, (f, k) => { m.material.opacity = 0.4 * Math.min(1, k * 4); });
  }
  function laneBeam(y, color, dur = 0.5, w = 0.5) {
    const len = (W - WALL_X) * S, m = new THREE.Mesh(new THREE.BoxGeometry(len, w, w), fadeMat(color, 0.9));
    m.position.set(len / 2, 1.2, wz(y));
    addFx(m, dur, (f, k) => { m.scale.set(1, 0.3 + k, 0.3 + k); m.material.opacity = 0.9 * k; });
  }
  function castUlt(u) {
    const hid = u.h.heroId, hd = HERO_DEF[hid], color = hd?.color || JOBS[u.h.job].color, name = hd?.ult?.name || 'Ultimate';
    const P = u.obj.position, live = liveFoes();
    let tgt = focusE && !focusE.dead && focusE.x < W ? focusE : null;
    if (!tgt) for (const e of live) if (!tgt || e.x < tgt.x) tgt = e;
    const support = SUPPORT_ULT.has(hid) || (!hid && u.s.heal > 0);
    if (!support && !tgt) return flash('No enemies in range yet');
    u.ult = 0; flash(`✦ ${u.h.name}: ${name}!`, 2); sfx('ultCharge'); cutIn(u, name, color);
    runeCircle(P.x, P.y, P.z, 1.6, color, 1.4);
    if (tgt && !support) runeCircle(wx(tgt.x), 0, wz(tgt.y), 150 * S, color, 1.6);
    const hitIn = animate(u, 'ult', 1.4);
    pillarFx(P.x, P.z, 0.6, color); burst(P.x, P.y + 0.3, P.z, color, 30, 2.5, 0.1, 0.9, 3, 2);
    flashA = 0.25; flashC = color;
    const tag = { k: 'ult', id: ++castSeq, hero: hid };
    for (const b of enemies) b.ai?.cast?.onUlt?.(u);
    const D = u.s.atk * (1 + atkBonus) * atkMul() * 8;
    const tx = tgt?.x ?? WALL_X + 300, ty = tgt?.y ?? MID;
    const hitArea = (x, y, r, mult, type = u.s.dmgType, col = color, fn) => { for (const e of inR(x, y, r)) { fn?.(e); damage(e, D * mult, type, { x: x - 20, y }, col, tag); } };
    const bigFx = (x, y, r, col = color, loud = true) => {
      const X = wx(x), Z = wz(y); boom(X, 1, Z, r * S, col, 0.5); ringFx(X, Z, r * S, col);
      burst(X, 0.6, Z, col, 26, 7, 0.13, 0.8); burst(X, 0.6, Z, '#ffffff', 8, 5, 0.1, 0.5);
      shake = Math.max(shake, loud ? 0.45 : 0.2); if (loud) { flashA = 0.4; flashC = col; sfx('ultBoom'); } else sfx('explosion');
    };
    const at = (t, fn) => later(hitIn + t, fn);
    switch (hid) {
      case 'valerian': // three pillars of sunlight across the front line
        for (let i = 0; i < 3; i++) at(i * 0.25, () => { const yy = Math.max(FIELD_TOP + 30, Math.min(FIELD_BOT - 30, ty + (i - 1) * 95)); pillarFx(wx(tx), wz(yy), 2.2, '#fff1b0'); bigFx(tx, yy, 95, color, i === 2); hitArea(tx, yy, 95, 0.75, 'magic'); });
        break;
      case 'morwen': // pull everything into a cluster, then five waves of stars
        at(0, () => { for (const e of inR(tx, ty, 240)) if (!e.d.boss) { e.x += (tx - e.x) * 0.6; e.y += (ty - e.y) * 0.6; } ringFx(wx(tx), wz(ty), 8, color); sfx('magic'); });
        for (let i = 0; i < 5; i++) at(0.4 + i * 0.3, () => { rainFx(wx(tx), wz(ty), 150 * S, '#d9ceff', 8, 'orb'); hitArea(tx, ty, 150, 0.32, 'magic'); if (i === 4) bigFx(tx, ty, 150); else sfx('zap'); });
        break;
      case 'rowan': // musket volley on every enemy + Grand Order
        orderTime = 8; sfx('order', 0.2); ringFx(-1.4, 0, 6, '#ffd84f', WALL_H + 0.2);
        at(0.2, () => { for (const e of liveFoes()) { damage(e, D * 0.35, 'phys', { x: WALL_X, y: e.y }, '#ffe9a8', tag); burst(wx(e.x), 1, wz(e.y), '#ffe9a8', 5, 3, 0.08, 0.3); } sfx('cannonFire'); shake = 0.3; });
        break;
      case 'gideon': { // aim 2s, then one round that pierces the whole lane of the toughest enemy
        flash('Gideon takes aim...', 1.2);
        at(1.2, () => { const t2 = liveFoes().sort((a, b) => b.hp - a.hp)[0]; if (!t2) return; const y = t2.y;
          laneBeam(y, '#ffcf70', 0.6, 0.6); for (const e of liveFoes()) if (Math.abs(e.y - y) < 40 + e.d.r) damage(e, D * 1.8, 'phys', { x: WALL_X, y }, '#ffcf70', tag);
          shake = 0.5; sfx('cannonFire'); sfx('ultBoom'); flashA = 0.4; flashC = '#ffcf70'; });
        break; }
      case 'liora': // three bell rings heal the wall (27% total) and dispel fear for 10s
        fearT = 10; domeFx(color);
        for (let i = 0; i < 3; i++) at(i * 0.5, () => { healWall(0.09); ringFx(-1.4, 0, 5 + i * 2, '#e6fbff', WALL_H + 0.3); sfx('heal'); });
        break;
      case 'draven': // twelve bombs dropped along the lane
        for (let i = 0; i < 12; i++) at(i * 0.09, () => { const x = tx - 40 + i * 28, y = ty + (Math.random() - 0.5) * 110; bigFx(x, y, 70, i % 2 ? '#ff8a3d' : '#ffd84f', i === 11); hitArea(x, y, 70, 0.3, 'magic'); });
        break;
      case 'sable': // strike every visible enemy; finish off the weak ones
        at(0, () => { for (const e of liveFoes()) { const low = e.hp / e.max < 0.35; slashFx(wx(e.x), 1, wz(e.y), low ? '#ff4f6d' : '#c9a0ff'); damage(e, D * (low ? 1.2 : 0.4), 'phys', { x: e.x - 30, y: e.y }, '#c9a0ff', tag); } sfx('slash'); shake = 0.3; });
        break;
      case 'ilsa': // thorny roots hold ground enemies (3s, bosses 1.6s)
        at(0, () => { zoneFx(tx, ty, 200, '#3f8a2a', 3); ringFx(wx(tx), wz(ty), 200 * S, '#7fd04a');
          hitArea(tx, ty, 200, 0.4, 'phys', '#7fd04a', e => { if (!e.d.flying && e.trait !== 'unstoppable') { e.root = Math.max(e.root || 0, e.d.boss ? 1.6 : 3); floatText(wx(e.x), eHeight(e.d) + 0.8, wz(e.y), 'ROOTED', '#7fd04a'); } });
          for (let i = 0; i < 16; i++) burst(wx(tx) + (Math.random() - 0.5) * 6, 0.2, wz(ty) + (Math.random() - 0.5) * 6, '#4caf50', 2, 2, 0.12, 0.8, 1, 2); sfx('impact'); });
        break;
      case 'merrow': // three lightning strikes; +50% on rooted targets
        for (let i = 0; i < 3; i++) at(i * 0.35, () => { pillarFx(wx(tx), wz(ty), 0.7, '#5ad1ff'); bigFx(tx, ty, 130, '#5ad1ff', i === 2);
          for (const e of inR(tx, ty, 130)) damage(e, D * 0.45 * (e.root > 0 ? 1.5 : 1), 'magic', { x: tx - 20, y: ty }, '#5ad1ff', tag); sfx('zap'); });
        break;
      case 'torvald': // the wall cannot be hurt for 4s, then a stomp knocks enemies back
        wallInvT = 4; domeFx('#c9ced6');
        at(0.2, () => { for (const e of liveFoes()) if (e.x < WALL_X + 260) { damage(e, D * 0.5, 'phys', { x: WALL_X, y: e.y }, '#c9ced6', tag); if (!e.d.boss) e.x += 90; } ringFx(1, 0, 8, '#c9ced6'); shake = 0.5; sfx('explosion'); });
        break;
      case 'fenna': // two volleys of wind arrows over a wide area
        for (let i = 0; i < 2; i++) at(i * 0.5, () => { rainFx(wx(tx), wz(ty), 220 * S, '#c8ffd0', 30, 'arrow'); at(0.45, () => { hitArea(tx, ty, 220, 0.45, 'phys'); sfx('arrow'); }); });
        break;
      case 'corvin': // blizzard: freeze the area for 3s (bosses 1.5s)
        at(0, () => { bigFx(tx, ty, 180, '#bfeaff');
          hitArea(tx, ty, 180, 0.5, 'magic', '#bfeaff', e => { if (e.trait !== 'unstoppable') { e.freeze = Math.max(e.freeze || 0, e.d.boss ? 1.5 : 3); floatText(wx(e.x), eHeight(e.d) + 0.8, wz(e.y), 'FROZEN', '#bfeaff'); } });
          zoneFx(tx, ty, 180, '#bfeaff', 3); });
        break;
      case 'isadora': // song: +25% attack for 10s, small wall heal
        atkBuffT = 10; healWall(0.08); for (const o of units) burst(o.obj.position.x, o.obj.position.y + 1, o.obj.position.z, '#ff7ad1', 10, 2, 0.1, 0.8, 2, 2); sfx('heal');
        break;
      case 'odile': // drums: +30% attack speed for 8s
        rateBuffT = 8; sfx('order'); for (const o of units) burst(o.obj.position.x, o.obj.position.y + 1, o.obj.position.z, '#ffcf6a', 10, 2, 0.1, 0.8, 2, 2);
        break;
      case 'brannoc': // three axe whirls around him
        for (let i = 0; i < 3; i++) at(i * 0.3, () => { ringFx(P.x + 1.2, P.z, 160 * S, color); hitArea(u.x + 40, u.y, 160, 0.6, 'phys'); sfx('slash'); shake = Math.max(shake, 0.25); });
        break;
      case 'calla': // lantern: heal the wall and light up the night (no Night Raid penalty for 15s)
        lightT = 15; healWall(0.12); domeFx('#fff6c0'); sfx('heal');
        break;
      case 'hobb': { // six mines in front of the wall
        const bx = tgt ? Math.max(WALL_X + 140, tgt.x - 80) : WALL_X + 250;
        for (let i = 0; i < 6; i++) { const mn = { x: bx + (i % 3) * 45, y: MID + (Math.floor(i / 3) - 0.5) * 100 + (Math.random() - 0.5) * 30, dmg: D * 0.6, tag, obj: new THREE.Mesh(G.sphere, basic('#3a3a3a')) };
          mn.obj.scale.set(0.25, 0.12, 0.25); mn.obj.position.set(wx(mn.x), 0.1, wz(mn.y)); dyn.add(mn.obj); mines.push(mn); }
        sfx('build'); break; }
      case 'nell': // twelve rapid bolts
        for (let i = 0; i < 12; i++) at(i * 0.08, () => { const fs = liveFoes(); const e = i < 3 && tgt && !tgt.dead ? tgt : fs[Math.floor(Math.random() * fs.length)]; if (!e) return;
          slashFx(wx(e.x), 1, wz(e.y), '#ffe9a8'); damage(e, D * 0.3, 'phys', { x: WALL_X, y: e.y }, '#ffe9a8', tag); sfx('arrow'); });
        break;
      case 'dace': // lance charge: push the whole lane back
        at(0, () => { laneBeam(ty, color, 0.5, 0.9); for (const e of liveFoes()) if (Math.abs(e.y - ty) < 55 + e.d.r) { damage(e, D * 0.6, 'phys', { x: WALL_X, y: e.y }, color, tag); if (!e.d.boss) e.x = Math.min(W + 30, e.x + 130); } shake = 0.4; sfx('thrust'); });
        break;
      case 'lysa': // poison bog: damage over time + 50% slow for 5s
        at(0, () => { hitArea(tx, ty, 170, 0.2, 'magic'); zones.push({ x: tx, y: ty, r: 170, t: 5, dps: D * 0.08, slow: 0.5, tag }); zoneFx(tx, ty, 170, '#7fd04a', 5); sfx('magic'); });
        break;
      case 'pip': { // a stone that bounces between five enemies
        const hitL = []; let cur = tgt;
        for (let i = 0; i < 5 && cur; i++) { hitL.push(cur); const from = cur; cur = liveFoes().filter(e => !hitL.includes(e)).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0]; if (cur && Math.hypot(cur.x - from.x, cur.y - from.y) > 240) cur = null; }
        hitL.forEach((e, i) => at(i * 0.12, () => { if (e.dead) return; burst(wx(e.x), 1, wz(e.y), '#c9b48a', 8, 3, 0.1, 0.35); damage(e, D * 0.5, 'phys', { x: e.x - 30, y: e.y }, '#c9b48a', tag); sfx('impact'); }));
        break; }
      case 'tamsin': // five quick stabs on the front enemy
        for (let i = 0; i < 5; i++) at(i * 0.12, () => { if (tgt.dead) return; slashFx(wx(tgt.x) - 0.2, 1, wz(tgt.y), '#fff1c9'); damage(tgt, D * 0.45, 'phys', u, '#fff1c9', tag); sfx('thrust'); });
        break;
      case 'oskar': // hammer slam that leaves the ground burning
        at(0, () => { bigFx(tx, ty, 120, '#ff7a2a'); hitArea(tx, ty, 120, 0.8, 'phys'); zones.push({ x: tx, y: ty, r: 120, t: 3, dps: D * 0.12, slow: 0, tag }); zoneFx(tx, ty, 120, '#ff7a2a', 3); });
        break;
      case 'tobin': { // five shots at the five closest enemies
        const fs = liveFoes().sort((a, b) => a.x - b.x).slice(0, 5);
        fs.forEach((e, i) => at(i * 0.15, () => { if (e.dead) return; boom(wx(e.x), 1, wz(e.y), 0.6, '#ffd27a', 0.2); damage(e, D * 0.5, 'phys', { x: WALL_X, y: e.y }, '#ffd27a', tag); sfx('cannonFire'); }));
        break; }
      case 'mira': // five waves of potions
        for (let i = 0; i < 5; i++) at(i * 0.4, () => { healWall(0.04); for (const o of units) if (o.max) { o.hp = Math.min(o.max, o.hp + o.max * 0.15 * healF()); burst(o.obj.position.x, 0.5, o.obj.position.z, '#7fffb0', 8, 2, 0.1, 0.8, 2, 2); } sfx('heal'); });
        break;
      default: { // heroes without a unique design (random recruits): the old job ultimate
        if (u.s.heal > 0) { at(0, () => { healWall(0.15); for (const m of units) if (m.max) m.hp = m.max; domeFx(color); sfx('heal'); }); break; }
        const hit = () => { hitArea(tx, ty, 150, 1); pillarFx(wx(tx), wz(ty), 2.4, color); bigFx(tx, ty, 150); };
        if (u.h.job === 'mage') later(hitIn * 0.5, () => meteorFx(wx(tx), wz(ty), color, hit));
        else if (u.h.job === 'archer' || u.h.job === 'commander') { at(0, () => rainFx(wx(tx), wz(ty), 150 * S, color, 36, 'arrow')); at(0.45, hit); }
        else at(0, hit);
      }
    }
  }

  // ===== Boss skills (js/bossSkills.js): telegraphed actions the player can answer =====
  let warnActive = false;
  const frontUnits = () => units.filter(u => u.max && u.hp > 0);
  const wallRaw = raw => raw * (1 - defRed) * (1 - spv('wallDmgRed'));
  function wallTake(v) {
    if (v <= 0) return 0;
    if (wallInvT > 0) { floatText(-1.4, WALL_H + 1.5, 0, 'BLOCKED', '#9fd8ff'); return 0; }
    const lost = Math.min(Math.max(0, wallHp), v); wallHp -= v; sfx('wallHit'); boom(0.1, 1.2, 0, 0.6, '#ff5040', 0.25); return lost;
  }
  function unitRed(u) { const d = u.s.def * (1 + defBonus); return Math.min(0.7, d / (d + 50)); }
  function hurtUnit(u, v) {
    if (!units.includes(u) || u.hp <= 0 || v <= 0) return 0;
    const lost = Math.min(u.hp, v); u.hp -= v;
    floatText(u.obj.position.x, 2.1, u.obj.position.z, Math.round(v), '#ff6b6b'); burst(u.obj.position.x, 1, u.obj.position.z, '#ff5a3d', 6, 2, 0.1, 0.4);
    return lost;
  }
  const inPitNow = e => pits.some(p => p.t > 0 && Math.hypot(p.x - e.x, p.y - e.y) < p.r);
  const lanes = GROUND_Z.map(z => MID + z * 30);
  function groundMark(x, y, r, color) {
    const m = new THREE.Mesh(G.disc, basic(color, 0.45)); m.position.set(wx(x), 0.07, wz(y)); m.scale.setScalar(r * S); dyn.add(m); return m;
  }
  // Each case returns the cast: marks to draw, check(dt) -> true breaks it, resolve(), optional onBreak / cleanup / onDeath / onUlt.
  function makeCast(e, slot) {
    const atk = e.atk, c = { marks: [], meshes: [] };
    const cleanupMeshes = () => c.meshes.forEach(m => dyn.remove(m));
    c.cleanup = cleanupMeshes;
    const capped = (pool, v) => { const x = Math.min(pool.left, v); pool.left -= x; return x; };
    switch (`${e.type}.${slot}`) {
      case 'ashwebQueen.A': {
        const r = units.filter(u => !u.max).sort((a, b) => b.s.rate - a.s.rate)[0]; if (!r) return null;
        c.marks.push({ u: r, txt: 'SILK' });
        c.resolve = () => { if (units.includes(r)) { r.slowT = 4; floatText(r.obj.position.x, r.obj.position.y + 2.4, r.obj.position.z, 'WEBBED -40% speed', '#e0e0e0'); } };
        return c; }
      case 'ashwebQueen.B': {
        const fr = frontUnits().slice(0, 2); if (!fr.length) return null;
        const marks = fr.map(u => ({ u, x: u.x + 70, y: u.y, pool: { left: u.max * 0.12 } }));
        marks.forEach(m => { c.meshes.push(groundMark(m.x, m.y, 35, '#8dff6a')); c.marks.push({ x: m.x, y: m.y, txt: 'VENOM' }); });
        c.resolve = () => marks.forEach(m => {
          if (pits.some(p => p.t > 0 && Math.hypot(p.x - m.x, p.y - m.y) < 65)) return floatText(wx(m.x), 1.2, wz(m.y), 'ABSORBED', '#8dff6a');
          for (let i = 0; i < 3; i++) later(i, () => { burst(wx(m.x), 0.5, wz(m.y), '#8dff6a', 10, 2, 0.12, 0.6); hurtUnit(m.u, capped(m.pool, atk * 0.2 * (1 - unitRed(m.u)))); });
        });
        return c; }
      case 'ashwebQueen.C':
        c.marks.push({ e, txt: 'SHELL' });
        c.resolve = () => { e.shield = e.max * 0.08; e.shieldT = 6; floatText(wx(e.x), eHeight(e.d) + 1, wz(e.y), 'SHELL +' + Math.round(e.shield), '#e0c0ff'); };
        return c;
      case 'goblinWarlord.A': {
        const b = barricades.slice().sort((p, q) => Math.hypot(p.x - e.x, p.y - e.y) - Math.hypot(q.x - e.x, q.y - e.y))[0];
        const tx = b ? b.x + 20 : WALL_X + 20, ty = b ? b.y : e.y;
        const cart = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.7), lam('#b33a2a')); cart.position.set(wx(e.x) - 1, 0.35, wz(e.y)); dyn.add(cart); c.meshes.push(cart);
        const x0 = e.x - 30, y0 = e.y; c.check = () => { const k = 1 - c.t / c.dur; cart.position.set(wx(x0 + (tx - x0) * k), 0.35, wz(y0 + (ty - y0) * k)); burst(cart.position.x + 0.4, 0.9, cart.position.z, '#ffd27a', 1, 1, 0.06, 0.3); };
        c.marks.push({ e, txt: 'CART' });
        c.resolve = () => {
          boom(cart.position.x, 0.6, cart.position.z, 2, '#ff8a3d', 0.5); burst(cart.position.x, 0.6, cart.position.z, '#ffb347', 30, 6, 0.15, 0.7); sfx('explosion'); shake = 0.45;
          if (b) { if (barricades.includes(b)) b.hp -= b.max * 0.3; } else wallTake(Math.min(wallRaw(atk * 0.6), wallMax * 0.05));
        };
        return c; }
      case 'goblinWarlord.B': {
        const gob = liveFoes().filter(o => o.d.family === 'goblin' && !o.d.boss).sort((a, b) => a.x - b.x); if (!gob.length) return null;
        const bearer = gob[0], cov = gob.slice(1, 3);
        c.marks.push({ e: bearer, txt: '⚑ FLAG' }); cov.forEach(o => c.marks.push({ e: o, txt: '🛡' }));
        c.check = () => bearer.dead;
        c.resolve = () => { cov.forEach(o => { if (!o.dead) { o.coverT = 5; o.coverF = 0.5; o.coverBy = bearer; } }); floatText(wx(bearer.x), eHeight(bearer.d) + 1, wz(bearer.y), 'SHIELD PARADE', '#ffd27a'); };
        return c; }
      case 'goblinWarlord.C': {
        c.kills = 0; c.marks.push({ e, txt: '3 SHOTS' });
        c.onDeath = o => { if (o.d.family === 'goblin' && !o.d.boss && c.kills < 3) { c.kills++; c.marks[0].txt = `${3 - c.kills} SHOTS`; } };
        c.resolve = () => { const pool = { left: wallMax * 0.1 }; for (let i = 0; i < 3 - c.kills; i++) later(i * 0.5, () => { wallTake(capped(pool, wallRaw(atk * 0.42))); shake = 0.35; sfx('cannonFire'); }); };
        return c; }
      case 'werewolfAlpha.A': {
        const t = frontUnits().sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (!t) return null;
        c.marks.push({ u: t, txt: 'HUNTED' });
        c.resolve = () => {
          if (e.root > 0 || inPitNow(e)) return floatText(wx(e.x), eHeight(e.d) + 1, wz(e.y), 'POUNCE FAILED', '#7fd04a');
          slashFx(t.obj.position.x + 0.3, 1, t.obj.position.z, '#c9c9d6'); shake = 0.4; sfx('slash');
          hurtUnit(t, Math.min(atk * 1.15 * (1 - unitRed(t)), t.max * 0.17));
        };
        return c; }
      case 'werewolfAlpha.B': {
        const pair = liveFoes().filter(o => (o.type === 'shadowWolf' || o.type === 'werewolf') && !o.d.boss).sort((a, b) => a.x - b.x).slice(0, 2); if (!pair.length) return null;
        pair.forEach(o => c.marks.push({ e: o, txt: '⟷' }));
        c.check = () => pair.some(o => o.dead);
        c.resolve = () => pair.forEach(o => { o.hasteT = 5; o.link = pair; });
        return c; }
      case 'werewolfAlpha.C': {
        c.hold = 0; c.marks.push({ e, txt: '☾ REAL' });
        for (const s of [-1, 1]) { const g = new THREE.Mesh(G.ring, basic('#c9c9d6', 0.5)); g.scale.setScalar(1.6); g.position.set(wx(e.x) + 0.5, 0.1, wz(e.y) + s * 2.6); dyn.add(g); c.meshes.push(g);
          const sp = spriteObj(`assets/monsters/werewolfAlpha.png`, eHeight(e.d) * 1.2); sp.material.opacity = 0.45; sp.position.copy(g.position); dyn.add(sp); c.meshes.push(sp); }
        c.check = dt => { c.hold = focusE === e ? c.hold + dt : 0; return c.hold >= 1; };
        c.resolve = () => { wallTake(Math.min(wallRaw(atk * 1.1), wallMax * 0.09)); shake = 0.5; };
        return c; }
      case 'boneBishop.A': {
        const mk = units.filter(u => u.ult > 0).sort((a, b) => b.ult - a.ult).slice(0, 2); if (!mk.length) return null;
        const safe = new Set(); mk.forEach(u => c.marks.push({ u, txt: '⚖' }));
        c.onUlt = u => { if (mk.includes(u)) safe.add(u); };
        c.resolve = () => mk.forEach(u => { if (!safe.has(u)) { u.ult = Math.max(0, u.ult - 2); floatText(u.obj.position.x, u.obj.position.y + 2.4, u.obj.position.z, '-ULT', '#b06bff'); } });
        return c; }
      case 'boneBishop.B': {
        const und = liveFoes().filter(o => o.d.family === 'undead' && !o.d.boss).sort((a, b) => a.x - b.x).slice(0, 2); if (!und.length) return null;
        und.forEach(o => c.marks.push({ e: o, txt: '☠' }));
        c.resolve = () => { const pool = { left: wallMax * 0.06 }; und.forEach(o => { if (!o.dead) { o.hexT = 4; o.hex = { pool, v: atk * 0.32 }; } }); };
        return c; }
      case 'boneBishop.C':
        c.marks.push({ e, txt: 'ORGAN' });
        c.resolve = () => { healDebT = 6; flash('☠ Silent Cathedral: healing halved for 6s', 1.6); };
        return c;
      case 'vampireCount.A': {
        const t = liveFoes().filter(o => !o.d.boss).sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (!t) return null;
        c.marks.push({ e: t, txt: '♥ PACT' });
        c.check = () => t.dead;
        c.resolve = () => { kill(t, true); e.shield = e.max * 0.05; e.shieldT = 5; burst(wx(t.x), 1, wz(t.y), '#ff2040', 20, 3, 0.12, 0.6); };
        return c; }
      case 'vampireCount.B':
        c.marks.push({ e, txt: 'MIST' });
        c.onMagic = () => { c.lit = true; }; c.onUlt = u => { if (u.h.heroId === 'calla') c.lit = true; };
        c.check = () => c.lit;
        c.resolve = () => { e.mistT = 5; floatText(wx(e.x), eHeight(e.d) + 1, wz(e.y), 'VELVET MIST', '#d0a0ff'); };
        return c;
      case 'vampireCount.C': {
        c.marks.push({ e, txt: 'CUP' });
        c.resolve = () => { const pool = { left: wallMax * 0.09 }, heal = { left: e.max * 0.025 };
          for (let i = 0; i < 3; i++) later(i, () => { if (e.dead) return; const lost = wallTake(capped(pool, wallRaw(atk * 0.35))); const h = capped(heal, lost * 0.5); e.hp = Math.min(e.max, e.hp + h); if (h > 0) burst(wx(e.x), 1.5, wz(e.y), '#ff2040', 10, 2, 0.12, 0.6); }); };
        return c; }
      case 'mireWyvern.A':
        c.marks.push({ e, txt: 'GUST' });
        c.resolve = () => { rangeDebT = 4; flash('🌪 Crosswind: ranged heroes -20% range', 1.4); };
        return c;
      case 'mireWyvern.B': {
        const fr = frontUnits(); if (!fr.length) return null;
        const ly = lanes.map(y => [y, fr.filter(u => Math.abs(u.y - y) < 20).length]).sort((a, b) => b[1] - a[1])[0][0];
        const hit = fr.filter(u => Math.abs(u.y - ly) < 20).slice(0, 2); if (!hit.length) return null;
        const strip = new THREE.Mesh(new THREE.PlaneGeometry((W - WALL_X) * S, 1.6).rotateX(-Math.PI / 2), basic('#ff7a2a', 0.35));
        strip.position.set((W - WALL_X) * S / 2, 0.08, wz(ly)); dyn.add(strip); c.meshes.push(strip);
        hit.forEach(u => c.marks.push({ u, txt: '🔥' }));
        c.resolve = () => {
          const cov = barricades.some(b => Math.abs(b.y - ly) < b.len / 2 + 10) || golems.some(g => Math.abs(g.y - ly) < 50);
          if (cov) floatText(wx(WALL_X + 250), 1.5, wz(ly), 'COVERED -50%', '#ffd27a');
          hit.forEach(u => { const pool = { left: u.max * 0.14 }; for (let i = 0; i < 3; i++) later(i, () => { burst(u.obj.position.x + 0.5, 0.5, u.obj.position.z, '#ff7a2a', 10, 2, 0.14, 0.5); hurtUnit(u, capped(pool, atk * 0.24 * (cov ? 0.5 : 1) * (1 - unitRed(u)))); }); });
        };
        return c; }
      case 'mireWyvern.C':
        c.marks.push({ e, txt: 'DIVE' });
        c.onBreak = () => { e.groundT = 4; floatText(wx(e.x), eHeight(e.d) + 1, wz(e.y), 'GROUNDED +15% dmg', '#ffd27a'); };
        c.resolve = () => { wallTake(Math.min(wallRaw(atk * 1.45), wallMax * 0.12)); shake = 0.6; sfx('explosion'); };
        return c;
      case 'runeGolem.A':
        c.marks.push({ e, txt: 'FAULT' });
        c.resolve = () => { wallTake(Math.min(wallRaw(atk * 0.8), wallMax * 0.07)); shake = 0.5; sfx('explosion'); };
        return c;
      case 'runeGolem.B':
        c.marks.push({ e, txt: '⚔ PHYSICAL' }); c.noBreak = true;
        c.resolve = () => { e.resO = { phys: 0.15, mag: 0.6, t: 6 }; floatText(wx(e.x), eHeight(e.d) + 1, wz(e.y), 'PRISM: weak to physical', '#5ad1ff'); };
        return c;
      case 'runeGolem.C':
        c.marks.push({ e, txt: 'CORE' }); e.resO = { phys: 0.2, mag: 0, t: 99 };
        c.onBreak = () => { e.hp -= e.max * 0.025; floatText(wx(e.x), eHeight(e.d) + 1, wz(e.y), 'OVERLOAD!', '#5ad1ff'); if (e.hp <= 0) kill(e); };
        c.cleanup = () => { cleanupMeshes(); if (e.resO?.t === 99) e.resO = null; };
        c.resolve = () => { wallTake(Math.min(wallRaw(atk * 1.6), wallMax * 0.13)); shake = 0.7; sfx('ultBoom'); };
        return c;
    }
    return null;
  }
  function bossInit(e) {
    const sk = BOSS_SKILLS[e.type]; if (!sk?.A || stage.tutorial) return;
    const op = sk.openers?.[stage.n] || { A: 6, B: 15 };
    e.ai = { sk, clock: 0, next: { A: op.A, B: op.B }, cUsed: false, cast: null, recover: 0, said: false };
  }
  function bossStart(e, slot) {
    const ai = e.ai, s = ai.sk[slot], c = makeCast(e, slot);
    if (!c) { if (slot === 'C') ai.cUsed = false; ai.next[slot] = ai.clock + 2; ai.recover = slot === 'C' ? 2 : 0; return; }
    Object.assign(c, { slot, s, t: s.warn, dur: s.warn, pts: 0, ults: new Set(), cannons: new Set() });
    ai.cast = c; warnActive = true;
    flash(`⚠ ${s.name}: ${s.hud}`, 2); sfx('ultCharge');
    ringFx(wx(e.x), wz(e.y), 3.5, ai.sk.accent); burst(wx(e.x), eHeight(e.d), wz(e.y), ai.sk.accent, 24, 3, 0.12, 0.8, 1, 2);
  }
  function bossEnd(e, broken, why) {
    const ai = e.ai, c = ai.cast; if (!c) return;
    ai.cast = null; ai.recover = 2.5;
    if (c.slot !== 'C') ai.next[c.slot] = ai.clock + c.s.cd;
    if (broken) { c.onBreak?.(); flash(`✦ ${c.s.name} ${why || 'stopped'}!`, 1.6); burst(wx(e.x), eHeight(e.d), wz(e.y), '#ffffff', 30, 5, 0.12, 0.6); sfx('magicBoom'); }
    c.cleanup?.();
    warnActive = enemies.some(o => !o.dead && o.ai?.cast);
  }
  function bossUpdate(e, dt) {
    const ai = e.ai; if (!ai || e.dead || e.x > W) return;
    if (!ai.said) { ai.said = true; flash(`"${ai.sk.line}"`, 2.2); }
    ai.clock += dt; ai.recover = Math.max(0, ai.recover - dt);
    const c = ai.cast;
    if (c) {
      c.t -= dt;
      if (c.s.pts && c.pts >= c.s.pts) return bossEnd(e, true);
      if (e.freeze > 0 && e.type !== 'runeGolem' && !c.noBreak) return bossEnd(e, true, 'cancelled by the freeze');
      if (c.check && c.check(dt)) return bossEnd(e, true);
      if (c.t <= 0) { c.resolve(); bossEnd(e, false); }
      return;
    }
    if (ai.recover > 0 || e.hatch > 0 || e.freeze > 0) return;
    if (!ai.cUsed && e.hp <= e.max * 0.4) { ai.cUsed = true; return bossStart(e, 'C'); }
    const due = ['A', 'B'].filter(k => ai.next[k] <= ai.clock).sort((a, b) => ai.next[a] - ai.next[b])[0];
    if (due) bossStart(e, due);
  }
  function bossPoints(e, tag, type) {
    const c = e.ai?.cast; if (!c) return;
    if (type === 'magic') c.onMagic?.();
    if (!tag) return;
    let p = BREAK_PTS[tag.k] || 0;
    if (tag.k === 'ult') { if (c.ults.has(tag.id)) p = 0; else c.ults.add(tag.id); }
    if (tag.k === 'cannon') { if (c.cannons.has(tag.id)) p = 0; else c.cannons.add(tag.id); }
    c.pts += p;
  }
  function drawBossWarn(sc) {
    let row = 0;
    for (const e of enemies) {
      const c = e.ai?.cast; if (!c || e.dead) continue;
      const y0 = 40 * Math.max(0.8, sc) + row++ * 30;
      const txt = `⚠ ${c.s.name} — ${c.s.hud}  ${Math.max(0, c.t).toFixed(1)}s` + (c.s.pts ? `  ${'■'.repeat(Math.min(c.pts, c.s.pts))}${'□'.repeat(Math.max(0, c.s.pts - c.pts))}` : '');
      ctx.font = `900 ${Math.max(12, 16 * sc)}px sans-serif`; ctx.textAlign = 'center';
      const tw = ctx.measureText(txt).width + 26; const pulse = 0.75 + Math.sin(performance.now() / 120) * 0.25;
      ctx.fillStyle = `rgba(90,0,20,${0.75 * pulse})`; ctx.fillRect(R.w / 2 - tw / 2, y0, tw, 26 * Math.max(0.8, sc));
      ctx.strokeStyle = e.ai.sk.accent; ctx.lineWidth = 2; ctx.strokeRect(R.w / 2 - tw / 2, y0, tw, 26 * Math.max(0.8, sc));
      ctx.fillStyle = '#fff'; ctx.fillText(txt, R.w / 2, y0 + 18 * Math.max(0.8, sc));
      if (sc > 0.55) { ctx.font = `${Math.max(10, 12 * sc)}px sans-serif`; ctx.fillStyle = '#ffd9e0'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; const tip = c.s.tip; ctx.strokeText(tip, R.w / 2, y0 + 40 * Math.max(0.8, sc)); ctx.fillText(tip, R.w / 2, y0 + 40 * Math.max(0.8, sc)); row += 0.6; }
      for (const m of c.marks) {
        let p;
        if (m.u) { if (!units.includes(m.u)) continue; const o = m.u.obj.position; p = toScreen(o.x, o.y + 2.9, o.z); }
        else if (m.e) { if (m.e.dead) continue; p = toScreen(m.e.obj.position.x, m.e.obj.position.y + eHeight(m.e.d) + 0.9, m.e.obj.position.z); }
        else p = toScreen(wx(m.x), 1.4, wz(m.y));
        ctx.font = `900 ${Math.max(11, 14 * sc)}px sans-serif`; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = pulse > 0.85 ? '#ffffff' : e.ai.sk.accent;
        ctx.strokeText(m.txt, p[0], p[1]); ctx.fillText(m.txt, p[0], p[1]);
      }
    }
    for (const e of enemies) if (!e.dead && e.hatch > 0) {
      const p = toScreen(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 1.4, e.obj.position.z);
      ctx.font = `900 ${Math.max(13, 18 * sc)}px sans-serif`; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = e.hatch < 1.5 ? '#ff4f6d' : '#ffd84f';
      const t = `HATCH ${e.hatch.toFixed(1)}`; ctx.strokeText(t, p[0], p[1]); ctx.fillText(t, p[0], p[1]);
    }
  }


  const onField = (x, y) => x > WALL_X + 95 && x < W - 40 && y > FIELD_TOP + 8 && y < FIELD_BOT - 8;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  R.overlay.onclick = ev => {
    if (ended) return;
    const rc = R.overlay.getBoundingClientRect(), sx = (ev.clientX - rc.left) * R.w / rc.width, sy = (ev.clientY - rc.top) * R.h / rc.height;
    // 1) heroes / slots
    let best = null, bd = 42;
    for (const s of slots) { const [px, py] = slotScreen(s); const d = Math.hypot(px - sx, py - sy); if (d < bd) { bd = d; best = s; } }
    if (best && !mode) {
      if (benchSel) return swapInto(best);
      if (best.unit && best.unit.ult >= ULT_MAX && phase === 'fight') return castUlt(best.unit);
      if (best.unit) return flash(best.unit.ult >= ULT_MAX ? 'Ultimates can be used once the wave starts' : `${best.unit.h.name}: ultimate ${Math.floor(best.unit.ult / ULT_MAX * 100)}% · pick a reserve hero below to swap`, 1.6);
      return;
    }
    // 2) tap a monster: heroes in range focus it (tap empty ground to clear)
    if (!mode && !benchSel && phase === 'fight') {
      let fe = null, fd = 1e9;
      for (const e of enemies) { if (e.dead || e.x > W) continue; const [px, py] = toScreen(e.obj.position.x, e.obj.position.y + eHeight(e.d) * 0.5, e.obj.position.z); const d = Math.hypot(px - sx, py - sy), lim = Math.max(30, e.d.r * 2.2 * R.w / 960); if (d < lim && d < fd) { fd = d; fe = e; } }
      if (fe) { focusE = fe; flash(`🎯 Focus: ${fe.d.name.split(',')[0]}`, 1.2); sfx('click'); return; }
    }
    // 3) ground point
    R.raycaster.setFromCamera(new THREE.Vector2(sx / R.w * 2 - 1, -(sy / R.h) * 2 + 1), camera);
    const p = new THREE.Vector3(); if (!R.raycaster.ray.intersectPlane(plane, p)) return;
    const x = p.x / S + WALL_X, y = p.z / S + MID;
    const hitB = barricades.findIndex(b => Math.abs(b.x - x) < 25 && Math.abs(b.y - y) < b.len / 2);
    if (phase === 'prep' && hitB >= 0 && !mode) { dyn.remove(barricades[hitB].obj); barricades.splice(hitB, 1); return; }
    const hitT = towers.findIndex(t => Math.hypot(t.x - x, t.y - y) < 28);
    if (phase === 'prep' && hitT >= 0 && !mode) { towerStock.push(towers[hitT].id); dyn.remove(towers[hitT].obj); towers.splice(hitT, 1); return; }
    if (!mode) { if (focusE && phase === 'fight') { focusE = null; flash('Focus cleared', 1); } return; }
    if (mode === 'barricade') {
      if (barricades.length >= fp.barricades) return flash(`Max ${fp.barricades} barricades (upgrade at the Fort Workshop)`);
      if (!onField(x, y)) return flash('Barricades can only be placed on the open field');
      const b = { x, y: Math.min(FIELD_BOT - 45, Math.max(FIELD_TOP + 45, y)), len: 95, hp: fp.barricadeHp, max: fp.barricadeHp, obj: buildBarricade(95) };
      b.obj.position.set(wx(b.x), 0, wz(b.y)); dyn.add(b.obj); barricades.push(b); sfx('build');
      if (barricades.length >= fp.barricades) mode = null;
      return;
    }
    if (mode === 'tower') {
      if (!onField(x, y)) return flash('Mini towers can only be placed on the open field');
      const id = towerStock.shift(); const t = { id, g: GADGETS[id], x, y, cd: 0, obj: buildTower(id) };
      t.obj.position.set(wx(x), 0, wz(y)); dyn.add(t.obj); towers.push(t); sfx('build');
      if (!towerStock.length) mode = null;
      return;
    }
    if (mode === 'golem') {
      if (!onField(x, y)) return flash('Golems can only be summoned on the open field');
      const g = GADGETS.golem, k = Math.max(1, stage.scale * 0.7);
      const gl = { x, y, hp: g.hp * k, max: g.hp * k, atk: g.atk * k, cd: 0, r: 22, obj: buildGolem(), punch: 0 };
      gl.obj.position.set(wx(x), 0, wz(y)); dyn.add(gl.obj); golems.push(gl); ringFx(wx(x), wz(y), 1.2, '#7fe6ff');
      golemStock--; mode = null; sfx('build'); sfx('impact', 0.1); return;
    }
    if (mode === 'pit') {
      const pt = { x, y, r: 65, t: fp.trapDur, obj: new THREE.Group() };
      const hole = new THREE.Mesh(G.disc, basic('#1e140a', 0.92)); hole.scale.setScalar(65 * S); hole.position.y = 0.03; pt.obj.add(hole);
      const rim = new THREE.Mesh(G.ring, lam('#8a6a3a')); rim.scale.setScalar(65 * S); rim.position.y = 0.05; pt.obj.add(rim);
      pt.obj.position.set(wx(x), 0, wz(y)); dyn.add(pt.obj); pits.push(pt); pitCd = 15; sfx('build');
    }
    if (mode === 'cannon') {
      const from = new THREE.Vector3(-0.6, WALL_H + 0.9, 0), to = new THREE.Vector3(wx(x), 0, wz(y));
      const ball = new THREE.Mesh(G.sphere, lam('#1d1d20')); ball.scale.setScalar(0.22); dyn.add(ball);
      boom(from.x, from.y, from.z, 0.6, '#ffd27a', 0.2); sfx('cannonFire');
      const dmg = fp.cannonDmg * Math.max(1, stage.scale * 0.8);
      shots.push({ cannon: true, from, to, t: 0, dur: 0.55, obj: ball, x, y, dmg });
      cannonCd = fp.cannonCd;
    }
    mode = null;
  };

  // ----- simulation -----
  function blocker(e) {
    for (const b of barricades) if (e.x >= b.x - 4 && e.x <= b.x + 12 + e.d.r + 2 && Math.abs(e.y - b.y) < b.len / 2 + e.d.r * 0.6)
      return { kind: 'b', o: b, top: b.y - b.len / 2 - e.d.r - 4, bot: b.y + b.len / 2 + e.d.r + 4 };
    for (const g of golems) if (e.x >= g.x && e.x <= g.x + g.r + e.d.r + 2 && Math.abs(e.y - g.y) < g.r + e.d.r * 0.6) return { kind: 'g', o: g };
    for (const u of units) if (u.max && u.hp > 0 && e.x >= u.x - 6 && e.x <= u.x + 16 + e.d.r && Math.abs(e.y - u.y) < 42 + e.d.r * 0.4) return { kind: 'u', o: u };
    return null;
  }
  function heroColor(u) { const hd = HERO_DEF[u.h.heroId]; return hd?.attack?.fx?.find(f => f.color)?.color || (u.h.job === 'mage' ? '#ff7a3d' : u.h.job === 'healer' ? '#7fe6ff' : '#ffe9a8'); }
  const handPos = (u, fromY) => new THREE.Vector3(wx(u.x) + 0.45, fromY + 0.15, wz(u.y));
  function shoot(u, best, dmg, fromY) {
    const color = heroColor(u), magic = u.s.dmgType === 'magic';
    const m = magic ? magicCore(color, !!u.s.splash) : new THREE.Mesh(G.arrow, basic(color));
    if (magic) m.position.copy(handPos(u, fromY)); else m.position.set(wx(u.x), fromY, wz(u.y));
    dyn.add(m);
    shots.push({ obj: m, tgt: best, dmg, type: u.s.dmgType, splash: u.s.splash ? u.s.splash * (1 + splashBonus) : 0, color, trail: magic, magic, spd: 7, src: { x: u.x, y: u.y }, tag: { k: 'basic' } });
  }

  // Attack strength of one monster hit, with its trait (ambush strikes twice, dive bombs double on the first hit)
  function hitPower(e) {
    let a = e.atk * (e.mAtk || 1);
    if (e.trait === 'ambush' && Math.random() < 0.25) { a *= 2; floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.5, e.obj.position.z, 'AMBUSH', '#ffd27a'); }
    if (e.trait === 'dive' && e.first) { a *= 2; e.first = false; floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.5, e.obj.position.z, 'DIVE!', '#ffd27a'); }
    if (e.trait === 'explode') a *= 5;
    return a;
  }
  // lost = HP the target really lost (after defense, shields, invulnerability): lifesteal heals from that, not the raw hit
  function afterHit(e, a, lost = a) {
    if ((e.trait === 'lifesteal' || e.trait === 'bloodLord') && lost > 0) { e.hp = Math.min(e.max, e.hp + lost * 0.6); burst(e.obj.position.x, 1, e.obj.position.z, '#ff2040', 6, 1.5, 0.1, 0.5, 2, 1); }
    if (e.trait === 'explode') { boom(e.obj.position.x, 0.8, e.obj.position.z, 2.2, '#ff8a3d', 0.4); burst(e.obj.position.x, 0.8, e.obj.position.z, '#ffb347', 24, 5, 0.14, 0.6); sfx('explosion'); shake = Math.max(shake, 0.3); kill(e); }
  }
  // Timed traits: healing, summoning, stone skin, regeneration
  function traitTick(e, dt) {
    const t = e.trait; if (!t) return;
    if (t === 'regen') e.hp = Math.min(e.max, e.hp + e.max * 0.025 * dt);
    if (t === 'bloodMoon') e.hp = Math.min(e.max, e.hp + e.max * 0.006 * dt);
    e.tt -= dt;
    if (t === 'stoneSkin') { const st = (time + e.phase) % 6 < 1.8; if (st && !e.stone) floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.6, e.obj.position.z, 'STONE SKIN', '#c0c0c8'); e.stone = st; }
    if (e.tt > 0) return;
    if (e.ai?.cast) { e.tt = 0.5; return; } // old boss actions wait while a new skill is being cast
    const P = e.obj.position;
    if (t === 'mender') { e.tt = 2.5; let n = 0; for (const o of enemies) if (!o.dead && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 130 && o.hp < o.max) { o.hp = Math.min(o.max, o.hp + o.max * 0.08); n++; } if (n) { ringFx(P.x, P.z, 4, '#7fffb0'); burst(P.x, 1.2, P.z, '#7fffb0', 10, 2, 0.1, 0.6, 2, 2); } }
    else if (t === 'necro') { e.tt = 8; for (const o of enemies) if (!o.dead) o.hp = Math.min(o.max, o.hp + o.max * 0.1); ringFx(P.x, P.z, 8, '#b06bff'); flash('☠ Bone Bishop: Necromancy heals the horde!', 1.4); }
    else if (t === 'brood' && e.x < W) { e.tt = 7; e.hatch = 3; } // HATCH: telegraphed, rooting or freezing the queen cancels it
    else if (t === 'bloodLord' && e.x < W) { e.tt = 8; for (let i = 0; i < 2; i++) spawn({ type: 'bogBat', at: { x: e.x, y: e.y } }); burst(P.x, 1.5, P.z, '#ff2040', 14, 2, 0.12, 0.6); }
    else e.tt = 99;
  }

  function update(dt) {
    bannerT = Math.max(0, bannerT - dt);
    for (let i = pending.length - 1; i >= 0; i--) { const p = pending[i]; p.t -= dt; if (p.t <= 0) { pending.splice(i, 1); p.fn(); } }
    if (phase === 'prep') return;
    time += dt;
    if (!starfallDone && (enemies.filter(e => !e.dead && e.x < W - 60).length >= 6 || time > 14)) starfall();
    while (queue.length && queue[0].t <= time) spawn(queue.shift());
    orderTime = Math.max(0, orderTime - dt); orderCd = Math.max(0, orderCd - dt);
    wallInvT = Math.max(0, wallInvT - dt); lightT = Math.max(0, lightT - dt); fearT = Math.max(0, fearT - dt); atkBuffT = Math.max(0, atkBuffT - dt);
    rateBuffT = Math.max(0, rateBuffT - dt); rangeDebT = Math.max(0, rangeDebT - dt); healDebT = Math.max(0, healDebT - dt);
    for (const u of units) u.slowT = Math.max(0, (u.slowT || 0) - dt);
    for (const z of zones) z.t -= dt;
    for (let i = zones.length - 1; i >= 0; i--) if (zones[i].t <= 0) zones.splice(i, 1);
    pitCd = Math.max(0, pitCd - dt); cannonCd = Math.max(0, cannonCd - dt);
    const hps = healPerSec() * healF();
    wallHp = Math.min(wallMax, wallHp + (hps + ((bl === 'solenneGrace' ? 3 : 0) + wallMax * spv('regen')) * healF()) * dt);
    for (const u of units) if (u.max) u.hp = Math.min(u.max, u.hp + (hps * 0.5 + healF()) * dt);
    for (const p of pits) p.t -= dt;

    // ----- monster traits (shared counts for this frame) -----
    const alive = enemies.filter(e => !e.dead);
    const spiders = alive.filter(e => e.d.family === 'spider').length, wolves = alive.filter(e => e.type === 'shadowWolf' || e.type === 'werewolf').length;
    const warcry = alive.some(e => e.trait === 'warcry');
    for (const e of enemies) {
      if (e.dead) continue;
      e.phase += dt * (4 + e.d.speed / 20); e.hitT = Math.max(0, e.hitT - dt);
      for (const k of ['root', 'freeze', 'coverT', 'mistT', 'groundT', 'hasteT', 'hexT']) if (e[k] > 0) e[k] = Math.max(0, e[k] - dt);
      if (e.shieldT > 0 && (e.shieldT -= dt) <= 0) e.shield = 0;
      if (e.resO && e.resO.t < 99 && (e.resO.t -= dt) <= 0) e.resO = null;
      if (e.coverT > 0 && e.coverBy?.dead) e.coverT = 0;
      if (e.hasteT > 0 && e.link?.some(o => o.dead)) e.hasteT = 0;
      for (const z of zones) if (Math.hypot(z.x - e.x, z.y - e.y) < z.r + e.d.r) { e.hp -= z.dps * dt * (1 - e.d.magRes * 0.5); if (z.slow) e.zSlow = z.slow; }
      if (e.hp <= 0) { kill(e); continue; }
      if (e.hatch > 0 && !e.ai?.cast) {
        e.hatch -= dt;
        if (e.hatch <= 0) {
          const P = e.obj.position;
          if (e.root > 0 || e.freeze > 0) { floatText(P.x, eHeight(e.d) + 1, P.z, 'HATCH FAILED', '#7fd04a'); if (e.root > 0) mHit('cancelHatch'); }
          else { for (let i = 0; i < 2; i++) spawn({ type: 'webRunner', at: { x: e.x, y: e.y } }); burst(P.x, 0.5, P.z, '#b06bff', 14, 2, 0.12, 0.6); }
        }
      }
      bossUpdate(e, dt);
      if (e.dead) continue;
      traitTick(e, dt);
      let tSpd = warcry ? 1.2 : 1;
      e.mAtk = warcry ? 1.2 : 1;
      if (e.trait === 'swarm') e.mAtk *= 1 + Math.min(0.5, 0.08 * (spiders - 1));
      if (e.trait === 'pack' && wolves >= 3) { tSpd *= 1.25; e.mAtk *= 1.25; }
      if ((e.trait === 'rage' || e.trait === 'bloodMoon') && e.hp < e.max / 2) { tSpd *= 1.5; e.mAtk *= 1.5; if (!e.raged) { e.raged = true; floatText(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.6, e.obj.position.z, 'BLOOD RAGE', '#ff4040'); burst(e.obj.position.x, 1, e.obj.position.z, '#ff3030', 16, 3, 0.12, 0.6); } }
      const inPit = !e.d.flying && pits.some(p => p.t > 0 && Math.hypot(p.x - e.x, p.y - e.y) < p.r);
      if (inPit) { if (!pitSeen.has(e)) { pitSeen.add(e); mHit('pit3'); } e.hp -= fp.trapDps * dt * stage.scale; if (e.hp <= 0) { kill(e); continue; } }
      // rooted / frozen / casting a boss skill: no moving, no attacking
      const stuck = e.trait !== 'unstoppable' && (e.freeze > 0 || (e.root > 0 && !isFlying(e)));
      if (stuck || e.ai?.cast) { e.attacking = false; e.zSlow = 0; continue; }
      if (!e.d.flying) for (const mn of mines) if (!mn.done && Math.hypot(mn.x - e.x, mn.y - e.y) < 28 + e.d.r) {
        mn.done = true; dyn.remove(mn.obj); boom(wx(mn.x), 0.5, wz(mn.y), 2, '#ff8a3d', 0.4); burst(wx(mn.x), 0.5, wz(mn.y), '#ffb347', 20, 5, 0.12, 0.6); sfx('explosion'); shake = Math.max(shake, 0.3);
        for (const o of [...enemies]) if (!o.dead && Math.hypot(o.x - mn.x, o.y - mn.y) < 60 + o.d.r) damage(o, mn.dmg, 'phys', mn, '#ff8a3d', mn.tag);
      }
      if (e.dead) continue;
      const sp = e.d.speed * tSpd * (e.hasteT > 0 ? 1.3 : 1) * (e.trait === 'unstoppable' ? 1 : (inPit ? 1 - fp.trapSlow : 1) * (1 - spv('slow')) * (1 - (e.zSlow || 0)));
      e.zSlow = 0;
      const stopX = WALL_X + e.d.r + (e.trait === 'breath' ? 150 : 0);
      const blk = e.d.flying ? null : blocker(e);
      e.attacking = false;
      if (blk && (blk.kind === 'g' || blk.kind === 'u')) {
        e.attacking = true; e.atkCd -= dt;
        if (e.atkCd <= 0) {
          e.atkCd = e.d.boss ? 1.6 : 1.1;
          const a = hitPower(e);
          let lost;
          if (blk.kind === 'g') { lost = Math.min(Math.max(0, blk.o.hp), a); blk.o.hp -= a; }
          else { const u = blk.o, v = a * (1 - unitRed(u)); lost = Math.min(Math.max(0, u.hp), v); u.hp -= v;
            floatText(u.obj.position.x, 2.1, u.obj.position.z, Math.round(v), '#ff6b6b'); }
          afterHit(e, a, lost);
        }
      } else if (blk) {
        const b = blk.o;
        if (!e.dir) e.dir = (e.y < b.y ? -1 : 1);
        if (e.dir < 0 && blk.top < FIELD_TOP) e.dir = 1;
        if (e.dir > 0 && blk.bot > FIELD_BOT) e.dir = -1;
        if (e.d.breaker || e.d.boss || (blk.top < FIELD_TOP && blk.bot > FIELD_BOT)) {
          e.attacking = true; e.atkCd -= dt;
          if (e.atkCd <= 0) { e.atkCd = 1; const a = hitPower(e), lost = Math.min(Math.max(0, b.hp), a); b.hp -= a; afterHit(e, a, lost); }
        } else e.y += e.dir * sp * dt;
      } else if (e.x > stopX) { e.x -= sp * dt; e.dir = 0; }
      else {
        e.attacking = true; e.atkCd -= dt;
        if (e.atkCd <= 0) {
          e.atkCd = e.d.boss ? 1.6 : 1.1; const a = hitPower(e) * (e.trait === 'venom' ? 1.4 : 1);
          const lost = wallInvT > 0 ? 0 : Math.min(Math.max(0, wallHp), wallRaw(a)); if (wallInvT <= 0) wallHp -= wallRaw(a); sfx('wallHit'); boom(0.1, e.d.flying ? 2.6 : 0.8, wz(e.y), 0.35, e.trait === 'venom' ? '#8dff6a' : '#ff5040', 0.2);
          if (e.trait === 'breath' || e.trait === 'skyTyrant') { const o = e.obj.position; for (let i = 0; i < 6; i++) later(i * 0.04, () => burst(o.x - 0.6 - i * 0.6 * (o.x / 6), (e.d.flying ? 2.4 : 1) , o.z, '#ff7a2a', 4, 1.2, 0.18, 0.35, 0, 0.3)); }
          afterHit(e, a, lost);
        }
      }
    }
    for (let i = barricades.length - 1; i >= 0; i--) if (barricades[i].hp <= 0) { const b = barricades[i]; boom(wx(b.x), 0.5, wz(b.y), 1, '#a0703a'); dyn.remove(b.obj); barricades.splice(i, 1); }
    for (let i = golems.length - 1; i >= 0; i--) if (golems[i].hp <= 0) { const g = golems[i]; boom(wx(g.x), 1, wz(g.y), 1.3, '#a0a0aa'); dyn.remove(g.obj); golems.splice(i, 1); }
    for (const u of [...units]) if (u.max && u.hp <= 0) {
      boom(u.obj.position.x, 1, u.obj.position.z, 0.8, '#ff6b6b'); flash(`${u.h.name} is down! Swap in a reserve hero.`, 2); sfx('heroDown');
      undeploy(u); bench.push({ h: u.h, down: true }); renderBench();
    }

    for (const g of golems) {
      g.cd -= dt; g.punch = Math.max(0, g.punch - dt); if (g.cd > 0) continue;
      const near = enemies.filter(e => !e.dead && !isFlying(e) && Math.hypot(e.x - g.x, e.y - g.y) < g.r + e.d.r + 20);
      if (near.length) { g.cd = 1.2; g.punch = 0.25; near.slice(0, 3).forEach(e => damage(e, g.atk, 'phys', g, '#cfeaff', { k: 'golem' })); sfx('impact'); slashFx(wx(g.x) + 0.8, 1, wz(g.y), '#cfeaff'); }
    }
    for (const t of towers) {
      t.cd -= dt; if (t.cd > 0) continue;
      let best = null, bd = 1e9;
      for (const e of enemies) { if (e.dead || e.x > W) continue; const d = Math.hypot(e.x - t.x, e.y - t.y); if (d <= t.g.range && d < bd) { bd = d; best = e; } }
      if (!best) continue;
      const tm = t.g.dmgType === 'magic';
      t.cd = 1 / t.g.rate; sfx(tm ? 'cast' : 'arrow');
      const m = tm ? magicCore('#b48cff', !!t.g.splash) : new THREE.Mesh(t.g.splash ? G.sphere : G.arrow, basic('#ffe9a8')); if (!tm && t.g.splash) m.scale.setScalar(0.18);
      m.position.set(wx(t.x), 2.3, wz(t.y)); dyn.add(m);
      shots.push({ obj: m, tgt: best, dmg: t.g.atk * Math.max(1, stage.scale * 0.8), type: t.g.dmgType, splash: t.g.splash || 0, color: tm ? '#b48cff' : '#ffe9a8', trail: tm, magic: tm, spd: 7, src: { x: t.x, y: t.y }, tag: { k: 'tower' } });
    }

    const rate = rateMult * (orderTime > 0 ? 1.5 : 1) * (rateBuffT > 0 ? 1.3 : 1) * (fearT > 0 && ev === 'terror' && !fearImmune ? 1 / 0.7 : 1);
    for (const u of units) {
      u.cd -= dt; u.lunge = Math.max(0, u.lunge - dt);
      if (u.cd > 0) continue;
      const range = rangeNow(u), canHit = e => !e.dead && e.x <= W && !(u.s.melee && isFlying(e)) && Math.hypot(e.x - u.x, e.y - u.y) <= range + e.d.r;
      let best = null, bx = 1e9;
      if (focusE && canHit(focusE)) best = focusE; // the player's marked target comes first
      else for (const e of enemies) if (canHit(e) && e.x < bx) { bx = e.x; best = e; }
      if (!best) continue;
      u.cd = 1 / (u.s.rate * rate * (u.slowT > 0 ? 0.6 : 1)); u.lunge = 0.2;
      u.ult = Math.min(ULT_MAX, u.ult + 1 + spv('ultGain'));
      const dmg = u.s.atk * (1 + atkBonus) * atkMul() * (best.d.boss && u.h.traits?.includes('giantSlayer') ? 1.25 : 1);
      const hitIn = animate(u, 'attack', u.cd * 0.95), tgt = best;
      if (u.s.melee) {
        const thrust = /spear|lance|halberd|pitchfork|rapier/i.test(HERO_DEF[u.h.heroId]?.weapon || '');
        sfx('swing', Math.max(0, hitIn - 0.12) / speed);
        later(hitIn, () => {
          if (tgt.dead) return; damage(tgt, dmg, 'phys', u, auraColor(u), { k: 'basic' }); const p = ePos(tgt), c = heroColor(u);
          auraFx(u, p, auraColor(u), thrust); slashFx(p.x - 0.2, p.y, p.z, c); sfx(thrust ? 'thrust' : 'slash'); sfx('aura');
        });
      } else {
        const fromY = (u.slot.row === 'top' ? WALL_H : 0) + 1.1, magic = u.s.dmgType === 'magic';
        if (magic) { chargeFx(handPos(u, fromY), Math.max(0.15, hitIn), heroColor(u)); sfx('charge'); }
        later(hitIn, () => { if (!tgt.dead && units.includes(u)) { shoot(u, tgt, dmg, fromY); sfx(magic ? 'cast' : 'arrow'); } });
      }
    }

    for (const s of shots) {
      if (s.cannon) {
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        s.obj.position.lerpVectors(s.from, s.to, k); s.obj.position.y += Math.sin(k * Math.PI) * 4;
        if (k >= 1) {
          s.done = true;
          let nHit = 0; const ctag = { k: 'cannon', id: Math.random() };
          for (const e of [...enemies]) if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < fp.cannonR + e.d.r) { nHit++; damage(e, s.dmg, 'phys', { x: s.x - 15, y: s.y }, '#ffb347', ctag); }
          if (nHit >= 3) mHit('cannon3');
          boom(s.to.x, 0.4, s.to.z, fp.cannonR * S, '#ffb347', 0.45); ringFx(s.to.x, s.to.z, fp.cannonR * S, '#ffd27a');
          burst(s.to.x, 0.4, s.to.z, '#ff8a3d', 26, 6, 0.16, 0.7); burst(s.to.x, 0.4, s.to.z, '#555555', 12, 2, 0.35, 1, 1.5); shake = Math.max(shake, 0.35); sfx('explosion');
        }
        continue;
      }
      if (s.magic) s.spd = Math.min(30, s.spd + 70 * dt); // starts slow off the hand, then whips into the target
      const t = s.tgt, to = ePos(t), d = to.distanceTo(s.obj.position), v = (s.magic ? s.spd : 19) * dt;
      if (s.magic) { const sp = s.obj.getObjectByName('spin'); if (sp) { sp.quaternion.copy(camera.quaternion); sp.scale.setScalar(0.28 + Math.sin(time * 40) * 0.05); } }
      if (s.magic && (d <= v || t.dead)) {
        s.done = true;
        const hit = s.splash ? enemies.filter(e => !e.dead && Math.hypot(e.x - t.x, e.y - t.y) < s.splash + e.d.r) : t.dead ? [] : [t];
        for (const e of hit) { react(e, s.color); damage(e, s.dmg, s.type, s.splash ? { x: t.x - 15, y: t.y } : s.src, s.color, s.tag); }
        const big = !!s.splash;
        magicHitFx(to, s.color, big ? Math.max(0.9, s.splash * S * 0.9) : 0.6, big);
        if (hit.length) { sfx('magicBoom'); if (big) { shake = Math.max(shake, 0.12); doHitStop(0.05); } }
      } else if (d <= v || t.dead) {
        s.done = true;
        if (s.splash) { for (const e of [...enemies]) if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) < s.splash + e.d.r) damage(e, s.dmg, s.type, { x: t.x - 15, y: t.y }, s.color, s.tag); boom(to.x, to.y, to.z, s.splash * S, s.color || '#ff8a3d', 0.3); sfx('zap'); burst(to.x, to.y, to.z, s.color || '#ff8a3d', 10, 4, 0.1, 0.45); }
        else if (!t.dead) { damage(t, s.dmg, s.type, s.src, s.color, s.tag); sfx(s.type === 'magic' ? 'zap' : 'impact'); burst(to.x, to.y, to.z, s.color || '#ffe9a8', 4, 2.5, 0.07, 0.25); }
      } else { s.obj.lookAt(to); s.obj.rotateY(Math.PI / 2); s.obj.position.addScaledVector(to.sub(s.obj.position).normalize(), v); if (s.magic) magicTrail(s); else if (s.trail && Math.random() < 0.7) burst(s.obj.position.x, s.obj.position.y, s.obj.position.z, s.color, 1, 0.4, 0.09, 0.3, 0, 0.2); }
    }
    for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
    for (let i = shots.length - 1; i >= 0; i--) if (shots[i].done) { dyn.remove(shots[i].obj); shots.splice(i, 1); }
    for (let i = pits.length - 1; i >= 0; i--) if (pits[i].t <= 0) { dyn.remove(pits[i].obj); pits.splice(i, 1); }
    for (let i = mines.length - 1; i >= 0; i--) if (mines[i].done) mines.splice(i, 1);
    if (focusE?.dead) focusE = null;

    if (stage.tutorial && time >= stage.survive) return end(true);
    if (wallHp <= 0) return end(stage.tutorial);
    if (!queue.length && !enemies.length) return end(true);
  }

  function end(win) {
    ended = true; sfx(win ? 'win' : 'lose');
    R.overlay.onclick = null;
    for (const m of mines) dyn.remove(m.obj);
    onEnd({ win, kills, xpPool, stones, wallHp: Math.max(0, wallHp), wallMax, totalEnemies, golemsUsed: (gadgets?.golems || 0) - golemStock, fought: [...fought], mission: mission ? { ...mission, done: mDone } : null });
  }

  // ----- render -----
  const prepZone = new THREE.Mesh(new THREE.PlaneGeometry((W - 40 - WALL_X - 95) * S, (FIELD_BOT - FIELD_TOP - 16) * S).rotateX(-Math.PI / 2), basic('#ffffff', 0.08));
  prepZone.position.set(wx((WALL_X + 95 + W - 40) / 2), 0.04, wz(MID)); dyn.add(prepZone);
  const focusRing = new THREE.Mesh(G.ring, basic('#ff4f6d', 0.9)); focusRing.visible = false; dyn.add(focusRing);
  const slotMarks = slots.map(s => { const m = new THREE.Mesh(G.ring, basic('#7fe6ff', 0.8)); m.scale.setScalar(0.55); m.position.set(wx(s.x), (s.row === 'top' ? WALL_H : 0) + 0.12, wz(s.y)); dyn.add(m); return m; });

  function sync(dt) {
    const tnow = performance.now() / 1000;
    for (const u of units) u.obj.userData.anim?.mixer.update(dt);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t -= dt; p.v.y += p.grav * dt; p.m.position.addScaledVector(p.v, dt);
      if (p.streak) { // spark streak: stretch along its velocity, shrink as it dies
        const k = Math.max(0, p.t / p.life), sp = p.v.length();
        p.m.quaternion.setFromUnitVectors(X_AXIS, _d.copy(p.v).divideScalar(sp || 1)); p.m.scale.set(Math.min(1.6, sp * 0.09) * k + 0.1, 1.6 * k, 1.6 * k);
      } else if (p.grow) p.m.scale.setScalar(p.s * (0.5 + (1 - p.t / p.life) * 1.2));
      else if (!p.keep) p.m.scale.setScalar(p.s * Math.max(0, p.t / p.life));
      if (p.t <= 0) { dyn.remove(p.m); p.onEnd?.(); parts.splice(i, 1); }
    }
    shake = Math.max(0, shake - dt * 1.5); flashA = Math.max(0, flashA - dt * 1.4);
    camera.position.set(CAM.x + (Math.random() - 0.5) * shake, CAM.y + (Math.random() - 0.5) * shake, CAM.z);
    for (const e of enemies) {
      const o = e.obj, body = o.children[1];
      o.position.x = wx(e.x); o.position.z = wz(e.y);
      const bob = Math.sin(e.phase) * (e.d.flying ? 0.25 : 0.06);
      o.position.y = isFlying(e) ? 2.4 : e.d.flying ? 0.4 : 0;
      body.position.y = Math.max(0, bob) + (e.d.flying ? bob : 0);
      body.rotation.z = e.attacking ? Math.sin(e.phase * 2) * 0.18 : Math.sin(e.phase) * 0.06;
      body.position.x = e.attacking ? -Math.max(0, Math.sin(e.phase * 2)) * 0.15 : 0;
      e.kb = Math.max(0, e.kb - dt); e.flash = Math.max(0, e.flash - dt * 5);
      if (e.kb > 0) { const kk = Math.sin(e.kb / 0.18 * Math.PI); body.rotation.z -= kk * 0.4; body.position.x += kk * 0.15; body.position.y += kk * 0.08; }
      const hk = e.hitT > 0 ? e.hitT / 0.22 : 0, sq = 1 - Math.sin(hk * Math.PI * 2) * 0.16 * hk; body.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.6);
      for (const m of e.mats) {
        if (!m.isSpriteMaterial) { m.emissive?.copy(e.flashC).multiplyScalar(Math.min(1, e.flash * 1.4)); continue; }
        const f = Math.min(1, e.flash * 1.4);
        if (e.freeze > 0) m.color.setRGB(0.6, 0.85, 1); else if (e.root > 0) m.color.setRGB(0.7, 1, 0.6);
        else if (e.mistT > 0) m.color.setRGB(0.8, 0.7, 1); else m.color.setRGB(1, 1 - f * 0.55, 1 - f * 0.55);
        m.opacity = e.mistT > 0 ? 0.6 : 1;
      }
    }
    for (const u of units) {
      const o = u.obj, base = u.slot.row === 'top' ? WALL_H + 0.08 : 0;
      o.position.x = wx(u.x) + (u.lunge > 0 ? Math.sin(u.lunge / 0.2 * Math.PI) * (u.s.melee ? 0.35 : 0.12) : 0);
      o.position.y = base + Math.abs(Math.sin(tnow * 2 + u.y)) * 0.04;
      const spr = o.getObjectByName('spr'); // 2.5D sprite: lean into the swing
      if (spr) spr.material.rotation = u.lunge > 0 ? -Math.sin(u.lunge / 0.2 * Math.PI) * (u.s.melee ? 0.35 : 0.12) : Math.sin(tnow * 1.5 + u.y) * 0.02;
      const ring = o.getObjectByName('ult'); ring.visible = u.ult >= ULT_MAX || orderTime > 0;
      if (ring.visible) { ring.material.color.set(u.ult >= ULT_MAX ? '#7fe6ff' : '#ffd84f'); ring.scale.setScalar(0.6 + Math.sin(tnow * 6) * 0.06); }
    }
    for (const g of golems) g.obj.position.x = wx(g.x) + (g.punch > 0 ? 0.25 : 0);
    for (const t of towers) { const c = t.obj.getObjectByName('crystal'); if (c) { c.rotation.y += dt * 2; c.position.y = 2.4 + Math.sin(tnow * 3) * 0.08; } }
    for (const p of pits) p.obj.children[0].material.opacity = 0.92 * Math.min(1, p.t / 1.5);
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t -= dt; const k = Math.max(0, f.t / f.dur); f.upd(f, k);
      if (f.t <= 0) { dyn.remove(f.obj); f.obj.material?.dispose?.(); fx.splice(i, 1); }
    }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t += dt; if (texts[i].t >= texts[i].life) texts.splice(i, 1); }
    prepZone.visible = phase === 'prep' || ['barricade', 'tower', 'golem'].includes(mode);
    slotMarks.forEach((m, i) => { const ok = benchSel && rowOf(benchSel.h) === slots[i].row; m.visible = !!ok || !slots[i].unit; m.material.opacity = ok ? 0.5 + Math.sin(tnow * 8) * 0.4 : 0.25; });
    R.world.cannon.rotation.y = cannonCd > 0 ? 0 : Math.sin(tnow) * 0.15;
    focusRing.visible = !!focusE && !focusE.dead;
    if (focusRing.visible) { focusRing.position.set(focusE.obj.position.x, 0.12, focusE.obj.position.z); focusRing.scale.setScalar(focusE.d.r * S * 1.5 + Math.sin(tnow * 8) * 0.08); focusRing.rotation.y += dt * 2; }
  }

  function bar(x, y, w, f, c) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2, y, w, 5); ctx.fillStyle = c; ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), 5); }
  function drawOverlay() {
    ctx.clearRect(0, 0, R.w, R.h);
    if (flashA > 0) { ctx.globalAlpha = flashA; ctx.fillStyle = flashC; ctx.fillRect(0, 0, R.w, R.h); ctx.globalAlpha = 1; }
    const sc = R.w / 960;
    for (const e of enemies) {
      if (e.dead) continue;
      const [x, y] = toScreen(e.obj.position.x, e.obj.position.y + eHeight(e.d) + 0.25, e.obj.position.z);
      const bw = Math.max(22, e.d.r * 1.8) * sc;
      bar(x, y, bw, e.hp / e.max, e.d.boss ? '#ff4f6d' : '#ff3b3b');
      if (e.d.boss) { ctx.font = `bold ${Math.max(11, 13 * sc)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(e.d.name, x, y - 5); ctx.fillText(e.d.name, x, y - 5); }
    }
    for (const b of barricades) { const [x, y] = toScreen(wx(b.x), 1.3, wz(b.y)); bar(x, y, 38 * sc, b.hp / b.max, '#d9a441'); }
    for (const g of golems) { const [x, y] = toScreen(wx(g.x), 2.4, wz(g.y)); bar(x, y, 38 * sc, g.hp / g.max, '#7fe6ff'); }
    ctx.textAlign = 'center';
    for (const u of units) {
      const P = u.obj.position, [x, y] = toScreen(P.x, P.y + 2.4, P.z);
      ctx.font = `bold ${Math.max(9, 11 * sc)}px sans-serif`; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
      if (R.w >= 700) { const label = `${u.h.name.split(' ')[0]} Lv${u.h.level}`; ctx.strokeText(label, x, y - 8); ctx.fillText(label, x, y - 8); }
      if (u.max) bar(x, y - 4, 34 * sc, u.hp / u.max, '#5fd46a');
      bar(x, y + 2, 34 * sc, u.ult / ULT_MAX, u.ult >= ULT_MAX ? '#7fe6ff' : '#3d6f8f');
      if (u.ult >= ULT_MAX && phase === 'fight') { ctx.fillStyle = '#7fe6ff'; ctx.strokeText('★ ULT', x + 30 * sc, y + 6); ctx.fillText('★ ULT', x + 30 * sc, y + 6); }
    }
    for (const t of texts) {
      const a = t.t, rise = a < 0.12 ? 0 : Math.min(1, (a - 0.12) / (t.life - 0.12));
      const [x, y] = toScreen(t.X + t.vx * rise, t.Y + 0.15 + Math.sin(rise * Math.PI * 0.6) * 1.1, t.Z);
      // pop: overshoot to 1.7x in 60 ms, settle back to 1x by 180 ms
      const pop = a < 0.06 ? 0.4 + a / 0.06 * 1.3 : a < 0.18 ? 1.7 - (a - 0.06) / 0.12 * 0.7 : 1;
      const px = Math.max(11, 14 * sc) * t.size * pop;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t.size > 1 ? t.tilt : 0);
      ctx.globalAlpha = Math.min(1, (t.life - a) * 4); ctx.font = `900 ${px}px "Trebuchet MS", sans-serif`; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = Math.max(3, px * 0.22);
      if (t.glow) { ctx.shadowColor = t.color; ctx.shadowBlur = px * 0.6; }
      ctx.strokeText(t.txt, 0, 0); ctx.shadowBlur = 0;
      ctx.fillStyle = a < 0.05 ? '#ffffff' : t.color; ctx.fillText(t.txt, 0, 0);
      ctx.restore();
    }
    drawBossWarn(sc);
    if (focusE && !focusE.dead) { const [x, y] = toScreen(focusE.obj.position.x, focusE.obj.position.y + eHeight(focusE.d) + 0.6, focusE.obj.position.z); ctx.font = `900 ${Math.max(12, 15 * sc)}px sans-serif`; ctx.fillStyle = '#ff4f6d'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText('🎯', x, y - 10); ctx.fillText('🎯', x, y - 10); }
    const hints = { barricade: `Tap the open field to place a barricade (${barricades.length}/${fp.barricades})`, tower: 'Tap the open field to place a mini tower',
      golem: 'Tap the open field to summon a Guardian Golem', pit: 'Tap the field to dig a Pit Trap', cannon: 'Tap the field to fire the Cannon' };
    const msg = bannerT > 0 ? banner : mode ? hints[mode] : phase === 'prep' ? (stage.tutorial ? 'TUTORIAL: every feature is unlocked & maxed for now. Place barricades/towers/golems, then "Start Wave"'
      : 'PREP PHASE: place barricades, towers & traps, then press "Start Wave"') : '';
    if (msg) {
      ctx.font = `bold ${Math.max(11, 15 * sc)}px sans-serif`; const tw = Math.min(R.w - 10, ctx.measureText(msg).width + 24);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(R.w / 2 - tw / 2, 6, tw, 26 * Math.max(0.8, sc)); ctx.fillStyle = '#fff'; ctx.fillText(msg, R.w / 2, 6 + 18 * Math.max(0.8, sc), R.w - 20);
    }
  }

  function hud() {
    ui.querySelector('#wall-bar').style.width = `${Math.max(0, wallHp / wallMax * 100)}%`;
    ui.querySelector('#wall-txt').textContent = `Wall ${Math.max(0, Math.round(wallHp))} / ${Math.round(wallMax)}`;
    ui.querySelector('#b-info').textContent = stage.tutorial
      ? `Hold on: ${Math.max(0, Math.ceil(stage.survive - time))}s left`
      : `Enemies left: ${Math.max(0, totalEnemies - kills)} · Defeated ${kills} · 💎 ${stones.small + stones.large}` + (mission ? ` · ${mDone ? '✅' : '★'} ${mission.text}${mission.goal > 1 ? ` (${Math.min(mProg, mission.goal)}/${mission.goal})` : ''}` : '');
    const label = (id, t) => { btn(id).querySelector('span').textContent = t; };
    const cdTxt = (cd, l) => cd > 0 ? `${l} (${Math.ceil(cd)})` : l;
    btn('#sk-order').style.display = hasCommander() ? '' : 'none';
    label('#sk-order', cdTxt(orderCd, 'Grand Order')); label('#sk-pit', cdTxt(pitCd, 'Pit Trap')); label('#sk-cannon', cdTxt(cannonCd, 'Cannon'));
    btn('#sk-order').disabled = phase === 'prep' || orderCd > 0; btn('#sk-cannon').disabled = phase === 'prep' || cannonCd > 0; btn('#sk-pit').disabled = pitCd > 0;
    label('#sk-barricade', `Barricade ${fp.barricades - barricades.length}`); btn('#sk-barricade').disabled = barricades.length >= fp.barricades;
    label('#sk-tower', `Tower ${towerStock.length}`); btn('#sk-tower').disabled = !towerStock.length;
    label('#sk-golem', `Golem ${golemStock}`); btn('#sk-golem').disabled = golemStock <= 0;
    btn('#sk-start').style.display = phase === 'prep' ? '' : 'none';
    btn('#sk-speed').textContent = warnActive && speed > 1 ? '1x ⚠' : `${speed}x`;
    for (const m of ['pit', 'cannon', 'barricade', 'tower', 'golem']) btn('#sk-' + m).classList.toggle('active', mode === m);
  }

  function frame(now) {
    if (ended) return;
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (slowT > 0) { slowT -= dt; dt *= 0.3; }
    hitStopCd = Math.max(0, hitStopCd - dt);
    if (hitStop > 0) { hitStop -= dt; dt *= 0.08; }
    const spd = warnActive ? 1 : speed; // boss warnings always play at 1x so the player can react
    for (let i = 0; i < spd && !ended; i++) update(dt);
    fit(); sync(dt * Math.min(spd, 3)); R.renderer.render(scene, camera); drawOverlay(); hud();
    if (!ended) requestAnimationFrame(frame);
  }
  if (location.search.includes('debug')) window.__B = { units, enemies, castUlt, slots, spells, wall: () => [wallHp, wallMax], sf: () => starfallDone, focus: e => { focusE = e; }, mission: () => [mProg, mDone], warn: () => warnActive, start: () => { phase = 'fight'; }, step: sec => { for (let i = 0; i < sec / 0.05 && !ended; i++) update(0.05); } };
  requestAnimationFrame(frame);
  return { synergies: syn, defRed };
}
