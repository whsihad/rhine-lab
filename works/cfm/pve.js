import * as THREE from './vendor/three.module.js';

const host = document.getElementById('pve-app');
const root = host.shadowRoot;
const $ = (id) => root.getElementById(id);
const canvas = $('game');
const hasPointerLock = () => document.pointerLockElement === canvas || document.pointerLockElement === host;
const startButton = $('start');
startButton.disabled = true;
const ui = Object.fromEntries(['menu', 'hud', 'pause', 'upgrade', 'result', 'ammo', 'reserve', 'health', 'max-health', 'health-bar', 'wave', 'enemies-left', 'score', 'credits', 'weapon-name', 'fire-mode', 'reload-label', 'crosshair', 'hitmarker', 'kill-banner', 'kill-title', 'kill-type', 'kill-subtitle', 'damage-flash', 'feed', 'boss-bar', 'boss-name', 'boss-hp-text', 'boss-hp-bar', 'wave-banner', 'wave-kicker', 'wave-title', 'wave-subtitle', 'pickup-notice', 'upgrade-summary', 'upgrade-title', 'upgrade-credits', 'next-wave', 'result-tag', 'result-title', 'result-description', 'result-rank', 'result-score', 'result-kills', 'result-headshots', 'result-accuracy'].map(id => [id, $(id)]));

const baseWeapons = {
  ak: { name: 'AK-47', damage: 34, interval: 0.105, recoil: 0.021, spread: 0.014, reload: 2.25, mag: 30, caliber: '7.62 × 39', color: 0x8c4928 },
  m4: { name: 'M4A1', damage: 26, interval: 0.075, recoil: 0.013, spread: 0.009, reload: 1.9, mag: 30, caliber: '5.56 × 45', color: 0x283333 },
};
const upgradeDefs = {
  damage: { name: '伤害', baseCost: 300, max: 5 },
  rate: { name: '射速', baseCost: 260, max: 5 },
  magazine: { name: '弹匣', baseCost: 220, max: 5 },
  vitality: { name: '生命', baseCost: 280, max: 5 },
  speed: { name: '移速', baseCost: 200, max: 5 },
};
const enemyDefs = {
  runner: { label: '疾行者', hp: 58, speed: 3.6, radius: 0.4, scale: 0.88, damage: 10, cooldown: 0.78, range: 1.45, score: 120, credits: 45, color: 0xa95543, armor: 0x402d2a, head: 0xffad62 },
  rifle: { label: '突击兵', hp: 105, speed: 2.05, radius: 0.44, scale: 1, damage: 7, cooldown: 1.35, range: 30, score: 180, credits: 55, color: 0x657569, armor: 0x283b38, head: 0xc4ab8b },
  elite: { label: '重装兵', hp: 260, speed: 1.55, radius: 0.58, scale: 1.2, damage: 10, cooldown: 1.65, range: 34, score: 360, credits: 95, color: 0x536a73, armor: 0x21343d, head: 0xe2b37e },
  boss: { label: '区域首领', hp: 1900, speed: 1.05, radius: 1.05, scale: 1.75, damage: 13, cooldown: 1.55, range: 40, score: 3000, credits: 500, color: 0x6d4240, armor: 0x2b2529, head: 0xff7654 },
};

export const state = {
  mode: 'menu', weapon: 'ak', hp: 100, maxHp: 100, credits: 0, score: 0, kills: 0, headshots: 0, shots: 0, hits: 0,
  wave: 0, remaining: 0, elapsed: 0, waveElapsed: 0, waveClearTimer: 0, streak: 0, lastKill: -10, lastDamageAt: -10,
  reload: 0, cooldown: 0, mags: { ak: 30, m4: 30 }, reserves: { ak: 210, m4: 210 }, yaw: 0, pitch: 0, velocityY: 0, onGround: true,
  firing: false, aiming: false, sprinting: false, upgrades: { damage: 0, rate: 0, magazine: 0, vitality: 0, speed: 0 }, pickupNotice: 0,
};
export const enemies = [];
export const pickups = [];
const keys = new Set();
const blockers = [];
const obstacles = [];
const spawnPoints = [];
let targets = [];
let pendingSpawns = [];
let spawnTimer = 0;
let sensitivity = 1;
let renderer;
let active = !host.hidden;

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
renderer.toneMappingExposure = 1.08;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x82979b);
scene.fog = new THREE.Fog(0x82979b, 34, 105);
export const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.04, 150);
camera.rotation.order = 'YXZ';
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xd9edf0, 0x29312e, 2.3));
const sun = new THREE.DirectionalLight(0xffd6a1, 3.1);
sun.position.set(-20, 34, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -38;
sun.shadow.camera.right = 38;
sun.shadow.camera.top = 38;
sun.shadow.camera.bottom = -38;
sun.shadow.normalBias = 0.04;
scene.add(sun);

const materials = new Map();
function mat(color, roughness = 0.82, metalness = 0.05) {
  const key = `${color}/${roughness}/${metalness}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  return materials.get(key);
}
function box(w, h, d, color, x, y, z, parent = scene, shadows = true, material = null) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material || mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function cylinder(radius, length, color, x, y, z, parent = scene, material = null) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), material || mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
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
  ctx.font = 'bold 120px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 138);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }));
}
function cargo(x, z, w, d, color, code) {
  const h = 3.3;
  solid(w, h, d, color, x, h / 2, z);
  for (let dx = -w / 2 + 0.24; dx < w / 2; dx += 0.42) {
    box(0.045, h - 0.18, 0.06, color, x + dx, h / 2, z + d / 2 + 0.025);
    box(0.045, h - 0.18, 0.06, color, x + dx, h / 2, z - d / 2 - 0.025);
  }
  const label = sign(code, Math.min(w - 0.35, 3.4), 0.65, '#e2e8dd', `#${new THREE.Color(color).getHexString()}`);
  label.position.set(x, 2.2, z + d / 2 + 0.065);
  scene.add(label);
}
function buildArena() {
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = groundCanvas.height = 128;
  const ctx = groundCanvas.getContext('2d');
  ctx.fillStyle = '#687674';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1900; i++) {
    ctx.fillStyle = i % 2 ? '#43545122' : '#b8c2b533';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const texture = new THREE.CanvasTexture(groundCanvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(36, 36);
  texture.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshStandardMaterial({ map: texture, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  blockers.push(ground);
  solid(62, 6, 1.2, 0x46575a, 0, 3, -30);
  solid(62, 5, 1.2, 0x4b5b5c, 0, 2.5, 30);
  solid(1.2, 6, 61, 0x405257, -30, 3, 0);
  solid(1.2, 6, 61, 0x495b5e, 30, 3, 0);
  cargo(-13, 10, 6.5, 8, 0x3e6868, 'CARGO / 07');
  cargo(12, 5, 5.5, 8, 0x8a5d43, 'NORTH / 12');
  cargo(-7, -11, 8, 5, 0x526652, 'STORAGE');
  cargo(15, -15, 6, 6, 0x3f5c6a, 'QUARANTINE');
  solid(3.2, 1.25, 3.2, 0x756d59, -1, 0.625, 2);
  solid(3, 1.15, 2.2, 0x7b7764, -18, 0.575, -19);
  solid(2.4, 1.15, 2.4, 0x7b7764, 19, 0.575, 18);
  for (const x of [-5.5, 5.5]) for (let z = -25; z < 27; z += 4) box(0.12, 0.018, 2.1, 0xd7b967, x, 0.015, z, scene, false);
  for (const z of [16, -21]) box(14, 0.018, 0.14, 0xd7b967, 0, 0.016, z, scene, false);
  for (const x of [-27, 27]) for (const z of [-27, 27]) {
    cylinder(0.1, 9, 0x2d4145, x, 4.5, z);
    box(1.25, 0.2, 0.34, 0x26373c, x, 9, z);
    box(0.9, 0.05, 0.28, 0xffd994, x, 8.88, z);
  }
  for (const x of [-23, 23]) box(0.7, 0.7, 55, 0x35484d, x, 10.5, 0);
  box(47, 0.7, 0.7, 0x3b4e52, 0, 10.5, -22);
  for (const x of [-23, 23]) for (const z of [-22, 22]) box(0.6, 10.5, 0.6, 0x3b4e52, x, 5.25, z);
  const title = sign('SECTOR 07', 11, 2.3, '#ffe0a3', '#263d42');
  title.position.set(0, 3.7, -29.36);
  scene.add(title);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 9;
    const h = 9 + (i % 4) * 3;
    box(6, h, 7, 0x657a7d, x, h / 2, -45 - (i % 3) * 6);
  }
  const points = [[-26, -26], [-13, -27], [0, -27], [13, -27], [26, -26], [-27, -12], [-27, 2], [-27, 16], [27, -14], [27, 1], [27, 17], [-23, 26], [-10, 27], [4, 27], [18, 26], [26, 24]];
  for (const [x, z] of points) spawnPoints.push(new THREE.Vector3(x, 0, z));
}
buildArena();

const gun = new THREE.Group();
camera.add(gun);
const gunModels = {};
const muzzleMeshes = {};
function makeWeapon(type) {
  const group = new THREE.Group();
  const dark = 0x20292b;
  const metal = 0x455154;
  const furniture = baseWeapons[type].color;
  box(0.13, 0.15, 0.43, dark, 0, 0, 0, group);
  box(0.08, 0.045, 0.35, metal, 0, 0.09, -0.02, group);
  box(0.07, 0.17, 0.1, dark, 0, -0.14, 0.12, group).rotation.x = -0.23;
  box(0.1, 0.15, 0.3, furniture, 0, -0.015, 0.34, group);
  box(0.15, 0.12, 0.31, furniture, 0, 0, -0.32, group);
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
  box(0.12, 0.105, 0.34, 0x657260, 0.095, -0.18, 0.33, group).rotation.y = -0.14;
  box(0.11, 0.11, 0.36, 0x657260, -0.15, -0.16, -0.15, group).rotation.y = -0.5;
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

let audioContext;
let masterGain;
let noiseBuffer;
async function enableAudio() {
  if (!audioContext) {
    audioContext = new AudioContext();
    masterGain = audioContext.createGain();
    masterGain.gain.value = Number($('volume').value);
    masterGain.connect(audioContext.destination);
    noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 0.25, audioContext.sampleRate);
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
  noise.buffer = noiseBuffer;
  filter.type = 'highpass';
  filter.frequency.value = enemy ? 1500 : state.weapon === 'ak' ? 650 : 1000;
  gain.gain.setValueAtTime(enemy ? 0.07 : 0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + (enemy ? 0.09 : 0.14));
  noise.connect(filter).connect(gain).connect(masterGain);
  noise.start(now);
  noise.stop(now + 0.16);
  tone(enemy ? 95 : state.weapon === 'ak' ? 145 : 180, 0.12, enemy ? 0.05 : 0.24, 'triangle', 40);
}

let recoilVisual = 0;
let bloom = 0;
let muzzleTime = 0;
let walkTime = 0;
let markerTime = 0;
let bannerTime = 0;
let damageTime = 0;
let waveBannerTime = 0;
const effects = [];
const ray = new THREE.Raycaster();
const sight = new THREE.Raycaster();
const tempVector = new THREE.Vector3();
const direction = new THREE.Vector3();
let enemySerial = 0;

function tracer(from, to, color) {
  const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.62 });
  const line = new THREE.Line(geometry, material);
  scene.add(line);
  effects.push({ mesh: line, life: 0.075, max: 0.075 });
}
function spark(point, head = false, color = 0xe7d4a7) {
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.065), new THREE.MeshBasicMaterial({ color: head ? 0xffc473 : color }));
    mesh.position.copy(point);
    scene.add(mesh);
    effects.push({ mesh, life: 0.22, max: 0.22, velocity: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2) });
  }
}
function clearEffects() {
  for (const effect of effects) {
    scene.remove(effect.mesh);
    effect.mesh.geometry.dispose();
    effect.mesh.material.dispose();
  }
  effects.length = 0;
}
function collision(x, z, radius) {
  return obstacles.some(o => Math.abs(x - o.x) < o.halfX + radius && Math.abs(z - o.z) < o.halfZ + radius);
}
function moveBody(body, dx, dz, radius) {
  const x = body.x;
  const z = body.z;
  if (!collision(body.x + dx, body.z, radius)) body.x += dx;
  if (!collision(body.x, body.z + dz, radius)) body.z += dz;
  return Math.hypot(body.x - x, body.z - z);
}

export function getSpec() {
  const base = baseWeapons[state.weapon];
  return {
    ...base,
    damage: base.damage * (1 + state.upgrades.damage * 0.15),
    interval: base.interval / (1 + state.upgrades.rate * 0.12),
    magSize: base.mag + state.upgrades.magazine * 6,
  };
}
export function getWaveComposition(wave) {
  if (wave === 5) return ['boss', 'runner', 'runner', 'rifle', 'rifle', 'rifle'];
  if (wave === 10) return ['boss', 'elite', 'elite', 'rifle', 'rifle', 'runner', 'runner'];
  const total = 4 + wave;
  return Array.from({ length: total }, (_, i) => {
    if (wave >= 3 && i % 5 === 0) return 'elite';
    return i % 3 === 0 ? 'runner' : 'rifle';
  });
}
function disposeEnemy(enemy) {
  scene.remove(enemy.root);
  const sharedMaterials = new Set(materials.values());
  enemy.root.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material && !sharedMaterials.has(obj.material)) obj.material.dispose();
  });
}
function resetEnemies() {
  for (const enemy of enemies) disposeEnemy(enemy);
  enemies.length = 0;
  targets = [];
  for (const pickup of pickups) {
    scene.remove(pickup.root);
    pickup.root.traverse(obj => { if (obj.geometry) obj.geometry.dispose(); if (obj.material) obj.material.dispose(); });
  }
  pickups.length = 0;
  pendingSpawns = [];
  spawnTimer = 0;
}
export function spawnEnemy(type, point) {
  const def = enemyDefs[type];
  if (!def) return null;
  const root = new THREE.Group();
  root.position.set(point.x, 0, point.z);
  root.scale.setScalar(def.scale);
  scene.add(root);
  const bodyMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.78, metalness: 0.08, emissive: 0x000000 });
  const armorMat = new THREE.MeshStandardMaterial({ color: def.armor, roughness: 0.66, metalness: 0.22, emissive: 0x000000 });
  const headMat = new THREE.MeshStandardMaterial({ color: def.head, roughness: 0.7, metalness: 0.05, emissive: 0x000000 });
  const enemy = { id: ++enemySerial, type, root, hp: def.hp, maxHp: def.hp, alive: true, cooldown: 1 + Math.random(), phase: Math.random() * 6, death: 0, legs: [], parts: [], materials: [bodyMat, armorMat, headMat], flash: 0, removed: false, enraged: false };
  const power = 1 + Math.max(0, state.wave - 1) * 0.075;
  enemy.hp = enemy.maxHp = Math.round(def.hp * power * (type === 'boss' && state.wave === 10 ? 1.3 : 1));
  enemy.damage = def.damage * (1 + Math.max(0, state.wave - 1) * 0.035);
  let head;
  if (type === 'boss') {
    const torso = box(1.05, 0.92, 0.62, 0, 0, 1.45, 0, root, true, bodyMat);
    box(0.82, 0.62, 0.72, 0, 0, 1.45, 0.04, root, true, armorMat);
    head = box(0.56, 0.42, 0.5, 0, 0, 2.18, 0, root, true, headMat);
    box(0.68, 0.14, 0.56, 0, 0, 2.43, 0, root, true, armorMat);
    box(0.28, 0.28, 0.08, 0xff6b45, 0, 1.48, 0.43, root, true, new THREE.MeshStandardMaterial({ color: 0xff6b45, emissive: 0xff351f, emissiveIntensity: 1.8 }));
    for (const side of [-1, 1]) {
      box(0.46, 0.62, 0.58, 0, side * 0.76, 1.65, 0, root, true, armorMat);
      const arm = box(0.3, 0.82, 0.34, 0, side * 0.78, 1.02, 0.08, root, true, bodyMat);
      arm.rotation.x = -0.28;
      const leg = box(0.38, 0.9, 0.42, 0, side * 0.34, 0.48, 0, root, true, armorMat);
      enemy.legs.push(leg);
      enemy.parts.push(arm, leg);
    }
    box(0.24, 0.24, 0.95, 0x202a2e, 0.58, 1.25, 0.52, root);
    enemy.parts.push(torso, head);
  } else {
    const torso = box(type === 'elite' ? 0.72 : 0.58, 0.72, 0.36, 0, 0, 1.12, 0, root, true, bodyMat);
    const vest = box(type === 'elite' ? 0.68 : 0.52, 0.5, 0.42, 0, 0, 1.14, 0, root, true, armorMat);
    box(type === 'elite' ? 0.7 : 0.5, 0.08, 0.44, type === 'elite' ? 0x6bb7c1 : 0xd77c4d, 0, 1.28, 0, root);
    head = box(0.34, 0.32, 0.33, 0, 0, 1.68, 0, root, true, headMat);
    const helmet = box(0.38, 0.15, 0.37, 0, 0, 1.85, 0, root, true, armorMat);
    box(0.3, 0.1, 0.025, 0x1d2b2d, 0, 1.69, 0.18, root);
    for (const side of [-1, 1]) {
      const leg = box(type === 'elite' ? 0.26 : 0.21, 0.7, 0.27, 0, side * 0.18, 0.43, 0, root, true, armorMat);
      box(0.24, 0.17, 0.37, 0x202d2d, side * 0.18, 0.09, 0.04, root);
      const arm = box(type === 'elite' ? 0.24 : 0.17, 0.56, 0.24, 0, side * (type === 'elite' ? 0.48 : 0.39), 1.08, 0.1, root, true, bodyMat);
      arm.rotation.x = -0.55;
      enemy.legs.push(leg);
      enemy.parts.push(leg, arm);
    }
    if (type !== 'runner') box(0.11, 0.12, 0.72, 0x202b2e, 0.2, 1.05, 0.43, root);
    else for (const side of [-1, 1]) box(0.07, 0.5, 0.1, 0xd3d7c9, side * 0.43, 0.92, 0.28, root).rotation.x = -0.7;
    enemy.parts.push(torso, vest, head, helmet);
  }
  const muzzle = new THREE.Mesh(new THREE.OctahedronGeometry(type === 'boss' ? 0.18 : 0.1), new THREE.MeshBasicMaterial({ color: 0xffd797 }));
  muzzle.position.set(type === 'boss' ? 0.58 : 0.2, type === 'boss' ? 1.25 : 1.05, type === 'boss' ? 1.02 : 0.82);
  muzzle.visible = false;
  root.add(muzzle);
  enemy.muzzle = muzzle;
  enemy.flash = 0;
  for (const part of enemy.parts) {
    part.userData.enemy = enemy;
    part.userData.head = part === head || (type !== 'boss' && part === enemy.parts[enemy.parts.length - 1]);
  }
  targets.push(...enemy.parts);
  enemies.push(enemy);
  return enemy;
}
function chooseSpawnPoint() {
  const ranked = [...spawnPoints].sort((a, b) => b.distanceToSquared(camera.position) - a.distanceToSquared(camera.position));
  const point = ranked[Math.floor(Math.random() * Math.min(5, ranked.length))].clone();
  point.x += (Math.random() - 0.5) * 2;
  point.z += (Math.random() - 0.5) * 2;
  return point;
}
export function startWave(wave) {
  state.wave = wave;
  state.waveElapsed = 0;
  state.waveClearTimer = 0;
  spawnTimer = 0;
  pendingSpawns = getWaveComposition(wave).map((type, i) => ({ type, delay: i * 0.32 }));
  state.remaining = pendingSpawns.length;
  waveBannerTime = 2.4;
  ui['wave-kicker'].textContent = wave === 5 || wave === 10 ? 'BOSS INCOMING' : 'INCOMING';
  ui['wave-title'].textContent = `第 ${wave} 波`;
  ui['wave-subtitle'].textContent = wave === 5 ? '区域首领正在接近' : wave === 10 ? '最终防线' : wave < 3 ? '敌情升级' : '重装单位已出现';
  ui['wave-banner'].classList.add('visible');
  tone(wave === 5 || wave === 10 ? 110 : 260, 0.45, 0.08, 'sawtooth', wave === 5 || wave === 10 ? 55 : 180);
  updateHud();
}
function processSpawns(dt) {
  spawnTimer += dt;
  while (pendingSpawns.length && spawnTimer >= pendingSpawns[0].delay) {
    const next = pendingSpawns.shift();
    spawnEnemy(next.type, chooseSpawnPoint());
  }
  state.remaining = pendingSpawns.length + enemies.filter(enemy => enemy.alive).length;
}
function dropPickup(type, position) {
  const root = new THREE.Group();
  root.position.set(position.x, 0.35, position.z);
  const color = type === 'health' ? 0x63d6a0 : 0xffb35e;
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.5 });
  box(0.48, 0.38, 0.48, 0, 0, 0, 0, root, true, material);
  if (type === 'health') {
    box(0.26, 0.07, 0.05, 0xffffff, 0, 0, 0.265, root, false, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    box(0.07, 0.26, 0.05, 0xffffff, 0, 0, 0.265, root, false, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  } else {
    for (const x of [-0.11, 0.11]) box(0.07, 0.24, 0.05, 0x3b2c1d, x, 0, 0.265, root, false, new THREE.MeshBasicMaterial({ color: 0x3b2c1d }));
  }
  scene.add(root);
  pickups.push({ root, type, life: 24, phase: Math.random() * 6 });
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const pickup = pickups[i];
    pickup.life -= dt;
    pickup.root.rotation.y += dt * 1.8;
    pickup.root.position.y = 0.38 + Math.sin(state.elapsed * 3 + pickup.phase) * 0.09;
    const distance = Math.hypot(camera.position.x - pickup.root.position.x, camera.position.z - pickup.root.position.z);
    if (distance < 1.25) {
      if (pickup.type === 'health') {
        state.hp = Math.min(state.maxHp, state.hp + 28);
        notifyPickup('医疗包 +28 生命');
      } else {
        state.reserves[state.weapon] = Math.min(360, state.reserves[state.weapon] + 72);
        notifyPickup('弹药箱 +72 发');
      }
      tone(pickup.type === 'health' ? 620 : 480, 0.16, 0.08, 'sine', 920);
      scene.remove(pickup.root);
      pickup.root.traverse(obj => { if (obj.geometry) obj.geometry.dispose(); if (obj.material) obj.material.dispose(); });
      pickups.splice(i, 1);
    } else if (pickup.life <= 0) {
      scene.remove(pickup.root);
      pickup.root.traverse(obj => { if (obj.geometry) obj.geometry.dispose(); if (obj.material) obj.material.dispose(); });
      pickups.splice(i, 1);
    }
  }
}
function notifyPickup(text) {
  ui['pickup-notice'].textContent = text;
  state.pickupNotice = 1.6;
  ui['pickup-notice'].classList.add('visible');
}
function feed(enemy, headshot) {
  const row = document.createElement('div');
  row.className = 'feed-entry';
  row.innerHTML = `YOU / ${baseWeapons[state.weapon].name} ${headshot ? '<b>[HEADSHOT]</b>' : '›'} ${enemyDefs[enemy.type].label}`;
  row.dataset.expires = state.elapsed + 5;
  ui.feed.prepend(row);
  while (ui.feed.children.length > 4) ui.feed.lastChild.remove();
}
function showKillBanner(enemy, headshot) {
  state.streak = state.elapsed - state.lastKill <= 4 ? state.streak + 1 : 1;
  state.lastKill = state.elapsed;
  const combo = state.streak >= 4 ? 'ultra' : state.streak === 3 ? 'multi' : state.streak === 2 ? 'double' : null;
  const boss = enemy.type === 'boss';
  ui['kill-title'].textContent = boss ? 'BOSS DOWN' : combo ? { double: 'DOUBLE KILL', multi: 'MULTI KILL', ultra: 'ULTRA KILL' }[combo] : headshot ? 'HEAD SHOT' : 'ENEMY DOWN';
  ui['kill-type'].textContent = boss ? 'THREAT ELIMINATED' : headshot ? 'HEADSHOT CONFIRMED' : 'KILL CONFIRMED';
  ui['kill-subtitle'].textContent = `${state.streak > 1 ? `${state.streak} 连杀 · ` : ''}${boss ? '区域首领已清除' : headshot ? '精准爆头' : '目标已清除'}`;
  bannerTime = boss ? 2.8 : 1.7;
  ui['kill-banner'].classList.add('visible');
  tone(boss ? 180 : 520 + Math.min(state.streak, 4) * 130, boss ? 0.5 : 0.18, 0.12, 'sine', boss ? 70 : 360);
}
export function damageEnemy(enemy, amount, headshot = false) {
  if (!enemy?.alive || state.mode !== 'playing') return;
  enemy.hp -= amount;
  enemy.flash = 0.12;
  markerTime = 0.15;
  ui.hitmarker.classList.toggle('head', headshot);
  tone(headshot ? 1550 : 850, 0.065, 0.09, 'triangle', headshot ? 700 : 450);
  if (enemy.hp > 0) return;
  enemy.alive = false;
  enemy.muzzle.visible = false;
  enemy.death = 0.001;
  targets = targets.filter(part => part.userData.enemy !== enemy);
  state.kills++;
  if (headshot) state.headshots++;
  const def = enemyDefs[enemy.type];
  state.score += Math.round(def.score * (headshot ? 1.5 : 1));
  state.credits += def.credits;
  showKillBanner(enemy, headshot);
  feed(enemy, headshot);
  const roll = Math.random();
  if (roll < 0.16) dropPickup('health', enemy.root.position);
  else if (roll < 0.42) dropPickup('ammo', enemy.root.position);
  state.remaining = pendingSpawns.length + enemies.filter(item => item.alive).length;
  updateHud();
}
export function equip(type) {
  if (!baseWeapons[type]) return;
  if (state.weapon !== type) {
    state.reload = 0;
    state.cooldown = Math.max(state.cooldown, 0.22);
    state.aiming = false;
    recoilVisual = 0.07;
    tone(350, 0.08, 0.04, 'triangle', 170);
  }
  state.weapon = type;
  for (const [name, model] of Object.entries(gunModels)) model.visible = name === type;
  root.querySelectorAll('.weapon-card').forEach(el => {
    el.classList.toggle('selected', el.dataset.weapon === type);
    el.setAttribute('aria-pressed', String(el.dataset.weapon === type));
  });
  updateHud();
}
export function reload() {
  const spec = getSpec();
  if (state.mode !== 'playing' || state.reload > 0 || state.mags[state.weapon] >= spec.magSize || !state.reserves[state.weapon]) return;
  state.reload = spec.reload;
  state.aiming = false;
  tone(440, 0.08, 0.06, 'square', 180);
  updateHud();
}
export function fire() {
  if (state.mode !== 'playing' || state.reload > 0 || state.cooldown > 0 || state.sprinting) return false;
  const spec = getSpec();
  if (state.mags[state.weapon] <= 0) {
    state.cooldown = 0.3;
    tone(130, 0.025, 0.045, 'square', 60);
    return false;
  }
  state.mags[state.weapon]--;
  state.shots++;
  state.cooldown = spec.interval;
  muzzleTime = 0.045;
  recoilVisual = Math.min(0.1, recoilVisual + 0.044);
  shotSound();
  const moving = keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD');
  const spread = spec.spread * (state.aiming ? 0.17 : 1) * (1 + bloom * 0.1) * (moving ? 1.65 : 1);
  camera.updateMatrixWorld(true);
  ray.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread), camera);
  ray.far = 110;
  scene.updateMatrixWorld(true);
  const hits = ray.intersectObjects([...blockers, ...targets], false);
  const end = ray.ray.origin.clone().addScaledVector(ray.ray.direction, 90);
  if (hits.length) {
    const hit = hits[0];
    end.copy(hit.point);
    const enemy = hit.object.userData.enemy;
    if (enemy) {
      state.hits++;
      const headshot = Boolean(hit.object.userData.head);
      damageEnemy(enemy, spec.damage * (headshot ? enemy.type === 'boss' ? 2 : 2.6 : 1), headshot);
      spark(hit.point, headshot);
    } else spark(hit.point);
  }
  tracer(gun.localToWorld(new THREE.Vector3(0, 0.02, -0.85)), end, 0xffd6a0);
  bloom = Math.min(14, bloom + 1.3);
  state.pitch = THREE.MathUtils.clamp(state.pitch + spec.recoil * (state.aiming ? 0.6 : 1), -1.4, 1.4);
  state.yaw += (Math.random() - 0.5) * spec.recoil * 0.34;
  updateHud();
  return true;
}
function hitPlayer(amount) {
  if (state.mode !== 'playing') return;
  state.hp = Math.max(0, state.hp - amount);
  state.lastDamageAt = state.elapsed;
  damageTime = 0.38;
  tone(80, 0.1, 0.14, 'triangle', 40);
  if (state.hp <= 0) finish(false);
}
function enemyShoot(enemy) {
  const def = enemyDefs[enemy.type];
  const shots = enemy.type === 'boss' ? 5 : enemy.type === 'elite' ? 3 : 1;
  const origin = enemy.root.localToWorld(new THREE.Vector3(enemy.type === 'boss' ? 0.58 : 0.2, enemy.type === 'boss' ? 1.25 : 1.05, enemy.type === 'boss' ? 1.02 : 0.82));
  const distance = origin.distanceTo(camera.position);
  const hitChance = THREE.MathUtils.clamp(0.64 - distance * 0.012 - (state.sprinting ? 0.18 : 0), 0.16, 0.56);
  enemy.flash = 0.09;
  enemy.muzzle.visible = true;
  shotSound(true);
  for (let i = 0; i < shots; i++) {
    const end = camera.position.clone();
    const hit = Math.random() < hitChance;
    if (!hit) end.add(new THREE.Vector3((Math.random() - 0.5) * 3.5, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 3.5));
    tracer(origin, end, enemy.type === 'boss' ? 0xff6d4a : 0xe5ac6d);
    if (hit) hitPlayer(enemy.damage);
    if (state.mode !== 'playing') return;
  }
  enemy.cooldown = def.cooldown * (0.85 + Math.random() * 0.35) * (enemy.enraged ? 0.72 : 1);
}
function separateEnemies() {
  const alive = enemies.filter(enemy => enemy.alive);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i].root.position;
      const b = alive[j].root.position;
      const dx = a.x - b.x;
      const dz = a.z - b.z;
      const distance = Math.hypot(dx, dz);
      const minimum = (enemyDefs[alive[i].type].radius + enemyDefs[alive[j].type].radius) * 0.82;
      if (distance > 0.001 && distance < minimum) {
        const push = (minimum - distance) * 0.28;
        moveBody(a, dx / distance * push, dz / distance * push, enemyDefs[alive[i].type].radius);
        moveBody(b, -dx / distance * push, -dz / distance * push, enemyDefs[alive[j].type].radius);
      }
    }
  }
}
function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i];
    if (enemy.removed) { enemies.splice(i, 1); continue; }
    if (!enemy.alive) {
      enemy.death += dt;
      enemy.root.rotation.z = -Math.min(Math.PI / 2, enemy.death * (enemy.type === 'boss' ? 1.4 : 5));
      enemy.root.position.y = Math.min(0.18, enemy.death * 0.55);
      if (enemy.death > 3) {
        enemy.removed = true;
        disposeEnemy(enemy);
      }
      continue;
    }
    const def = enemyDefs[enemy.type];
    enemy.cooldown -= dt;
    enemy.flash = Math.max(0, enemy.flash - dt);
    enemy.muzzle.visible = enemy.flash > 0;
    for (const material of enemy.materials) material.emissive.setHex(enemy.flash > 0 ? 0x5a2410 : 0x000000);
    const deltaX = camera.position.x - enemy.root.position.x;
    const deltaZ = camera.position.z - enemy.root.position.z;
    const distance = Math.hypot(deltaX, deltaZ);
    enemy.root.rotation.y = Math.atan2(deltaX, deltaZ);
    tempVector.set(enemy.root.position.x, enemy.type === 'boss' ? 2 : 1.35, enemy.root.position.z);
    direction.copy(camera.position).sub(tempVector).normalize();
    sight.set(tempVector, direction);
    sight.far = Math.max(0.1, tempVector.distanceTo(camera.position) - 0.25);
    const visible = sight.intersectObjects(blockers, false).length === 0;
    let advance = 0;
    let strafe = Math.sin(state.elapsed * 1.15 + enemy.phase) * (visible ? 0.55 : 0.2);
    if (enemy.type === 'runner') {
      advance = distance > def.range ? 1 : 0;
      strafe *= 0.25;
    } else if (enemy.type === 'boss') {
      advance = distance > 16 ? 0.7 : distance < 10 ? -0.45 : 0;
      strafe *= 0.35;
      if (enemy.hp / enemy.maxHp < 0.5 && !enemy.enraged) {
        enemy.enraged = true;
        for (let n = 0; n < 3; n++) spawnEnemy('runner', chooseSpawnPoint());
        ui['wave-kicker'].textContent = 'BOSS ENRAGED';
        ui['wave-title'].textContent = '首领暴走';
        ui['wave-subtitle'].textContent = '增援单位已进入战区';
        waveBannerTime = 2.2;
        ui['wave-banner'].classList.add('visible');
        tone(90, 0.6, 0.12, 'sawtooth', 45);
      }
    } else {
      const preferred = enemy.type === 'elite' ? 13 : 10;
      advance = distance > preferred + 3 ? 0.85 : distance < preferred - 4 ? -0.55 : 0;
      if (!visible) advance = 0.9;
    }
    if (distance > 0.1 && (advance !== 0 || strafe !== 0)) {
      const speed = def.speed * (enemy.enraged ? 1.25 : 1);
      const dx = (deltaX / distance * advance + deltaZ / distance * strafe) * speed * dt;
      const dz = (deltaZ / distance * advance - deltaX / distance * strafe) * speed * dt;
      const moved = moveBody(enemy.root.position, dx, dz, def.radius);
      if (moved < Math.hypot(dx, dz) * 0.25) moveBody(enemy.root.position, -dz, dx, def.radius * 0.85);
      for (let n = 0; n < enemy.legs.length; n++) enemy.legs[n].rotation.x = Math.sin(state.elapsed * (enemy.type === 'runner' ? 11 : 7) + n * Math.PI + enemy.phase) * 0.25;
    }
    if (enemy.type === 'runner') {
      if (distance < def.range && enemy.cooldown <= 0) {
        enemy.cooldown = def.cooldown;
        hitPlayer(enemy.damage);
        spark(camera.position.clone().add(new THREE.Vector3(0, -0.4, 0)), false, 0xff7b55);
      }
    } else if (visible && distance < def.range && enemy.cooldown <= 0) enemyShoot(enemy);
    if (state.mode !== 'playing') return;
  }
  separateEnemies();
  state.remaining = pendingSpawns.length + enemies.filter(enemy => enemy.alive).length;
}
function clearInput() {
  keys.clear();
  state.firing = false;
  state.aiming = false;
  state.sprinting = false;
}
function updatePlayer(dt) {
  state.cooldown = Math.max(0, state.cooldown - dt);
  if (state.reload > 0) {
    state.reload -= dt;
    if (state.reload <= 0) {
      state.reload = 0;
      const spec = getSpec();
      const add = Math.min(spec.magSize - state.mags[state.weapon], state.reserves[state.weapon]);
      state.mags[state.weapon] += add;
      state.reserves[state.weapon] -= add;
      tone(240, 0.09, 0.08, 'triangle', 480);
    }
  }
  let forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
  let side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  const magnitude = Math.hypot(forward, side);
  if (magnitude) { forward /= magnitude; side /= magnitude; }
  state.sprinting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && forward > 0 && !state.aiming && state.reload <= 0;
  const speed = (state.sprinting ? 7.1 : state.aiming ? 2.6 : 4.6) * (1 + state.upgrades.speed * 0.08);
  moveBody(camera.position, (-Math.sin(state.yaw) * forward + Math.cos(state.yaw) * side) * speed * dt, (-Math.cos(state.yaw) * forward - Math.sin(state.yaw) * side) * speed * dt, 0.38);
  state.velocityY -= 15 * dt;
  camera.position.y += state.velocityY * dt;
  if (camera.position.y <= 1.68) { camera.position.y = 1.68; state.velocityY = 0; state.onGround = true; }
  camera.rotation.set(state.pitch, state.yaw, 0);
  if (state.firing) fire();
  if (state.elapsed - state.lastDamageAt > 7 && state.hp < state.maxHp) state.hp = Math.min(state.maxHp, state.hp + dt * 2.2);
  walkTime += dt * (magnitude ? state.sprinting ? 15 : 10 : 0.8);
  recoilVisual = Math.max(0, recoilVisual - dt * 0.42);
  bloom = Math.max(0, bloom - dt * 6);
  muzzleTime = Math.max(0, muzzleTime - dt);
  for (const muzzle of Object.values(muzzleMeshes)) muzzle.visible = muzzleTime > 0;
  const aim = state.aiming ? 1 : 0;
  const ease = 1 - Math.exp(-dt * 15);
  gun.position.x = THREE.MathUtils.lerp(gun.position.x, 0.28 * (1 - aim), ease);
  gun.position.y = THREE.MathUtils.lerp(gun.position.y, -0.29 + aim * 0.13 - (state.reload > 0 ? Math.sin(state.reload / getSpec().reload * Math.PI) * 0.22 : 0), ease);
  gun.position.z = -0.52 + recoilVisual;
  gun.rotation.x = recoilVisual * 0.9 + (state.reload > 0 ? -0.35 : 0) + (state.sprinting ? -0.22 : 0);
  gun.rotation.z = state.reload > 0 ? -0.45 : state.sprinting ? -0.2 : 0;
  if (magnitude && !state.aiming) { gun.position.x += Math.sin(walkTime) * 0.003; gun.position.y += Math.cos(walkTime * 2) * 0.004; }
  camera.fov = THREE.MathUtils.lerp(camera.fov, state.aiming ? 55 : state.sprinting ? 82 : 76, ease);
  camera.updateProjectionMatrix();
}
function updateEffects(dt) {
  markerTime = Math.max(0, markerTime - dt);
  bannerTime = Math.max(0, bannerTime - dt);
  damageTime = Math.max(0, damageTime - dt);
  waveBannerTime = Math.max(0, waveBannerTime - dt);
  state.pickupNotice = Math.max(0, state.pickupNotice - dt);
  ui.crosshair.style.setProperty('--gap', `${state.aiming ? 4 : 7 + bloom * 1.2 + ((keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD')) ? 3 : 0)}px`);
  ui.crosshair.style.opacity = state.sprinting ? '0.3' : '0.9';
  ui.hitmarker.style.opacity = markerTime > 0 ? '1' : '0';
  ui['kill-banner'].classList.toggle('visible', bannerTime > 0);
  ui['damage-flash'].style.opacity = damageTime / 0.38;
  ui['wave-banner'].classList.toggle('visible', waveBannerTime > 0);
  ui['pickup-notice'].classList.toggle('visible', state.pickupNotice > 0);
  for (const row of ui.feed.children) if (Number(row.dataset.expires) < state.elapsed) row.remove();
  for (let i = effects.length - 1; i >= 0; i--) {
    const effect = effects[i];
    effect.life -= dt;
    if (effect.velocity) { effect.mesh.position.addScaledVector(effect.velocity, dt); effect.velocity.y -= dt * 6; }
    if (effect.mesh.material.transparent) effect.mesh.material.opacity = Math.max(0, effect.life / effect.max) * 0.62;
    if (effect.life <= 0) {
      scene.remove(effect.mesh);
      effect.mesh.geometry.dispose();
      effect.mesh.material.dispose();
      effects.splice(i, 1);
    }
  }
}
function upgradeCost(type) {
  return upgradeDefs[type].baseCost + state.upgrades[type] * 90;
}
function updateUpgradeUi() {
  ui['upgrade-title'].textContent = `第 ${state.wave} 波已肃清`;
  ui['upgrade-credits'].textContent = state.credits;
  ui['next-wave'].innerHTML = `开始第 ${state.wave + 1} 波 <span>→</span>`;
  root.querySelectorAll('.upgrade-card').forEach(button => {
    const type = button.dataset.upgrade;
    const level = state.upgrades[type];
    const cost = upgradeCost(type);
    $(`upgrade-${type}-desc`).textContent = level >= upgradeDefs[type].max ? '已达最高等级' : `当前等级 ${level} / ${upgradeDefs[type].max}`;
    $(`upgrade-${type}-cost`).textContent = level >= upgradeDefs[type].max ? 'MAX' : cost;
    button.disabled = level >= upgradeDefs[type].max || state.credits < cost;
  });
}
export function buyUpgrade(type) {
  if (state.mode !== 'upgrade' || !upgradeDefs[type]) return false;
  const level = state.upgrades[type];
  const cost = upgradeCost(type);
  if (level >= upgradeDefs[type].max || state.credits < cost) return false;
  state.credits -= cost;
  state.upgrades[type]++;
  if (type === 'vitality') {
    state.maxHp += 25;
    state.hp = Math.min(state.maxHp, state.hp + 25);
  }
  tone(520, 0.18, 0.08, 'sine', 880);
  updateUpgradeUi();
  updateHud();
  return true;
}
export function enterUpgrade() {
  if (state.mode !== 'playing') return;
  state.mode = 'upgrade';
  clearInput();
  if (hasPointerLock()) document.exitPointerLock();
  state.hp = Math.min(state.maxHp, state.hp + 15);
  state.reserves.ak = Math.min(360, state.reserves.ak + 90);
  state.reserves.m4 = Math.min(360, state.reserves.m4 + 90);
  ui.upgrade.hidden = false;
  updateUpgradeUi();
  updateHud();
  tone(660, 0.25, 0.07, 'sine', 990);
}
export function startNextWave() {
  if (state.mode !== 'upgrade') return;
  ui.upgrade.hidden = true;
  state.mode = 'playing';
  clearInput();
  startWave(state.wave + 1);
}
function rankFor(won) {
  if (!won) return 'C';
  if (state.score >= 26000 && state.accuracy() >= 45) return 'S';
  if (state.score >= 16000) return 'A';
  return 'B';
}
state.accuracy = () => state.shots ? Math.round(state.hits / state.shots * 100) : 0;
export function finish(won) {
  if (state.mode !== 'playing') return;
  state.mode = won ? 'won' : 'lost';
  clearInput();
  host.classList.remove('pve-playing');
  if (hasPointerLock()) document.exitPointerLock();
  $('result-tag').textContent = won ? 'MISSION COMPLETE' : 'MISSION FAILED';
  $('result-title').textContent = won ? '隔离区已肃清' : '行动终止';
  $('result-description').textContent = won ? `十波威胁已全部清除。本次行动用时 ${Math.floor(state.elapsed)} 秒。` : `你坚持到了第 ${Math.max(1, state.wave)} 波。利用掩体、优先爆头，并在波间及时强化装备。`;
  $('result-rank').textContent = rankFor(won);
  $('result-score').textContent = state.score.toLocaleString('zh-CN');
  $('result-kills').textContent = state.kills;
  $('result-headshots').textContent = state.headshots;
  $('result-accuracy').textContent = `${state.accuracy()}%`;
  try {
    const best = Math.max(Number(localStorage.getItem('containment-best') || 0), state.score);
    localStorage.setItem('containment-best', String(best));
  } catch {}
  ui.result.hidden = false;
  updateHud();
}
export function startGame() {
  const chosen = state.weapon;
  Object.assign(state, {
    mode: 'playing', hp: 100, maxHp: 100, credits: 0, score: 0, kills: 0, headshots: 0, shots: 0, hits: 0, wave: 0, remaining: 0,
    elapsed: 0, waveElapsed: 0, waveClearTimer: 0, streak: 0, lastKill: -10, lastDamageAt: -10, reload: 0, cooldown: 0,
    mags: { ak: 30, m4: 30 }, reserves: { ak: 210, m4: 210 }, yaw: 0, pitch: 0, velocityY: 0, onGround: true,
    firing: false, aiming: false, sprinting: false, upgrades: { damage: 0, rate: 0, magazine: 0, vitality: 0, speed: 0 }, pickupNotice: 0,
  });
  clearInput();
  resetEnemies();
  clearEffects();
  camera.position.set(0, 1.68, 20);
  camera.rotation.set(0, 0, 0);
  camera.fov = 76;
  camera.updateProjectionMatrix();
  gun.position.set(0.28, -0.29, -0.52);
  gun.rotation.set(0, 0, 0);
  recoilVisual = bloom = markerTime = bannerTime = damageTime = muzzleTime = waveBannerTime = 0;
  ui['kill-banner'].classList.remove('visible');
  ui.feed.replaceChildren();
  ui.menu.hidden = true;
  ui.pause.hidden = true;
  ui.upgrade.hidden = true;
  ui.result.hidden = true;
  ui.hud.hidden = false;
  host.classList.add('pve-playing');
  equip(chosen);
  startWave(1);
}
function updateHud() {
  const spec = getSpec();
  ui.ammo.textContent = state.mags[state.weapon];
  ui.reserve.textContent = state.reserves[state.weapon];
  ui.health.textContent = Math.ceil(state.hp);
  ui['max-health'].textContent = ` / ${state.maxHp}`;
  ui['health-bar'].style.width = `${state.hp / state.maxHp * 100}%`;
  ui.wave.textContent = String(Math.max(1, state.wave)).padStart(2, '0');
  ui['enemies-left'].textContent = `剩余敌人 ${String(state.remaining).padStart(2, '0')}`;
  ui.score.textContent = String(state.score).padStart(6, '0');
  ui.credits.textContent = state.credits;
  ui['weapon-name'].textContent = spec.name;
  ui['fire-mode'].textContent = `全自动 / ${spec.caliber}`;
  ui['reload-label'].textContent = state.reload > 0 ? `换弹中 ${state.reload.toFixed(1)}s` : state.mags[state.weapon] === 0 ? state.reserves[state.weapon] ? '按 R 换弹' : '弹药耗尽 · 按 1 / 2 切枪' : '';
  const levels = Object.entries(state.upgrades).filter(([, level]) => level > 0);
  ui['upgrade-summary'].textContent = levels.length ? levels.map(([type, level]) => `${upgradeDefs[type].name} Lv.${level}`).join(' · ') : '标准装备';
  const boss = enemies.find(enemy => enemy.alive && enemy.type === 'boss');
  ui['boss-bar'].hidden = !boss;
  if (boss) {
    ui['boss-name'].textContent = state.wave === 10 ? '最终首领 / OMEGA' : '区域首领 / WARDEN';
    ui['boss-hp-text'].textContent = `${Math.ceil(boss.hp / boss.maxHp * 100)}%`;
    ui['boss-hp-bar'].style.width = `${Math.max(0, boss.hp / boss.maxHp * 100)}%`;
  }
}
export function update(dt) {
  if (state.mode !== 'playing') return;
  state.elapsed += dt;
  state.waveElapsed += dt;
  processSpawns(dt);
  updatePlayer(dt);
  if (state.mode !== 'playing') return;
  updateEnemies(dt);
  if (state.mode !== 'playing') return;
  updatePickups(dt);
  updateEffects(dt);
  updateHud();
  if (state.remaining === 0 && state.waveClearTimer === 0) state.waveClearTimer = 1.25;
  if (state.waveClearTimer > 0) {
    state.waveClearTimer -= dt;
    if (state.waveClearTimer <= 0) {
      state.waveClearTimer = 0;
      if (state.wave >= 10) finish(true);
      else enterUpgrade();
    }
  }
}
export function setActive(value) {
  active = Boolean(value);
  if (!active && state.mode !== 'menu') backToMenu();
}
function pauseGame() {
  if (state.mode !== 'playing') return;
  state.mode = 'paused';
  clearInput();
  ui.pause.hidden = false;
  host.classList.remove('pve-playing');
  if (hasPointerLock()) document.exitPointerLock();
}
async function lockPointer() {
  try {
    await canvas.requestPointerLock();
    return hasPointerLock();
  } catch {
    $('status').textContent = '鼠标锁定被浏览器阻止，请在桌面浏览器中打开并再次点击进入。';
    return false;
  }
}
async function enter(reset) {
  if (!await lockPointer()) return;
  enableAudio().catch(() => { $('status').textContent = '声音初始化失败，仍可进行无声作战。'; });
  if (reset) startGame();
  else {
    state.mode = 'playing';
    clearInput();
    ui.pause.hidden = true;
    host.classList.add('pve-playing');
  }
}
function backToMenu() {
  state.mode = 'menu';
  clearInput();
  resetEnemies();
  clearEffects();
  ui.result.hidden = true;
  ui.pause.hidden = true;
  ui.upgrade.hidden = true;
  ui.hud.hidden = true;
  ui.menu.hidden = false;
  host.classList.remove('pve-playing');
}
startButton.addEventListener('click', () => enter(true));
$('resume').addEventListener('click', () => enter(false));
$('restart').addEventListener('click', () => enter(true));
$('play-again').addEventListener('click', () => enter(true));
$('back-menu').addEventListener('click', backToMenu);
$('back-menu-result').addEventListener('click', backToMenu);
$('next-wave').addEventListener('click', async () => { if (await lockPointer()) startNextWave(); });
root.querySelectorAll('.weapon-card').forEach(button => button.addEventListener('click', () => equip(button.dataset.weapon)));
root.querySelectorAll('.upgrade-card').forEach(button => button.addEventListener('click', () => buyUpgrade(button.dataset.upgrade)));
$('sensitivity').addEventListener('input', e => { sensitivity = Number(e.target.value); });
$('volume').addEventListener('input', e => { if (masterGain) masterGain.gain.value = Number(e.target.value); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  if (state.mode !== 'playing') return;
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'Digit1', 'Digit2', 'ShiftLeft', 'ShiftRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'KeyR') reload();
  if (e.code === 'Digit1') equip('ak');
  if (e.code === 'Digit2') equip('m4');
  if (e.code === 'Space' && state.onGround) { state.velocityY = 5.3; state.onGround = false; }
  if (e.code === 'Escape') pauseGame();
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('mousedown', e => {
  if (state.mode !== 'playing' || !hasPointerLock()) return;
  if (e.button === 0) state.firing = true;
  if (e.button === 2 && state.reload <= 0) state.aiming = true;
});
window.addEventListener('mouseup', e => { if (e.button === 0) state.firing = false; if (e.button === 2) state.aiming = false; });
window.addEventListener('mousemove', e => {
  if (state.mode !== 'playing' || !hasPointerLock()) return;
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
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!active) {
    requestAnimationFrame(frame);
    return;
  }
  if (state.mode === 'menu') {
    camera.position.set(18 + Math.sin(now * 0.00008) * 2, 11, 25);
    camera.lookAt(-2, 1.3, -5);
    gun.visible = false;
  } else {
    gun.visible = true;
    update(dt);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
equip('ak');
$('status').textContent = '准备就绪 · 推荐桌面 Chrome / Edge，键盘与鼠标操作';
startButton.disabled = false;
requestAnimationFrame(frame);
window.addEventListener('error', event => {
  if (event.target !== window) return;
  $('fatal').hidden = false;
  $('fatal').textContent = `运行遇到错误：${event.message}。请刷新页面重试。`;
});
