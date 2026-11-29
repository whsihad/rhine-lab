import * as THREE from './vendor/three.module.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const startButton = $('start');
startButton.disabled = true;
const ui = Object.fromEntries(['menu', 'hud', 'pause', 'result', 'ammo', 'reserve', 'health', 'health-bar', 'kills', 'timer', 'weapon-name', 'fire-mode', 'reload-label', 'crosshair', 'hitmarker', 'kill-banner', 'kill-title', 'kill-type', 'kill-subtitle', 'damage-flash', 'feed', 'session-tip', 'score', 'best-score', 'menu-best', 'dodge-status', 'boost-status', 'pickup-feedback', 'result-score'].map(id => [id, $(id)]));

export const weapons = {
  kukri: { name: '尼泊尔刀', melee: true, damage: 55, heavyDamage: 110, range: 2.35, interval: 0.42, heavyInterval: 0.82, windup: 0.065, heavyWindup: 0.17, active: 0.075, heavyActive: 0.09, lunge: 0.2, heavyLunge: 0.3, hitStop: 0.038, heavyHitStop: 0.065, arc: 0.08 },
  shovel: { name: '军用铁铲', melee: true, damage: 65, heavyDamage: 120, range: 2.75, interval: 0.58, heavyInterval: 0.98, windup: 0.11, heavyWindup: 0.24, active: 0.09, heavyActive: 0.12, lunge: 0.16, heavyLunge: 0.26, hitStop: 0.052, heavyHitStop: 0.085, arc: 0.11 },
  ak: { name: 'AK-47', damage: 38, interval: 0.1, recoil: 0.021, spread: 0.013, reload: 2.35, caliber: '7.62 × 39', color: 0x8c4928 },
  m4: { name: 'M4A1', damage: 30, interval: 0.08, recoil: 0.013, spread: 0.009, reload: 2.05, caliber: '5.56 × 45', color: 0x283333 },
};
export const difficulties = {
  recruit: { name: '新兵', enemyHp: 0.8, enemyDamage: 0.75, enemySpeed: 0.9, enemyCooldown: 1.25, score: 1 },
  veteran: { name: '老兵', enemyHp: 1, enemyDamage: 1, enemySpeed: 1, enemyCooldown: 1, score: 1.25 },
  elite: { name: '专家', enemyHp: 1.25, enemyDamage: 1.3, enemySpeed: 1.12, enemyCooldown: 0.82, score: 1.6 },
};
export const enemyTypes = {
  grunt: { name: '突击兵', hp: 1, speed: 1, damage: 1, windup: 1, scale: 1, score: 100, color: 0x80564a },
  rusher: { name: '疾行者', hp: 0.7, speed: 1.55, damage: 0.8, windup: 0.82, scale: 0.9, score: 150, color: 0xb86a35 },
  heavy: { name: '重装兵', hp: 2.2, speed: 0.72, damage: 1.5, windup: 1.35, scale: 1.24, score: 260, color: 0x59645d },
  boss: { name: '战场统领', hp: 6.5, speed: 0.66, damage: 2, windup: 1.5, scale: 1.58, score: 1200, color: 0x8f2f2c },
};
export const state = { mode: 'menu', map: 'cargo', modeType: 'classic', difficulty: 'veteran', weapon: 'ak', wave: 1, waveGoal: 6, waveKills: 0, waveBreak: 0, meleeAttempts: 0, meleeHits: 0, hp: 100, kills: 0, headshots: 0, shots: 0, hits: 0, score: 0, bestScore: 0, recordAtStart: 0, newRecord: false, boostTime: 0, dodgeCooldown: 0, dodgeTime: 0, dodgeX: 0, dodgeZ: 0, dodgeRewarded: false, invulnerable: 0, perfectDodges: 0, time: 180, elapsed: 0, streak: 0, lastKill: -10, reload: 0, cooldown: 0, mags: { ak: 30, m4: 30 }, reserves: { ak: 180, m4: 180 }, yaw: 0, pitch: 0, velocityY: 0, onGround: true, firing: false, aiming: false, sprinting: false };
const keys = new Set();
const recordKey = () => `cfm-best:${state.map}:${state.modeType}:${state.difficulty}`;
function loadBest() {
  try { return Math.max(0, Number(localStorage.getItem(recordKey())) || 0); } catch { return 0; }
}
function saveBest() {
  try { localStorage.setItem(recordKey(), String(state.bestScore)); return true; } catch { return false; }
}
function addScore(amount) {
  state.score += Math.max(0, Math.round(amount));
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    saveBest();
  }
}
function waveGoal() {
  if (state.modeType !== 'endless') return 6;
  return 6 + Math.min(6, Math.floor((state.wave - 1) / 2) * 2);
}
let sensitivity = 1;
let renderer;
let active = true;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  $('fatal').hidden = false;
  $('fatal').textContent = '无法启动 3D 画面。请在桌面 Chrome / Edge 中打开，并开启浏览器硬件加速。';
  throw new Error('WebGL renderer unavailable');
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
export const scene = new THREE.Scene();
scene.background = new THREE.Color(0xabb9af);
scene.fog = new THREE.Fog(0xabb9af, 32, 105);
export const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.04, 140);
camera.rotation.order = 'YXZ';
scene.add(camera);
const ambient = new THREE.HemisphereLight(0xe0eedf, 0x53523a, 2.6);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffdb9e, 3.4);
sun.position.set(-18, 32, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -38;
sun.shadow.camera.right = 38;
sun.shadow.camera.top = 38;
sun.shadow.camera.bottom = -38;
sun.shadow.normalBias = 0.035;
scene.add(sun);
const materials = new Map();
function mat(color, roughness = 0.85, metalness = 0) {
  const key = `${color}/${roughness}/${metalness}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return materials.get(key);
}
function box(w, h, d, color, x, y, z, parent = scene, shadows = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function cylinder(radius, length, color, x, y, z, parent = scene) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
let obstacles = [];
let blockers = [];
const maps = new Map();
function solid(w, h, d, color, x, y, z) {
  const mesh = box(w, h, d, color, x, y, z);
  blockers.push(mesh);
  obstacles.push({ x, z, halfX: w / 2, halfZ: d / 2 });
  return mesh;
}
function sign(text, width, height, color, background) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = color;
  ctx.font = 'bold 125px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 138);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }));
}
function container(x, z, w, d, color, code) {
  const h = 3.4;
  solid(w, h, d, color, x, h / 2, z);
  for (let dx = -w / 2 + 0.25; dx < w / 2; dx += 0.42) {
    box(0.045, h - 0.17, 0.065, color, x + dx, h / 2, z + d / 2 + 0.025);
    box(0.045, h - 0.17, 0.065, color, x + dx, h / 2, z - d / 2 - 0.025);
  }
  for (let dz = -d / 2 + 0.25; dz < d / 2; dz += 0.42) {
    box(0.065, h - 0.17, 0.045, color, x + w / 2 + 0.025, h / 2, z + dz);
    box(0.065, h - 0.17, 0.045, color, x - w / 2 - 0.025, h / 2, z + dz);
  }
  for (const dy of [0.09, h - 0.09]) box(w + 0.1, 0.12, d + 0.1, color, x, dy, z);
  const label = sign(code, Math.min(w - 0.4, 3.6), 0.7, '#d5dbce', `#${new THREE.Color(color).getHexString()}`);
  label.position.set(x, 2.25, z + d / 2 + 0.068);
  scene.add(label);
}
function buildArena() {
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = groundCanvas.height = 128;
  const ctx = groundCanvas.getContext('2d');
  ctx.fillStyle = '#858979';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = i % 2 ? '#757d711c' : '#b7b5a333';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(groundCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  blockers.push(ground);
  solid(48, 5.5, 1, 0x777c6f, 0, 2.75, -26);
  solid(48, 4, 1, 0x747c70, 0, 2, 26);
  solid(1, 5.5, 53, 0x7f8476, -24, 2.75, 0);
  solid(1, 5.5, 53, 0x788273, 24, 2.75, 0);
  for (let x = -22; x <= 22; x += 5.5) {
    box(0.3, 6, 1.15, 0x565f55, x, 3, -26);
    box(0.3, 4.4, 1.15, 0x565f55, x, 2.2, 26);
  }
  const title = sign('SECTOR 07', 10, 2.4, '#e6d8ac', '#374c46');
  title.position.set(0, 3.4, -25.47);
  scene.add(title);
  container(-11, 8, 6, 8, 0x496768, 'CARGO / 07');
  container(9, 3, 5, 8, 0x946343, 'NORTH / 12');
  container(-6, -9, 8, 5, 0x526651, 'STORAGE');
  container(13, -14, 6, 6, 0x3f606b, '07 — 24');
  solid(3, 1.3, 3, 0x85745a, -1, 0.65, 1);
  for (let y = 0.12; y < 1.3; y += 0.27) box(3.02, 0.04, 3.02, 0x4e4b3d, -1, y, 1);
  solid(3, 1.2, 2, 0x827e64, -17, 0.6, -18);
  solid(2.3, 1.2, 2, 0x827e64, 17, 0.6, 17);
  for (const x of [-5, 4]) for (let z = -22; z < 24; z += 4) box(0.11, 0.014, 2, 0xd2b869, x, 0.011, z, scene, false);
  for (const z of [15, -20]) box(13, 0.014, 0.15, 0xd2b869, 0, 0.012, z, scene, false);
  for (let i = 0; i < 9; i++) {
    const marker = box(0.7, 0.02, 0.28, i % 2 ? 0x333a32 : 0xc7a657, -3 + i * 0.8, 0.018, 21, scene, false);
    marker.rotation.y = -0.55;
  }
  for (const x of [-21, 21]) for (const z of [-22, 22]) {
    cylinder(0.08, 8, 0x414e46, x, 4, z);
    box(1.1, 0.16, 0.3, 0x303d37, x, 8, z);
    box(0.8, 0.04, 0.25, 0xffe5a9, x, 7.9, z);
  }
  box(1, 0.6, 48, 0x4a554f, -19, 10, -1);
  box(1, 0.6, 48, 0x4a554f, 19, 10, -1);
  box(39, 0.65, 0.7, 0x566257, 0, 10, -20);
  for (const x of [-19, 19]) for (const z of [-20, 19]) box(0.55, 10, 0.55, 0x566257, x, 5, z);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 9;
    box(6, 8 + (i % 4) * 3, 7, 0x7e8e83, x, (8 + (i % 4) * 3) / 2, -44 - (i % 3) * 6);
  }
}
function buildNewYear() {
  scene.add(box(120, 0.15, 120, 0x9b9986, 0, -0.12, 0));
  const paving = document.createElement('canvas');
  paving.width = paving.height = 128;
  const ctx = paving.getContext('2d');
  ctx.fillStyle = '#b9b3a3';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#928e82';
  ctx.lineWidth = 2;
  for (let y = 0; y < 128; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    for (let x = (y / 32 % 2) * 32; x < 128; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 32); ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(paving);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 16);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(56, 58), new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  blockers.push(floor);
  solid(57, 5, 1, 0xd2c7ae, 0, 2.5, -29);
  solid(57, 5, 1, 0xd2c7ae, 0, 2.5, 29);
  solid(1, 5, 58, 0xc3bda9, -28, 2.5, 0);
  solid(1, 5, 58, 0xc3bda9, 28, 2.5, 0);
  const lantern = (x, z, y = 4.1) => {
    cylinder(0.025, 0.7, 0x4b3930, x, y + 0.6, z);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), mat(0xb93624));
    globe.scale.y = 1.25;
    globe.position.set(x, y, z);
    scene.add(globe);
    for (const dy of [-0.44, 0.44]) cylinder(0.19, 0.06, 0xe6b653, x, y + dy, z);
    cylinder(0.035, 0.35, 0xc88635, x, y - 0.63, z);
  };
  for (const [x, z, h, color] of [[-12,-14,6.5,0xd5cdb9],[12,-14,5.8,0xbdc6bd],[-12,14,5.3,0xcac6af],[12,14,6.3,0xc4b29e]]) {
    solid(14, h, 14, color, x, h / 2, z);
    box(14.3, 0.8, 14.3, 0x79796c, x, 0.4, z);
    box(15.3, 0.25, 15.3, 0x4b5553, x, h, z);
    for (const side of [-1, 1]) {
      const roof = box(15.5, 0.2, 8, 0x515b59, x, h + 1.05, z + side * 3.7);
      roof.rotation.x = side * 0.26;
      for (let r = -7; r <= 7; r += 0.65) {
        const tile = box(0.08, 0.1, 8, 0x65706a, x + r, h + 1.17, z + side * 3.7);
        tile.rotation.x = side * 0.26;
      }
      for (const dx of [-5, -2.5, 0, 2.5, 5]) {
        box(1.5, 1.8, 0.09, 0x573d31, x + dx, 3.3, z + side * 7.05);
        box(0.07, 1.8, 0.12, 0xb79b6f, x + dx, 3.3, z + side * 7.11);
        box(1.5, 0.07, 0.12, 0xb79b6f, x + dx, 3.3, z + side * 7.11);
      }
      for (const dz of [-5, 0, 5]) box(0.1, 1.5, 1.6, 0x4c6465, x + side * 7.06, 3.4, z + dz);
      lantern(x + side * 5.5, z + (z < 0 ? 7.7 : -7.7));
    }
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(44, 5.5), new THREE.MeshStandardMaterial({ color: 0x508b83, roughness: 0.25, metalness: 0.3, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.012;
  scene.add(water);
  box(8.5, 0.06, 7.4, 0xb2ad9c, 0, 0.02, 0);
  for (const x of [-4.2, 4.2]) {
    solid(0.3, 0.75, 5.8, 0x7a807b, x, 0.375, 0);
    for (const z of [-2.8, 0, 2.8]) box(0.45, 1, 0.45, 0xa7a89a, x, 0.5, z);
  }
  for (const [x,z] of [[-22,-8],[22,8],[-8,24],[9,-24]]) {
    solid(2, 1.65, 2, 0x98764b, x, 0.825, z);
    for (const dx of [-0.78,0.78]) box(0.09,1.7,2.03,0x4a4438,x+dx,0.84,z);
  }
  const gate = sign('新 年 广 场', 7, 1.15, '#efd19a', '#8a3126');
  gate.position.set(0, 3.8, -28.42);
  scene.add(gate);
  for (const x of [-4.5,4.5]) {
    box(0.55,5.2,0.7,0x98392b,x,2.6,-27.6);
    lantern(x,-26.7,3.8);
  }
  box(11,0.5,2.5,0x46524e,0,5.3,-27.5);
  for (const [text,x,z,rotation] of [['A',-20,-17,Math.PI/2],['B',20,17,-Math.PI/2]]) {
    const label = sign(text,1.3,1.3,'#eee4c7','#8a392a');
    label.position.set(x,2.5,z); label.rotation.y=rotation; scene.add(label);
  }
  for (let i = 0; i < 11; i++) box(8, 9 + i % 3 * 2, 6, 0x8eaaa4, (i - 5) * 9, 4, -40 - i % 2 * 5);
}
function activateMap(name) {
  for (const map of maps.values()) map.group.visible = false;
  if (!maps.has(name)) {
    const existing = new Set(scene.children);
    obstacles = []; blockers = [];
    if (name === 'newyear') buildNewYear(); else buildArena();
    const group = new THREE.Group();
    for (const child of [...scene.children]) if (!existing.has(child)) group.add(child);
    scene.add(group);
    maps.set(name, { group, obstacles, blockers });
  }
  const map = maps.get(name);
  map.group.visible = true;
  obstacles = map.obstacles; blockers = map.blockers;
  scene.background.set(name === 'newyear' ? 0x9dbbc4 : 0xabb9af);
  scene.fog.color.copy(scene.background);
  scene.updateMatrixWorld(true);
}
activateMap('cargo');

const gun = new THREE.Group();
camera.add(gun);
const gunModels = {};
const muzzleMeshes = {};
function makeWeapon(type) {
  const group = new THREE.Group();
  const dark = 0x222a29;
  const metal = 0x454c49;
  const wood = weapons[type].color;
  box(0.13, 0.15, 0.43, dark, 0, 0, 0, group);
  box(0.08, 0.045, 0.35, metal, 0, 0.09, -0.02, group);
  box(0.07, 0.17, 0.10, dark, 0, -0.14, 0.12, group).rotation.x = -0.23;
  box(0.1, 0.15, 0.3, wood, 0, -0.015, 0.34, group);
  box(0.15, 0.12, 0.31, wood, 0, 0, -0.32, group);
  const barrel = cylinder(0.025, 0.36, metal, 0, 0.023, -0.64, group);
  barrel.rotation.x = Math.PI / 2;
  const mag = box(0.08, 0.25, 0.115, type === 'ak' ? 0x424239 : 0x59615a, 0, -0.19, -0.085, group);
  mag.rotation.x = type === 'ak' ? -0.27 : -0.08;
  if (type === 'ak') {
    box(0.081, 0.1, 0.12, 0x424239, 0, -0.32, -0.055, group).rotation.x = -0.52;
    box(0.025, 0.085, 0.035, dark, 0, 0.12, -0.61, group);
  } else {
    for (let i = 0; i < 7; i++) box(0.16, 0.016, 0.02, metal, 0, 0.075, -0.21 - i * 0.034, group);
    box(0.105, 0.095, 0.06, dark, 0, 0.13, 0.075, group);
    box(0.075, 0.045, 0.065, 0x88aaa0, 0, 0.135, 0.075, group);
    box(0.032, 0.11, 0.035, dark, 0, 0.13, -0.56, group);
  }
  box(0.095, 0.07, 0.11, 0x404b3e, 0.04, -0.12, 0.14, group);
  const arm = box(0.12, 0.105, 0.34, 0x657260, 0.095, -0.18, 0.33, group);
  arm.rotation.y = -0.14;
  const support = box(0.11, 0.11, 0.36, 0x657260, -0.15, -0.16, -0.15, group);
  support.rotation.y = -0.5;
  box(0.12, 0.065, 0.12, 0x404b3e, -0.045, -0.09, -0.31, group);
  const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.23, 5), new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.9 }));
  muzzle.position.set(0, 0.02, -0.89);
  muzzle.rotation.x = -Math.PI / 2;
  muzzle.visible = false;
  group.add(muzzle);
  muzzleMeshes[type] = muzzle;
  group.traverse(obj => { if (obj.isMesh) { obj.castShadow = false; obj.receiveShadow = false; } });
  gun.add(group);
  gunModels[type] = group;
}
makeWeapon('ak');
makeWeapon('m4');
function makeMelee(type) {
  const group = new THREE.Group();
  group.name = type;
  const handle = cylinder(0.035, type === 'kukri' ? 0.23 : 0.56, type === 'kukri' ? 0x49352a : 0x746047, 0, 0.02, 0, group);
  handle.rotation.z = -0.15;
  box(0.11, 0.09, 0.13, 0x3b483b, 0, -0.015, 0.035, group);
  const hand = new THREE.Group();
  hand.position.set(0.015, -0.065, 0.025);
  group.add(hand);
  box(0.14, 0.15, 0.16, 0x303d34, 0, 0, 0, hand);
  const forearm = box(0.15, 0.17, 0.4, 0x52604f, 0.045, -0.15, 0.25, hand);
  forearm.rotation.x = -0.42;
  forearm.rotation.y = -0.12;
  for (let i = 0; i < 3; i++) box(0.125, 0.032, 0.055, 0x202b25, 0, -0.045 + i * 0.043, -0.082, hand);
  const support = new THREE.Group();
  support.position.set(-0.055, type === 'kukri' ? -0.13 : -0.23, 0.055);
  group.add(support);
  box(0.13, 0.14, 0.15, 0x303d34, 0, 0, 0, support);
  const supportArm = box(0.14, 0.16, 0.36, 0x52604f, -0.075, -0.13, 0.22, support);
  supportArm.rotation.x = -0.5;
  supportArm.rotation.y = 0.38;
  for (let i = 0; i < 3; i++) box(0.115, 0.03, 0.05, 0x202b25, 0, -0.042 + i * 0.04, -0.078, support);
  group.userData.hand = hand;
  group.userData.support = support;
  const shape = new THREE.Shape();
  if (type === 'kukri') {
    shape.moveTo(-0.035, 0.12);
    shape.lineTo(-0.10, 0.25);
    shape.lineTo(-0.23, 0.42);
    shape.lineTo(-0.25, 0.54);
    shape.lineTo(-0.16, 0.66);
    shape.lineTo(-0.12, 0.47);
    shape.lineTo(0.045, 0.27);
    shape.lineTo(0.035, 0.12);
    box(0.13, 0.025, 0.065, 0x77796b, 0, 0.12, 0, group);
    for (let i = 0; i < 5; i++) box(0.075, 0.009, 0.072, 0x292d27, 0, -0.09 + i * 0.035, 0, group);
  } else {
    shape.moveTo(-0.07, 0.26);
    shape.lineTo(-0.19, 0.36);
    shape.lineTo(-0.18, 0.61);
    shape.lineTo(0, 0.71);
    shape.lineTo(0.18, 0.61);
    shape.lineTo(0.19, 0.36);
    shape.lineTo(0.07, 0.26);
    box(0.055, 0.3, 0.045, 0x788173, 0, 0.36, 0.015, group);
    box(0.23, 0.045, 0.055, 0x333d32, 0, -0.34, 0, group);
    for (const x of [-0.105, 0.105]) box(0.035, 0.14, 0.045, 0x333d32, x, -0.29, 0, group);
    box(0.22, 0.035, 0.045, 0x333d32, 0, -0.23, 0, group);
  }
  shape.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.007, bevelThickness: 0.003 }), mat(type === 'kukri' ? 0xb9c4bd : 0x697769, 0.35, 0.65));
  group.add(blade);
  group.rotation.set(type === 'kukri' ? -0.24 : -0.32, type === 'kukri' ? -0.38 : -0.25, type === 'kukri' ? -0.23 : -0.18);
  group.scale.setScalar(type === 'shovel' ? 1.08 : 1);
  gun.add(group);
  gunModels[type] = group;
}
makeMelee('kukri');
makeMelee('shovel');
const meleeTrailMaterial = new THREE.MeshBasicMaterial({ color: 0xffd7a0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
const meleeTrail = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.47, 36, 1, -1.12, 2.24), meleeTrailMaterial);
meleeTrail.position.set(0, -0.08, -0.88);
meleeTrail.renderOrder = 20;
meleeTrail.visible = false;
camera.add(meleeTrail);
let meleeSwing = null;
let heavyHeld = false;
let hitStop = 0;
let cameraShake = 0;
let cameraShakeTime = 0;
const viewKick = { pitch: 0, yaw: 0, roll: 0, fov: 0 };
function resetMeleeFeedback() {
  hitStop = 0;
  cameraShake = 0;
  cameraShakeTime = 0;
  impactKick = 0;
  viewKick.pitch = viewKick.yaw = viewKick.roll = viewKick.fov = 0;
  meleeTrail.visible = false;
  meleeTrailMaterial.opacity = 0;
  for (const model of Object.values(gunModels)) {
    model.userData.hand?.rotation.set(0, 0, 0);
    model.userData.support?.rotation.set(0, 0, 0);
  }
}
let recoilVisual = 0;
let bloom = 0;
let muzzleTime = 0;
let walkTime = 0;
let markerTime = 0;
let bannerTime = 0;
let damageTime = 0;
let impactKick = 0;
let feedbackTime = 0;
let lightDirection = 1;
function meleeFeedback(text) {
  $('melee-feedback').textContent = text;
  feedbackTime = 0.65;
}

let audioContext;
let masterGain;
let noiseBuffer;
const voiceBuffers = new Map();
let voiceSource;
async function enableAudio() {
  if (!audioContext) {
    audioContext = new AudioContext();
    masterGain = audioContext.createGain();
    masterGain.gain.value = Number($('volume').value);
    masterGain.connect(audioContext.destination);
    noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 0.3, audioContext.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (audioContext.state === 'suspended') await audioContext.resume();
}
function tone(frequency, duration, level, wave = 'sine', end = frequency) {
  if (!audioContext || audioContext.state !== 'running') return;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency, now);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, end), now + duration);
  gain.gain.setValueAtTime(level, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  oscillator.connect(gain).connect(masterGain);
  oscillator.start(now);
  oscillator.stop(now + duration);
}
function shotSound(enemy = false) {
  if (!audioContext || audioContext.state !== 'running') return;
  const noise = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;
  const ak = state.weapon === 'ak';
  noise.buffer = noiseBuffer;
  filter.type = 'highpass';
  filter.frequency.value = enemy ? 1400 : ak ? 650 : 1000;
  gain.gain.setValueAtTime(enemy ? 0.08 : 0.34, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + (ak ? 0.16 : 0.11));
  noise.connect(filter).connect(gain).connect(masterGain);
  noise.start(now);
  noise.stop(now + 0.18);
  tone(enemy ? 90 : ak ? 145 : 180, 0.13, enemy ? 0.06 : 0.28, 'triangle', 40);
}
function swipeSound(heavy = false, metal = false, delay = 0) {
  if (!audioContext || audioContext.state !== 'running') return;
  const noise = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime + delay;
  const duration = heavy ? 0.24 : 0.15;
  noise.buffer = noiseBuffer;
  filter.type = 'bandpass';
  filter.Q.value = metal ? 1.4 : 0.7;
  filter.frequency.setValueAtTime(heavy ? 780 : 1350, now);
  filter.frequency.exponentialRampToValueAtTime(heavy ? 170 : 380, now + duration);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(heavy ? 0.17 : 0.11, now + duration * 0.22);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  noise.connect(filter).connect(gain).connect(masterGain);
  noise.start(now);
  noise.stop(now + duration + 0.02);
}
function meleeImpactSound(heavy = false, headshot = false, metal = false) {
  if (!audioContext || audioContext.state !== 'running') return;
  const now = audioContext.currentTime;
  const noise = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  noise.buffer = noiseBuffer;
  filter.type = 'lowpass';
  filter.frequency.value = metal ? 5200 : 1100;
  gain.gain.setValueAtTime(heavy ? 0.24 : 0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.1));
  noise.connect(filter).connect(gain).connect(masterGain);
  noise.start(now);
  noise.stop(now + 0.18);
  tone(headshot ? 310 : heavy ? 105 : 145, heavy ? 0.18 : 0.12, heavy ? 0.24 : 0.16, 'triangle', 42);
  if (metal) tone(1180, 0.09, 0.07, 'square', 460);
}
function announce(id) {
  const buffer = voiceBuffers.get(id);
  if (!buffer || !audioContext) return;
  if (voiceSource) voiceSource.stop();
  voiceSource = audioContext.createBufferSource();
  voiceSource.buffer = buffer;
  voiceSource.connect(masterGain);
  voiceSource.start();
}
function stopVoice() {
  if (voiceSource) { voiceSource.stop(); voiceSource = null; }
}
const audioLabels = { headshot: 'HEAD SHOT / 爆头', double: 'DOUBLE KILL / 双杀', multi: 'MULTI KILL / 三杀', ultra: 'ULTRA KILL / 四杀及以上' };
for (const [id, label] of Object.entries(audioLabels)) {
  const row = document.createElement('div');
  row.className = 'audio-row';
  const labelNode = document.createElement('label');
  labelNode.textContent = label;
  labelNode.htmlFor = `voice-${id}`;
  const preview = document.createElement('button');
  preview.type = 'button';
  preview.textContent = '试听';
  preview.disabled = true;
  const input = document.createElement('input');
  input.id = `voice-${id}`;
  input.type = 'file';
  input.accept = '.mp3,.wav,.ogg,audio/*';
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { $('audio-message').textContent = '请选择小于 10MB 的短播报音频。'; input.value = ''; return; }
    try {
      await enableAudio();
      const buffer = await audioContext.decodeAudioData(await file.arrayBuffer());
      voiceBuffers.set(id, buffer);
      preview.disabled = false;
      $('audio-count').textContent = `${voiceBuffers.size} / 4`;
      $('audio-message').textContent = `已载入 ${file.name}，仅保留在当前页面。`;
    } catch {
      $('audio-message').textContent = '无法解码这个音频，请换用有效的 MP3、WAV 或 OGG 文件。';
      input.value = '';
    }
  });
  preview.addEventListener('click', async () => { await enableAudio(); announce(id); });
  row.append(labelNode, preview, input);
  $('audio-inputs').append(row);
}

export const enemies = [];
export const pickups = [];
let targets = [];
let pickupFeedbackTime = 0;
function enemyRole(index) {
  if (state.modeType !== 'endless') return 'grunt';
  if (state.wave % 5 === 0 && index === 0) return 'boss';
  if (state.wave >= 2 && index % 4 === 1) return 'rusher';
  if (state.wave >= 3 && index % 5 === 2) return 'heavy';
  return 'grunt';
}
function spawnEnemy(x, z, index) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  const role = enemyRole(index);
  const roleSpec = enemyTypes[role];
  const difficulty = difficulties[state.difficulty];
  const level = state.map === 'newyear' ? state.wave - 1 : 0;
  const hp = Math.round(100 * roleSpec.hp * difficulty.enemyHp);
  const enemy = { root, role, hp, maxHp: hp, alive: true, index, cooldown: 1.4 + index * 0.17, phase: index * 1.7, death: 0, deathSide: 1, flinch: 0, legs: [], parts: [], charge: null };
  const baseDamage = state.map === 'newyear' ? 26 + level * 4 : 8;
  const baseSpeed = state.map === 'newyear' ? 2.6 + index % 3 * 0.15 + level * 0.35 : 1.5 + index % 3 * 0.1;
  enemy.attackDamage = Math.round(baseDamage * roleSpec.damage * difficulty.enemyDamage);
  enemy.attackWindup = Math.max(0.22, (0.46 - level * 0.04) * roleSpec.windup * difficulty.enemyCooldown);
  enemy.moveSpeed = baseSpeed * roleSpec.speed * difficulty.enemySpeed;
  root.scale.setScalar(roleSpec.scale);
  const torso = box(0.59, 0.7, 0.34, role === 'grunt' ? [0x80564a, 0x97533f, 0xaa3932][level] : roleSpec.color, 0, 1.1, 0, root);
  const vest = box(0.54, 0.48, 0.39, 0x394641, 0, 1.12, 0, root);
  box(0.44, 0.075, 0.405, 0xcf7d51, 0, 1.24, 0, root);
  const head = box(0.34, 0.32, 0.33, 0xbaa288, 0, 1.65, 0, root);
  const helmet = box(0.38, 0.16, 0.36, 0x535c4f, 0, 1.81, 0, root);
  box(0.31, 0.105, 0.02, role === 'rusher' ? 0xffa34d : 0x222e2a, 0, 1.66, 0.179, root);
  if (role === 'heavy' || role === 'boss') {
    box(0.24, 0.22, 0.42, role === 'boss' ? 0xb44a35 : 0x737d70, -0.38, 1.26, 0, root);
    box(0.24, 0.22, 0.42, role === 'boss' ? 0xb44a35 : 0x737d70, 0.38, 1.26, 0, root);
  }
  if (role === 'boss' && state.map === 'newyear') {
    enemy.chargeRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.92, 32), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
    enemy.chargeRing.rotation.x = -Math.PI / 2;
    enemy.chargeRing.position.y = 0.06;
    enemy.chargeRing.visible = false;
    root.add(enemy.chargeRing);
  }
  for (const side of [-1, 1]) {
    const leg = box(0.22, 0.68, 0.26, 0x485448, side * 0.18, 0.42, 0, root);
    box(0.24, 0.18, 0.36, 0x26322d, side * 0.18, 0.09, 0.035, root);
    const arm = box(0.18, 0.53, 0.24, 0x80564a, side * 0.4, 1.08, 0.11, root);
    arm.rotation.x = -0.55;
    enemy.legs.push(leg);
    enemy.parts.push(leg, arm);
  }
  enemy.blade = new THREE.Group();
  enemy.blade.position.set(0.38, 1.16, 0.35);
  root.add(enemy.blade);
  if (state.map === 'newyear') {
    box(0.06, 0.22, 0.06, 0x40382d, 0, 0, 0, enemy.blade);
    const blade = box(0.12, 0.42, 0.035, 0xc2c8bc, -0.03, 0.28, 0, enemy.blade);
    blade.rotation.z = -0.24;
  } else box(0.11, 0.12, 0.65, 0x26322e, 0.2, 1.04, 0.39, root);
  enemy.strike = null;
  enemy.path = [];
  enemy.repath = 0;
  const muzzle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: 0xffd797 }));
  muzzle.position.set(0.2, 1.04, 0.78);
  muzzle.visible = false;
  root.add(muzzle);
  enemy.muzzle = muzzle;
  enemy.flash = 0;
  enemy.parts.push(torso, vest, head, helmet);
  for (const part of enemy.parts) { part.userData.enemy = enemy; part.userData.head = part === head || part === helmet; }
  targets.push(...enemy.parts);
  enemies.push(enemy);
}
function resetEnemies() {
  for (const enemy of enemies) {
    scene.remove(enemy.root);
    enemy.root.traverse(obj => { if (obj.geometry) obj.geometry.dispose(); if (obj.material && ![...materials.values()].includes(obj.material)) obj.material.dispose(); });
  }
  enemies.length = 0;
  targets = [];
  clearPickups();
  state.waveGoal = waveGoal();
  const spawns = state.map === 'newyear'
    ? [[0, 10], [-22, 15], [22, 12], [-22, -15], [22, -16], [0, -23], [-8, -23], [8, -23], [-24, 2], [24, -2], [-16, 23], [16, 23]]
    : [[-6, 9], [5, -7], [0, -17], [-17, -10], [18, -9], [12, 15], [-20, 18], [20, 18], [-20, -20], [20, -20], [0, 22], [0, -22]];
  const offset = state.modeType === 'endless' ? (state.wave - 1) % spawns.length : 0;
  for (let i = 0; i < state.waveGoal; i++) {
    const [x, z] = spawns[(i + offset) % spawns.length];
    spawnEnemy(x, z, i);
  }
}
resetEnemies();
const ray = new THREE.Raycaster();
const direction = new THREE.Vector3();
const tempVector = new THREE.Vector3();
const sight = new THREE.Raycaster();
const effects = [];
function tracer(from, to, color) {
  const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.65 });
  const line = new THREE.Line(geometry, material);
  scene.add(line);
  effects.push({ mesh: line, life: 0.07, max: 0.07 });
}
function spark(point, head = false) {
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.065), new THREE.MeshBasicMaterial({ color: head ? 0xffc473 : 0xe0d5b0 }));
    mesh.position.copy(point);
    scene.add(mesh);
    effects.push({ mesh, life: 0.23, max: 0.23, velocity: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2) });
  }
}
function clearEffects() {
  for (const effect of effects) { scene.remove(effect.mesh); effect.mesh.geometry.dispose(); effect.mesh.material.dispose(); }
  effects.length = 0;
}
function disposePickup(pickup) {
  scene.remove(pickup.root);
  pickup.root.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material && ![...materials.values()].includes(obj.material)) obj.material.dispose();
  });
}
function clearPickups() {
  for (const pickup of pickups) disposePickup(pickup);
  pickups.length = 0;
  pickupFeedbackTime = 0;
  ui['pickup-feedback'].classList.remove('visible');
}
export function spawnPickup(type, x, z) {
  if (!['medkit', 'ammo', 'boost'].includes(type) || pickups.length >= 10) return null;
  const colors = { medkit: 0x5fba83, ammo: 0xe3ad58, boost: 0xb47ae2 };
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);
  box(0.58, 0.12, 0.58, 0x26352d, 0, 0.1, 0, root);
  box(0.38, 0.34, 0.38, colors[type], 0, 0.34, 0, root);
  if (type === 'medkit') {
    box(0.22, 0.07, 0.02, 0xf4f1dd, 0, 0.35, 0.2, root);
    box(0.07, 0.22, 0.02, 0xf4f1dd, 0, 0.35, 0.2, root);
  } else if (type === 'ammo') {
    for (const dx of [-0.1, 0, 0.1]) cylinder(0.035, 0.25, 0xf3cf86, dx, 0.36, 0, root);
  } else {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: 0xf2ceff }));
    gem.position.set(0, 0.58, 0);
    root.add(gem);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.58, 28), new THREE.MeshBasicMaterial({ color: colors[type], transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  root.add(ring);
  const pickup = { type, root, ring, life: 28, phase: pickups.length * 1.7 };
  pickups.push(pickup);
  return pickup;
}
function pickupFeedback(text) {
  $('melee-feedback').textContent = text;
  feedbackTime = 0.9;
  $('pickup-feedback').textContent = text;
  pickupFeedbackTime = 1.1;
  ui['pickup-feedback'].classList.add('visible');
}
function collectPickup(pickup) {
  if (pickup.type === 'medkit') {
    if (state.hp >= 100) return false;
    state.hp = Math.min(100, state.hp + 30);
    pickupFeedback('医疗包 · 生命 +30');
  } else if (pickup.type === 'ammo') {
    if (weapons[state.weapon].melee || state.reserves[state.weapon] >= 180) return false;
    state.reserves[state.weapon] = Math.min(180, state.reserves[state.weapon] + 60);
    pickupFeedback('弹药箱 · 备弹 +60');
  } else {
    if (state.boostTime > 0) return false;
    state.boostTime = 12;
    pickupFeedback('战术强化 · 12 秒伤害 +25%');
  }
  addScore(50);
  tone(pickup.type === 'medkit' ? 620 : 880, 0.16, 0.08, 'sine', 1100);
  const index = pickups.indexOf(pickup);
  if (index >= 0) pickups.splice(index, 1);
  disposePickup(pickup);
  return true;
}
function updatePickups(dt) {
  pickupFeedbackTime = Math.max(0, pickupFeedbackTime - dt);
  ui['pickup-feedback'].classList.toggle('visible', pickupFeedbackTime > 0);
  for (let i = pickups.length - 1; i >= 0; i--) {
    const pickup = pickups[i];
    pickup.life -= dt;
    pickup.root.position.y = Math.sin(state.elapsed * 3 + pickup.phase) * 0.07;
    pickup.ring.rotation.z += dt * 0.8;
    if (Math.hypot(camera.position.x - pickup.root.position.x, camera.position.z - pickup.root.position.z) < 1.35 && clearWalk(camera.position, pickup.root.position, 0) && collectPickup(pickup)) continue;
    if (pickup.life <= 0) {
      disposePickup(pickup);
      pickups.splice(i, 1);
    }
  }
}
function collision(x, z, radius) {
  return obstacles.some(o => Math.abs(x - o.x) < o.halfX + radius && Math.abs(z - o.z) < o.halfZ + radius);
}
function move(body, dx, dz, radius) {
  if (!collision(body.x + dx, body.z, radius)) body.x += dx;
  if (!collision(body.x, body.z + dz, radius)) body.z += dz;
}
function clearWalk(from, to, radius = 0.5) {
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(distance / 0.3));
  for (let i = 0; i <= steps; i++) {
    if (collision(THREE.MathUtils.lerp(from.x, to.x, i / steps), THREE.MathUtils.lerp(from.z, to.z, i / steps), radius)) return false;
  }
  return true;
}
export function navigationRoute(from, to) {
  const width = 55, height = 57, size = width * height;
  const point = id => ({ x: id % width - 27, z: Math.floor(id / width) - 28 });
  const node = p => {
    let best = -1, distance = Infinity;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const x = Math.round(p.x) + dx, z = Math.round(p.z) + dz;
      const d = Math.hypot(p.x - x, p.z - z);
      if (x < -27 || x > 27 || z < -28 || z > 28 || d >= distance || !clearWalk(p, {x,z})) continue;
      best = (z + 28) * width + x + 27; distance = d;
    }
    return best;
  };
  const start = node(from), end = node(to);
  if (start < 0 || end < 0) return [];
  const previous = new Int32Array(size).fill(-1);
  const queue = new Int32Array(size);
  previous[start] = start; queue[0] = start;
  let read = 0, write = 1;
  while (read < write && previous[end] === -1) {
    const current = queue[read++], p = point(current);
    for (const next of [current - 1, current + 1, current - width, current + width]) {
      if (next < 0 || next >= size || previous[next] !== -1) continue;
      const q = point(next);
      if (Math.abs(p.x - q.x) + Math.abs(p.z - q.z) !== 1 || !clearWalk(p, q)) continue;
      previous[next] = current; queue[write++] = next;
    }
  }
  if (previous[end] < 0) return [];
  const route = [{ x: to.x, z: to.z }];
  for (let id = end; id !== start; id = previous[id]) route.push(point(id));
  route.push(point(start));
  return route.reverse();
}
function updateMenuCopy() {
  const melee = state.map === 'newyear';
  const endless = state.modeType === 'endless';
  const difficulty = difficulties[state.difficulty];
  state.bestScore = loadBest();
  $('newyear-mode-label').textContent = endless ? '无尽刀战' : '三波刀战';
  $('cargo-mode-label').textContent = endless ? '无尽枪战' : '单轮枪战';
  $('map-name').textContent = melee ? '新年广场 / 近战' : '07 / 货运站';
  $('mission-target').textContent = endless ? '∞ / 逐波增强' : melee ? '3 波 / 18 人' : '6 人 / 单轮';
  $('mission-rule').textContent = endless ? '02:00 + 清波补时' : melee ? '03:00 + 清波补时' : '03:00';
  ui['menu-best'].textContent = state.bestScore.toLocaleString('zh-CN');
  ui['session-tip'].textContent = endless ? '无尽挑战 · 每 5 波出现统领 · 拾取补给 · Q 战术闪避' : melee ? '三波刀战 · 清波回血 25 / 补时 30 秒 · Q 战术闪避' : '清除 6 个敌人 · 本局仅用所选步枪 · R 换弹 · Q 闪避';
  document.querySelector('.bottom-hud .hint').textContent = melee ? '左键轻击 / 右键重击 · Q 闪避 · ESC 暂停' : '左键射击 · 右键瞄准 · R 换弹 · Q 闪避';
  $('mode-rules').textContent = endless
    ? `${difficulty.name}难度。每波敌人增加，第 2 波出现疾行者，第 3 波出现重装兵，每 5 波出现战场统领。清波回血 20、补时 30 秒；击杀掉落医疗包、${melee ? '强化' : '弹药'}与战术强化。`
    : melee
      ? `${difficulty.name}难度。每波 6 人，共 3 波；后续敌人更快、更凶。清波后休整 3 秒，回血 25、补时 30 秒。按 Q 战术闪避，完美闪避额外得分。`
      : `${difficulty.name}难度。携带一把步枪清除 6 个敌人。弹药有限，利用掩体和爆头节省子弹；按 Q 闪避敌方火力，返回菜单才能更换武器。`;
  document.querySelector('.field-info>span').textContent = `TACTICAL BRIEF / ${endless ? 'ENDLESS' : melee ? 'MELEE' : 'RIFLE'}`;
  document.querySelectorAll('[data-game-mode]').forEach(button => {
    const selected = button.dataset.gameMode === state.modeType;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll('[data-difficulty]').forEach(button => {
    const selected = button.dataset.difficulty === state.difficulty;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  startButton.innerHTML = `${endless ? '开始无尽挑战' : '进入训练场'} <span>↗</span>`;
}
export function selectGameMode(type) {
  if (!['classic', 'endless'].includes(type) || state.mode !== 'menu') return false;
  state.modeType = type;
  state.wave = 1;
  state.waveKills = state.waveBreak = 0;
  resetEnemies();
  updateMenuCopy();
  return true;
}
export function selectDifficulty(name) {
  if (!difficulties[name] || state.mode !== 'menu') return false;
  state.difficulty = name;
  resetEnemies();
  updateMenuCopy();
  return true;
}
export function selectMap(name) {
  if (!['cargo', 'newyear'].includes(name) || state.mode !== 'menu') return false;
  state.map = name;
  state.wave = 1;
  state.waveKills = state.waveBreak = 0;
  activateMap(name);
  clearEffects();
  resetEnemies();
  const melee = name === 'newyear';
  document.querySelectorAll('[data-map]').forEach(button => {
    button.classList.toggle('selected', button.dataset.map === name);
    button.setAttribute('aria-pressed', String(button.dataset.map === name));
  });
  document.querySelectorAll('.weapon-card').forEach(button => { button.hidden = melee !== Boolean(weapons[button.dataset.weapon].melee); });
  equip(melee ? 'kukri' : 'ak');
  state.cooldown = 0;
  updateMenuCopy();
  return true;
}
function hud() {
  const spec = weapons[state.weapon];
  ui.ammo.textContent = spec.melee ? '近战' : state.mags[state.weapon];
  ui.ammo.style.fontSize = spec.melee ? '32px' : '';
  ui.reserve.parentElement.hidden = Boolean(spec.melee);
  ui.reserve.textContent = spec.melee ? '' : state.reserves[state.weapon];
  ui.health.textContent = Math.ceil(state.hp);
  ui['health-bar'].style.width = `${state.hp}%`;
  ui.kills.textContent = state.kills;
  ui.score.textContent = state.score.toLocaleString('zh-CN');
  ui['best-score'].textContent = `BEST ${state.bestScore.toLocaleString('zh-CN')}`;
  $('kill-goal').textContent = state.modeType === 'endless' ? ' / ∞' : state.map === 'newyear' ? ' / 18' : ' / 06';
  $('wave-status').textContent = state.map === 'newyear' || state.modeType === 'endless'
    ? `${state.modeType === 'endless' ? '无尽' : `第 ${state.wave} / 3 波`} · 本波 ${state.waveKills} / ${state.waveGoal}`
    : '单轮枪战训练';
  $('wave-countdown').hidden = state.waveBreak <= 0;
  const recovery = state.modeType === 'endless' ? 20 : 25;
  $('wave-countdown').textContent = `第 ${state.wave} 波已清除 · ${Math.ceil(state.waveBreak)} 秒后下一波\n回血 ${recovery} · 补时 30 秒 · 下一波 ${waveGoal() + (state.modeType === 'endless' && state.wave % 2 === 0 ? 2 : 0)} 人`;
  ui['weapon-name'].textContent = weapons[state.weapon].name;
  ui['fire-mode'].textContent = spec.melee ? `左键轻击 / 右键重击 · ${spec.range}m` : `全自动 / ${spec.caliber}`;
  const seconds = Math.ceil(state.time);
  ui.timer.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  ui['reload-label'].textContent = state.reload > 0 ? `换弹中 ${state.reload.toFixed(1)}s` : !spec.melee && state.mags[state.weapon] === 0 ? state.reserves[state.weapon] ? '按 R 换弹' : '弹药耗尽 · ESC 返回菜单重新部署' : '';
  ui['dodge-status'].textContent = state.dodgeCooldown > 0 ? `Q 闪避 · ${state.dodgeCooldown.toFixed(1)}s` : 'Q 闪避 · 就绪';
  ui['dodge-status'].classList.toggle('ready', state.dodgeCooldown <= 0);
  ui['boost-status'].hidden = state.boostTime <= 0;
  ui['boost-status'].textContent = `战术强化 · ${Math.ceil(state.boostTime)}s · 伤害 +25%`;
}
export function equip(type) {
  if (!weapons[type] || Boolean(weapons[type].melee) !== (state.map === 'newyear')) return false;
  if (state.mode !== 'menu' && type !== state.weapon) return false;
  if (state.weapon !== type) {
    state.reload = 0;
    meleeSwing = null;
    resetMeleeFeedback();
    heavyHeld = false;
    state.firing = false;
    muzzleTime = 0;
    bloom = 0;
    gun.rotation.y = 0;
    state.cooldown = Math.max(state.cooldown, 0.24);
    state.aiming = false;
    recoilVisual = 0.08;
    tone(350, 0.08, 0.04, 'triangle', 170);
  }
  state.weapon = type;
  for (const [name, model] of Object.entries(gunModels)) model.visible = name === type;
  document.querySelectorAll('.weapon-card').forEach(el => {
    el.classList.toggle('selected', el.dataset.weapon === type);
    el.setAttribute('aria-pressed', String(el.dataset.weapon === type));
  });
  hud();
  return true;
}
export function reload() {
  if (weapons[state.weapon].melee || state.mode !== 'playing' || state.reload > 0 || state.mags[state.weapon] >= 30 || !state.reserves[state.weapon]) return;
  state.reload = weapons[state.weapon].reload;
  state.aiming = false;
  tone(440, 0.08, 0.06, 'square', 180);
  hud();
}
function feed(enemy, headshot) {
  const row = document.createElement('div');
  row.className = 'feed-entry';
  row.textContent = `YOU  /  ${weapons[state.weapon].name}  ${headshot ? '[HEADSHOT]' : '›'}  HOSTILE ${String(enemy.index + 1).padStart(2, '0')}`;
  row.dataset.expires = state.elapsed + 5;
  ui.feed.prepend(row);
  while (ui.feed.children.length > 4) ui.feed.lastChild.remove();
}
export function damageEnemy(enemy, amount, headshot, meleeHit = false) {
  if (!enemy.alive || state.mode !== 'playing') return;
  enemy.hp -= amount;
  enemy.root.position.y = -0.035;
  enemy.flinch = meleeHit ? headshot ? 0.26 : 0.18 : 0.06;
  enemy.deathSide = Math.sign(camera.position.x - enemy.root.position.x) || 1;
  if (meleeHit) {
    enemy.strike = null;
    enemy.charge = null;
    if (enemy.chargeRing) enemy.chargeRing.visible = false;
    enemy.blade.rotation.x = 0;
    const dx = enemy.root.position.x - camera.position.x;
    const dz = enemy.root.position.z - camera.position.z;
    const distance = Math.hypot(dx, dz) || 1;
    const push = headshot ? 0.24 : 0.16;
    move(enemy.root.position, dx / distance * push, dz / distance * push, 0.43);
  }
  markerTime = 0.14;
  ui.hitmarker.classList.toggle('head', headshot);
  if (meleeHit) {
    ui.hitmarker.getAnimations().forEach(animation => animation.cancel());
    ui.hitmarker.animate([
      { transform: 'translate(-50%, -52%) scale(1.7)', opacity: 0.35 },
      { transform: 'translate(-50%, -52%) scale(.92)', opacity: 1, offset: .55 },
      { transform: 'translate(-50%, -52%) scale(1)', opacity: 1 }
    ], { duration: headshot ? 180 : 145, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }
  if (!meleeHit) tone(headshot ? 1550 : 850, 0.065, 0.095, 'triangle', headshot ? 700 : 450);
  if (enemy.hp > 0) return;
  enemy.alive = false;
  enemy.charge = null;
  enemy.strike = null;
  if (enemy.chargeRing) enemy.chargeRing.visible = false;
  enemy.muzzle.visible = false;
  enemy.death = 0.001;
  targets = targets.filter(part => part.userData.enemy !== enemy);
  state.kills++;
  state.waveKills++;
  if (headshot) state.headshots++;
  state.streak = state.elapsed - state.lastKill <= 4 ? state.streak + 1 : 1;
  state.lastKill = state.elapsed;
  const roleSpec = enemyTypes[enemy.role] || enemyTypes.grunt;
  const points = Math.round(roleSpec.score * (headshot ? 1.5 : 1) * (meleeHit ? 1.15 : 1) * difficulties[state.difficulty].score * (1 + Math.min(8, state.streak - 1) * 0.1) * (1 + (state.wave - 1) * 0.08));
  addScore(points);
  state.newRecord = state.score > state.recordAtStart;
  const combo = state.streak >= 4 ? 'ultra' : state.streak === 3 ? 'multi' : state.streak === 2 ? 'double' : null;
  ui['kill-title'].textContent = combo ? { double: 'DOUBLE KILL', multi: 'MULTI KILL', ultra: 'ULTRA KILL' }[combo] : enemy.role === 'boss' ? 'COMMANDER DOWN' : headshot ? 'HEAD SHOT' : 'ENEMY DOWN';
  ui['kill-type'].textContent = enemy.role === 'boss' ? 'COMMANDER ELIMINATED' : headshot ? 'HEADSHOT CONFIRMED' : 'KILL CONFIRMED';
  ui['kill-subtitle'].textContent = `${state.streak > 1 ? `${state.streak} 连杀 · ` : ''}${headshot ? '精准爆头' : '目标已清除'} · +${points}`;
  bannerTime = 1.8;
  ui['kill-banner'].dataset.rank = combo || (headshot ? 'headshot' : 'kill');
  $('kill-count').textContent = state.streak > 1 ? String(state.streak) : '';
  const badge = $('kill-badge');
  badge.getAnimations().forEach(animation => animation.cancel());
  badge.animate([{ transform: 'scale(1.55) rotate(-9deg)', filter: 'brightness(2.8)', opacity: 0 }, { transform: 'scale(.92) rotate(2deg)', filter: 'brightness(1.4)', opacity: 1, offset: .55 }, { transform: 'scale(1) rotate(0)', filter: 'brightness(1)', opacity: 1 }], { duration: 330, easing: 'cubic-bezier(.2,.7,.2,1)' });
  ui['kill-banner'].classList.add('visible');
  tone(520 + Math.min(state.streak, 4) * 140, 0.18, 0.12, 'sine', 360);
  if (combo || headshot) announce(combo || 'headshot');
  feed(enemy, headshot);
  if (enemy.role === 'boss') {
    spawnPickup('medkit', enemy.root.position.x - 0.7, enemy.root.position.z);
    spawnPickup('boost', enemy.root.position.x + 0.7, enemy.root.position.z);
  } else {
    const roll = Math.random();
    if (roll < 0.2) spawnPickup('medkit', enemy.root.position.x, enemy.root.position.z);
    else if (roll < 0.36 && !weapons[state.weapon].melee) spawnPickup('ammo', enemy.root.position.x, enemy.root.position.z);
    else if (roll > 0.92) spawnPickup('boost', enemy.root.position.x, enemy.root.position.z);
  }
  hud();
}
export function meleeAttack(heavy = false) {
  const spec = weapons[state.weapon];
  if (!spec.melee || state.mode !== 'playing' || state.waveBreak > 0 || state.dodgeTime > 0 || state.cooldown > 0 || meleeSwing) return false;
  state.aiming = false;
  state.cooldown = heavy ? spec.heavyInterval : spec.interval;
  lightDirection *= -1;
  state.meleeAttempts++;
  meleeSwing = {
    weapon: state.weapon, heavy, direction: lightDirection,
    elapsed: 0, duration: state.cooldown,
    impact: heavy ? spec.heavyWindup : spec.windup,
    active: heavy ? spec.heavyActive : spec.active,
    hit: false, lunged: false
  };
  meleeFeedback(heavy ? '重击' : '轻击');
  swipeSound(heavy, state.weapon === 'shovel', (heavy ? spec.heavyWindup : spec.windup) * 0.55);
  return true;
}
function updateMelee(dt) {
  if (!meleeSwing) return;
  const swing = meleeSwing;
  swing.elapsed += dt;
  const spec = weapons[swing.weapon];
  if (!swing.lunged && swing.elapsed >= swing.impact) {
    swing.lunged = true;
    const lunge = swing.heavy ? spec.heavyLunge : spec.lunge;
    move(camera.position, -Math.sin(state.yaw) * lunge, -Math.cos(state.yaw) * lunge, 0.38);
    camera.updateMatrixWorld(true);
  }
  if (!swing.hit && swing.elapsed >= swing.impact && swing.elapsed <= swing.impact + swing.active) {
    scene.updateMatrixWorld(true);
    ray.far = spec.range;
    let hit;
    for (const offset of [0, -0.035, 0.035, -0.07, 0.07]) {
      const spread = offset / 0.07 * spec.arc;
      ray.setFromCamera(new THREE.Vector2(spread, swing.heavy && swing.weapon === 'shovel' ? -0.035 : 0), camera);
      const candidate = ray.intersectObjects([...blockers, ...targets], false)[0];
      if (!hit) hit = candidate;
      if (candidate?.object.userData.enemy) { hit = candidate; break; }
    }
    if (hit) {
      swing.hit = true;
      const enemy = hit.object.userData.enemy;
      const headshot = Boolean(hit.object.userData.head);
      if (enemy) {
        state.meleeHits++;
        impactKick = swing.heavy ? 0.085 : 0.05;
        hitStop = swing.heavy ? spec.heavyHitStop : spec.hitStop;
        cameraShake = swing.heavy ? 0.008 : 0.004;
        viewKick.pitch += swing.heavy ? 0.052 : 0.026;
        viewKick.yaw += swing.direction * (swing.heavy ? 0.024 : 0.012);
        viewKick.roll += swing.direction * (swing.heavy ? 0.038 : 0.018);
        viewKick.fov += swing.heavy ? 2.4 : 1.2;
        damageEnemy(enemy, (swing.heavy ? spec.heavyDamage : spec.damage) * (headshot ? 2 : 1) * (state.boostTime > 0 ? 1.25 : 1), headshot, true);
      } else {
        impactKick = 0.025;
        viewKick.pitch += 0.012;
      }
      meleeFeedback(enemy ? headshot ? '爆头命中' : swing.heavy ? '重击命中' : '轻击命中' : '击中掩体');
      spark(hit.point, headshot);
      meleeImpactSound(swing.heavy, headshot, !enemy);
    }
  }
  if (!swing.hit && swing.elapsed > swing.impact + swing.active) {
    swing.hit = true;
    meleeFeedback('落空 · 注意距离');
  }
  if (swing.elapsed >= swing.duration) {
    meleeSwing = null;
    meleeTrail.visible = false;
  }
}
function updateMeleeVisual() {
  const model = gunModels[state.weapon];
  if (!model?.userData.hand) return;
  let windup = 0, strike = 0;
  const heavy = meleeSwing?.heavy;
  const direction = meleeSwing?.direction || 1;
  const shovel = state.weapon === 'shovel';
  if (meleeSwing) {
    const { elapsed, impact, active, duration } = meleeSwing;
    if (elapsed < impact) {
      const p = Math.min(1, elapsed / impact);
      windup = 1 - Math.pow(1 - p, 3);
    } else if (elapsed <= impact + active) {
      windup = 1;
      const p = Math.min(1, (elapsed - impact) / active);
      strike = 1 - Math.pow(1 - p, 3);
    } else {
      const p = Math.min(1, (elapsed - impact - active) / (duration - impact - active));
      strike = 1 - p * p * (3 - 2 * p);
    }
    const trailP = THREE.MathUtils.clamp((elapsed - impact + 0.012) / (active + 0.05), 0, 1);
    meleeTrail.visible = elapsed >= impact - 0.012 && elapsed <= impact + active + 0.05;
    meleeTrailMaterial.opacity = meleeTrail.visible ? Math.sin(trailP * Math.PI) * (heavy ? 0.48 : 0.32) : 0;
    meleeTrail.rotation.z = direction * (-1.15 + trailP * 2.3);
    meleeTrail.rotation.x = shovel && heavy ? -0.28 : 0;
    meleeTrail.position.x = -direction * 0.08;
    meleeTrail.scale.setScalar((heavy ? 1.28 : 1) * (shovel ? 1.12 : 1));
  } else meleeTrail.visible = false;
  const idle = shovel ? [0.37, -0.32, -0.76, 0, 0, 0] : [0.36, -0.3, -0.72, 0, 0, 0];
  let anticipate, slash;
  if (shovel && heavy) {
    anticipate = [0.06, 0.4, 0.14, 1, 0.16, -0.3];
    slash = [-0.1, -0.34, -0.5, -1.45, -0.2, 0.12];
  } else if (heavy) {
    anticipate = [0.04, 0.28, 0.1, 0.7, 0.12, -0.25];
    slash = [-0.16, -0.2, -0.42, -1.15, -0.25, 0.18];
  } else if (shovel) {
    anticipate = [0.16, 0.12, 0.1, 0.28, 0.35, 0.48];
    slash = [-0.46, -0.12, -0.34, -0.5, -0.95, -0.8];
  } else {
    anticipate = [0.12, 0.06, 0.08, 0.12, 0.28, 0.38];
    slash = [-0.5, -0.04, -0.28, -0.22, -1.05, -0.9];
  }
  const pose = idle.map((value, index) => value + windup * anticipate[index] * (index === 0 || index >= 4 ? direction : 1) + strike * slash[index] * (index === 0 || index >= 4 ? direction : 1));
  gun.position.set(pose[0], pose[1], pose[2] + impactKick);
  gun.rotation.set(pose[3], pose[4], pose[5]);
  model.userData.hand.rotation.x = -windup * 0.08 + strike * 0.12;
  model.userData.support.rotation.x = windup * 0.12 - strike * 0.16;
  return { windup, strike, heavy, direction, shovel };
}
function decayMeleeFeedback(dt) {
  const damping = Math.exp(-dt * 18);
  viewKick.pitch *= damping;
  viewKick.yaw *= damping;
  viewKick.roll *= damping;
  viewKick.fov *= Math.exp(-dt * 13);
  cameraShake *= Math.exp(-dt * 24);
  impactKick = Math.max(0, impactKick - dt * 0.5);
}
function applyViewFeedback(dt, pose) {
  cameraShakeTime += dt;
  let swingPitch = 0, swingYaw = 0, swingRoll = 0;
  if (pose) {
    const heavy = pose.heavy;
    swingPitch = pose.windup * (heavy ? 0.045 : 0.022) - pose.strike * (heavy ? 0.075 : 0.038);
    swingYaw = pose.direction * pose.strike * (heavy ? 0.055 : 0.032);
    swingRoll = pose.direction * (pose.strike * (heavy ? 0.032 : 0.018) - pose.windup * (heavy ? 0.018 : 0.008));
  }
  const shakePitch = Math.sin(cameraShakeTime * 97) * cameraShake;
  const shakeYaw = Math.cos(cameraShakeTime * 83) * cameraShake * 0.7;
  camera.rotation.set(
    state.pitch + viewKick.pitch + swingPitch + shakePitch,
    state.yaw + viewKick.yaw + swingYaw + shakeYaw,
    viewKick.roll + swingRoll
  );
  const baseFov = state.dodgeTime > 0 ? 84 : state.aiming ? 55 : state.sprinting ? 82 : 76;
  const ease = 1 - Math.exp(-dt * 15);
  camera.fov = THREE.MathUtils.lerp(camera.fov, baseFov + viewKick.fov, ease);
  camera.updateProjectionMatrix();
}
export function fire() {
  if (weapons[state.weapon].melee) return meleeAttack(false);
  if (state.mode !== 'playing' || state.waveBreak > 0 || state.reload > 0 || state.cooldown > 0 || state.sprinting || state.dodgeTime > 0) return false;
  if (state.mags[state.weapon] <= 0) { state.cooldown = 0.3; tone(130, 0.025, 0.045, 'square', 60); return false; }
  const spec = weapons[state.weapon];
  state.mags[state.weapon]--;
  state.shots++;
  state.cooldown = spec.interval;
  muzzleTime = 0.045;
  recoilVisual = Math.min(0.1, recoilVisual + 0.044);
  shotSound();
  const spread = spec.spread * (state.aiming ? 0.17 : 1) * (1 + bloom * 0.1) * (keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD') ? 1.65 : 1);
  camera.updateMatrixWorld(true);
  ray.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread), camera);
  ray.far = 100;
  scene.updateMatrixWorld(true);
  const hits = ray.intersectObjects([...blockers, ...targets], false);
  const end = ray.ray.origin.clone().addScaledVector(ray.ray.direction, 80);
  if (hits.length) {
    const hit = hits[0];
    end.copy(hit.point);
    const enemy = hit.object.userData.enemy;
    if (enemy) {
      state.hits++;
      const headshot = Boolean(hit.object.userData.head);
      damageEnemy(enemy, spec.damage * (headshot ? 4 : 1) * (state.boostTime > 0 ? 1.25 : 1), headshot);
      spark(hit.point, headshot);
    } else spark(hit.point);
  }
  tracer(gun.localToWorld(new THREE.Vector3(0, 0.02, -0.85)), end, 0xffd6a0);
  bloom = Math.min(14, bloom + 1.3);
  state.pitch = THREE.MathUtils.clamp(state.pitch + spec.recoil * (state.aiming ? 0.6 : 1), -1.4, 1.4);
  state.yaw += (Math.random() - 0.5) * spec.recoil * 0.34;
  hud();
  return true;
}
function hitPlayer(amount) {
  if (state.invulnerable > 0) {
    if (!state.dodgeRewarded) {
      state.dodgeRewarded = true;
      state.perfectDodges++;
      addScore(25);
      meleeFeedback('完美闪避 · +25');
      tone(1180, 0.1, 0.07, 'sine', 1680);
    }
    return;
  }
  state.hp = Math.max(0, state.hp - amount);
  damageTime = 0.38;
  tone(80, 0.1, 0.15, 'triangle', 40);
  if (state.hp <= 0) finish(false);
}
export function dodge() {
  if (state.mode !== 'playing' || state.dodgeCooldown > 0 || state.reload > 0) return false;
  let forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
  let side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  if (!forward && !side) forward = -1;
  const length = Math.hypot(forward, side) || 1;
  forward /= length; side /= length;
  state.dodgeX = (-Math.sin(state.yaw) * forward + Math.cos(state.yaw) * side) * 13;
  state.dodgeZ = (-Math.cos(state.yaw) * forward - Math.sin(state.yaw) * side) * 13;
  state.dodgeTime = 0.22;
  state.dodgeCooldown = 3;
  state.invulnerable = 0.3;
  state.dodgeRewarded = false;
  state.sprinting = false;
  state.aiming = false;
  state.firing = false;
  meleeSwing = null;
  state.cooldown = Math.max(state.cooldown, 0.35);
  resetMeleeFeedback();
  heavyHeld = false;
  meleeFeedback('战术闪避');
  tone(240, 0.13, 0.08, 'sawtooth', 90);
  hud();
  return true;
}
function clearInput() {
  keys.clear();
  state.firing = false;
  state.aiming = false;
  state.sprinting = false;
  state.dodgeTime = 0;
  state.invulnerable = 0;
  state.dodgeX = state.dodgeZ = 0;
  state.dodgeRewarded = false;
  heavyHeld = false;
}
export function setActive(value) {
  active = Boolean(value);
  if (!active && state.mode !== 'menu') backToMenu();
}
function pauseGame() {
  if (state.mode !== 'playing') return;
  state.mode = 'paused';
  clearInput();
  stopVoice();
  ui.pause.hidden = false;
  document.body.classList.remove('playing');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
async function lockPointer() {
  try {
    await canvas.requestPointerLock();
    return document.pointerLockElement === canvas;
  } catch {
    $('status').textContent = '鼠标锁定被浏览器阻止，请在桌面浏览器中打开并再次点击进入。';
    document.querySelector('#pause .panel p').textContent = '鼠标锁定未成功，请稍候再次点击继续，或在桌面 Chrome / Edge 中打开。';
    return false;
  }
}
export function startGame(options = {}) {
  const chosen = state.weapon;
  const startingWave = Math.max(1, Math.floor(Number(options.wave) || 1));
  const recordAtStart = loadBest();
  Object.assign(state, { mode: 'playing', wave: startingWave, waveGoal: waveGoal(), waveKills: 0, waveBreak: 0, hp: 100, kills: 0, headshots: 0, shots: 0, hits: 0, meleeAttempts: 0, meleeHits: 0, score: 0, bestScore: recordAtStart, recordAtStart, newRecord: false, boostTime: 0, dodgeCooldown: 0, dodgeTime: 0, dodgeX: 0, dodgeZ: 0, dodgeRewarded: false, invulnerable: 0, perfectDodges: 0, time: state.modeType === 'endless' ? 120 : 180, elapsed: 0, streak: 0, lastKill: -10, reload: 0, cooldown: 0, mags: weapons[chosen].melee ? {} : { [chosen]: 30 }, reserves: weapons[chosen].melee ? {} : { [chosen]: 180 }, yaw: 0, pitch: 0, velocityY: 0, onGround: true });
  clearInput();
  meleeSwing = null;
  resetMeleeFeedback();
  stopVoice();
  clearPickups();
  resetEnemies();
  clearEffects();
  camera.position.set(0, 1.68, state.map === 'newyear' ? 24 : 19);
  camera.rotation.set(0, 0, 0);
  camera.fov = 76;
  camera.updateProjectionMatrix();
  gun.position.set(0.28, -0.29, -0.52);
  gun.rotation.set(0, 0, 0);
  document.querySelector('#pause .panel p').textContent = '战场已暂停。准备好后继续。';
  recoilVisual = bloom = markerTime = bannerTime = damageTime = muzzleTime = impactKick = feedbackTime = 0;
  lightDirection = 1;
  $('melee-feedback').textContent = '';
  $('kill-badge').getAnimations().forEach(animation => animation.cancel());
  ui['kill-banner'].classList.remove('visible');
  ui.feed.replaceChildren();
  ui.menu.hidden = true;
  ui.pause.hidden = true;
  ui.result.hidden = true;
  ui.hud.hidden = false;
  ui['session-tip'].style.opacity = '1';
  document.body.classList.add('playing');
  equip(chosen);
}
function finish(won) {
  if (state.mode !== 'playing') return;
  state.mode = won ? 'won' : 'lost';
  clearInput();
  meleeSwing = null;
  resetMeleeFeedback();
  document.body.classList.remove('playing');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  state.bestScore = Math.max(state.bestScore, state.score);
  state.newRecord = state.score > state.recordAtStart;
  const recordSaved = saveBest();
  $('result-tag').textContent = state.newRecord ? 'NEW HIGH SCORE' : won ? 'MISSION COMPLETE' : 'MISSION FAILED';
  $('result-title').textContent = state.modeType === 'endless' ? '无尽挑战结束' : won ? state.map === 'newyear' ? '三波挑战完成' : '区域已肃清' : state.hp <= 0 ? '本次行动结束' : '任务时间耗尽';
  const progress = state.modeType === 'endless' ? `坚持到第 ${state.wave} 波 · 累计 ${state.kills} 击杀 · 完美闪避 ${state.perfectDodges} 次。` : state.map === 'newyear' ? `第 ${state.wave} / 3 波 · 累计 ${state.kills} / 18 击杀。` : '';
  $('result-description').textContent = `${weapons[state.weapon].name} · ${progress}${state.newRecord ? recordSaved ? '新纪录已保存。' : '本次刷新前保持新纪录。' : won ? `用时 ${Math.floor(state.elapsed)} 秒。返回菜单可换武器挑战。` : state.map === 'newyear' ? '观察抬刀，后撤躲击，再前进反击。' : '利用掩体，短点射并优先瞄准头部。'}`;
  ui['result-score'].textContent = state.score.toLocaleString('zh-CN');
  $('result-kills').textContent = state.kills;
  $('result-headshots').textContent = state.headshots;
  const attempts = state.shots + state.meleeAttempts;
  $('result-accuracy').textContent = `${attempts ? Math.round((state.hits + state.meleeHits) / attempts * 100) : 0}%`;
  ui.result.hidden = false;
}
async function enter(reset) {
  const locked = await lockPointer();
  if (!locked) return;
  enableAudio().catch(() => { $('status').textContent = '声音初始化失败，仍可进行无声训练。'; });
  if (reset) startGame();
  else {
    state.mode = 'playing';
    clearInput();
    ui.pause.hidden = true;
    document.body.classList.add('playing');
  }
}
startButton.addEventListener('click', () => enter(true));
$('resume').addEventListener('click', () => enter(false));
$('restart').addEventListener('click', () => enter(true));
$('play-again').addEventListener('click', () => enter(true));
function backToMenu() {
  state.mode = 'menu';
  clearInput();
  meleeSwing = null;
  resetMeleeFeedback();
  stopVoice();
  clearEffects();
  bannerTime = feedbackTime = 0;
  state.wave = 1;
  state.waveKills = state.waveBreak = 0;
  $('wave-countdown').hidden = true;
  ui['kill-banner'].classList.remove('visible');
  ui.result.hidden = true;
  ui.pause.hidden = true;
  ui.hud.hidden = true;
  ui.menu.hidden = false;
  document.body.classList.remove('playing');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  resetEnemies();
  updateMenuCopy();
}
$('back-menu').addEventListener('click', backToMenu);
$('pause-menu').addEventListener('click', backToMenu);
document.querySelectorAll('[data-map]').forEach(button => button.addEventListener('click', () => selectMap(button.dataset.map)));
document.querySelectorAll('[data-game-mode]').forEach(button => button.addEventListener('click', () => selectGameMode(button.dataset.gameMode)));
document.querySelectorAll('[data-difficulty]').forEach(button => button.addEventListener('click', () => selectDifficulty(button.dataset.difficulty)));
document.querySelectorAll('.weapon-card').forEach(button => button.addEventListener('click', () => equip(button.dataset.weapon)));
document.querySelectorAll('.audio-open').forEach(button => button.addEventListener('click', () => { pauseGame(); $('audio-dialog').showModal(); }));
$('audio-dialog').addEventListener('close', stopVoice);
$('sensitivity').addEventListener('input', e => { sensitivity = Number(e.target.value); });
$('volume').addEventListener('input', e => { if (masterGain) masterGain.gain.value = Number(e.target.value); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (state.mode !== 'playing') return;
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyQ', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'ShiftLeft', 'ShiftRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyR') reload();
  if (e.code === 'KeyQ') dodge();
  if (e.code === 'Space' && state.onGround) { state.velocityY = 5.3; state.onGround = false; }
  if (e.code === 'Escape') pauseGame();
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('mousedown', e => {
  if (state.mode !== 'playing' || document.pointerLockElement !== canvas) return;
  if (e.button === 0) state.firing = true;
  if (e.button === 2 && state.reload <= 0) {
    if (weapons[state.weapon].melee) heavyHeld = true;
    else state.aiming = true;
  }
});
window.addEventListener('mouseup', e => { if (e.button === 0) state.firing = false; if (e.button === 2) { state.aiming = false; heavyHeld = false; } });
window.addEventListener('mousemove', e => {
  if (state.mode !== 'playing' || document.pointerLockElement !== canvas) return;
  const speed = 0.0017 * sensitivity * (state.aiming ? 0.6 : 1);
  state.yaw -= e.movementX * speed;
  state.pitch = THREE.MathUtils.clamp(state.pitch - e.movementY * speed, -1.4, 1.4);
});
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pauseGame(); });
window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function updateKnifeEnemy(enemy, dt, distance, visible) {
  const position = enemy.root.position;
  enemy.repath -= dt;
  if (enemy.charge) {
    const charge = enemy.charge;
    charge.elapsed += dt;
    const windup = Math.min(1, charge.elapsed / 0.68);
    enemy.chargeRing.visible = true;
    enemy.chargeRing.material.opacity = 0.35 + windup * 0.55;
    enemy.chargeRing.scale.setScalar(0.8 + windup * 0.45);
    enemy.blade.rotation.x = -windup * 1.45;
    if (charge.elapsed < 0.68) return;
    if (!charge.started) {
      charge.started = true;
      tone(110, 0.22, 0.09, 'sawtooth', 55);
    }
    move(position, charge.dx * 10 * dt, charge.dz * 10 * dt, 0.55);
    const currentDistance = Math.hypot(camera.position.x - position.x, camera.position.z - position.z);
    if (!charge.hit && currentDistance < 2.25 && camera.position.y < 2.65) {
      charge.hit = true;
      hitPlayer(enemy.attackDamage);
    }
    if (charge.elapsed >= 1.18) {
      enemy.charge = null;
      enemy.chargeRing.visible = false;
      enemy.blade.rotation.x = 0;
    }
    return;
  }
  if (enemy.role === 'boss' && visible && distance > 3.3 && distance < 10 && enemy.cooldown <= 0) {
    enemy.charge = { elapsed: 0, hit: false, started: false, dx: (camera.position.x - position.x) / distance, dz: (camera.position.z - position.z) / distance };
    enemy.cooldown = 4.2;
    tone(260, 0.16, 0.05, 'square', 160);
    return;
  }
  if (enemy.strike) {
    enemy.strike.elapsed += dt;
    const strike = enemy.strike;
    enemy.blade.rotation.x = -Math.sin(Math.min(1, strike.elapsed / 0.7) * Math.PI) * 1.8;
    if (!strike.hit && strike.elapsed >= enemy.attackWindup) {
      strike.hit = true;
      const facing = Math.cos(enemy.root.rotation.y - strike.yaw) > 0.75;
      if (visible && facing && distance < 2.15 && camera.position.y < 2.65) hitPlayer(enemy.attackDamage);
      tone(180, 0.13, 0.035, 'triangle', 60);
    }
    if (strike.elapsed >= 0.95) { enemy.strike = null; enemy.blade.rotation.x = 0; }
    return;
  }
  if (visible && distance <= 1.95 && enemy.cooldown <= 0) {
    enemy.strike = { elapsed: 0, hit: false, yaw: enemy.root.rotation.y };
    enemy.cooldown = 1.5 + enemy.index * 0.07;
    return;
  }
  if (distance < 1.55) return;
  let goal = camera.position;
  if (!clearWalk(position, camera.position)) {
    if (enemy.repath <= 0) {
      enemy.path = navigationRoute(position, camera.position);
      enemy.repath = 0.7 + enemy.index * 0.04;
    }
    while (enemy.path.length && Math.hypot(enemy.path[0].x - position.x, enemy.path[0].z - position.z) < 0.25) enemy.path.shift();
    goal = enemy.path[0];
    if (!goal) return;
  }
  const dx = goal.x - position.x, dz = goal.z - position.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return;
  const step = Math.min(length, enemy.moveSpeed * dt);
  move(position, dx / length * step, dz / length * step, 0.43);
  for (const other of enemies) {
    if (other === enemy || !other.alive) continue;
    const sx = position.x - other.root.position.x, sz = position.z - other.root.position.z;
    const spacing = Math.hypot(sx, sz);
    if (spacing > 0.01 && spacing < 0.85) move(position, sx / spacing * dt, sz / spacing * dt, 0.43);
  }
  for (let i = 0; i < enemy.legs.length; i++) enemy.legs[i].rotation.x = Math.sin(state.elapsed * 10 + i * Math.PI + enemy.phase) * 0.35;
}
function updateEnemies(dt) {
  for (const enemy of enemies) {
    if (!enemy.alive) {
      enemy.death += dt;
      enemy.root.rotation.x = 0;
      enemy.root.rotation.z = -enemy.deathSide * Math.min(Math.PI / 2, enemy.death * 5);
      enemy.root.position.y = Math.min(0.2, enemy.death * 0.7);
      if (enemy.death > 3.5) enemy.root.visible = false;
      continue;
    }
    enemy.root.position.y = 0;
    enemy.flinch = Math.max(0, enemy.flinch - dt);
    const flinch = enemy.flinch > 0 ? Math.min(1, enemy.flinch / 0.06) : 0;
    enemy.root.rotation.x = -0.22 * flinch;
    enemy.root.rotation.z = enemy.deathSide * 0.12 * flinch;
    enemy.cooldown -= dt;
    enemy.flash = Math.max(0, enemy.flash - dt);
    enemy.muzzle.visible = enemy.flash > 0;
    const deltaX = camera.position.x - enemy.root.position.x;
    const deltaZ = camera.position.z - enemy.root.position.z;
    const distance = Math.hypot(deltaX, deltaZ);
    enemy.root.rotation.y = Math.atan2(deltaX, deltaZ);
    tempVector.set(enemy.root.position.x, 1.45, enemy.root.position.z);
    direction.copy(camera.position).sub(tempVector).normalize();
    sight.set(tempVector, direction);
    sight.far = Math.max(0.1, tempVector.distanceTo(camera.position) - 0.2);
    const visible = sight.intersectObjects(blockers, false).length === 0;
    if (state.map === 'newyear') {
      updateKnifeEnemy(enemy, dt, distance, visible);
      if (state.mode !== 'playing') return;
      continue;
    }
    const advance = distance > 11 || !visible ? 1 : distance < 5 ? -0.6 : 0;
    const strafe = Math.sin(state.elapsed * 1.2 + enemy.phase) * (visible ? 0.65 : 0.3);
    const speed = enemy.moveSpeed * 0.58;
    if (distance > 1) {
      const dx = (deltaX / distance * advance + deltaZ / distance * strafe) * speed * dt;
      const dz = (deltaZ / distance * advance - deltaX / distance * strafe) * speed * dt;
      move(enemy.root.position, dx, dz, 0.43);
      for (let i = 0; i < enemy.legs.length; i++) enemy.legs[i].rotation.x = Math.sin(state.elapsed * 8 + i * Math.PI + enemy.phase) * 0.25;
    }
    if (visible && distance < 35 && enemy.cooldown <= 0) {
      enemy.cooldown = (0.95 + Math.random() * 0.65) * difficulties[state.difficulty].enemyCooldown;
      enemy.flash = 0.07;
      const origin = enemy.root.localToWorld(new THREE.Vector3(0.2, 1.04, 0.78));
      const miss = Math.random() > (state.sprinting ? 0.3 : distance > 20 ? 0.42 : 0.62);
      const end = camera.position.clone();
      if (miss) end.add(new THREE.Vector3((Math.random() - 0.5) * 3, 1, 0));
      tracer(origin, end, 0xe5ac6d);
      shotSound(true);
      if (!miss) hitPlayer(enemy.attackDamage);
      if (state.mode !== 'playing') return;
    }
  }
}
function nextWave() {
  state.wave++;
  state.waveKills = 0;
  state.waveBreak = 0;
  state.streak = 0;
  state.lastKill = -10;
  state.cooldown = state.reload = 0;
  clearInput();
  meleeSwing = null;
  resetMeleeFeedback();
  resetEnemies();
  clearEffects();
  camera.position.set(0, 1.68, state.map === 'newyear' ? 24 : 19);
  state.yaw = state.pitch = state.velocityY = 0;
  state.onGround = true;
  camera.rotation.set(0, 0, 0);
  bannerTime = markerTime = feedbackTime = impactKick = 0;
  ui.feed.replaceChildren();
  tone(640, 0.2, 0.08, 'sine', 920);
}
export function update(dt) {
  if (state.mode !== 'playing') return;
  if (hitStop > 0) {
    hitStop = Math.max(0, hitStop - dt);
    const pose = weapons[state.weapon].melee ? updateMeleeVisual() : null;
    applyViewFeedback(dt, pose);
    return;
  }
  state.elapsed += dt;
  if (state.waveBreak > 0) {
    state.waveBreak = Math.max(0, state.waveBreak - dt);
    if (state.waveBreak === 0) nextWave();
  } else if (state.waveKills < state.waveGoal) state.time = Math.max(0, state.time - dt);
  if (state.time <= 0) { hud(); finish(false); return; }
  state.cooldown = Math.max(0, state.cooldown - dt);
  state.dodgeCooldown = Math.max(0, state.dodgeCooldown - dt);
  state.dodgeTime = Math.max(0, state.dodgeTime - dt);
  state.invulnerable = Math.max(0, state.invulnerable - dt);
  state.boostTime = Math.max(0, state.boostTime - dt);
  if (state.reload > 0) {
    state.reload -= dt;
    if (state.reload <= 0) {
      state.reload = 0;
      const add = Math.min(30 - state.mags[state.weapon], state.reserves[state.weapon]);
      state.mags[state.weapon] += add;
      state.reserves[state.weapon] -= add;
      tone(240, 0.09, 0.08, 'triangle', 480);
    }
  }
  decayMeleeFeedback(dt);
  let forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
  let side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  let magnitude = Math.hypot(forward, side);
  if (magnitude) { forward /= magnitude; side /= magnitude; }
  state.sprinting = state.dodgeTime <= 0 && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && forward > 0 && !state.aiming && state.reload <= 0;
  if (state.dodgeTime > 0) {
    move(camera.position, state.dodgeX * dt, state.dodgeZ * dt, 0.38);
    magnitude = 1;
  } else {
    const speed = state.sprinting ? 7 : state.aiming ? 2.6 : 4.5;
    move(camera.position, (-Math.sin(state.yaw) * forward + Math.cos(state.yaw) * side) * speed * dt, (-Math.cos(state.yaw) * forward - Math.sin(state.yaw) * side) * speed * dt, 0.38);
  }
  state.velocityY -= 15 * dt;
  camera.position.y += state.velocityY * dt;
  if (camera.position.y <= 1.68) { camera.position.y = 1.68; state.velocityY = 0; state.onGround = true; }
  camera.rotation.set(state.pitch, state.yaw, 0);
  updateMelee(dt);
  if (heavyHeld && weapons[state.weapon].melee) meleeAttack(true);
  else if (state.firing) fire();
  if (hitStop <= 0) updateEnemies(dt);
  if (state.mode !== 'playing') { hud(); return; }
  walkTime += dt * (magnitude ? state.sprinting ? 15 : 10 : 0.8);
  recoilVisual = Math.max(0, recoilVisual - dt * 0.42);
  bloom = Math.max(0, bloom - dt * 6);
  muzzleTime = Math.max(0, muzzleTime - dt);
  markerTime = Math.max(0, markerTime - dt);
  bannerTime = Math.max(0, bannerTime - dt);
  damageTime = Math.max(0, damageTime - dt);
  feedbackTime = Math.max(0, feedbackTime - dt);
  $('melee-feedback').style.opacity = feedbackTime > 0 ? '1' : '0';
  updatePickups(dt);
  for (const muzzle of Object.values(muzzleMeshes)) muzzle.visible = muzzleTime > 0;
  let meleePose = null;
  if (weapons[state.weapon].melee) {
    meleePose = updateMeleeVisual();
  } else {
    const aim = state.aiming ? 1 : 0;
    const ease = 1 - Math.exp(-dt * 15);
    gun.position.x = THREE.MathUtils.lerp(gun.position.x, 0.28 * (1 - aim), ease);
    gun.position.y = THREE.MathUtils.lerp(gun.position.y, -0.29 + aim * 0.13 - (state.reload > 0 ? Math.sin(state.reload / weapons[state.weapon].reload * Math.PI) * 0.22 : 0), ease);
    gun.position.z = -0.52 + recoilVisual;
    gun.rotation.x = recoilVisual * 0.9 + (state.reload > 0 ? -0.35 : 0) + (state.sprinting ? -0.22 : 0);
    gun.rotation.z = state.reload > 0 ? -0.45 : state.sprinting ? -0.2 : 0;
    gun.rotation.y = 0;
  }
  if (magnitude && !state.aiming) { gun.position.x += Math.sin(walkTime) * 0.003; gun.position.y += Math.cos(walkTime * 2) * 0.004; }
  applyViewFeedback(dt, meleePose);
  ui.crosshair.style.setProperty('--gap', `${state.aiming ? 4 : 7 + bloom * 1.2 + (magnitude ? 3 : 0)}px`);
  ui.crosshair.style.opacity = state.sprinting ? '0.3' : '0.9';
  ui.hitmarker.style.opacity = markerTime > 0 ? '1' : '0';
  ui['kill-banner'].classList.toggle('visible', bannerTime > 0);
  ui['damage-flash'].style.opacity = damageTime / 0.38;
  ui['session-tip'].style.opacity = state.elapsed > 5 ? '0' : '1';
  for (const row of ui.feed.children) if (Number(row.dataset.expires) < state.elapsed) row.remove();
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.life -= dt;
    if (e.velocity) { e.mesh.position.addScaledVector(e.velocity, dt); e.velocity.y -= dt * 6; }
    if (e.mesh.material.transparent) e.mesh.material.opacity = Math.max(0, e.life / e.max) * 0.65;
    if (e.life <= 0) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); effects.splice(i, 1); }
  }
  if (state.mode === 'playing' && state.waveKills === state.waveGoal && state.waveBreak === 0) {
    if (state.modeType === 'endless' || (state.map === 'newyear' && state.wave < 3)) {
      state.waveBreak = state.modeType === 'endless' ? 4 : 3;
      state.hp = Math.min(100, state.hp + (state.modeType === 'endless' ? 20 : 25));
      state.time = Math.min(180, state.time + 30);
      clearInput();
      meleeSwing = null;
      resetMeleeFeedback();
      tone(520, 0.25, 0.09, 'sine', 780);
    } else if (state.elapsed - state.lastKill > 1.1) finish(true);
  }
  hud();
}
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!active) {
    requestAnimationFrame(frame);
    return;
  }
  if (state.mode === 'menu') {
    camera.position.set(18 + Math.sin(now * 0.00008) * 2, 11, 24);
    camera.lookAt(-2, 1.3, -6);
    gun.visible = false;
  } else {
    gun.visible = true;
    update(dt);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
selectMap('newyear');
$('status').textContent = '准备就绪 · 推荐桌面 Chrome / Edge，键盘与鼠标操作';
startButton.disabled = false;
requestAnimationFrame(frame);
window.addEventListener('error', event => {
  if (event.target !== window) return;
  $('fatal').hidden = false;
  $('fatal').textContent = `运行遇到错误：${event.message}。请刷新页面重试。`;
});
