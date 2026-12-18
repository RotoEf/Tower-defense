// Night expedition: a JRPG-style dungeon crawl (Three.js).
// The party walks through a torch-lit dungeon floor room by room. Battle rooms start a
// turn-based fight (turn order by speed): every hero can Attack, use a Skill (MP), Guard,
// or fire a cinematic Ultimate (camera close-up, cut-in portrait, slow motion, bloom).
// Other rooms hold treasure chests or a healing fountain. The last room has a guardian.
//
//   runDungeon({ container, party, floor, onEnd })  ->  onEnd({ result: 'clear'|'fail'|'retreat', gold, stones, kills })
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from '../vendor/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { ENEMIES, JOBS, RARITY_COLOR, FAMILIES, MONSTER_TRAITS, TOWN_NAME } from './data.js';
import { ITEMS, ITEM_TIERS } from './economy.js';
import { heroStats } from './state.js';
import { HEROES } from './heroes.js';
import { attackFx, ultFx } from './fx.js';
import { play as sfx } from './sfx.js';
import { BOSS_SKILLS, expSlot } from './bossSkills.js';
import { artMode } from './battle.js';

const HERO_DEF = Object.fromEntries(HEROES.map(h => [h.id, h]));
const RIGGED = new Set(['rowan', 'brannoc', 'ilsa', 'merrow', 'calla', 'pip', 'tamsin', 'oskar']);
const GAP = 24;           // distance between rooms
const ULT_MAX = 100;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

// ---------- floor themes & monsters ----------
const THEMES = [
  { fog: '#0d1712', floor: '#55604a', wall: '#4b5a48', light: '#ffb560', accent: '#7dff9a' }, // Mossy Gate
  { fog: '#140f0b', floor: '#5f4c3a', wall: '#5a4636', light: '#ffa64d', accent: '#ffcf6b' }, // Root Tunnel
  { fog: '#0a1220', floor: '#3e4c5e', wall: '#3a4658', light: '#8fd3ff', accent: '#5fd0ff' }, // Sunken Hall
  { fog: '#140b1c', floor: '#4f4060', wall: '#45385a', light: '#d38cff', accent: '#c77dff' }, // Ghost Market
  { fog: '#120d16', floor: '#585060', wall: '#4d4558', light: '#ff9d6b', accent: '#ff6bd5' }, // Upside-down Tower
  { fog: '#150c0a', floor: '#5c4a44', wall: '#5a4440', light: '#ff7a4d', accent: '#ff5a3d' }, // Rusted Chapel
  { fog: '#081616', floor: '#3e5a58', wall: '#36504e', light: '#7fffe0', accent: '#ff8fb0' }, // Coral Garden
  { fog: '#0b0f1a', floor: '#444a5a', wall: '#3c4252', light: '#9fb4ff', accent: '#7f9bff' }, // Current Prison
  { fog: '#0a1418', floor: '#40585e', wall: '#3a5058', light: '#bff4ff', accent: '#4fe0ff' }, // Mirefall Palace
  { fog: '#06080f', floor: '#30384a', wall: '#2c3244', light: '#8f7bff', accent: '#4fe0ff' }, // Selvira's Throne
];
const SELVIRA = { name: 'Duchess Selvira', hp: 0, atk: 0, physRes: 0.3, magRes: 0.3, r: 40, boss: true, trait: 'tide' };
const MODEL_IDS = new Set(['gargoyle', 'werewolf', 'goblin', 'vampire', 'dragonkin', 'webRunner', 'webBreaker', 'hollowMail', 'bogBat', 'bogGhoul', 'shadowWolf', 'mistWraith', 'ashwebQueen',
  'boneBishop', 'runeGolem', 'mireWyvern', 'selvira']);
// Job skills (cost MP)
const SKILLS = {
  knight:    { name: 'Provoke Strike', mp: 10, desc: 'Heavy hit + taunts enemies for 2 turns' },
  archer:    { name: 'Arrow Volley', mp: 12, desc: 'Hits every enemy' },
  mage:      { name: 'Elemental Storm', mp: 15, desc: 'Strong magic hit on every enemy' },
  healer:    { name: 'Prayer of Light', mp: 20, desc: 'Heals the whole party' },
  commander: { name: 'Rally Banner', mp: 12, desc: 'Party +30% attack for 3 turns' },
  recruit:   { name: 'Power Strike', mp: 8, desc: 'A strong single hit' },
};

// ---------- assets ----------
const loader = new GLTFLoader();
const cache = {};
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
  const g = new THREE.Group(); g.add(root); g.scale.setScalar(1 / size.y);
  return g;
}
const loadGLB = (key, url, fn) => cache[key] || (cache[key] = new Promise(res => loader.load(url, g => res(fn(g)), undefined, () => res(null))));
function tintModel(m, tint) { if (!tint) return m; const c = new THREE.Color(tint); m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.copy(c); } }); return m; }
const loadModel = id => MODEL_IDS.has(id) ? loadGLB(id, `assets/models/${id}.glb`, g => prepModel(g.scene)) : Promise.resolve(null);
const loadRig = id => loadGLB('rig:' + id, `assets/models/${id}_rig.glb`, g => ({ tpl: prepModel(g.scene), attack: g.animations[0] }));
const loadShared = () => loadGLB('shared', 'assets/models/anim_shared.glb', g => Object.fromEntries(g.animations.map(a => [a.name, a])));

function canvasTex(w, h, paint, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
let GLOW, RUNE, SPRITE_TEX = {};
function glowTex() {
  return GLOW || (GLOW = canvasTex(64, 64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }));
}
// Magic circle: rings, a star and rune glyphs (white, tinted by the material colour)
// Battle-grid tile highlight: soft fill with a bright bevelled edge
let _tileTex = null;
function tileTex() {
  if (_tileTex) return _tileTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 10, 64, 64, 90); g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0.6)');
  x.fillStyle = g; x.fillRect(6, 6, 116, 116);
  x.strokeStyle = '#fff'; x.lineWidth = 6; x.strokeRect(7, 7, 114, 114);
  return (_tileTex = new THREE.CanvasTexture(c));
}
function runeTex() {
  return RUNE || (RUNE = canvasTex(512, 512, (g, w) => {
    const c = w / 2; g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10;
    for (const [r, lw] of [[240, 6], [222, 2], [170, 4], [100, 3], [60, 2]]) { g.lineWidth = lw; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
    g.lineWidth = 3; g.beginPath();
    for (let i = 0; i <= 6; i++) { const a = i * Math.PI * 2 / 6 * 2 - Math.PI / 2; const x = c + Math.cos(a) * 170, y = c + Math.sin(a) * 170; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.beginPath(); for (let i = 0; i <= 3; i++) { const a = i * Math.PI * 2 / 3 + Math.PI / 2; const x = c + Math.cos(a) * 100, y = c + Math.sin(a) * 100; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    g.font = 'bold 26px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.save(); g.translate(c + Math.cos(a) * 196, c + Math.sin(a) * 196); g.rotate(a + Math.PI / 2); g.fillText(glyphs[i], 0, 0); g.restore(); }
  }));
}
// 2.5D sprite standing on its feet, h tall, width from the image's aspect ratio (flip = drawn facing right)
function sprite2d(src, h, flip) {
  const t = spriteTex(src), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true })); sp.center.set(0.5, 0.02);
  const set = () => { const im = t.image, a = im?.width ? im.width / im.height : 0.75; sp.scale.set(h * a * (flip ? -1 : 1), h, 1); };
  set(); if (!t.image?.width) { const iv = setInterval(() => { if (t.image?.width) { set(); clearInterval(iv); } }, 100); setTimeout(() => clearInterval(iv), 8000); }
  return sp;
}
function spriteTex(src) { if (!SPRITE_TEX[src]) { SPRITE_TEX[src] = new THREE.TextureLoader().load(src); SPRITE_TEX[src].colorSpace = THREE.SRGBColorSpace; } return SPRITE_TEX[src]; }

const GEO = {
  sphere: new THREE.SphereGeometry(1, 16, 10), ring: new THREE.TorusGeometry(1, 0.06, 6, 48).rotateX(Math.PI / 2),
  arc: new THREE.TorusGeometry(1, 0.07, 4, 32, Math.PI * 1.1), disc: new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
  pillar: new THREE.CylinderGeometry(1, 1, 16, 20, 1, true), cone: new THREE.ConeGeometry(0.22, 1.4, 5),
  shaft: new THREE.CylinderGeometry(0.035, 0.035, 0.8, 5).rotateZ(Math.PI / 2), plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  dome: new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
};
const add = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }

// ---------- renderer ----------
let R = null;
const FXSLOW = Number(new URLSearchParams(location.search).get('fxslow')) || 1;
function ensureRenderer(container) {
  if (R && R.container === container) return R;
  const canvas = container.querySelector('#dfield'), overlay = container.querySelector('#doverlay');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 120);
  R = { container, canvas, overlay, renderer, camera, ctx: overlay.getContext('2d'), w: 0, h: 0, composer: null, bloom: null,
        useBloom: !new URLSearchParams(location.search).has('nobloom') };
  return R;
}
function fit() {
  const w = R.container.clientWidth || 960, h = R.container.clientHeight || 540, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (w === R.w && h === R.h) return;
  R.w = w; R.h = h;
  R.renderer.setPixelRatio(dpr); R.renderer.setSize(w, h, false);
  R.overlay.width = w * dpr; R.overlay.height = h * dpr; R.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  R.camera.aspect = w / h; R.camera.fov = w / h < 1.3 ? 62 : 45; R.camera.updateProjectionMatrix();
  R.composer?.setPixelRatio(dpr); R.composer?.setSize(w, h);
}

// ---------- dungeon geometry ----------
function buildDungeon(scene, rooms, theme) {
  const len = rooms.length * GAP + 30, x0 = -16, midX = x0 + len / 2;
  const T = theme;
  const tiles = canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#222'; g.fillRect(0, 0, w, w);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const v = 150 + Math.random() * 70; g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(c * 64 + 3 + (r % 2) * 6, r * 64 + 3, 58, 58);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.moveTo(c * 64 + 10 + Math.random() * 40, r * 64 + 8); g.lineTo(c * 64 + 20 + Math.random() * 30, r * 64 + 55); g.stroke();
    }
  }, [len / 3, 4]);
  const floor = mesh(new THREE.PlaneGeometry(len, 12).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tiles, color: T.floor }), midX, 0, -0.3);
  floor.castShadow = false; scene.add(floor);
  const brick = canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#333'; g.fillRect(0, 0, w, w);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
      const v = 120 + Math.random() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(col * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
    }
  }, [len / 4, 2]);
  const wallMat = new THREE.MeshLambertMaterial({ map: brick, color: T.wall });
  const back = mesh(new THREE.BoxGeometry(len, 9, 1), wallMat, midX, 4.5, -6.3); scene.add(back);
  // Pillars, torches and arches
  const pillarG = new THREE.BoxGeometry(1, 8, 1), capG = new THREE.BoxGeometry(1.4, 0.4, 1.4), pillarM = lam(T.wall);
  const torches = [];
  for (let x = x0 + 4; x < x0 + len - 2; x += 6) {
    scene.add(mesh(pillarG, pillarM, x, 4, -5.5)); scene.add(mesh(capG, pillarM, x, 0.2, -5.5)); scene.add(mesh(capG, pillarM, x, 7.2, -5.5));
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: T.light, blending: THREE.AdditiveBlending, depthWrite: false }));
    fl.position.set(x + 0.75, 3.4, -4.9); fl.scale.setScalar(0.9); scene.add(fl); torches.push(fl);
    scene.add(mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.6, 5), lam('#3a2a1a'), x + 0.7, 3.0, -4.95));
  }
  // Gates between rooms (front pillars frame the shot)
  const gates = []; // front pillars + arches: hidden in the high tactical battle view so they never block it
  for (let i = 0; i <= rooms.length; i++) {
    const gx = i * GAP - GAP / 2 + 2;
    for (const z of [-4.8, 5.6]) { const pl = mesh(new THREE.BoxGeometry(1.2, 7.5, 1.2), lam(T.wall), gx, 3.75, z); scene.add(pl); if (z > 0) gates.push(pl); }
    const arch = mesh(new THREE.BoxGeometry(1.4, 0.8, 11.6), lam(T.wall), gx, 7.4, 0.4); scene.add(arch); gates.push(arch);
  }
  // Decorations: crystals, rocks, puddles, bones
  const crystalM = new THREE.MeshLambertMaterial({ color: T.accent, emissive: T.accent, emissiveIntensity: 0.35, flatShading: true });
  const rockM = lam('#58545e'), boneM = lam('#d8d0bc');
  for (let i = 0; i < len / 2; i++) {
    const x = x0 + Math.random() * len, z = -4.8 + Math.random() * 1.2;
    const r = Math.random();
    if (r < 0.35) { const c = mesh(new THREE.OctahedronGeometry(0.15 + Math.random() * 0.25), crystalM, x, 0.25, z - 0.6); c.scale.y = 2; c.rotation.set(rnd(-0.4, 0.4), rnd(0, 3), rnd(-0.4, 0.4)); scene.add(c); }
    else if (r < 0.75) { const k = mesh(new THREE.DodecahedronGeometry(0.4), rockM, x, 0.15, z + rnd(0, 0.8)); k.scale.set(rnd(0.6, 1.4), rnd(0.4, 0.9), rnd(0.6, 1.2)); scene.add(k); }
    else { const b = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 5), boneM, x, 0.06, z + 1.5); b.rotation.set(Math.PI / 2, 0, rnd(0, 3)); scene.add(b); }
  }
  for (let i = 0; i < rooms.length * 2; i++) {
    const p = mesh(GEO.disc, new THREE.MeshLambertMaterial({ color: '#0a1a2a', transparent: true, opacity: 0.6 }), rnd(x0, x0 + len), 0.015, rnd(-3, 4));
    p.scale.set(rnd(0.8, 1.8), 1, rnd(0.5, 1.2)); p.castShadow = false; scene.add(p);
  }
  // Room lights + a rune circle on the floor of every room
  const lights = [];
  rooms.forEach((rm, i) => {
    const cx = i * GAP;
    const l = new THREE.PointLight(T.light, 40, 22, 1.6); l.position.set(cx, 4.5, -1.5); scene.add(l); lights.push(l);
    const circ = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: runeTex(), color: T.accent, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    circ.scale.setScalar(7); circ.position.set(cx, 0.02, -0.2); scene.add(circ); rm.circle = circ;
  });
  // Floating dust motes
  const n = 400, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = x0 + Math.random() * len; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = -5 + Math.random() * 10; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex(), color: T.accent, size: 0.12, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(dust);
  return { torches, lights, dust, gates };
}
function buildChest() {
  const g = new THREE.Group(), wood = lam('#7a4a24'), gold = lam('#e0b040');
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), wood, 0, 0.35, 0));
  const lid = new THREE.Group(); lid.position.set(0, 0.7, -0.4); lid.name = 'lid';
  lid.add(mesh(new THREE.BoxGeometry(1.2, 0.3, 0.8), wood, 0, 0.15, 0.4));
  lid.add(mesh(new THREE.BoxGeometry(1.25, 0.08, 0.1), gold, 0, 0.05, 0.8));
  g.add(lid);
  for (const x of [-0.5, 0.5]) g.add(mesh(new THREE.BoxGeometry(0.1, 0.75, 0.85), gold, x, 0.36, 0));
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.25, 0.06), gold, 0, 0.6, 0.42));
  return g;
}
function buildFountain(accent) {
  const g = new THREE.Group(), st = lam('#8c8a96');
  g.add(mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.6, 12), st, 0, 0.3, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 8), st, 0, 1.1, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.7, 0.4, 0.3, 10), st, 0, 1.9, 0));
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.75 }));
  water.position.y = 0.61; g.add(water);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: accent, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
  glow.scale.setScalar(3); glow.position.y = 1.4; g.add(glow);
  const l = new THREE.PointLight(accent, 15, 8, 1.5); l.position.y = 1.5; g.add(l);
  return g;
}

// Lanternrest: a hidden town of survivors inside the dungeon (B10)
function buildTown() {
  const g = new THREE.Group();
  const walls = ['#b9a27c', '#a8916c', '#c9b48e', '#9c8462'], roofs = ['#6a3a2a', '#4f3c30', '#7a4a2c'];
  const roofG = new THREE.ConeGeometry(1.6, 1.3, 4); roofG.rotateY(Math.PI / 4);
  for (let i = 0; i < 6; i++) {
    const x = -7 + i * 3 + rnd(-0.3, 0.3), z = -4 + (i % 2) * 0.6, hgt = 1.8 + Math.random() * 1.2;
    g.add(mesh(new THREE.BoxGeometry(2.2, hgt, 1.8), lam(walls[i % 4]), x, hgt / 2, z));
    g.add(mesh(roofG, lam(roofs[i % 3]), x, hgt + 0.65, z));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: '#ffcf6b' })); win.position.set(x + 0.4, hgt * 0.55, z + 0.91); g.add(win);
  }
  // Lantern strings
  for (let i = 0; i < 14; i++) {
    const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: i % 3 ? '#ffb347' : '#ff7a5a', blending: THREE.AdditiveBlending, depthWrite: false }));
    l.position.set(-8 + i * 1.3, 3.6 + Math.sin(i) * 0.3, -2.6); l.scale.setScalar(0.7); l.name = 'lantern'; g.add(l);
    g.add(mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), lam('#c0502a'), -8 + i * 1.3, 3.6 + Math.sin(i) * 0.3, -2.6));
  }
  // Inn with a sign, a well and a campfire
  g.add(mesh(new THREE.BoxGeometry(3.6, 2.8, 2.2), lam('#8a6a48'), 3.5, 1.4, -1.8));
  g.add(mesh(new THREE.ConeGeometry(2.6, 1.4, 4).rotateY(Math.PI / 4), lam('#5a2e22'), 3.5, 3.5, -1.8));
  const sign = mesh(new THREE.BoxGeometry(1.4, 0.5, 0.08), lam('#d9b44a'), 3.5, 2.2, -0.66); g.add(sign);
  g.add(mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.7, 12), lam('#8c8a96'), -1, 0.35, 1.4));
  const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#ff9a3d', blending: THREE.AdditiveBlending, depthWrite: false }));
  fire.position.set(1, 0.6, 1.2); fire.scale.setScalar(1.4); fire.name = 'lantern'; g.add(fire);
  const l = new THREE.PointLight('#ffb060', 45, 18, 1.4); l.position.set(0, 4, 0); g.add(l);
  return g;
}
function buildCrate() {
  const g = new THREE.Group(), wood = lam('#9a6a3a'), band = lam('#5a5a62');
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), wood, 0, 0.45, 0));
  for (const y of [0.15, 0.75]) g.add(mesh(new THREE.BoxGeometry(0.94, 0.08, 0.94), band, 0, y, 0));
  const lid = mesh(new THREE.BoxGeometry(0.96, 0.12, 0.96), wood, 0, 0.96, 0); lid.name = 'lid'; g.add(lid);
  return g;
}
// One lucky box: equipment, magic stones, gold or materials (better on deeper floors)
function rollLucky(f) {
  const r = Math.random();
  if (r < 0.3) return Math.random() < 0.15 + f * 0.02 ? { kind: 'stones', large: 1 + Math.floor(f / 8), label: `${1 + Math.floor(f / 8)} Large Magic Stone`, color: '#c77dff', great: true }
    : { kind: 'stones', small: 4 + f * 2, label: `${4 + f * 2} Small Magic Stones`, color: '#c77dff' };
  if (r < 0.5) { const g = Math.round((30 + f * 15) * rnd(0.8, 1.3)); return { kind: 'gold', gold: g, label: `${g} Gold`, color: '#ffd84f' }; }
  if (r < 0.65) return Math.random() < 0.3 ? { kind: 'mat', crystal: 1, label: '1 Rune Crystal', color: '#7fe6ff' } : { kind: 'mat', ore: 2 + Math.floor(f / 3), label: `${2 + Math.floor(f / 3)} Iron Ore`, color: '#c0c0c8' };
  const w = { basic: Math.max(0, 6 - f), medium: 5, rare: f >= 3 ? 2 + f * 0.3 : 0, epic: f >= 8 ? 0.4 + f * 0.08 : 0 };
  let x = Math.random() * Object.values(w).reduce((a, b) => a + b, 0), tier = 'basic';
  for (const [t, v] of Object.entries(w)) { if (x < v) { tier = t; break; } x -= v; }
  const ids = Object.keys(ITEMS).filter(k => ITEMS[k].tier === tier && !ITEMS[k].exclusive);
  const id = pick(ids);
  return { kind: 'item', id, label: `${ITEMS[id].name} (${ITEM_TIERS[tier].name})`, color: ITEM_TIERS[tier].color, great: tier === 'rare' || tier === 'epic' };
}

// =====================================================================================
export function runDungeon({ container, ui, party, floor, family = 'spider', onEnd }) {
  ensureRenderer(container); fit();
  const scene = new THREE.Scene(), camera = R.camera;
  const theme = floor.town ? { fog: '#1a120a', floor: '#6a5a46', wall: '#5a4a3a', light: '#ffb060', accent: '#ffcf6b' } : THEMES[(floor.f - 1) % THEMES.length];
  const FAM = FAMILIES[family] || FAMILIES.spider;
  scene.background = new THREE.Color(theme.fog); scene.fog = new THREE.Fog(theme.fog, 14, 38);
  const hemi = new THREE.HemisphereLight('#b8c4ff', '#2a2030', 0.7); scene.add(hemi);
  const crateLight = new THREE.PointLight('#ffffff', 0, 8, 1.6); scene.add(crateLight); // kept in the scene so opening a crate never recompiles shaders
  const key = new THREE.DirectionalLight('#dfe6ff', 0.9); key.position.set(4, 14, 10); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: 1, far: 40 });
  scene.add(key, key.target);
  const lantern = new THREE.PointLight('#ffd9a0', 18, 10, 1.6); scene.add(lantern);
  const dyn = new THREE.Group(); scene.add(dyn);
  if (R.useBloom) {
    R.composer = new EffectComposer(R.renderer);
    R.composer.addPass(new RenderPass(scene, camera));
    R.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.5, 0.72); R.composer.addPass(R.bloom);
    R.composer.addPass(new OutputPass());
    R.w = 0; fit();
  }

  // ----- floor layout -----
  const boss = floor.boss;
  const plan = floor.town ? ['battle', 'town'] : boss ? ['battle', 'battle', 'fountain', 'battle', 'fountain', 'guardian']
    : floor.elite ? ['battle', 'battle', 'fountain', 'battle', 'elite'] : floor.f <= 2 ? ['battle', 'battle', 'battle'] : ['battle', 'battle', 'fountain', 'battle', 'battle'];
  const rooms = plan.map(type => ({ type, done: false }));
  const world = buildDungeon(scene, rooms, theme);
  rooms.forEach((rm, i) => {
    const cx = i * GAP;
    if (rm.type === 'chest') { rm.obj = buildChest(); rm.obj.position.set(cx + 1.5, 0, -1.5); rm.obj.rotation.y = -0.3; scene.add(rm.obj); }
    if (rm.type === 'fountain') { rm.obj = buildFountain(theme.accent); rm.obj.position.set(cx + 1.5, 0, -2.2); scene.add(rm.obj); }
    if (rm.type === 'town') { rm.obj = buildTown(); rm.obj.position.set(cx + 2, 0, 0); scene.add(rm.obj); }
  });

  // ----- state -----
  const m = Math.pow(1.32, Math.min(floor.f, 10) - 1) * Math.pow(1.16, Math.max(0, floor.f - 10));
  let speed = Number(new URLSearchParams(location.search).get('speed')) || 1; if (speed > 3) speed = 3;
  let auto = false, ended = false, time = 0, last = performance.now(), slow = 1;
  let gold = 0, stones = { small: 0, large: 0 }, kills = 0, roomIdx = -1;
  const loot = { items: [], ore: 0, crystal: 0, boxes: [] };
  let phase = 'explore';      // explore | battle | choice | end
  let shake = 0, flashA = 0, flashC = '#fff', dimA = 0, bannerTxt = '', bannerT = 0, bloomBoost = 0;
  // melee impact frames (real-time seconds, not scaled by game speed)
  let hitStop = 0, silT = 0, invT = 0, punchT = 9, punchPow = 0;
  const punchAt = new THREE.Vector3(), bursts = [], silObjs = [];
  const SIL = new THREE.MeshBasicMaterial({ color: '#000000' }), WHITE = new THREE.Color('#ffffff');
  // 1 freeze · 2 black silhouettes on white · 3 invert · 4 burst lines · 5 punch zoom + shake · 6 (caller) reaction + damage number
  function impact(a, t, pow = 1, color = '#ffffff') {
    hitStop = Math.max(hitStop, 0.07 + 0.05 * pow);
    silT = 0.045 * pow + 0.02; invT = silT + 0.05;
    for (const o of [a?.obj, t?.obj]) if (o) { o.traverse(c => c.layers.enable(1)); silObjs.push(o); }
    const p = t.pos().add(V(0, t.height * 0.55, 0));
    const rays = []; for (let i = 0; i < 14 + pow * 6; i++) rays.push([Math.random() * Math.PI * 2, rnd(0.5, 1.2), rnd(2, 5)]);
    bursts.push({ p, t: 0, dur: 0.22 + 0.08 * pow, rays, color, pow });
    punchAt.copy(p); punchT = 0; punchPow = pow;
    shake = Math.max(shake, 0.25 + 0.15 * pow);
    t.kb = 0.45 * pow;
  }
  const tasks = [], parts = [], texts = [];
  let enemies = [], turn = null, target = null, cmdResolve = null, rally = 0, hint = '';
  const cam = { pos: new THREE.Vector3(-8, 4.5, 9.5), look: new THREE.Vector3(-6, 1, -0.5), fk: 1 };

  // ----- timing helpers (game time: scaled by speed & slow motion) -----
  const tween = (dur, fn = () => {}) => new Promise(res => tasks.push({ t: 0, dur: Math.max(0.001, dur), fn, res }));
  const wait = s => tween(s);
  const later = (s, fn) => { tween(s).then(() => { if (!ended) fn(); }); };
  // fk = field-of-view factor (the tactical battle view uses a long, narrow lens for a near-isometric look)
  function camTo(pos, look, dur = 0.6, fk = 1) {
    const p0 = cam.pos.clone(), l0 = cam.look.clone(), f0 = cam.fk;
    return tween(dur, k => { const e = ease(k); cam.pos.lerpVectors(p0, pos, e); cam.look.lerpVectors(l0, look, e); cam.fk = f0 + (fk - f0) * e; });
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // isometric-style battle view: high and diagonal from the party's side, grid in the middle
  const battleCam = cx => [V(cx - 14, 16, 13.5), V(cx + 0.2, 0.3, -0.2), R.h < 500 ? 0.68 : 0.6];
  // ----- tactical battle grid: 7 columns x 5 rows, party on the left tiles, monsters on the right -----
  const TILE = 1.5, ROWS = [-2, -1, 0, 1, 2], tileZ = r => r * TILE - 0.2;
  let grid = null;
  const stoneMats = ['#4a4652', '#55505c', '#3f3c47', '#4e4a44'].map(c => lam(c));
  function buildGrid(cx) {
    clearGrid();
    grid = { g: new THREE.Group(), tiles: [] };
    for (let c = -3; c <= 3; c++) for (const r of ROWS) {
      const x = cx + c * TILE, z = tileZ(r);
      const st = mesh(new THREE.BoxGeometry(TILE - 0.08, 0.08, TILE - 0.08), pick(stoneMats), x, 0.04, z); st.castShadow = false; st.rotation.y = rnd(-0.02, 0.02);
      const hl = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: tileTex(), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
      hl.scale.setScalar(TILE - 0.12); hl.position.set(x, 0.1, z);
      grid.g.add(st, hl); grid.tiles.push({ x, z, hl });
    }
    grid.g.scale.setScalar(0.01); scene.add(grid.g);
    tween(0.35, k => grid && grid.g.scale.setScalar(Math.max(0.01, ease(k))));
  }
  function clearGrid() {
    if (!grid) return;
    const g = grid.g; grid = null;
    g.traverse(o => { if (o.isMesh) { o.geometry !== GEO.plane && o.geometry.dispose(); if (!stoneMats.includes(o.material)) o.material.dispose(); } });
    scene.remove(g);
  }
  const tileAt = p => grid?.tiles.reduce((b, t) => (Math.hypot(t.x - p.x, t.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? t : b));
  function updateGrid() {
    if (!grid) return;
    for (const t of grid.tiles) t.st = null;
    const mark = (u, st) => { if (!u.home) return; const t = tileAt(u.home); if (t && (!t.st || st.p > t.st.p)) t.st = st; };
    const pulse = 0.75 + Math.sin(time * 6) * 0.2;
    for (const u of heroes) if (u.alive) mark(u, turn === u ? { c: '#8dffa8', o: pulse, p: 3 } : { c: '#3fbf5f', o: 0.38, p: 1 });
    for (const e of foes()) mark(e, e === target ? { c: '#ff4040', o: 0.45 + pulse * 0.35, p: 2 } : turn === e ? { c: '#ffb040', o: pulse * 0.8, p: 3 } : { c: '#c03030', o: 0.2, p: 0 });
    for (const t of grid.tiles) {
      const m = t.hl.material;
      if (t.st) { m.color.set(t.st.c); m.opacity += (t.st.o - m.opacity) * 0.3; } else m.opacity *= 0.8;
    }
  }
  // free monster tile (for summons)
  function freeEnemyTile(cx) {
    for (const c of [2, 3, 1]) for (const r of [0, -1, 1, -2, 2]) {
      const x = cx + c * TILE, z = tileZ(r);
      if (!foes().some(o => o.home && Math.abs(o.home.x - x) < 0.5 && Math.abs(o.home.z - z) < 0.5)) return V(x, 0, z);
    }
    return V(cx + 2 * TILE, 0, rnd(-3, 3));
  }

  // ----- particles & effects -----
  function spark(p, color, n, spd = 3, size = 0.35, life = 0.6, grav = -4, up = 1) {
    for (let i = 0; i < n; i++) {
      if (parts.length > 700) return;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.position.copy(p); const sz = size * rnd(0.6, 1.3); s.scale.setScalar(sz); dyn.add(s);
      const a = Math.random() * Math.PI * 2, e = rnd(-0.3, 1) * up;
      const v = V(Math.cos(a), e + 0.3 * up, Math.sin(a)).multiplyScalar(spd * rnd(0.3, 1));
      parts.push({ s, v, t: life * rnd(0.6, 1.2), life, sz, grav });
    }
  }
  function fxObj(obj, dur, upd, onEnd) {
    dyn.add(obj);
    tween(dur, k => upd(k, obj)).then(() => { dyn.remove(obj); obj.material?.dispose?.(); onEnd?.(); });
  }
  const ringFx = (p, r, color, dur = 0.6, y = 0.08) => { const o = new THREE.Mesh(GEO.ring, add(color, 1)); o.position.set(p.x, y, p.z); fxObj(o, dur, k => { o.scale.setScalar(0.2 + r * ease(k)); o.material.opacity = 1 - k; }); };
  const boomFx = (p, r, color, dur = 0.45) => { const o = new THREE.Mesh(GEO.sphere, add(color, 0.8)); o.position.copy(p); fxObj(o, dur, k => { o.scale.setScalar(r * (0.2 + 0.8 * Math.sqrt(k))); o.material.opacity = 0.8 * (1 - k); }); };
  const pillarFx = (p, r, color, dur = 0.9) => { const o = new THREE.Mesh(GEO.pillar, add(color, 0.4)); o.position.set(p.x, 8, p.z); fxObj(o, dur, k => { const s = r * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) * 0.8); o.scale.set(s, 1, s); o.material.opacity = 0.4 * (1 - k); }); };
  const slashFx = (p, color, size = 1, rot = 0) => {
    const o = new THREE.Mesh(GEO.arc, add(color, 1)); o.position.copy(p); o.rotation.set(rnd(-0.4, 0.4), Math.PI / 2 + rnd(-0.3, 0.3), rot || rnd(-1, 1));
    fxObj(o, 0.28, k => { o.scale.setScalar(size * (0.6 + k * 0.6)); o.rotation.z += 0.25; o.material.opacity = 1 - k; });
  };
  function circleFx(p, r, color, dur = 1.6, y = 0.05) {
    const o = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: runeTex(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    o.position.set(p.x, y, p.z);
    fxObj(o, dur, k => { o.scale.setScalar(r * Math.min(1, k * 5)); o.rotation.y += 0.03; o.material.opacity = k > 0.75 ? (1 - k) * 4 : 1; });
  }
  function boltFx(a, b, color, w = 0.05) {
    const pts = [a.clone()]; const n = 8;
    for (let i = 1; i < n; i++) { const p = a.clone().lerp(b, i / n); p.x += rnd(-0.35, 0.35); p.y += rnd(-0.35, 0.35); p.z += rnd(-0.35, 0.35); pts.push(p); }
    pts.push(b.clone());
    const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, w, 4), add(color, 1));
    fxObj(o, 0.3, k => { o.material.opacity = 1 - k; }, () => o.geometry.dispose());
  }
  function projFx(from, to, it, dur) {
    const shape = it.shape || 'orb', color = it.color && it.color !== '#333' ? it.color : '#ffb347';
    let o;
    if (['arrow', 'bolt', 'spear', 'knife', 'feather', 'bullet', 'card'].includes(shape)) { o = new THREE.Mesh(GEO.shaft, add(color, 1)); o.scale.set(shape === 'spear' ? 2 : 1, 1.6, 1.6); }
    else { o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false })); o.scale.setScalar(shape === 'bomb' || shape === 'rock' ? 0.8 : 0.6); }
    const dir = to.clone().sub(from); if (o.isMesh) o.rotation.y = -Math.atan2(dir.z, dir.x);
    const trail = it.trail || color, arc = it.arc || shape === 'bomb' || shape === 'flask';
    fxObj(o, dur, k => {
      o.position.lerpVectors(from, to, k); if (arc) o.position.y += Math.sin(k * Math.PI) * 1.6;
      if (Math.random() < 0.7) spark(o.position, trail, 1, 0.4, 0.25, 0.3, 0, 0.2);
    });
  }
  function meteorFx(p, color, dur = 0.55) {
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false })); o.scale.setScalar(2.6);
    const from = V(p.x - 7, 14, p.z - 3), to = V(p.x, 0.6, p.z);
    fxObj(o, dur, k => { o.position.lerpVectors(from, to, k * k); spark(o.position, '#ffb347', 3, 1, 0.7, 0.5, 0, 0.3); });
  }
  function iceFx(p, color) {
    for (let i = 0; i < 7; i++) {
      const o = new THREE.Mesh(GEO.cone, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.6, transparent: true, flatShading: true }));
      o.position.set(p.x + rnd(-0.8, 0.8), 0, p.z + rnd(-0.8, 0.8)); o.rotation.set(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5));
      fxObj(o, 1.1, k => { const s = k < 0.15 ? k / 0.15 : 1; o.scale.set(s, s * 1.2, s); o.position.y = 0.5 * s; o.material.opacity = k > 0.75 ? (1 - k) * 4 : 1; });
    }
  }
  function domeFx(p, r, color) {
    const o = new THREE.Mesh(GEO.dome, add(color, 0.35)); o.position.set(p.x, 0, p.z);
    fxObj(o, 1.4, k => { const s = r * Math.min(1, k * 4); o.scale.set(s, s * 0.8, s * 0.9); o.material.opacity = 0.35 * (1 - k); });
  }
  function rainFx(c, r, color, n) {
    for (let i = 0; i < n; i++) later(Math.random() * 0.5, () => {
      const p = V(c.x + rnd(-r, r), 0.2, c.z + rnd(-r * 0.6, r * 0.6));
      projFx(V(p.x - 2.5, 9, p.z - 1), p, { shape: 'arrow', color }, 0.3);
      later(0.3, () => spark(p, color, 4, 2, 0.3, 0.35));
    });
  }
  function summonFx(from, tgts, color) {
    tgts.forEach((t, i) => later(i * 0.08, () => {
      const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false })); o.scale.setScalar(0.8);
      const mid = from.clone().lerp(t, 0.5).add(V(0, 3 + Math.random() * 2, rnd(-2, 2)));
      fxObj(o, 0.6, k => { const a = from.clone().lerp(mid, k), b = mid.clone().lerp(t, k); o.position.lerpVectors(a, b, k); spark(o.position, color, 1, 0.3, 0.4, 0.4, 0, 0.2); });
    }));
  }
  function healFx(p, color) { spark(V(p.x, 0.3, p.z), color, 14, 1.2, 0.35, 1.1, 2.5, 2); ringFx(p, 1.2, color, 0.8); }

  // Play one effect item (from heroes.js) in 3D. scale: 1 = ultimate, 0.5 = basic attack. Returns seconds until impact.
  function playFxItem(it, src, tgts, scale, impact) {
    const main = tgts[0]?.pos() || src.clone().add(V(4, 0, 0)), color = it.color === '#333' ? '#ffb347' : (it.color || '#ffffff');
    const hitP = t => t.pos().add(V(0, t.height * 0.5, 0));
    switch (it.t) {
      case 'proj': {
        const n = Math.max(1, Math.round((it.count || 1) * (scale >= 1 ? 2 : 1)));
        const list = scale >= 1 ? tgts : tgts.slice(0, 1);
        list.forEach(t => { for (let k = 0; k < n; k++) later(k * 0.06, () => projFx(src.clone().add(V(0.3, 1.2, 0)), hitP(t).add(V(0, rnd(-0.2, 0.2), rnd(-0.3, 0.3))), it, impact)); });
        break;
      }
      case 'slash': later(impact * 0.8, () => (scale >= 1 ? tgts : tgts.slice(0, 1)).forEach(t => { for (let k = 0; k < (it.count || 1) + (scale >= 1 ? 2 : 0); k++) later(k * 0.09, () => slashFx(hitP(t), color, 1.1 * (scale >= 1 ? 1.5 : 1))); })); break;
      case 'beam': {
        const a = src.clone().add(V(0.4, 1.2, 0)), b = main.clone().add(V(scale >= 1 ? 6 : 0.5, 1, 0));
        const len = a.distanceTo(b), o = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateZ(Math.PI / 2), add(color, 0.9));
        o.position.copy(a).lerp(b, 0.5); o.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
        fxObj(o, 0.5, k => { const w = (it.width || 10) / 40 * scale * (k < 0.2 ? k / 0.2 : 1 - k); o.scale.set(len, Math.max(0.01, w), Math.max(0.01, w)); o.material.opacity = 0.9 * (1 - k * 0.5); }, () => o.geometry.dispose());
        break;
      }
      case 'boom': later(impact, () => tgts.slice(0, scale >= 1 ? 9 : 1).forEach(t => boomFx(hitP(t), (it.r || 60) / 40 * scale, color))); break;
      case 'chain': later(impact, () => { for (let i = 0; i < tgts.length; i++) { const a = i ? hitP(tgts[i - 1]) : src.clone().add(V(0.3, 1.4, 0)); boltFx(a, hitP(tgts[i]), color); if (scale >= 1) boltFx(hitP(tgts[i]).add(V(rnd(-1, 1), 8, 0)), hitP(tgts[i]), color, 0.07); } }); break;
      case 'ring': later(impact, () => ringFx(main, (it.r || 60) / 30 * scale, color)); break;
      case 'rain': later(0.1, () => rainFx(main, 2.2 * scale + 0.5, color, Math.round((it.n || 12) * scale))); return 0.8;
      case 'pillar': tgts.slice(0, scale >= 1 ? 9 : 1).forEach((t, i) => later(i * 0.08, () => pillarFx(t.pos(), (it.w || 60) / 50 * scale, color))); break;
      case 'meteor': later(0.05, () => meteorFx(main, color)); later(0.6, () => { boomFx(main.clone().add(V(0, 0.5, 0)), 3.5 * scale, color, 0.6); ringFx(main, 5 * scale, '#ffffff'); spark(main, '#ffb347', 40, 7, 0.5, 0.9); shake = Math.max(shake, 0.5); }); return 0.65;
      case 'heal': heroes.filter(x => x.alive).forEach((u, i) => later(i * 0.05, () => healFx(u.pos(), color))); break;
      case 'aura': { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); o.position.copy(src).add(V(0, 1, 0)); fxObj(o, 0.9, k => { o.scale.setScalar(((it.r || 50) / 25) * scale * (0.5 + k)); o.material.opacity = 0.8 * (1 - k); }); ringFx(src, (it.r || 50) / 30 * scale, color); break; }
      case 'burst': later(it.at === 'hero' ? 0 : impact, () => (scale >= 1 ? tgts : tgts.slice(0, 1)).forEach(t => spark(hitP(t), color, Math.round((it.n || 10) * (scale >= 1 ? 1.5 : 0.8)), 4 * scale + 1, 0.35))); break;
      case 'dot': later(impact, () => tgts.forEach(t => { for (let i = 0; i < 6; i++) later(i * 0.12, () => spark(hitP(t), color, 3, 0.8, 0.3, 0.6, 1.5, 1)); })); break;
      case 'freeze': later(impact, () => (scale >= 1 ? tgts : tgts.slice(0, 1)).forEach(t => iceFx(t.pos(), color))); break;
      case 'summon': summonFx(src.clone().add(V(0, 1.2, 0)), (scale >= 1 ? tgts : tgts.slice(0, 1)).map(hitP), color); return Math.max(impact, 0.6);
      case 'zone': later(impact, () => circleFx(main, (it.r || 60) / 25 * scale, color, 1.4)); break;
    }
    return impact;
  }

  // ----- units -----
  function makeHeroUnit(h, i) {
    const s = heroStats(h), hd = HERO_DEF[h.heroId], magic = ['mage', 'healer'].includes(h.job);
    const step = Math.min(4, h.job === 'recruit' ? 0 : 1 + h.tier);
    const u = {
      kind: 'hero', h, s, hd, i, name: h.name, alive: true, height: 1.9,
      max: Math.round(70 + s.def * 9 + h.level * 8), mpMax: magic ? 60 : 40, ult: 0,
      atk: Math.max(s.atk, s.heal * 1.2), spd: 8 * JOBS[h.job].rate + h.level * 0.05 + rnd(0, 1),
      color: hd?.color || JOBS[h.job].color, melee: s.melee, guard: false, taunt: 0,
      atkFx: hd ? attackFx(hd, step) : [{ t: s.melee ? 'slash' : 'proj', color: JOBS[h.job].color }],
      ultFxs: hd ? ultFx(hd, step) : [{ t: 'boom', color: JOBS[h.job].color, r: 120 }, { t: 'ring', color: '#fff', r: 120 }],
      obj: new THREE.Group(),
    };
    u.hp = u.max; u.mp = u.mpMax; u.pos = () => u.obj.position.clone();
    const g = u.obj;
    if (h.heroId && RIGGED.has(h.heroId) && artMode() === '3d') {
      Promise.all([loadRig(h.heroId), loadShared()]).then(([rig, sh]) => {
        if (!rig || ended) return;
        const mm = skClone(rig.tpl); mm.scale.multiplyScalar(1.9); mm.rotation.y = Math.PI / 2 - 0.35; g.add(mm);
        const mixer = new THREE.AnimationMixer(mm), act = c => c ? mixer.clipAction(c) : null;
        const a = { mixer, idle: act(sh.idle), attack: act(rig.attack), ult: act(['mage', 'healer', 'recruit'].includes(h.job) ? sh.ultCast : sh.ultMelee) };
        for (const k of ['attack', 'ult']) if (a[k]) { a[k].setLoop(THREE.LoopOnce, 1); a[k].clampWhenFinished = true; }
        if (a.idle) { a.idle.time = Math.random() * 3; a.idle.play(); }
        mixer.addEventListener('finished', () => { a.cur?.fadeOut(0.25); a.idle?.reset().fadeIn(0.25).play(); a.cur = null; });
        g.userData.anim = a;
      });
    } else if (h.heroId) {
      g.add(sprite2d(`assets/heroes/${h.heroId}.png`, 1.9));
    } else {
      g.add(mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 8), lam(JOBS[h.job].color), 0, 0.65, 0));
      g.add(mesh(new THREE.SphereGeometry(0.22, 8, 6), lam('#f0c9a0'), 0, 1.35, 0));
    }
    const base = new THREE.Mesh(GEO.disc, add(RARITY_COLOR[h.rarity], 0.35)); base.scale.setScalar(0.5); base.position.y = 0.03; g.add(base);
    const ring = new THREE.Mesh(GEO.ring, add('#ffffff', 0.9)); ring.scale.setScalar(0.7); ring.position.y = 0.06; ring.name = 'sel'; ring.visible = false; g.add(ring);
    dyn.add(g);
    return u;
  }
  function makeEnemyUnit(type, guardian, name) {
    const d = type === 'selvira' ? SELVIRA : ENEMIES[type];
    const big = !!guardian;
    const rank = Math.max(1, floor.eliteRank || 1), str = big && !boss ? 1 + 0.5 * (rank - 1) : 1;
    // Tougher monster types (more base HP/attack) stay tougher in the dungeon too
    const hpK = big ? 1 : Math.pow(d.hp / 50, 0.5), atkK = big ? 1 : Math.pow(Math.max(5, d.atk) / 10, 0.5);
    const hp = (big ? (boss ? 520 : 300) * m * str : 60 * hpK * m) * 1.3;
    const atk = (big ? (boss ? 22 : 17) * m * (1 + 0.25 * (rank - 1)) : 11 * atkK * m) * 1.9;
    let height = Math.min(1.5, d.r * 0.1); if (big) height = d.boss ? Math.min(3.4, d.r * 0.12) : Math.min(2.8, d.r * 0.2);
    const u = { kind: 'enemy', type, d, name: name || d.name, alive: true, max: Math.round(hp), atk, height, guardian: big,
      spd: 6 + (d.speed || 20) / 12 + rnd(0, 1.5), physRes: (d.physRes || 0) * 0.65, magRes: (d.magRes || 0) * 0.65, flying: !!d.flying,
      obj: new THREE.Group(), turns: 0, trait: d.trait, first: true };
    u.hp = u.max; u.pos = () => u.obj.position.clone().setY(0);
    const body = new THREE.Group(); body.name = 'body'; u.obj.add(body);
    const shadow = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false })); shadow.scale.setScalar(height * 0.35); shadow.position.y = 0.02; u.obj.add(shadow);
    if (artMode() === '2d') body.add(sprite2d(`assets/monsters/${type}.png`, height * 1.25, type === 'goblinBomber' || type === 'shadowWolf'));
    else loadModel(d.model || type).then(t => {
      if (!t) { body.add(mesh(new THREE.DodecahedronGeometry(height / 2), lam('#3a2f40'), 0, height / 2, 0)); return; }
      const mm = tintModel(t.clone(), d.tint); mm.scale.multiplyScalar(height); mm.rotation.y = -Math.PI / 2 + 0.35; body.add(mm);
    });
    if (big) { const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: boss ? '#4fe0ff' : '#ffb020', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 })); aura.scale.setScalar(height * 1.6); aura.position.y = height * 0.5; aura.name = 'aura'; u.obj.add(aura); }
    dyn.add(u.obj);
    return u;
  }
  const heroes = party.map(makeHeroUnit);
  const living = () => heroes.filter(x => x.alive);
  const foes = () => enemies.filter(x => x.alive);
  heroes.forEach((u, i) => { u.obj.position.set(-10 - Math.floor(i / 2) * 1.5, 0, -0.6 + (i % 2) * 1.8); });

  // Play a one-shot clip on a rigged hero; returns seconds until the hit frame.
  function animate(u, kind, within) {
    const a = u.obj.userData.anim, act = a?.[kind];
    if (!act) return Math.min(0.3, within * 0.4);
    const dur = act.getClip().duration, ts = Math.max(0.8, dur / within);
    a.idle?.fadeOut(0.08); a.cur && a.cur !== act && a.cur.fadeOut(0.08);
    act.reset().setEffectiveTimeScale(ts).setEffectiveWeight(1).fadeIn(0.08).play(); a.cur = act;
    return Math.min(0.7, dur / ts * (kind === 'ult' ? 0.5 : 0.42));
  }
  const DBG = location.search.includes('debug');
  const say = (t, s = 1.6) => { bannerTxt = t; bannerT = s; if (DBG) console.log('SAY', t); };
  function floatText(p, txt, color, big) { texts.push({ p: p.clone(), txt, color, t: 1.0, big }); }

  // ----- damage -----
  function dealDamage(src, t, mult, magic, heavy) {
    if (!t.alive) return 0;
    if (t.trait === 'ethereal' && !magic && Math.random() < 0.35) { floatText(t.pos().add(V(0, t.height + 0.3, 0)), 'MISS', '#aab0c0', false); return 0; }
    const crit = Math.random() < 0.12;
    // resO = a skill's replacement resistances (used as-is, not multiplied by the dungeon's 0.65 again)
    const res = t.resO ? (magic ? t.resO.mag : t.resO.phys) : magic ? t.magRes : t.physRes;
    const atkMult = src.kind === 'hero' && rally > 0 ? 1.3 : 1;
    const trait = (t.stone ? 0.2 : 1) * (t.flying && src.melee && mult <= 2 && !(t.groundTurns > 0) ? 0.6 : 1);
    let dmg = src.atk * mult * atkMult * trait * rnd(0.9, 1.1) * (1 - res) * (crit ? 1.6 : 1);
    if (t.physFTurns > 0) { if (magic) { t.physFTurns = 0; floatText(t.pos().add(V(0, t.height + 0.7, 0)), 'MIST CLEARED', '#fff6c0', false); } else dmg *= 0.45; }
    if (t.coverTurns > 0) { if (t.coverBy?.alive) dmg *= t.coverF; else t.coverTurns = 0; }
    if (t.groundTurns > 0) dmg *= 1.15;
    dmg = Math.max(1, Math.round(dmg));
    if (t.shield > 0) { const a = Math.min(t.shield, dmg); t.shield -= a; dmg -= a; if (a) floatText(t.pos().add(V(0, t.height + 0.6, 0)), `SHIELD -${Math.round(a)}`, '#9fd8ff', false); }
    t.hp -= dmg; t.hitT = 0.25;
    floatText(t.pos().add(V(0, t.height + 0.3, 0)), crit ? `${dmg}!` : `${dmg}`, crit ? '#ffe14f' : '#ffffff', crit || mult > 2 || heavy);
    if (src.kind === 'hero') src.ult = Math.min(ULT_MAX, src.ult + (mult > 2 ? 0 : 6));
    if (t.hp <= 0) killEnemy(t);
    return dmg;
  }
  // cap = max share of the hero's max HP for this hit (boss skills); returns the HP really lost
  function hurtHero(src, u, mult, cap, noSteal) {
    if (!u.alive) return 0;
    let dmg = src.atk * (src.mAtk || 1) * mult * rnd(0.9, 1.1) * 60 / (60 + u.s.def);
    if (u.guard) dmg *= 0.45;
    if (cap) dmg = Math.min(dmg, u.max * cap);
    dmg = Math.max(1, Math.round(dmg));
    const lost = Math.min(u.hp, dmg);
    u.hp -= dmg; u.hitT = 0.25; u.ult = Math.min(ULT_MAX, u.ult + 12);
    if (!noSteal && (src.trait === 'lifesteal' || src.trait === 'bloodLord')) { src.hp = Math.min(src.max, src.hp + lost * 0.6); spark(src.pos().add(V(0, src.height * 0.6, 0)), '#ff2040', 6, 1.5, 0.3, 0.6, 2, 1); }
    floatText(u.pos().add(V(0, 2.1, 0)), `${dmg}`, '#ff6b6b', false);
    spark(u.pos().add(V(0, 1, 0)), '#ff5a3d', 8, 3, 0.3, 0.4);
    if (u.hp <= 0) {
      u.hp = 0; u.alive = false; say(`${u.name} has fallen!`, 1.4); sfx('heroDown');
      const o = u.obj; tween(0.5, k => { o.rotation.z = k * 1.3; o.position.y = -k * 0.2; });
    }
    return lost;
  }
  function healHero(u, amt) {
    if (!u.alive) return;
    if (enemies.some(o => o.alive && o.healDebTurns > 0)) amt *= 0.5;
    const v = Math.round(Math.min(u.max - u.hp, amt)); u.hp += v;
    floatText(u.pos().add(V(0, 2.1, 0)), `+${v}`, '#7fffb0', false);
  }
  function revive(u, frac) {
    if (u.alive) return;
    u.alive = true; u.hp = Math.round(u.max * frac); u.obj.rotation.z = 0; u.obj.position.y = 0;
    floatText(u.pos().add(V(0, 2.1, 0)), 'REVIVE', '#fff6a0', true); pillarFx(u.pos(), 0.8, '#fff6a0');
  }
  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false; kills++; sfx('enemyDie'); sfx('gem', 0.1);
    if (pend) { if (pend.e === e) { pend = null; hint = ''; } else if (pend.countKills && pend.kills < 3) pend.kills++; }
    if (e.hexBy?.alive) { living().forEach(u => hurtHero(e.hexBy, u, 0.25, 0.05)); say('☠ Ossuary Mark bursts!', 1.2); }
    if (e.noLoot) {} else if (e.guardian) stones.large += boss ? 4 : 1 + Math.floor(floor.f / 3); else stones.small += 1 + Math.floor(floor.f / 2);
    const o = e.obj, p = e.pos().add(V(0, e.height * 0.5, 0));
    spark(p, '#c77dff', 14, 3, 0.35, 0.8); spark(p, '#ffffff', 6, 2, 0.25, 0.5);
    tween(0.5, k => { o.scale.setScalar(Math.max(0.01, 1 - k)); o.position.y += 0.01; }).then(() => { o.visible = false; });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), add('#c77dff', 1)); gem.position.copy(p);
    fxObj(gem, 0.9, k => { gem.position.y = p.y + k * 1.5; gem.rotation.y += 0.2; gem.material.opacity = 1 - k; });
    if (target === e) target = foes()[0] || null;
  }

  // ----- hero actions -----
  async function heroAttack(u, t) {
    if (!t) return;
    const home = u.obj.position.clone();
    if (u.melee) {
      const dest = t.pos().add(V(-1.2 - t.height * 0.15, 0, 0.2));
      await tween(0.22, k => u.obj.position.lerpVectors(home, dest, ease(k)));
      const hit = animate(u, 'attack', 0.55); await wait(hit);
      playFxItemList(u.atkFx, u.obj.position, [t], 0.5, 0.05); sfx(u.h.job === 'knight' && u.hd?.weapon?.match(/spear|lance|halberd|pitchfork/i) ? 'thrust' : 'slash');
      impact(u, t, 1, u.color); dealDamage(u, t, 1, u.s.dmgType === 'magic', true); sfx('impact', 0.03); sfx('wallHit', 0.05);
      await wait(0.3);
      await tween(0.22, k => u.obj.position.lerpVectors(dest, home, ease(k)));
    } else {
      const hit = animate(u, 'attack', 0.6); await wait(hit);
      const d = u.pos().distanceTo(t.pos()), fly = Math.min(0.45, d / 18);
      const imp = playFxItemList(u.atkFx, u.obj.position, [t], 0.5, fly); sfx(u.s.dmgType === 'magic' ? 'magic' : 'arrow');
      await wait(imp);
      dealDamage(u, t, 1, u.s.dmgType === 'magic'); sfx('impact');
      await wait(0.3);
    }
  }
  function playFxItemList(list, src, tgts, scale, impact) {
    let imp = impact;
    for (const it of list) imp = Math.max(imp, playFxItem(it, src, tgts, scale, impact) || 0);
    return imp;
  }
  async function heroSkill(u, t) {
    const sk = SKILLS[u.h.job]; u.mp -= sk.mp;
    say(`${u.name}: ${sk.name}`, 1.2); sfx('aura');
    circleFx(u.pos(), 2.2, u.color, 1.2);
    const hit = animate(u, 'attack', 0.7);
    spark(u.pos().add(V(0, 1, 0)), u.color, 16, 2, 0.35, 0.7, 2, 2);
    await wait(Math.max(0.35, hit));
    const fs = foes();
    switch (u.h.job) {
      case 'knight': case 'recruit': {
        const home = u.obj.position.clone(), dest = t.pos().add(V(-1.3, 0, 0.2));
        await tween(0.2, k => u.obj.position.lerpVectors(home, dest, ease(k)));
        for (let i = 0; i < 3; i++) later(i * 0.07, () => slashFx(t.pos().add(V(0, t.height * 0.5, 0)), u.color, 1.6));
        boomFx(t.pos().add(V(0, 1, 0)), 1.6, u.color); sfx('slash'); sfx('impact', 0.08);
        impact(u, t, 1.5, u.color); dealDamage(u, t, 1.9, false, true);
        if (u.h.job === 'knight') { u.taunt = 2; ringFx(u.obj.position, 2.5, '#ff5a3d'); floatText(dest.clone().add(V(0, 2.4, 0)), 'TAUNT', '#ff9a6b', false); }
        await wait(0.35); await tween(0.2, k => u.obj.position.lerpVectors(dest, home, ease(k)));
        break;
      }
      case 'archer': {
        fs.forEach(e => rainFx(e.pos(), 0.6, u.color, 5));
        sfx('arrow'); sfx('arrow', 0.15); await wait(0.75); fs.forEach(e => dealDamage(u, e, 0.75, false)); sfx('impact'); break;
      }
      case 'mage': {
        fs.forEach((e, i) => later(i * 0.1, () => { pillarFx(e.pos(), 1, u.color); boomFx(e.pos().add(V(0, 1, 0)), 1.5, u.color); }));
        sfx('zap'); await wait(0.45); fs.forEach(e => dealDamage(u, e, 1.0, true)); shake = 0.25; sfx('explosion'); break;
      }
      case 'healer': {
        domeFx(V(heroes[0].obj.position.x - 0.5, 0, 0), 4, u.color);
        sfx('heal'); living().forEach(x => { healFx(x.pos(), u.color); healHero(x, u.atk * 2.5 + x.max * 0.07); });
        await wait(0.6); break;
      }
      case 'commander': {
        rally = 3; sfx('order'); ringFx(u.pos(), 5, '#ffd84f', 0.8); living().forEach(x => spark(x.pos().add(V(0, 1, 0)), '#ffd84f', 10, 1.5, 0.35, 0.9, 2, 2));
        floatText(u.pos().add(V(0, 2.6, 0)), 'ATK +30%', '#ffd84f', true);
        if (t) { await wait(0.2); projFx(u.pos().add(V(0.3, 1.2, 0)), t.pos().add(V(0, 1, 0)), { shape: 'bullet', color: '#fff3a0' }, 0.2); await wait(0.2); dealDamage(u, t, 1.1, false); }
        await wait(0.4); break;
      }
    }
    await wait(0.25);
  }
  // The cinematic ultimate
  async function heroUlt(u) {
    u.ult = 0;
    const hd = u.hd, name = hd?.ult?.name || 'Ultimate', color = u.color;
    const P = u.pos(), cx = rooms[roomIdx] ? roomIdx * GAP : P.x + 3;
    const [bcp, bcl, bfk] = battleCam(cx);
    slow = 0.55; dimA = 0;
    tween(0.4, k => { dimA = 0.55 * k; hemi.intensity = 0.7 * (1 - k * 0.7); });
    // 1. Close-up on the hero, magic circle, gathering light
    // other party members step out of the shot for the close-up
    const others = heroes.filter(x => x !== u); others.forEach(x => x.obj.visible = false);
    await camTo(V(P.x + 3.4, 1.5, P.z + 1.4), V(P.x, 1.25, P.z), 0.45);
    cutIn(u, name); sfx('ultCharge');
    circleFx(P, 3.2, color, 2.2);
    const pull = setInterval(() => { if (ended) return; const a = Math.random() * Math.PI * 2; const p = P.clone().add(V(Math.cos(a) * 2.5, rnd(0, 2.5), Math.sin(a) * 2.5)); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(0.3); fxObj(s, 0.5, k => { s.position.lerpVectors(p, P.clone().add(V(0, 1.1, 0)), k); }); }, 30);
    const hitIn = animate(u, 'ult', 1.4);
    pillarFx(P, 0.3, color, 1.3); ringFx(P, 2.5, color, 1); bloomBoost = 0.6;
    await wait(1.05);
    clearInterval(pull);
    others.forEach(x => x.obj.visible = true);
    // 2. Wide shot on the enemies, unleash every effect of this hero's ultimate (grows with class-ups)
    slow = 0.8;
    const fs = foes();
    const heal = u.h.job === 'healer';
    await camTo(V(cx + 2.5, 5.5, 11.5), V(cx + 2.2, 0.8, -0.5), 0.35);
    await wait(Math.max(0, hitIn - 0.6));
    const imp = playFxItemList(u.ultFxs, P, fs.length ? fs : [], 1, 0.35);
    await wait(imp);
    // 3. Impact
    shake = 0.7; flashA = 0.7; flashC = color; bloomBoost = 1.6; sfx(heal ? 'heal' : 'ultBoom');
    if (heal) {
      living().forEach(x => healHero(x, x.max * 0.6)); heroes.forEach(x => revive(x, 0.4));
      domeFx(V(cx - 3.2, 0, 0), 5, color);
      fs.forEach(e => dealDamage(u, e, 1.2, true));
    } else {
      if (u.h.job === 'commander') { rally = 3; living().forEach(x => x.ult = Math.min(ULT_MAX, x.ult + 20)); }
      if (u.melee && fs[0]) impact(u, fs[0], 2, color);
      fs.forEach(e => { dealDamage(u, e, 3.2, u.s.dmgType === 'magic', u.melee); spark(e.pos().add(V(0, e.height * 0.5, 0)), color, 18, 6, 0.4, 0.8); });
      if (fs[0]) ringFx(fs[0].pos(), 7, '#ffffff', 0.7);
    }
    say(`✦ ${name}!`, 1.4);
    await wait(0.9);
    slow = 1; tween(0.4, k => { dimA = 0.55 * (1 - k); hemi.intensity = 0.7 * (0.3 + 0.7 * k); });
    await camTo(bcp, bcl, 0.5, bfk);
  }
  // Mana-Khemia-style cut-in: a coloured band slides across with the hero portrait and the skill name
  function cutIn(u, name) {
    const box = container.querySelector('#d-cutin');
    const img = u.h.heroId ? `<img src="assets/heroes/${u.h.heroId}.png">` : `<i style="background:${JOBS[u.h.job].color}">${u.name[0]}</i>`;
    box.innerHTML = `<div class="ci-band" style="--c:${u.color}"><div class="ci-lines"></div><div class="ci-text"><small>${u.name}</small><b>${name}</b></div></div><div class="ci-hero" style="--c:${u.color}">${img}</div>`;
    box.classList.remove('play'); void box.offsetWidth; box.classList.add('play');
    later(2.2, () => box.classList.remove('play'));
  }

  // ----- enemy actions -----
  const TXT = (e, t, c = '#ffd27a') => floatText(e.pos().add(V(0, e.height + 0.6, 0)), t, c, true);
  function spawnMinion(type, near) {
    const n = makeEnemyUnit(type), at = freeEnemyTile(roomCx);
    n.obj.position.set(at.x, n.flying ? 1 : 0, at.z); n.home = at; n.next = 100 / n.spd;
    enemies.push(n); circleFx(n.pos(), 1.4, '#b06bff', 1); spark(n.pos(), '#b06bff', 12, 2, 0.35, 0.7, 1, 2);
  }
  // Returns true when the trait used up the monster's turn
  async function enemyTrait(e, alive, passiveOnly) {
    const t = e.trait, fs = foes();
    e.mAtk = fs.some(o => o.trait === 'warcry') ? 1.2 : 1;
    if (t === 'swarm') e.mAtk *= 1 + Math.min(0.5, 0.08 * (fs.filter(o => o.d.family === 'spider').length - 1));
    if (t === 'pack' && fs.filter(o => o.type === 'shadowWolf' || o.type === 'werewolf').length >= 3) e.mAtk *= 1.25;
    if ((t === 'rage' || t === 'bloodMoon') && e.hp < e.max / 2) { e.mAtk *= 1.5; if (!e.raged) { e.raged = true; e.spd *= 1.4; TXT(e, 'BLOOD RAGE', '#ff4040'); spark(e.pos().add(V(0, 1, 0)), '#ff3030', 20, 3, 0.4, 0.7); await wait(0.4); } }
    if (t === 'regen' || t === 'bloodMoon') { const v = Math.round(e.max * (t === 'regen' ? 0.1 : 0.05)); if (e.hp < e.max) { e.hp = Math.min(e.max, e.hp + v); floatText(e.pos().add(V(0, e.height + 0.3, 0)), `+${v}`, '#7fffb0'); } }
    if (passiveOnly) return false; // a guardian's skill / rage turn: no old trait action (fixes Fire Breath replacing Rage)
    if (t === 'stoneSkin') { e.stone = e.turns % 2 === 0; if (e.stone) { TXT(e, 'STONE SKIN', '#c0c0c8'); ringFx(e.pos(), 1.6, '#c0c0c8'); await wait(0.5); return true; } }
    if (t === 'mender') { const hurt = fs.filter(o => o !== e && o.hp < o.max * 0.6).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
      if (hurt) { const v = Math.round(hurt.max * 0.25); hurt.hp = Math.min(hurt.max, hurt.hp + v); TXT(e, 'MEND', '#7fffb0'); healFx(hurt.pos(), '#7fffb0'); floatText(hurt.pos().add(V(0, hurt.height + 0.3, 0)), `+${v}`, '#7fffb0'); sfx('heal'); await wait(0.6); return true; } }
    if (t === 'explode' && e.turns >= 2) {
      TXT(e, 'KAMIKAZE!', '#ff8a3d'); await tween(0.4, k => e.obj.scale.setScalar(1 + k * 0.4));
      boomFx(e.pos().add(V(0, 0.8, 0)), 3.5, '#ff8a3d', 0.5); spark(e.pos(), '#ffb347', 40, 6, 0.5, 0.8); sfx('explosion'); shake = 0.5; flashA = 0.3; flashC = '#ff8a3d';
      alive.forEach(u => hurtHero(e, u, 1.2)); e.hp = 0; e.exploded = true; killEnemy(e); await wait(0.6); return true;
    }
    if ((t === 'brood' || t === 'bloodLord') && e.turns % 3 === 1 && fs.length < 5) {
      TXT(e, t === 'brood' ? 'BROOD' : 'BAT SWARM', '#b06bff'); spawnMinion(t === 'brood' ? 'webRunner' : 'bogBat', e); sfx('wave'); await wait(0.6); return true;
    }
    if (t === 'necro' && e.turns % 3 === 1) {
      const dead = enemies.find(o => !o.alive && !o.guardian && !o.exploded);
      if (dead) { dead.alive = true; dead.hp = Math.round(dead.max * 0.5); dead.obj.visible = true; dead.obj.scale.setScalar(1); dead.next = 100 / dead.spd; TXT(e, 'NECROMANCY', '#b06bff'); pillarFx(dead.pos(), 0.8, '#b06bff'); await wait(0.7); return true; }
    }
    if (t === 'breath' || t === 'skyTyrant') {
      const tg = t === 'skyTyrant' ? alive : [...alive].sort(() => Math.random() - 0.5).slice(0, 2);
      TXT(e, 'FIRE BREATH', '#ff7a2a'); sfx('explosion');
      const from = e.pos().add(V(-0.5, e.height * 0.7, 0));
      tg.forEach(u => projFx(from, u.pos().add(V(0, 1, 0)), { shape: 'orb', color: '#ff7a2a', trail: '#ffb347' }, 0.35));
      await wait(0.35); tg.forEach(u => { boomFx(u.pos().add(V(0, 1, 0)), 1.2, '#ff7a2a'); hurtHero(e, u, 0.8); }); shake = 0.3; await wait(0.5); return true;
    }
    return false;
  }
  async function enemyTurn(e) {
    await enemyAct(e);
    if (e.alive && e.guardian && BOSS_SKILLS[e.type]?.exp && !ended && living().length) announce(e);
  }
  async function enemyAct(e) {
    const alive = living(); if (!alive.length) return;
    e.turns++;
    const body = e.obj.getObjectByName('body');
    const skilled = e.guardian && BOSS_SKILLS[e.type]?.exp;
    if (skilled) bossTickTurn(e);
    const slot = skilled ? expSlot(e.turns, e.hp / e.max) : null;
    if (await enemyTrait(e, alive, !!slot)) return;
    if (!e.alive) return;
    if (pend && pend.e === e && slot && slot !== 'rage') return resolvePend(e);
    const taunter = alive.find(x => x.taunt > 0);
    const special = e.guardian && e.turns % 3 === 0;
    if (special) {
      const nm = boss ? 'Drowning Tide' : `${MONSTER_TRAITS[e.trait]?.name || 'Crushing'} Rage`;
      say(`⚠ ${e.name}: ${nm}`, 1.4);
      const col = boss ? '#4fe0ff' : '#ff3b5c';
      circleFx(e.pos(), 4, col, 1.2); spark(e.pos().add(V(0, e.height * 0.6, 0)), col, 30, 3, 0.45, 0.8, 1, 2);
      await tween(0.5, k => { body.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.15); });
      const hx = heroes[0].obj.position.x;
      const wave = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 8), add(col, 0.6)); wave.position.set(e.obj.position.x, 1.2, 0);
      fxObj(wave, 0.5, k => { wave.position.x = e.obj.position.x + (hx - 1 - e.obj.position.x) * k; wave.material.opacity = 0.6 * (1 - k * 0.5); }, () => wave.geometry.dispose());
      await wait(0.45); shake = 0.6; flashA = 0.4; flashC = col; sfx('explosion');
      alive.forEach(u => hurtHero(e, u, 0.75));
      await wait(0.6);
      return;
    }
    const tgt = taunter || pick(alive.filter(x => x.melee).concat(alive));
    const home = e.obj.position.clone(), dest = tgt.pos().add(V(1.2 + e.height * 0.2, e.flying ? 1 : 0, 0));
    await tween(0.25, k => e.obj.position.lerpVectors(home, dest, ease(k)));
    tween(0.15, k => { body.rotation.z = Math.sin(k * Math.PI) * 0.4; });
    await wait(0.1);
    let mul = 1;
    if (e.trait === 'dive' && e.first) { mul = 2; e.first = false; TXT(e, 'DIVE BOMB'); }
    slashFx(tgt.pos().add(V(0, 1, 0)), e.trait === 'venom' ? '#8dff6a' : '#ff5a3d', 0.9); sfx('swing'); hurtHero(e, tgt, mul); shake = Math.max(shake, 0.15);
    if (e.trait === 'ambush' && Math.random() < 0.25 && tgt.alive) { await wait(0.15); TXT(e, 'AMBUSH'); slashFx(tgt.pos().add(V(0, 1.2, 0)), '#ffd27a', 0.9); hurtHero(e, tgt, 1); }
    if (e.trait === 'venom' && tgt.alive) { tgt.poison = 3; tgt.poisonPct = 0.06; floatText(tgt.pos().add(V(0, 2.5, 0)), 'POISON', '#8dff6a'); }
    if (e.trait === 'web' && tgt.alive) { tgt.next += 30; floatText(tgt.pos().add(V(0, 2.5, 0)), 'WEBBED', '#e0e0e0'); }
    await wait(0.2);
    await tween(0.25, k => e.obj.position.lerpVectors(dest, home, ease(k)));
  }

  // ----- guardian skills (js/bossSkills.js): announced one boss turn ahead, answered by the party's actions -----
  let pend = null; // { e, slot, s, marks:Set, wantBoss, guardFor:Set, acts, atkOnBoss, magicOnBoss, ults, kills, onAct, onDeath, resolve }
  const interval = u => 100 / u.spd;
  function bossTickTurn(e) {
    for (const k of ['shieldTurns', 'coverTurns', 'physFTurns', 'resOTurns', 'groundTurns', 'healDebTurns']) if (e[k] > 0) e[k]--;
    if (!(e.shieldTurns > 0)) e.shield = 0;
    if (!(e.resOTurns > 0) && !e.coreOpen) e.resO = null;
    enemies.forEach(o => { if (o.hexBy === e) o.hexBy = null; });
  }
  function markHeroes(list, txt) { list.forEach(u => { pend.marks.add(u); floatText(u.pos().add(V(0, 2.6, 0)), txt, '#ff9a6b', true); }); }
  function markFoes(list, txt) { list.forEach(o => { pend.marks.add(o); TXT(o, txt, '#ff9a6b'); }); }
  function announce(e) {
    const sk = BOSS_SKILLS[e.type]?.exp; if (!sk) return;
    let slot = expSlot(e.turns + 1, e.hp / e.max);
    if (slot === 'C' && e.cUsed) slot = 'B';
    if (!slot || slot === 'rage') return;
    const s = sk[slot], L = living(), adds = foes().filter(o => o !== e);
    pend = { e, slot, s, marks: new Set(), guardFor: new Set(), acts: 0, atkOnBoss: 0, magicOnBoss: 0, ults: 0, kills: 0, wantBoss: false, guards: 0 };
    const P = pend, by = (f, d = 1) => (a, b) => (f(b) - f(a)) * d;
    const guarded = u => P.guardFor.has(u) && u.guard;
    const strikeCap = (list, mult, cap) => list.forEach(u => { if (u.alive) hurtHero(e, u, mult, cap); });
    switch (`${e.type}.${slot}`) {
      case 'ashwebQueen.A': case 'mireWyvern.A': {
        const n = e.type === 'mireWyvern' ? 2 : 1, ratio = e.type === 'mireWyvern' ? 0.2 : 0.25, t = [...L].sort(by(u => u.spd)).slice(0, n);
        markHeroes(t, '⚠ MARKED'); t.forEach(u => P.guardFor.add(u));
        P.resolve = () => t.forEach(u => { if (u.alive && !guarded(u)) { u.next += ratio * interval(u); floatText(u.pos().add(V(0, 2.4, 0)), 'DELAYED', '#e0e0e0'); } });
        break; }
      case 'ashwebQueen.B': {
        const t = [...L].sort(by(u => u.hp / u.max, -1)).slice(0, 2); markHeroes(t, '⚠ VENOM'); t.forEach(u => P.guardFor.add(u));
        P.resolve = () => t.forEach(u => { if (u.alive && !guarded(u)) { u.poison = 2; u.poisonPct = 0.04; floatText(u.pos().add(V(0, 2.5, 0)), 'POISON', '#8dff6a'); } });
        break; }
      case 'ashwebQueen.C': case 'boneBishop.C': case 'mireWyvern.C': case 'runeGolem.C': case 'werewolfAlpha.C': case 'vampireCount.B': case 'selvira.B': {
        P.wantBoss = true; markFoes([e], s.hud);
        const need = e.type === 'werewolfAlpha' ? 1 : 2;
        if (e.type === 'runeGolem') { e.resO = { phys: 0.2, mag: 0 }; e.coreOpen = true; }
        P.broken = () => P.atkOnBoss >= need || (e.type === 'vampireCount' && P.magicOnBoss > 0);
        P.resolve = () => {
          e.coreOpen = false;
          if (P.broken()) {
            say(`✦ ${s.name} stopped!`, 1.4); spark(e.pos().add(V(0, e.height * 0.6, 0)), '#ffffff', 24, 3, 0.35, 0.7);
            if (e.type === 'mireWyvern') { e.groundTurns = 1; TXT(e, 'GROUNDED +15% dmg'); }
            if (e.type === 'runeGolem') { e.hp -= e.max * 0.025; TXT(e, 'OVERLOAD!', '#5ad1ff'); if (e.hp <= 0) killEnemy(e); e.resO = null; }
            return;
          }
          if (e.type === 'runeGolem') e.resO = null;
          if (e.type === 'ashwebQueen') { e.shield = e.max * 0.08; e.shieldTurns = 2; TXT(e, 'SHELL', '#e0c0ff'); }
          else if (e.type === 'boneBishop') { e.healDebTurns = 2; say('☠ Healing halved for 2 turns', 1.4); }
          else if (e.type === 'vampireCount') { e.physF = 0.45; e.physFTurns = 2; TXT(e, 'VELVET MIST', '#d0a0ff'); }
          else if (e.type === 'selvira') { const k = Math.min(2, P.ults); strikeCap(living(), 0.25 + 0.15 * k, 0.1); shake = 0.4; }
          else { const m = { mireWyvern: 0.62, runeGolem: 0.65, werewolfAlpha: 0.55 }[e.type], cap = { mireWyvern: 0.12, runeGolem: 0.13, werewolfAlpha: 0.12 }[e.type]; strikeCap(living(), m, cap); shake = 0.5; }
        };
        break; }
      case 'goblinWarlord.A': case 'runeGolem.A': case 'werewolfAlpha.A': {
        const t = e.type === 'werewolfAlpha' ? [...L].sort(by(u => u.hp / u.max, -1))[0] : [...L].sort(by(u => u.s.def))[0];
        markHeroes([t], '⚠ TARGET'); P.guardFor.add(t);
        const [m, cap] = { goblinWarlord: [1.05, 0.17], runeGolem: [0.95, 0.16], werewolfAlpha: [1.05, 0.16] }[e.type];
        P.resolve = () => { if (t.alive) { slashFx(t.pos().add(V(0, 1, 0)), '#ff5a3d', 1.2); hurtHero(e, t, m, cap); shake = 0.4; } };
        break; }
      case 'goblinWarlord.B': case 'vampireCount.A': {
        const bearer = e.type === 'vampireCount' ? [...adds].sort(by(o => o.hp / o.max, -1))[0] : adds[0];
        if (!bearer) { pend = null; return; }
        markFoes([bearer], e.type === 'vampireCount' ? '♥ PACT' : '⚑ BEARER'); P.wantKill = bearer;
        P.resolve = () => {
          if (!bearer.alive) return say(`✦ ${s.name} stopped!`, 1.4);
          if (e.type === 'vampireCount') { bearer.noLoot = true; killEnemy(bearer); e.shield = e.max * 0.05; e.shieldTurns = 2; TXT(e, 'BLOOD SHIELD', '#ff4060'); }
          else { e.coverF = 0.65; e.coverTurns = 2; e.coverBy = bearer; TXT(e, 'SHIELD PARADE', '#ffd27a'); }
        };
        break; }
      case 'goblinWarlord.C': {
        markFoes(adds, '✕'); P.countKills = true;
        P.resolve = () => { const n = Math.max(0, 3 - P.kills); for (let i = 0; i < n; i++) later(i * 0.25, () => { living().forEach(u => hurtHero(e, u, 0.2, 0.04)); shake = 0.3; sfx('cannonFire'); }); if (n < 3) say(`${3 - n} cannonball${3 - n > 1 ? 's' : ''} removed!`, 1.2); };
        break; }
      case 'werewolfAlpha.B': case 'boneBishop.B': {
        const pair = adds.slice(0, 2); if (!pair.length) { pend = null; return; }
        markFoes(pair, e.type === 'boneBishop' ? '☠' : '⟷');
        P.resolve = () => {
          if (e.type === 'werewolfAlpha') { if (pair.some(o => !o.alive)) return say('✦ Pack Relay broken!', 1.4); pair.forEach(o => { o.next = Math.max(0, o.next - 0.2 * interval(o)); TXT(o, 'HASTE'); }); }
          else pair.forEach(o => { if (o.alive) { o.hexBy = e; TXT(o, 'OSSUARY MARK', '#b06bff'); } });
        };
        break; }
      case 'boneBishop.A': case 'selvira.A': {
        const sel = e.type === 'selvira' ? [...L].sort(by(u => u.mp)).slice(0, 2) : [...L].filter(u => u.ult > 0).sort(by(u => u.ult)).slice(0, 2);
        if (!sel.length) { pend = null; return; }
        markHeroes(sel, '⚠ MARKED'); sel.forEach(u => P.guardFor.add(u)); P.safe = new Set();
        P.onAct = (u, c) => { if (sel.includes(u) && (c === 'guard' || (e.type === 'selvira' ? c === 'skill' : c === 'ult'))) P.safe.add(u); };
        P.resolve = () => sel.forEach(u => { if (!u.alive || P.safe.has(u)) return;
          if (e.type === 'selvira') { u.mp = Math.max(0, u.mp - 8); floatText(u.pos().add(V(0, 2.4, 0)), '-8 MP', '#7fb4ff'); }
          else { u.ult = Math.max(0, u.ult - 12); floatText(u.pos().add(V(0, 2.4, 0)), '-ULT', '#b06bff'); } });
        break; }
      case 'vampireCount.C': {
        const t = [...L].sort(by(u => u.hp)).slice(0, 2); markHeroes(t, '⚠ DRAIN');
        P.resolve = () => { let healed = 0; t.forEach(u => { if (!u.alive) return; const lost = hurtHero(e, u, 0.8, 0.15, true); healed += lost * 0.5; });
          const v = Math.min(healed, e.max * 0.025); e.hp = Math.min(e.max, e.hp + v); if (v > 0) floatText(e.pos().add(V(0, e.height + 0.3, 0)), `+${Math.round(v)}`, '#ff4060'); };
        break; }
      case 'mireWyvern.B': {
        const t = [...L].sort(by(u => u.s.def)).slice(0, 2); markHeroes(t, '⚠ CINDER'); t.forEach(u => P.guardFor.add(u));
        P.resolve = () => t.forEach(u => { if (!u.alive) return; boomFx(u.pos().add(V(0, 1, 0)), 1.2, '#ff7a2a'); hurtHero(e, u, 0.45, 0.14); if (!guarded(u)) { u.poison = 2; u.poisonPct = 0.03; u.burn = true; floatText(u.pos().add(V(0, 2.5, 0)), 'BURN', '#ff7a2a'); } });
        break; }
      case 'runeGolem.B':
        markFoes([e], '⚔ USE PHYSICAL');
        P.resolve = () => { e.resO = { phys: 0.1, mag: 0.45 }; e.resOTurns = 2; TXT(e, 'PRISM SHIFT', '#5ad1ff'); };
        break;
      case 'selvira.C': {
        P.wantBoss = true; markFoes([e], '🔔 ATTACK + GUARD');
        P.resolve = () => {
          const alone = living().length === 1;
          const ans = alone && P.guards > 0 ? 2 : (P.atkOnBoss > 0 ? 1 : 0) + (P.guards > 0 ? 1 : 0);
          if (ans >= 2) { say('🔔🔔 Both bells answered!', 1.6); living().forEach(u => healHero(u, u.max * 0.08)); return; }
          strikeCap(living(), ans ? 0.3 : 0.65, 0.12); shake = 0.5; say(ans ? '🔔 One bell answered' : 'The bells go unanswered...', 1.4);
        };
        break; }
      default: pend = null; return;
    }
    if (slot === 'C') e.cUsed = true;
    say(`⚠ ${e.name}: ${s.name}! ${s.hud}`, 2.4);
    hint = s.tip;
    circleFx(e.pos(), 3.4, BOSS_SKILLS[e.type].accent, 1.4); sfx('ultCharge');
  }
  function heroActed(u, c, t) {
    if (!pend) return;
    pend.acts++;
    const onBoss = t === pend.e;
    if (c === 'attack' && onBoss) pend.atkOnBoss++;
    if (onBoss && (c === 'attack' || c === 'skill') && u.s.dmgType === 'magic') pend.magicOnBoss++;
    if (c === 'skill' && u.h.job === 'mage') pend.magicOnBoss++;
    if (c === 'ult') pend.ults++;
    if (c === 'guard') pend.guards++;
    pend.onAct?.(u, c);
  }
  async function resolvePend(e) {
    const P = pend; pend = null; hint = '';
    if (!P.acts) { say(`${P.s.name} fizzles (no time to answer)`, 1.2); return; }
    say(`${e.name}: ${P.s.name}!`, 1.3);
    const body = e.obj.getObjectByName('body');
    await tween(0.4, k => { body.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.18); });
    circleFx(e.pos(), 4, BOSS_SKILLS[e.type].accent, 1); spark(e.pos().add(V(0, e.height * 0.6, 0)), BOSS_SKILLS[e.type].accent, 30, 3, 0.45, 0.8, 1, 2);
    P.resolve();
    renderParty();
    await wait(0.8);
  }

  // ----- command input (DOM) -----
  const cmdBox = ui.querySelector('#d-cmd'), partyBox = ui.querySelector('#d-party'), orderBox = ui.querySelector('#d-order'), mapBox = ui.querySelector('#d-map');
  function setCmd(html) { cmdBox.innerHTML = html; placeCmd(); }
  // the command menu floats beside the active hero (like a tactics RPG); other menus stay docked
  function placeCmd() {
    const fl = phase === 'battle' && turn?.kind === 'hero' && cmdBox.childElementCount > 0;
    cmdBox.classList.toggle('float', fl);
    if (!fl) { cmdBox.style.left = cmdBox.style.top = ''; return; }
    const [x, y] = toScreen(turn.obj.position.clone().add(V(0, 1.1, 0))), w = cmdBox.offsetWidth, h = cmdBox.offsetHeight;
    cmdBox.style.left = `${Math.max(4, Math.min(R.w - w - 4, x + 46))}px`;
    cmdBox.style.top = `${Math.max(64, Math.min(R.h - h - 64, y - h * 0.5))}px`;
  }
  function renderParty() {
    partyBox.innerHTML = '';
    for (const u of heroes) {
      const img = u.h.heroId ? `<img src="assets/heroes/${u.h.heroId}.png">` : `<i style="background:${JOBS[u.h.job].color}">${u.name[0]}</i>`;
      const el = document.createElement('div');
      el.className = 'dp' + (turn === u ? ' act' : '') + (u.alive ? '' : ' ko') + (u.ult >= ULT_MAX ? ' ready' : '') + (pend?.marks.has(u) ? ' marked' : '');
      el.style.setProperty('--rc', RARITY_COLOR[u.h.rarity]);
      el.innerHTML = `${img}<div class="dpi"><b>${u.name.replace('Sister ', '').split(' ')[0]}</b> <small>Lv${u.h.level}</small>
        <div class="bar hp"><span style="width:${u.hp / u.max * 100}%"></span><em>${Math.max(0, Math.round(u.hp))}</em></div>
        <div class="bar mp"><span style="width:${u.mp / u.mpMax * 100}%"></span><em>${Math.round(u.mp)}</em></div>
        <div class="bar ul"><span style="width:${u.ult / ULT_MAX * 100}%"></span></div></div>`;
      partyBox.appendChild(el);
    }
  }
  function renderMap() {
    const icon = { battle: '⚔', chest: '💰', fountain: '⛲', guardian: '👑', elite: '💀', town: '🏮' };
    mapBox.innerHTML = rooms.map((r, i) => `<span class="${i === roomIdx ? 'cur' : r.done ? 'done' : ''}">${icon[r.type]}</span>`).join('<i>─</i>');
  }
  function renderOrder(list) {
    orderBox.innerHTML = list.map(x => x.kind === 'hero'
      ? (x.h.heroId ? `<img src="assets/heroes/${x.h.heroId}.png" class="h">` : `<i class="h" style="background:${JOBS[x.h.job].color}">${x.name[0]}</i>`)
      : `<i class="e${x.guardian ? ' g' : ''}">${x.name[0]}</i>`).join('');
  }
  function waitCommand(u) {
    return new Promise(res => {
      cmdResolve = res;
      if (auto) { setCmd(`<div class="dcmd-auto">AUTO — ${u.name}</div>`); later(0.15, () => { if (cmdResolve === res) { cmdResolve = null; res(autoPick(u)); } }); return; }
      const sk = SKILLS[u.h.job], hd = u.hd;
      const b = (id, label, sub, dis, cls = '') => `<button data-c="${id}" class="${cls}" ${dis ? 'disabled' : ''}><b>${label}</b><small>${sub}</small></button>`;
      setCmd(`<div class="dcmd-who">${u.name} <small>· tap an enemy to target</small></div>` +
        b('attack', '⚔ Attack', hd?.attack?.name || 'Basic attack') +
        b('skill', `✦ ${sk.name}`, `${sk.mp} MP · ${sk.desc}`, u.mp < sk.mp) +
        b('ult', `★ ${hd?.ult?.name || 'Ultimate'}`, u.ult >= ULT_MAX ? 'READY!' : `${Math.floor(u.ult)}%`, u.ult < ULT_MAX, u.ult >= ULT_MAX ? 'gold' : '') +
        b('guard', '🛡 Guard', 'Take half damage, +10 MP'));
      cmdBox.querySelectorAll('button').forEach(btn => btn.onclick = () => { if (cmdResolve !== res) return; cmdResolve = null; setCmd(''); res(btn.dataset.c); });
    });
  }
  function autoPick(u) {
    const sk = SKILLS[u.h.job], fs = foes();
    if (pend && pend.guardFor.has(u) && !pend.safe?.has(u)) return 'guard';
    if (pend?.slot === 'C' && pend.e.type === 'selvira' && pend.atkOnBoss > 0 && !pend.guards) return 'guard';
    if (pend?.wantBoss || pend?.wantKill?.alive) return 'attack';
    if (u.ult >= ULT_MAX && (u.h.job !== 'healer' || living().some(x => x.hp < x.max * 0.5) || heroes.some(x => !x.alive) || fs.some(e => e.guardian))) return 'ult';
    if (u.h.job === 'healer') return u.mp >= sk.mp && living().some(x => x.hp < x.max * 0.6) ? 'skill' : 'attack';
    if (u.mp >= sk.mp && (['archer', 'mage'].includes(u.h.job) ? fs.length >= 2 : u.h.job === 'commander' ? rally <= 0 : Math.random() < 0.4)) return 'skill';
    return 'attack';
  }
  R.overlay.onclick = ev => {
    if (phase !== 'battle') return;
    const r = R.overlay.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    let best = null, bd = 70;
    for (const e of foes()) { const [x, y] = toScreen(e.obj.position.clone().add(V(0, e.height * 0.5, 0))); const d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = e; } }
    if (best) target = best;
  };
  const _v = new THREE.Vector3(), _look = new THREE.Vector3();
  function toScreen(p) { _v.copy(p).project(camera); return [(_v.x + 1) / 2 * R.w, (1 - _v.y) / 2 * R.h, _v.z]; }

  // ----- battle loop (turn order by speed) -----
  let roomCx = 0;
  async function battle(list, cx) {
    roomCx = cx; phase = 'battle'; enemies = list; target = foes()[0];
    const all = () => [...living(), ...foes()];
    for (const u of all()) u.next = 100 / u.spd * rnd(0.3, 1);
    while (!ended) {
      if (!foes().length) return true;
      if (!living().length) return false;
      const order = all().sort((a, b) => a.next - b.next);
      const actor = order[0]; const t0 = actor.next;
      for (const u of all()) u.next -= t0;
      actor.next = 100 / actor.spd;
      // preview of the next turns
      const sim = all().map(u => ({ u, n: u.next })), prev = [actor];
      for (let i = 0; i < 6; i++) { sim.sort((a, b) => a.n - b.n); const f = sim[0]; prev.push(f.u); const d = f.n; sim.forEach(s => s.n -= d); f.n = 100 / f.u.spd; }
      renderOrder(prev);
      turn = actor; renderParty();
      if (actor.kind === 'hero') {
        actor.guard = false;
        if (actor.poison > 0) { actor.poison--; const v = Math.max(1, Math.round(actor.max * (actor.poisonPct ?? 0.06))); if (actor.poison === 0) actor.poisonPct = undefined; actor.hp -= v; floatText(actor.pos().add(V(0, 2.1, 0)), `-${v}`, '#8dff6a'); spark(actor.pos().add(V(0, 1, 0)), '#8dff6a', 6, 1, 0.3, 0.5, 1, 1);
          if (actor.hp <= 0) { actor.hp = 0; actor.alive = false; const o = actor.obj; tween(0.5, k => { o.rotation.z = k * 1.3; }); turn = null; renderParty(); continue; } }
        if (actor.taunt > 0) actor.taunt--;
        if (!target?.alive) target = foes()[0];
        const sel = actor.obj.getObjectByName('sel'); sel.visible = true;
        const c = await waitCommand(actor);
        sel.visible = false; setCmd('');
        if (ended) return false;
        if (!target?.alive) target = foes()[0];
        if (auto && pend?.wantBoss && pend.e.alive) target = pend.e;
        else if (auto && pend?.wantKill?.alive) target = pend.wantKill;
        else if (auto || !target) target = foes().sort((a, b) => a.hp - b.hp)[0];
        const tg = target;
        if (c === 'attack') await heroAttack(actor, target);
        else if (c === 'skill') await heroSkill(actor, target);
        else if (c === 'ult') await heroUlt(actor);
        else { actor.guard = true; actor.mp = Math.min(actor.mpMax, actor.mp + 10); ringFx(actor.pos(), 1.2, '#7fe6ff'); floatText(actor.pos().add(V(0, 2.2, 0)), 'GUARD', '#7fe6ff'); await wait(0.4); }
        heroActed(actor, c, tg);
        actor.mp = Math.min(actor.mpMax, actor.mp + 3);
        actor.ult = Math.min(ULT_MAX, actor.ult + 8);
        if (rally > 0 && actor === living().find(x => x.h.job === 'commander')) rally--;
      } else {
        await enemyTurn(actor);
      }
      turn = null; renderParty();
      await wait(0.15);
    }
    return false;
  }

  // ----- exploration -----
  async function walkTo(x) {
    const starts = heroes.map(u => u.obj.position.clone());
    const dist = Math.abs(x - starts[0].x), dur = dist / 4.2;
    const camP0 = cam.pos.clone(), camL0 = cam.look.clone(), f0 = cam.fk;
    await tween(dur, k => {
      heroes.forEach((u, i) => {
        if (!u.alive) return;
        const tx = x - Math.floor(i / 2) * 1.5, tz = -0.6 + (i % 2) * 1.8;
        u.obj.position.x = starts[i].x + (tx - starts[i].x) * k; u.obj.position.z = starts[i].z + (tz - starts[i].z) * Math.min(1, k * 3);
        u.obj.position.y = Math.abs(Math.sin(k * dur * 9 + i)) * 0.12;
      });
      const lx = heroes[0].obj.position.x;
      cam.pos.lerpVectors(camP0, V(lx + 1.2, 4.6, 9.8), Math.min(1, k * 4)); cam.pos.x = lx + 1.2 + (camP0.x - lx - 1.2) * Math.max(0, 1 - k * 4);
      cam.look.set(lx + 3, 1, -0.6);
      cam.fk = f0 + (1 - f0) * Math.min(1, k * 4);
    });
    heroes.forEach(u => u.obj.position.y = 0);
  }
  async function toBattlePositions(cx) {
    const starts = heroes.map(u => u.obj.position.clone());
    const [cp, cl, fk] = battleCam(cx);
    camTo(cp, cl, 0.7, fk);
    buildGrid(cx);
    // melee heroes on the front column, ranged and support one tile behind, one hero per row
    const dests = heroes.map((u, i) => V(cx + (u.melee ? -2 : -3) * TILE, 0, tileZ(ROWS[i % 5])));
    heroes.forEach((u, i) => u.home = dests[i]);
    await tween(0.6, k => heroes.forEach((u, i) => {
      u.obj.position.lerpVectors(starts[i], dests[i], ease(k));
    }));
  }
  function spawnGroup(cx, room) {
    const list = [];
    if (room.type === 'guardian' || room.type === 'elite') {
      const type = boss ? 'selvira' : FAM.boss, rank = floor.eliteRank;
      const name = boss ? 'Duchess Selvira' : `Elite ${ENEMIES[type].name}${rank > 1 ? ' ' + '★'.repeat(rank) : ''}`;
      const g = makeEnemyUnit(type, true, name); g.obj.position.set(cx + 3 * TILE, g.flying ? 1 : 0, tileZ(0)); list.push(g);
      for (let j = 0; j < (boss ? 2 : Math.min(2, rank)); j++) { const e = makeEnemyUnit(pick(FAM.units)); e.obj.position.set(cx + 2 * TILE, e.flying ? 1 : 0, tileZ(j ? 1 : -1)); list.push(e); }
    } else {
      const n = Math.min(4, 2 + Math.floor(floor.f / 4) + (Math.random() < 0.4 ? 1 : 0));
      for (let j = 0; j < n; j++) {
        const e = makeEnemyUnit(j === 0 ? FAM.units[0] : pick(FAM.units));
        const rows = [[-1, 1], [-1, 0, 1], [-2, -1, 1, 2]][Math.min(2, n - 2)] || [-2, -1, 1, 2];
        e.obj.position.set(cx + (j % 2 ? 3 : 2) * TILE, e.flying ? 1 : 0, tileZ(rows[j] ?? 0));
        list.push(e);
      }
    }
    list.forEach(e => e.home = e.obj.position.clone().setY(0));
    // Emerge from a purple portal
    list.forEach((e, i) => {
      const y0 = e.obj.position.y; e.obj.scale.setScalar(0.01);
      later(i * 0.12, () => { circleFx(e.pos(), e.height * 0.9 + 0.8, e.guardian ? '#ff3b5c' : '#b06bff', 1.2); spark(e.pos(), '#b06bff', 14, 2, 0.35, 0.8, 1, 2); });
      tween(0.5 + i * 0.12, k => { const kk = Math.max(0, (k * (0.5 + i * 0.12) - i * 0.12) / 0.5); e.obj.scale.setScalar(Math.max(0.01, ease(kk))); e.obj.position.y = y0; });
    });
    return list;
  }
  async function choice() {
    if (auto) return 'go';
    phase = 'choice';
    return new Promise(res => {
      setCmd(`<div class="dcmd-who">Room cleared. Go deeper?</div><button data-c="go" class="gold"><b>▸ Advance</b><small>Next room</small></button><button data-c="retreat"><b>↩ Retreat</b><small>Leave with your loot (floor not cleared)</small></button>`);
      cmdBox.querySelectorAll('button').forEach(b => b.onclick = () => { setCmd(''); res(b.dataset.c); });
    });
  }

  async function run() {
    renderParty(); renderMap();
    camera.position.copy(cam.pos);
    say(floor.name, 2.4);
    await wait(0.8);
    for (let i = 0; i < rooms.length && !ended; i++) {
      roomIdx = i; renderMap();
      const rm = rooms[i], cx = i * GAP;
      phase = 'explore';
      await walkTo(cx - 4);
      // regenerate a little while walking
      living().forEach(u => { u.hp = Math.min(u.max, u.hp + u.max * 0.08); u.mp = Math.min(u.mpMax, u.mp + 6); }); renderParty();
      if (rm.type === 'battle' || rm.type === 'guardian' || rm.type === 'elite') {
        const big = rm.type !== 'battle';
        rm.circle.material.opacity = 0.12; rm.circle.material.color.set(big ? '#ff3b5c' : theme.accent);
        const list = spawnGroup(cx, rm);
        say(big ? `${boss ? '👑' : '💀'} ${list[0].name} appears!` : `${FAM.name} ambush the party!`, 1.8); sfx('wave');
        if (rm.type === 'elite' && floor.eliteRank > 1) later(1.9, () => say(`Elite strengthened: HP ×${(1 + 0.5 * (floor.eliteRank - 1)).toFixed(1)}`, 1.6));
        await toBattlePositions(cx);
        if (big) { await camTo(V(cx + 1.5, 2.6, 5.5), V(cx + 3.6, list[0].height * 0.6, -0.6), 0.6); shake = 0.4; await wait(0.9); const [cp, cl, fk] = battleCam(cx); await camTo(cp, cl, 0.5, fk); }
        const won = await battle(list, cx);
        rm.circle.material.opacity = 0.18; clearGrid(); orderBox.innerHTML = '';
        if (!won) return finish('fail');
        rm.done = true; renderMap();
        say(big ? (boss ? 'Duchess Selvira is defeated!' : 'Elite defeated!') : 'Victory!', 1.6);
        living().forEach(u => spark(u.pos().add(V(0, 1, 0)), '#ffe14f', 10, 2, 0.3, 0.8, 2, 2));
        await wait(1.0);
        await crateDrop(cx, big);
        if (i === rooms.length - 1) return finish('clear');
      } else if (rm.type === 'chest') {
        await walkTo(cx);
        const lid = rm.obj.getObjectByName('lid');
        await tween(0.5, k => { lid.rotation.x = -k * 1.9; });
        const g = Math.round((20 + floor.f * 12) * rnd(0.8, 1.3)), sm = 3 + floor.f * 2;
        gold += g; stones.small += sm;
        const p = rm.obj.position.clone().add(V(0, 0.8, 0));
        spark(p, '#ffd84f', 30, 3, 0.35, 1.2, 1.5, 3); pillarFx(rm.obj.position, 0.8, '#ffd84f'); sfx('gem'); sfx('win', 0.1);
        floatText(p.clone().add(V(0, 1, 0)), `+${g} gold  +${sm} 💎`, '#ffd84f', true);
        say('Treasure chest!', 1.4);
        rm.done = true; renderMap(); await wait(1.4);
      } else if (rm.type === 'town') {
        await walkTo(cx + 1);
        say(`🏮 ${TOWN_NAME} — a hidden town of survivors`, 2.6); sfx('heal');
        await camTo(V(cx + 2, 4.5, 10), V(cx + 2, 1.6, -1.5), 1.2);
        heroes.forEach(u => revive(u, 1));
        living().forEach(u => { healFx(u.pos(), '#ffcf6b'); u.hp = u.max; u.mp = u.mpMax; u.poison = 0; floatText(u.pos().add(V(0, 2.3, 0)), 'RESTED', '#ffcf6b', true); });
        renderParty(); await wait(1.6);
        say('The party rests at the inn. Everyone is fully healed.', 2.2); await wait(2);
        rm.done = true; renderMap();
        return finish('clear');
      } else if (rm.type === 'fountain') {
        await walkTo(cx);
        heroes.forEach(u => { if (!u.alive) revive(u, 0.3); });
        living().forEach(u => { healFx(u.pos(), theme.accent); healHero(u, u.max * 0.5); u.mp = u.mpMax; });
        say('Healing fountain: HP +50%, MP full', 1.6); sfx('heal');
        rm.done = true; renderParty(); renderMap(); await wait(1.4);
      }
      if (i < rooms.length - 1 && (await choice()) === 'retreat') return finish('retreat');
    }
    finish('clear');
  }

  // A supply crate drops after every fight and opens into a lucky box
  async function crateDrop(cx, big) {
    const n = big ? 2 : 1;
    for (let c = 0; c < n; c++) {
      const crate = buildCrate(), P = V(cx + 1 + c * 1.3, 0, 1.2);
      crate.position.set(P.x, 7, P.z); dyn.add(crate);
      await tween(0.45, k => { crate.position.y = 7 * (1 - k * k); crate.rotation.y = k * 2; });
      spark(P, '#d9b080', 10, 2, 0.3, 0.5); sfx('impact'); shake = Math.max(shake, 0.12);
      await tween(0.2, k => { crate.position.y = Math.sin(k * Math.PI) * 0.3; });
      crate.position.y = 0;
      const lid = crate.getObjectByName('lid');
      const r = rollLucky(floor.f);
      if (location.search.includes('luckygreat')) r.great = true; // dev: force the shockwave
      if (r.kind === 'item') loot.items.push(r.id);
      if (r.kind === 'gold') gold += r.gold;
      if (r.kind === 'stones') { stones.small += r.small || 0; stones.large += r.large || 0; }
      if (r.kind === 'mat') { loot.ore += r.ore || 0; loot.crystal += r.crystal || 0; }
      loot.boxes.push(r.label);
      await openCrate(crate, lid, P, r);
      showLoot(r);
      await wait(1.5);
      tween(0.4, k => crate.scale.setScalar(Math.max(0.01, 1 - k))).then(() => dyn.remove(crate));
    }
  }
  // Juicy chest opening: wobble+squash -> stretch -> slam -> light from inside -> (shockwave) -> magic dust, each with sound
  async function openCrate(crate, lid, P, r) {
    const sq = (y, xz = 1 / Math.sqrt(y)) => crate.scale.set(xz, y, xz);
    // 1. wobble + squash: three shakes, each one harder, with a ticking rattle
    for (let i = 0; i < 3; i++) {
      const amp = 0.06 + i * 0.06;
      sfx('click'); later(0.06, () => sfx('click'));
      await tween(0.24 - i * 0.03, k => { const w = Math.sin(k * Math.PI * 2); crate.rotation.z = w * amp; sq(1 - Math.abs(w) * amp * 0.9); lid.position.y = 0.96 + Math.abs(w) * 0.04 * (i + 1); });
      if (i === 2) spark(P.clone().setY(1), r.color, 4 + i * 3, 1, 0.25, 0.4, 0, 1);
    }
    crate.rotation.z = 0;
    // 2. stretch: anticipation hop upward, tall and thin
    sfx('swing');
    await tween(0.16, k => { const e = ease(k); sq(1 + 0.35 * e); crate.position.y = 0.45 * e; });
    // 3. slam: crash down, flatten, dust ring and screen shake
    await tween(0.07, k => { crate.position.y = 0.45 * (1 - k * k); sq(1.35 - 0.65 * k); });
    sfx('impact'); sfx('wallHit', 0.02); shake = Math.max(shake, 0.35);
    ringFx(P, 2.2, '#d9b080', 0.5); spark(P.clone().setY(0.1), '#c8a070', 16, 3, 0.45, 0.6, -2, 0.3);
    tween(0.25, k => sq(0.7 + 0.3 * (1 - Math.pow(1 - k, 3)) + Math.sin(k * Math.PI * 3) * 0.08 * (1 - k)));
    // 4. light from inside: lid bursts off, a coloured glow and beam pour out of the crate
    const glow = crateLight; glow.color.set(r.color); glow.intensity = 0; glow.position.copy(P).setY(1.2);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 1, 16, 1, true), add(r.color, 0));
    beam.position.copy(P); dyn.add(beam);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: r.color, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    core.position.copy(P).setY(1.0); dyn.add(core);
    sfx('magic'); sfx('gem', 0.1);
    tween(0.45, k => { lid.position.set(k * 0.9, 0.96 + Math.sin(k * Math.PI) * 1.4, 0); lid.rotation.z = -k * 2.4; });
    await tween(0.35, k => {
      const e = ease(k); glow.intensity = 40 * e; core.material.opacity = e; core.scale.setScalar(0.6 + 1.6 * e);
      beam.material.opacity = 0.55 * e; beam.scale.set(1, 0.1 + 4 * e, 1); beam.position.y = 0.9 + (0.1 + 4 * e) / 2;
    });
    bloomBoost = Math.max(bloomBoost, 0.8);
    // 5. shockwave, only for a really good item
    if (r.great) {
      sfx('ultBoom'); hitStop = 0.12; punchAt.copy(P).setY(1); punchT = 0; punchPow = 1.2;
      shake = 0.6; flashA = 0.4; flashC = r.color; bloomBoost = 1.4;
      ringFx(P, 6, r.color, 0.8); ringFx(P, 4, '#ffffff', 0.55, 0.2); boomFx(P.clone().setY(1), 2.4, r.color, 0.5);
      pillarFx(P, 0.9, r.color, 1.2);
      say(r.kind === 'item' ? `★ ${ITEM_TIERS[ITEMS[r.id].tier].name.toUpperCase()} DROP! ★` : '★ JACKPOT! ★', 1.6);
    } else sfx('win');
    // 6. magic dust: sparkles spiral up out of the crate and drift down
    const motes = [];
    for (let i = 0; i < (r.great ? 36 : 18); i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: i % 3 ? r.color : '#ffffff', blending: THREE.AdditiveBlending, depthWrite: false }));
      m.userData = { a: Math.random() * Math.PI * 2, r: rnd(0.2, 0.6), h: rnd(1.6, 3.6), s: rnd(0.12, 0.3), d: rnd(0, 0.35) };
      dyn.add(m); motes.push(m);
    }
    const item = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshLambertMaterial({ color: r.color, emissive: r.color, emissiveIntensity: 0.9 }));
    item.position.copy(P).setY(0.9); dyn.add(item);
    later(0.15, () => sfx('heal'));
    await tween(1.3, k => {
      for (const m of motes) {
        const u = m.userData, t = Math.max(0, Math.min(1, (k - u.d) / (1 - u.d))), ang = u.a + t * 7;
        m.position.set(P.x + Math.cos(ang) * u.r * (1 + t * 2), 0.9 + u.h * Math.sin(t * Math.PI * 0.6) - t * t * 0.6, P.z + Math.sin(ang) * u.r * (1 + t * 2));
        m.scale.setScalar(u.s * (1 - t * 0.7) * (0.8 + Math.sin(k * 40 + u.a) * 0.3)); m.material.opacity = t > 0 ? 1 - t * t : 0;
      }
      item.position.y = 0.9 + ease(Math.min(1, k * 2)) * 1.5 + Math.sin(k * 8) * 0.06; item.rotation.y = k * 9; item.scale.setScalar(1 + (r.great ? 0.5 : 0.2) * Math.min(1, k * 2));
      glow.intensity = 40 * (1 - k * 0.7); beam.material.opacity = 0.55 * (1 - k); core.material.opacity = 1 - k;
    });
    spark(item.position, r.color, 24, 4, 0.4, 0.8, 1, 2); spark(item.position, '#ffffff', 10, 3, 0.3, 0.6);
    glow.intensity = 0;
    for (const o of [beam, core, item, ...motes]) { dyn.remove(o); o.geometry?.dispose?.(); o.material?.dispose?.(); }
  }
  function showLoot(r) {
    const el = ui.querySelector('#d-loot');
    el.innerHTML = `<small>🎁 Lucky Box</small><b style="color:${r.color}">${r.label}</b>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  function finish(result) {
    if (ended) return;
    phase = 'end';
    const banner = { clear: 'FLOOR CLEARED', fail: 'THE PARTY HAS FALLEN', retreat: 'RETREAT' }[result];
    say(banner, 3); sfx(result === 'fail' ? 'lose' : 'win');
    if (result === 'clear') { flashA = 0.5; flashC = '#ffe14f'; living().forEach(u => pillarFx(u.pos(), 0.6, '#ffe14f')); }
    setCmd('');
    if (location.search.includes('debug')) console.log('DUNGEON', result, 'room', roomIdx, heroes.map(u => `${u.name}:${Math.round(u.hp)}/${u.max}`).join(' '));
    later(2.2, () => { ended = true; cleanup(); onEnd({ result, gold, stones, kills, loot, town: !!floor.town }); });
  }
  function cleanup() {
    R.overlay.onclick = null; R.canvas.style.filter = R.overlay.style.filter = '';
    container.querySelector('#d-cutin').classList.remove('play');
    R.composer?.dispose?.(); R.composer = null;
    scene.traverse(o => { if (o.isMesh && o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); });
  }

  // ----- render loop -----
  function bar(x, y, w, f, c) { const ctx = R.ctx; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2, y, w, 6); ctx.fillStyle = c; ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), 6); }
  function drawBursts(raw, sil) {
    const ctx = R.ctx;
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]; b.t += raw; const k = b.t / b.dur; if (k >= 1) { bursts.splice(i, 1); continue; }
      const [x, y] = toScreen(b.p), sc = Math.max(0.75, Math.min(1.3, R.w / 960)) * (0.8 + b.pow * 0.25);
      ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 1 - k * k;
      for (const [a, len, w] of b.rays) {
        const r0 = (30 + k * 120) * sc, r1 = r0 + (40 + 90 * len) * sc * (1 - k * 0.5);
        const c = Math.cos(a), s = Math.sin(a), nx = -s * w * sc * (1 - k), ny = c * w * sc * (1 - k);
        ctx.beginPath(); ctx.moveTo(c * r0 + nx, s * r0 + ny); ctx.lineTo(c * r1, s * r1); ctx.lineTo(c * r0 - nx, s * r0 - ny); ctx.closePath();
        ctx.fillStyle = sil ? '#000' : '#fff'; ctx.fill();
        if (!sil) { ctx.lineWidth = 1.5; ctx.strokeStyle = b.color; ctx.stroke(); }
      }
      if (!sil && k < 0.35) { ctx.globalAlpha = 1 - k / 0.35; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, (18 + k * 90) * sc, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  }
  function drawOverlay(dt, sil = false, raw = dt) {
    const ctx = R.ctx; ctx.clearRect(0, 0, R.w, R.h);
    if (sil) { drawBursts(raw, true); return; }
    // vignette (darker during ultimates)
    const vg = ctx.createRadialGradient(R.w / 2, R.h / 2, R.h * 0.3, R.w / 2, R.h / 2, R.h * 0.95);
    vg.addColorStop(0, `rgba(0,0,0,${dimA * 0.4})`); vg.addColorStop(1, `rgba(0,0,0,${0.55 + dimA * 0.4})`);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, R.w, R.h);
    if (flashA > 0) { ctx.globalAlpha = Math.min(1, flashA); ctx.fillStyle = flashC; ctx.fillRect(0, 0, R.w, R.h); ctx.globalAlpha = 1; }
    const sc = Math.max(0.75, Math.min(1.3, R.w / 960));
    ctx.textAlign = 'center';
    if ((phase === 'battle' || phase === 'end') && dimA < 0.2) for (const e of foes()) {
      const [x, y] = toScreen(e.obj.position.clone().add(V(0, e.height + 0.25, 0)));
      bar(x, y, (e.guardian ? 90 : 46) * sc, e.hp / e.max, e.guardian ? '#ff3b5c' : '#e04848');
      ctx.font = `bold ${Math.round(11 * sc)}px sans-serif`; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.fillStyle = e.guardian ? '#ffb0b0' : '#fff';
      ctx.strokeText(e.name, x, y - 4); ctx.fillText(e.name, x, y - 4);
      if (e === target && phase === 'battle') {
        const [tx, ty] = toScreen(e.obj.position.clone().add(V(0, e.height + 0.9 + Math.sin(time * 6) * 0.1, 0)));
        ctx.fillStyle = '#ffe14f'; ctx.beginPath(); ctx.moveTo(tx - 8, ty - 10); ctx.lineTo(tx + 8, ty - 10); ctx.lineTo(tx, ty); ctx.fill();
      }
    }
    for (const t of texts) {
      const [x, y] = toScreen(t.p.clone().add(V(0, (1 - t.t) * 0.8, 0)));
      const pop = t.t > 0.85 ? 1 + (t.t - 0.85) * 4 : 1;
      ctx.globalAlpha = Math.min(1, t.t * 2.5);
      ctx.font = `900 ${Math.round((t.big ? 26 : 17) * sc * pop)}px sans-serif`; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = t.color;
      ctx.strokeText(t.txt, x, y); ctx.fillText(t.txt, x, y); ctx.globalAlpha = 1;
    }
    drawBursts(raw, false);
    if (hint && phase === 'battle') {
      ctx.font = `700 ${Math.round(14 * sc)}px sans-serif`; ctx.textAlign = 'center'; const tw = ctx.measureText(hint).width + 30, y = Math.max(R.h * 0.2, 100) + 30 * sc;
      ctx.fillStyle = 'rgba(90,0,20,0.75)'; ctx.fillRect(R.w / 2 - tw / 2, y - 18 * sc, tw, 26 * sc); ctx.fillStyle = '#ffd9e0'; ctx.fillText('⚠ ' + hint, R.w / 2, y);
    }
    if (bannerT > 0) {
      ctx.globalAlpha = Math.min(1, bannerT * 3);
      ctx.font = `900 ${Math.round(22 * sc)}px serif`; const tw = ctx.measureText(bannerTxt).width + 60;
      const gr = ctx.createLinearGradient(R.w / 2 - tw / 2, 0, R.w / 2 + tw / 2, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, 'rgba(0,0,0,0.7)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.fillRect(R.w / 2 - tw / 2, Math.max(R.h * 0.2, 100) - 24 * sc, tw, 36 * sc);
      ctx.fillStyle = '#ffe9a8'; ctx.fillText(bannerTxt, R.w / 2, Math.max(R.h * 0.2, 100));
      ctx.globalAlpha = 1;
    }
  }
  function frame(now) {
    if (ended) return;
    const raw = Math.min(0.05, (now - last) / 1000); last = now;
    // hit-stop: the whole battle freezes for a few frames on contact
    const rf = raw / FXSLOW; // ?fxslow=N stretches impact frames for inspection
    const frozen = hitStop > 0; if (frozen) hitStop -= rf;
    const dt = frozen ? 0 : raw * speed * slow; time += dt;
    for (let i = tasks.length - 1; i >= 0; i--) { const t = tasks[i]; t.t += dt; const k = Math.min(1, t.t / t.dur); t.fn(k); if (k >= 1) { tasks.splice(i, 1); t.res(); } }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t -= dt; p.v.y += p.grav * dt; p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.sz * Math.max(0, p.t / p.life));
      if (p.t <= 0) { dyn.remove(p.s); p.s.material.dispose(); parts.splice(i, 1); }
    }
    for (let i = texts.length - 1; i >= 0; i--) { texts[i].t -= dt * 0.9; if (texts[i].t <= 0) texts.splice(i, 1); }
    for (const u of heroes) { u.obj.userData.anim?.mixer.update(dt); if (u.hitT > 0) { u.hitT -= dt; u.obj.position.x -= Math.sin(u.hitT * 40) * 0.02; } }
    for (const e of enemies) {
      if (!e.alive) continue;
      const body = e.obj.getObjectByName('body');
      body.position.y = e.flying ? 0.3 + Math.sin(time * 3 + e.spd) * 0.25 : Math.max(0, Math.sin(time * 4 + e.spd)) * 0.05;
      const kb = e.kb > 0 ? (e.kb = Math.max(0, e.kb - dt * 1.6)) : 0; // knockback slides back to place
      if (e.hitT > 0) { e.hitT -= dt; body.position.x = Math.sin(e.hitT * 50) * 0.08 + kb; body.scale.set(1 + kb * 0.3, 0.9 - kb * 0.2, 1); body.rotation.z = -kb * 0.5; } else { body.position.x = kb; body.rotation.z = -kb * 0.5; if (!turn || turn !== e) body.scale.set(1, 1, 1); }
      const aura = e.obj.getObjectByName('aura'); if (aura) aura.material.opacity = 0.25 + Math.sin(time * 3) * 0.1;
    }
    rooms.forEach(r => { if (r.type === 'town') r.obj.children.forEach((o, i) => { if (o.name === 'lantern') o.scale.setScalar((o.userData.s ??= o.scale.x) * (0.9 + Math.sin(time * 5 + i) * 0.08)); }); });
    world.torches.forEach((t, i) => t.scale.setScalar(0.8 + Math.sin(time * 13 + i * 7) * 0.08 + Math.random() * 0.06));
    world.lights.forEach((l, i) => l.intensity = 38 + Math.sin(time * 9 + i) * 3);
    world.dust.rotation.y = 0; world.dust.position.y = Math.sin(time * 0.3) * 0.2;
    const lead = heroes[0].obj.position; lantern.position.set(lead.x + 1, 2.6, lead.z + 1);
    key.position.set(lead.x + 4, 14, 10); key.target.position.set(lead.x + 3, 0, 0);
    rooms.forEach(r => { if (r.circle) r.circle.rotation.y += dt * 0.1; });
    updateGrid(); placeCmd();
    const showGates = cam.fk > 0.9; if (world.gates[0].visible !== showGates) world.gates.forEach(o => o.visible = showGates);
    shake = Math.max(0, shake - raw * 1.6); flashA = Math.max(0, flashA - raw * 1.8); bannerT = Math.max(0, bannerT - raw); bloomBoost = Math.max(0, bloomBoost - raw * 1.5);
    fit();
    camera.position.copy(cam.pos).add(V(rnd(-1, 1) * shake * 0.3, rnd(-1, 1) * shake * 0.3, 0));
    // punch zoom: snap in toward the impact, ease back out
    let z = 0;
    if (punchT < 0.4) { punchT += rf; z = punchT < 0.05 ? punchT / 0.05 : Math.max(0, 1 - (punchT - 0.05) / 0.35); z = z * z * (3 - 2 * z) * Math.min(1.6, punchPow); }
    const baseFov = (R.w / R.h < 1.3 ? 62 : 45) * cam.fk;
    camera.fov = baseFov * (1 - 0.14 * z); camera.updateProjectionMatrix();
    _look.copy(cam.look).lerp(punchAt, 0.25 * Math.min(1, z)); camera.lookAt(_look);
    const sil = silT > 0, inv = !sil && invT > 0;
    if (sil) {
      // silhouette frame: combatants in solid black on a pure white screen
      silT -= rf; invT -= rf;
      const bg = scene.background, fog = scene.fog;
      scene.background = WHITE; scene.fog = null; scene.overrideMaterial = SIL; camera.layers.set(1);
      R.renderer.toneMapping = THREE.NoToneMapping; R.renderer.render(scene, camera); R.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      scene.background = bg; scene.fog = fog; scene.overrideMaterial = null; camera.layers.set(0);
    } else {
      if (invT > 0) invT -= rf;
      if (R.composer) { R.bloom.strength = 0.85 + bloomBoost; R.composer.render(); } else R.renderer.render(scene, camera);
    }
    if (!sil && silObjs.length) { silObjs.forEach(o => o.traverse(c => c.layers.disable(1))); silObjs.length = 0; }
    // negative flash right after the silhouette
    const f = inv ? 'invert(1) hue-rotate(180deg)' : ''; if (R.canvas.style.filter !== f) { R.canvas.style.filter = f; R.overlay.style.filter = f; }
    drawOverlay(dt, sil, rf);
    if (Math.floor(time * 10) !== Math.floor((time - dt) * 10)) renderParty();
    requestAnimationFrame(frame);
  }

  // header buttons
  const autoBtn = ui.querySelector('#d-auto'), spdBtn = ui.querySelector('#d-speed');
  const hdr = () => { autoBtn.textContent = auto ? 'Auto: ON' : 'Auto: OFF'; autoBtn.classList.toggle('gold', auto); spdBtn.textContent = `${speed}x`; };
  autoBtn.onclick = () => { auto = !auto; hdr(); if (auto && cmdResolve && turn) { const r = cmdResolve; cmdResolve = null; setCmd(''); r(autoPick(turn)); } };
  spdBtn.onclick = () => { speed = speed >= 3 ? 1 : speed + 1; hdr(); };
  ui.querySelector('#d-title').textContent = `🌙 ${floor.name}`;
  hdr(); setCmd('');
  if (location.search.includes('debug')) window.__D = { heroes, get enemies() { return enemies; }, setAuto: v => { auto = v; hdr(); }, R, fx: () => silT > 0 ? 'sil' : hitStop > 0 ? 'stop' : bursts.length ? 'burst' : punchT < 0.4 ? 'punch' : '' };
  requestAnimationFrame(frame);
  run();
}
