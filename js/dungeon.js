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
import { ENEMIES, JOBS, RARITY_COLOR } from './data.js';
import { heroStats } from './state.js';
import { HEROES } from './heroes.js';
import { attackFx, ultFx } from './fx.js';
import { play as sfx } from './sfx.js';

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
const POOLS = [
  ['webRunner', 'webBreaker'], ['webRunner', 'bogBat', 'webBreaker'], ['hollowMail', 'bogGhoul', 'webRunner'], ['bogGhoul', 'mistWraith', 'bogBat'],
  ['shadowWolf', 'bogGhoul', 'webBreaker'], ['hollowMail', 'mistWraith', 'shadowWolf'], ['bogGhoul', 'shadowWolf', 'bogBat', 'webBreaker'],
  ['mistWraith', 'hollowMail', 'shadowWolf'], ['shadowWolf', 'mistWraith', 'hollowMail', 'bogGhoul'], ['mistWraith', 'hollowMail', 'shadowWolf'],
];
const GUARDIANS = [
  ['webBreaker', 'Brood Warden'], ['bogGhoul', 'Root Glutton'], ['ashwebQueen', 'Ashweb Matriarch'], ['hollowMail', 'Hollow Marshal'],
  ['boneBishop', 'Bone Bishop'], ['shadowWolf', 'Alpha of the Mist'], ['mireWyvern', 'Mire Wyvern'], ['runeGolem', 'Prison Rune Golem'],
  ['mistWraith', 'Wraith Chancellor'], ['selvira', 'Duchess Selvira'],
];
const SELVIRA = { name: 'Duchess Selvira', hp: 0, atk: 0, physRes: 0.3, magRes: 0.3, r: 40, boss: true };
const MODEL_IDS = new Set(['webRunner', 'webBreaker', 'hollowMail', 'bogBat', 'bogGhoul', 'shadowWolf', 'mistWraith', 'ashwebQueen',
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
  for (let i = 0; i <= rooms.length; i++) {
    const gx = i * GAP - GAP / 2 + 2;
    for (const z of [-4.8, 5.6]) { scene.add(mesh(new THREE.BoxGeometry(1.2, 7.5, 1.2), lam(T.wall), gx, 3.75, z)); }
    const arch = mesh(new THREE.BoxGeometry(1.4, 0.8, 11.6), lam(T.wall), gx, 7.4, 0.4); scene.add(arch);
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
  return { torches, lights, dust };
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

// =====================================================================================
export function runDungeon({ container, ui, party, floor, onEnd }) {
  ensureRenderer(container); fit();
  const scene = new THREE.Scene(), camera = R.camera;
  const theme = THEMES[(floor.f - 1) % THEMES.length];
  scene.background = new THREE.Color(theme.fog); scene.fog = new THREE.Fog(theme.fog, 14, 38);
  const hemi = new THREE.HemisphereLight('#b8c4ff', '#2a2030', 0.7); scene.add(hemi);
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
  const plan = floor.f <= 2 ? ['battle', 'chest', 'battle', 'guardian'] : ['battle', 'chest', 'battle', 'fountain', 'battle', 'guardian'];
  if (boss) plan.splice(plan.length - 1, 0, 'fountain');
  const rooms = plan.map(type => ({ type, done: false }));
  const world = buildDungeon(scene, rooms, theme);
  rooms.forEach((rm, i) => {
    const cx = i * GAP;
    if (rm.type === 'chest') { rm.obj = buildChest(); rm.obj.position.set(cx + 1.5, 0, -1.5); rm.obj.rotation.y = -0.3; scene.add(rm.obj); }
    if (rm.type === 'fountain') { rm.obj = buildFountain(theme.accent); rm.obj.position.set(cx + 1.5, 0, -2.2); scene.add(rm.obj); }
  });

  // ----- state -----
  const m = Math.pow(1.32, floor.f - 1);
  let speed = Number(new URLSearchParams(location.search).get('speed')) || 1; if (speed > 3) speed = 3;
  let auto = false, ended = false, time = 0, last = performance.now(), slow = 1;
  let gold = 0, stones = { small: 0, large: 0 }, kills = 0, roomIdx = -1;
  let phase = 'explore';      // explore | battle | choice | end
  let shake = 0, flashA = 0, flashC = '#fff', dimA = 0, bannerTxt = '', bannerT = 0, bloomBoost = 0;
  const tasks = [], parts = [], texts = [];
  let enemies = [], turn = null, target = null, cmdResolve = null, rally = 0;
  const cam = { pos: new THREE.Vector3(-8, 4.5, 9.5), look: new THREE.Vector3(-6, 1, -0.5) };

  // ----- timing helpers (game time: scaled by speed & slow motion) -----
  const tween = (dur, fn = () => {}) => new Promise(res => tasks.push({ t: 0, dur: Math.max(0.001, dur), fn, res }));
  const wait = s => tween(s);
  const later = (s, fn) => { tween(s).then(() => { if (!ended) fn(); }); };
  function camTo(pos, look, dur = 0.6) {
    const p0 = cam.pos.clone(), l0 = cam.look.clone();
    return tween(dur, k => { const e = ease(k); cam.pos.lerpVectors(p0, pos, e); cam.look.lerpVectors(l0, look, e); });
  }
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const battleCam = cx => [V(cx + 0.2, 4.2, 9.6), V(cx + 0.2, 1.0, -0.6)];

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
    if (h.heroId && RIGGED.has(h.heroId)) {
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
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex(`assets/heroes/${h.heroId}.png`) })); sp.center.set(0.5, 0); sp.scale.set(1.7, 1.7, 1); g.add(sp);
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
    const hp = (big ? (boss ? 520 : 300) * m : d.hp * 1.4 * m) * 1.3;
    const atk = (big ? (boss ? 22 : 17) * m : (6 + d.atk * 0.6) * m) * 1.9;
    let height = Math.min(1.5, d.r * 0.1); if (big) height = d.boss ? Math.min(3.4, d.r * 0.12) : Math.min(2.8, d.r * 0.2);
    const u = { kind: 'enemy', type, d, name: name || d.name, alive: true, max: Math.round(hp), atk, height, guardian: big,
      spd: 6 + (d.speed || 20) / 12 + rnd(0, 1.5), physRes: (d.physRes || 0) * 0.65, magRes: (d.magRes || 0) * 0.65, flying: !!d.flying,
      obj: new THREE.Group(), turns: 0 };
    u.hp = u.max; u.pos = () => u.obj.position.clone().setY(0);
    const body = new THREE.Group(); body.name = 'body'; u.obj.add(body);
    const shadow = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false })); shadow.scale.setScalar(height * 0.35); shadow.position.y = 0.02; u.obj.add(shadow);
    loadModel(type).then(t => {
      if (!t) { body.add(mesh(new THREE.DodecahedronGeometry(height / 2), lam('#3a2f40'), 0, height / 2, 0)); return; }
      const mm = t.clone(); mm.scale.multiplyScalar(height); mm.rotation.y = -Math.PI / 2 + 0.35; body.add(mm);
    });
    if (big) { const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: boss ? '#4fe0ff' : '#ff3b5c', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 })); aura.scale.setScalar(height * 1.6); aura.position.y = height * 0.5; aura.name = 'aura'; u.obj.add(aura); }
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
  const say = (t, s = 1.6) => { bannerTxt = t; bannerT = s; };
  function floatText(p, txt, color, big) { texts.push({ p: p.clone(), txt, color, t: 1.0, big }); }

  // ----- damage -----
  function dealDamage(src, t, mult, magic) {
    if (!t.alive) return 0;
    const crit = Math.random() < 0.12;
    const res = magic ? t.magRes : t.physRes;
    const atkMult = src.kind === 'hero' && rally > 0 ? 1.3 : 1;
    let dmg = src.atk * mult * atkMult * rnd(0.9, 1.1) * (1 - res) * (crit ? 1.6 : 1);
    dmg = Math.max(1, Math.round(dmg));
    t.hp -= dmg; t.hitT = 0.25;
    floatText(t.pos().add(V(0, t.height + 0.3, 0)), crit ? `${dmg}!` : `${dmg}`, crit ? '#ffe14f' : '#ffffff', crit || mult > 2);
    if (src.kind === 'hero') src.ult = Math.min(ULT_MAX, src.ult + (mult > 2 ? 0 : 6));
    if (t.hp <= 0) killEnemy(t);
    return dmg;
  }
  function hurtHero(src, u, mult) {
    if (!u.alive) return;
    let dmg = src.atk * mult * rnd(0.9, 1.1) * 60 / (60 + u.s.def);
    if (u.guard) dmg *= 0.45;
    dmg = Math.max(1, Math.round(dmg));
    u.hp -= dmg; u.hitT = 0.25; u.ult = Math.min(ULT_MAX, u.ult + 12);
    floatText(u.pos().add(V(0, 2.1, 0)), `${dmg}`, '#ff6b6b', false);
    spark(u.pos().add(V(0, 1, 0)), '#ff5a3d', 8, 3, 0.3, 0.4);
    if (u.hp <= 0) {
      u.hp = 0; u.alive = false; say(`${u.name} has fallen!`, 1.4); sfx('heroDown');
      const o = u.obj; tween(0.5, k => { o.rotation.z = k * 1.3; o.position.y = -k * 0.2; });
    }
  }
  function healHero(u, amt) {
    if (!u.alive) return;
    const v = Math.round(Math.min(u.max - u.hp, amt)); u.hp += v;
    floatText(u.pos().add(V(0, 2.1, 0)), `+${v}`, '#7fffb0', false);
  }
  function revive(u, frac) {
    if (u.alive) return;
    u.alive = true; u.hp = Math.round(u.max * frac); u.obj.rotation.z = 0; u.obj.position.y = 0;
    floatText(u.pos().add(V(0, 2.1, 0)), 'REVIVE', '#fff6a0', true); pillarFx(u.pos(), 0.8, '#fff6a0');
  }
  function killEnemy(e) {
    e.alive = false; kills++; sfx('enemyDie'); sfx('gem', 0.1);
    if (e.guardian) stones.large += boss ? 4 : 1 + Math.floor(floor.f / 3); else stones.small += 1 + Math.floor(floor.f / 2);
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
      dealDamage(u, t, 1, u.s.dmgType === 'magic'); shake = Math.max(shake, 0.12); sfx('impact', 0.05);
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
        boomFx(t.pos().add(V(0, 1, 0)), 1.6, u.color); shake = 0.3; sfx('slash'); sfx('impact', 0.08);
        dealDamage(u, t, 1.9, false);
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
    const [bcp, bcl] = battleCam(cx);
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
      fs.forEach(e => { dealDamage(u, e, 3.2, u.s.dmgType === 'magic'); spark(e.pos().add(V(0, e.height * 0.5, 0)), color, 18, 6, 0.4, 0.8); });
      if (fs[0]) ringFx(fs[0].pos(), 7, '#ffffff', 0.7);
    }
    say(`✦ ${name}!`, 1.4);
    await wait(0.9);
    slow = 1; tween(0.4, k => { dimA = 0.55 * (1 - k); hemi.intensity = 0.7 * (0.3 + 0.7 * k); });
    await camTo(bcp, bcl, 0.5);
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
  async function enemyTurn(e) {
    const alive = living(); if (!alive.length) return;
    e.turns++;
    const taunter = alive.find(x => x.taunt > 0);
    const special = e.guardian && e.turns % 3 === 0;
    const body = e.obj.getObjectByName('body');
    if (special) {
      const nm = boss ? 'Drowning Tide' : e.type === 'ashwebQueen' ? 'Web Storm' : 'Crushing Rage';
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
    slashFx(tgt.pos().add(V(0, 1, 0)), '#ff5a3d', 0.9); sfx('swing'); hurtHero(e, tgt, 1); shake = Math.max(shake, 0.15);
    await wait(0.2);
    await tween(0.25, k => e.obj.position.lerpVectors(dest, home, ease(k)));
  }

  // ----- command input (DOM) -----
  const cmdBox = ui.querySelector('#d-cmd'), partyBox = ui.querySelector('#d-party'), orderBox = ui.querySelector('#d-order'), mapBox = ui.querySelector('#d-map');
  function setCmd(html) { cmdBox.innerHTML = html; }
  function renderParty() {
    partyBox.innerHTML = '';
    for (const u of heroes) {
      const img = u.h.heroId ? `<img src="assets/heroes/${u.h.heroId}.png">` : `<i style="background:${JOBS[u.h.job].color}">${u.name[0]}</i>`;
      const el = document.createElement('div');
      el.className = 'dp' + (turn === u ? ' act' : '') + (u.alive ? '' : ' ko') + (u.ult >= ULT_MAX ? ' ready' : '');
      el.style.setProperty('--rc', RARITY_COLOR[u.h.rarity]);
      el.innerHTML = `${img}<div class="dpi"><b>${u.name.replace('Sister ', '').split(' ')[0]}</b> <small>Lv${u.h.level}</small>
        <div class="bar hp"><span style="width:${u.hp / u.max * 100}%"></span><em>${Math.max(0, Math.round(u.hp))}</em></div>
        <div class="bar mp"><span style="width:${u.mp / u.mpMax * 100}%"></span><em>${Math.round(u.mp)}</em></div>
        <div class="bar ul"><span style="width:${u.ult / ULT_MAX * 100}%"></span></div></div>`;
      partyBox.appendChild(el);
    }
  }
  function renderMap() {
    const icon = { battle: '⚔', chest: '💰', fountain: '⛲', guardian: boss ? '👑' : '💀' };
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
      setCmd(`<div class="dcmd-who">${u.name}'s turn <small>· tap an enemy to target</small></div>` +
        b('attack', '⚔ Attack', hd?.attack?.name || 'Basic attack') +
        b('skill', `✦ ${sk.name}`, `${sk.mp} MP · ${sk.desc}`, u.mp < sk.mp) +
        b('ult', `★ ${hd?.ult?.name || 'Ultimate'}`, u.ult >= ULT_MAX ? 'READY!' : `${Math.floor(u.ult)}%`, u.ult < ULT_MAX, u.ult >= ULT_MAX ? 'gold' : '') +
        b('guard', '🛡 Guard', 'Take half damage, +10 MP'));
      cmdBox.querySelectorAll('button').forEach(btn => btn.onclick = () => { if (cmdResolve !== res) return; cmdResolve = null; setCmd(''); res(btn.dataset.c); });
    });
  }
  function autoPick(u) {
    const sk = SKILLS[u.h.job], fs = foes();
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
  const _v = new THREE.Vector3();
  function toScreen(p) { _v.copy(p).project(camera); return [(_v.x + 1) / 2 * R.w, (1 - _v.y) / 2 * R.h, _v.z]; }

  // ----- battle loop (turn order by speed) -----
  async function battle(list, cx) {
    phase = 'battle'; enemies = list; target = foes()[0];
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
        if (actor.taunt > 0) actor.taunt--;
        if (!target?.alive) target = foes()[0];
        const sel = actor.obj.getObjectByName('sel'); sel.visible = true;
        const c = await waitCommand(actor);
        sel.visible = false; setCmd('');
        if (ended) return false;
        if (!target?.alive) target = foes()[0];
        if (auto || !target) target = foes().sort((a, b) => a.hp - b.hp)[0];
        if (c === 'attack') await heroAttack(actor, target);
        else if (c === 'skill') await heroSkill(actor, target);
        else if (c === 'ult') await heroUlt(actor);
        else { actor.guard = true; actor.mp = Math.min(actor.mpMax, actor.mp + 10); ringFx(actor.pos(), 1.2, '#7fe6ff'); floatText(actor.pos().add(V(0, 2.2, 0)), 'GUARD', '#7fe6ff'); await wait(0.4); }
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
    const camP0 = cam.pos.clone(), camL0 = cam.look.clone();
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
    });
    heroes.forEach(u => u.obj.position.y = 0);
  }
  async function toBattlePositions(cx) {
    const starts = heroes.map(u => u.obj.position.clone());
    const [cp, cl] = battleCam(cx);
    camTo(cp, cl, 0.7);
    await tween(0.6, k => heroes.forEach((u, i) => {
      const dest = V(cx - 2.4 - (i % 2) * 1.7, 0, -3 + i * 1.5);
      u.obj.position.lerpVectors(starts[i], dest, ease(k));
    }));
  }
  function spawnGroup(cx, room) {
    const list = [];
    if (room.type === 'guardian') {
      const [type, name] = GUARDIANS[(floor.f - 1) % GUARDIANS.length];
      const g = makeEnemyUnit(type, true, name); g.obj.position.set(cx + 3.6, g.flying ? 1 : 0, -0.6); list.push(g);
      if (!boss) for (let j = 0; j < Math.min(2, Math.floor(floor.f / 3)); j++) { const e = makeEnemyUnit(pick(POOLS[floor.f - 1])); e.obj.position.set(cx + 2.0, e.flying ? 1 : 0, -3 + j * 5.2); list.push(e); }
    } else {
      const n = Math.min(4, 2 + Math.floor(floor.f / 3) + (Math.random() < 0.4 ? 1 : 0));
      for (let j = 0; j < n; j++) {
        const e = makeEnemyUnit(pick(POOLS[(floor.f - 1) % POOLS.length]));
        e.obj.position.set(cx + 2.4 + (j % 2) * 1.8, e.flying ? 1 : 0, -2.8 + j * (5.4 / Math.max(1, n - 1)));
        list.push(e);
      }
    }
    // Emerge from a purple portal
    list.forEach((e, i) => {
      const y0 = e.obj.position.y; e.obj.scale.setScalar(0.01);
      later(i * 0.12, () => { circleFx(e.pos(), e.height * 0.9 + 0.8, room.type === 'guardian' ? '#ff3b5c' : '#b06bff', 1.2); spark(e.pos(), '#b06bff', 14, 2, 0.35, 0.8, 1, 2); });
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
      if (rm.type === 'battle' || rm.type === 'guardian') {
        rm.circle.material.opacity = 0.5; rm.circle.material.color.set(rm.type === 'guardian' ? '#ff3b5c' : theme.accent);
        const list = spawnGroup(cx, rm);
        say(rm.type === 'guardian' ? `${boss ? '👑' : '💀'} ${list[0].name} appears!` : 'Monsters ambush the party!', 1.8); sfx('wave');
        await toBattlePositions(cx);
        if (rm.type === 'guardian') { await camTo(V(cx + 1.5, 2.6, 5.5), V(cx + 3.6, list[0].height * 0.6, -0.6), 0.6); shake = 0.4; await wait(0.9); const [cp, cl] = battleCam(cx); await camTo(cp, cl, 0.5); }
        const won = await battle(list, cx);
        rm.circle.material.opacity = 0.18;
        if (!won) return finish('fail');
        rm.done = true; renderMap();
        say(rm.type === 'guardian' ? (boss ? 'Duchess Selvira is defeated!' : 'Guardian defeated! Floor cleared!') : 'Victory!', 1.6);
        living().forEach(u => spark(u.pos().add(V(0, 1, 0)), '#ffe14f', 10, 2, 0.3, 0.8, 2, 2));
        await wait(1.2);
        if (rm.type === 'guardian') return finish('clear');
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
      } else if (rm.type === 'fountain') {
        await walkTo(cx);
        heroes.forEach(u => { if (!u.alive) revive(u, 0.3); });
        living().forEach(u => { healFx(u.pos(), theme.accent); healHero(u, u.max * 0.5); u.mp = u.mpMax; });
        say('Healing fountain: HP +50%, MP full', 1.6); sfx('heal');
        rm.done = true; renderParty(); renderMap(); await wait(1.4);
      }
      if (i < rooms.length - 1 && (await choice()) === 'retreat') return finish('retreat');
    }
  }

  function finish(result) {
    if (ended) return;
    phase = 'end';
    const banner = { clear: 'FLOOR CLEARED', fail: 'THE PARTY HAS FALLEN', retreat: 'RETREAT' }[result];
    say(banner, 3); sfx(result === 'fail' ? 'lose' : 'win');
    if (result === 'clear') { flashA = 0.5; flashC = '#ffe14f'; living().forEach(u => pillarFx(u.pos(), 0.6, '#ffe14f')); }
    setCmd('');
    if (location.search.includes('debug')) console.log('DUNGEON', result, 'room', roomIdx, heroes.map(u => `${u.name}:${Math.round(u.hp)}/${u.max}`).join(' '));
    later(2.2, () => { ended = true; cleanup(); onEnd({ result, gold, stones, kills }); });
  }
  function cleanup() {
    R.overlay.onclick = null;
    container.querySelector('#d-cutin').classList.remove('play');
    R.composer?.dispose?.(); R.composer = null;
    scene.traverse(o => { if (o.isMesh && o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); });
  }

  // ----- render loop -----
  function bar(x, y, w, f, c) { const ctx = R.ctx; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - w / 2, y, w, 6); ctx.fillStyle = c; ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, f)), 6); }
  function drawOverlay(dt) {
    const ctx = R.ctx; ctx.clearRect(0, 0, R.w, R.h);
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
    if (bannerT > 0) {
      ctx.globalAlpha = Math.min(1, bannerT * 3);
      ctx.font = `900 ${Math.round(22 * sc)}px serif`; const tw = ctx.measureText(bannerTxt).width + 60;
      const gr = ctx.createLinearGradient(R.w / 2 - tw / 2, 0, R.w / 2 + tw / 2, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, 'rgba(0,0,0,0.7)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.fillRect(R.w / 2 - tw / 2, R.h * 0.2 - 24 * sc, tw, 36 * sc);
      ctx.fillStyle = '#ffe9a8'; ctx.fillText(bannerTxt, R.w / 2, R.h * 0.2);
      ctx.globalAlpha = 1;
    }
  }
  function frame(now) {
    if (ended) return;
    const raw = Math.min(0.05, (now - last) / 1000); last = now;
    const dt = raw * speed * slow; time += dt;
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
      if (e.hitT > 0) { e.hitT -= dt; body.position.x = Math.sin(e.hitT * 50) * 0.08; body.scale.set(1, 0.9, 1); } else { body.position.x = 0; if (!turn || turn !== e) body.scale.set(1, 1, 1); }
      const aura = e.obj.getObjectByName('aura'); if (aura) aura.material.opacity = 0.25 + Math.sin(time * 3) * 0.1;
    }
    world.torches.forEach((t, i) => t.scale.setScalar(0.8 + Math.sin(time * 13 + i * 7) * 0.08 + Math.random() * 0.06));
    world.lights.forEach((l, i) => l.intensity = 38 + Math.sin(time * 9 + i) * 3);
    world.dust.rotation.y = 0; world.dust.position.y = Math.sin(time * 0.3) * 0.2;
    const lead = heroes[0].obj.position; lantern.position.set(lead.x + 1, 2.6, lead.z + 1);
    key.position.set(lead.x + 4, 14, 10); key.target.position.set(lead.x + 3, 0, 0);
    rooms.forEach(r => { if (r.circle) r.circle.rotation.y += dt * 0.1; });
    shake = Math.max(0, shake - raw * 1.6); flashA = Math.max(0, flashA - raw * 1.8); bannerT = Math.max(0, bannerT - raw); bloomBoost = Math.max(0, bloomBoost - raw * 1.5);
    fit();
    camera.position.copy(cam.pos).add(V(rnd(-1, 1) * shake * 0.3, rnd(-1, 1) * shake * 0.3, 0)); camera.lookAt(cam.look);
    if (R.composer) { R.bloom.strength = 0.85 + bloomBoost; R.composer.render(); } else R.renderer.render(scene, camera);
    drawOverlay(dt);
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
  if (location.search.includes('debug')) window.__D = { heroes, get enemies() { return enemies; }, setAuto: v => { auto = v; hdr(); }, R };
  requestAnimationFrame(frame);
  run();
}
