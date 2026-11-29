import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.dirname(fileURLToPath(import.meta.url));
const chrome = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));
if (!chrome) throw new Error('Set CHROME_BIN to a Chromium browser executable.');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pve-test-'));
const port = 9357;
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1440,900', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let ws;
let nextId = 0;
const pending = new Map();
const errors = [];
const checks = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function send(method, params = {}, sessionId) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

try {
  let endpoint;
  for (let n = 0; n < 50; n++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(700) });
      endpoint = (await response.json()).webSocketDebuggerUrl;
      if (endpoint) break;
    } catch {}
    await delay(120);
  }
  if (!endpoint) throw new Error('Chrome debugging endpoint unavailable.');
  ws = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  ws.addEventListener('message', event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      clearTimeout(p.timer);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    }
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(arg => arg.value || arg.description).join(' '));
  });

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params) => send(method, params, sessionId);
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };

  const targetUrl = process.env.PVE_URL || 'http://127.0.0.1:8817/index.html';
  await cdp('Page.navigate', { url: targetUrl });
  for (let n = 0; n < 60; n++) {
    if (await evaluate(`!!window.CfmGame && !!document.getElementById('pve-entry')`)) break;
    await delay(100);
  }

  const check = async (name, expression) => {
    const result = await evaluate(expression);
    assert.equal(result, true, `${name}: ${JSON.stringify(result)}`);
    checks.push(name);
    console.log(`PASS ${name}`);
  };
  const shotDir = path.join(root, '..', '_shot');
  const captureShots = process.env.PVE_SKIP_SHOTS !== '1';
  if (captureShots) fs.mkdirSync(shotDir, { recursive: true });
  const shot = async name => {
    if (!captureShots) return;
    const result = await cdp('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(shotDir, name), Buffer.from(result.data, 'base64'));
  };

  await check('single index exposes embedded PVE entry', `(() => { const el=document.getElementById('pve-entry'); return !!el && el.tagName==='BUTTON' && !el.hasAttribute('href') && el.textContent.includes('PVE 挑战模式') && getComputedStyle(el).display!=='none'; })()`);
  await shot('shooter-menu-pve-link.png');
  await evaluate(`document.getElementById('pve-entry').click()`);
  for (let n = 0; n < 60; n++) {
    if (await evaluate(`!!window.CfmPve && !document.getElementById('pve-app').hidden && !document.getElementById('pve-app').shadowRoot.getElementById('start').disabled`)) break;
    await delay(100);
  }
  await evaluate(`(() => { window.pveRoot=document.getElementById('pve-app').shadowRoot; window.pve=id=>pveRoot.getElementById(id); window.g=window.CfmPve; })()`);
  await check('PVE opens inside the same document', `location.pathname.endsWith('/index.html') && new URL(location.href).searchParams.get('mode')==='pve' && document.title.includes('PVE') && document.getElementById('cfm-app').hidden && !document.getElementById('pve-app').hidden && g.state.mode==='menu' && CfmGame.state.mode==='menu'`);
  await check('menu and WebGL ready', `g.state.mode === 'menu' && pve('game').width > 1000 && !pve('start').disabled`);
  await shot('pve-menu.png');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await delay(120);
  await check('PVE menu fits 1280 by 720', `(() => { const r=pve('start').getBoundingClientRect(); const c=getComputedStyle(pve('start')); return r.top>=0 && r.bottom<=720 && r.left>=0 && r.right<=1280 && c.backgroundColor!=='rgba(0, 0, 0, 0)'; })()`);
  await shot('pve-menu-720.png');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await delay(120);

  const startPoint = await evaluate(`(() => { const r=pve('start').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...startPoint, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...startPoint, button: 'left', clickCount: 1 });
  await delay(180);
  await check('start button acquires pointer lock', `g.state.mode==='playing' && (document.pointerLockElement===pve('game') || document.pointerLockElement===document.getElementById('pve-app'))`);
  await evaluate(`if (document.pointerLockElement) document.exitPointerLock()`);
  await delay(80);
  await check('weapon selection updates UI', `pveRoot.querySelector('[data-weapon="m4"]').click(); g.state.weapon === 'm4' && pveRoot.querySelector('[data-weapon="m4"]').getAttribute('aria-pressed') === 'true'`);
  await check('new game starts wave one', `g.startGame(); g.state.mode === 'playing' && g.state.wave === 1 && g.state.remaining === 5 && g.state.hp === 100`);
  await check('wave spawns five enemies', `(() => { for (let i=0;i<45;i++) g.update(.05); g.enemies.forEach(e => e.cooldown=999); return g.enemies.length === 5 && g.state.remaining === 5; })()`);
  await shot('pve-playing.png');
  await check('AK shot consumes ammo', `g.equip('ak'); g.state.cooldown=0; const before=g.state.mags.ak; const fired=g.fire(); fired && g.state.mags.ak===before-1 && g.state.shots===1`);
  await check('headshot damages target', `(() => { const e=g.enemies[0]; e.root.position.set(0,0,10); g.camera.position.set(0,1.68,20); g.state.yaw=0; g.state.pitch=0; g.camera.rotation.set(0,0,0); g.state.aiming=true; g.state.cooldown=0; const hp=e.hp; g.fire(); return e.hp<hp; })()`);
  await check('kill awards score and credits', `(() => { const e=g.enemies.find(e=>e.alive); const score=g.state.score; const credits=g.state.credits; const kills=g.state.kills; const heads=g.state.headshots; g.damageEnemy(e,9999,true); return !e.alive && g.state.kills===kills+1 && g.state.headshots===heads+1 && g.state.score>score && g.state.credits>credits; })()`);
  await check('reload conserves ammunition', `(() => { g.state.mags.ak=10; g.state.reserves.ak=100; g.reload(); for(let i=0;i<50;i++)g.update(.05); return g.state.mags.ak===30 && g.state.reserves.ak===80; })()`);
  await check('clearing wave opens upgrade screen', `(() => { g.enemies.filter(e=>e.alive).forEach(e=>g.damageEnemy(e,9999,false)); for(let i=0;i<30;i++)g.update(.05); return g.state.mode==='upgrade' && !pve('upgrade').hidden; })()`);
  await shot('pve-upgrade.png');
  await check('upgrade purchase changes stats', `(() => { g.state.credits=1000; const damage=g.getSpec().damage; const ok=g.buyUpgrade('damage'); return ok && g.state.upgrades.damage===1 && g.state.credits===700 && g.getSpec().damage>damage; })()`);
  await check('next wave starts correctly', `g.startNextWave(); g.state.mode==='playing' && g.state.wave===2 && pve('upgrade').hidden`);
  await check('boss wave contains boss and escort', `(() => { g.startWave(5); for(let i=0;i<45;i++)g.update(.05); g.enemies.forEach(e=>e.cooldown=999); return g.enemies.some(e=>e.type==='boss') && g.enemies.length===6 && !pve('boss-bar').hidden; })()`);
  await check('boss enrages and summons reinforcements', `(() => { const boss=g.enemies.find(e=>e.type==='boss'); boss.hp=boss.maxHp*.49; const before=g.enemies.length; g.update(.05); return boss.enraged && g.enemies.length===before+3; })()`);
  await shot('pve-boss.png');
  await check('final wave can be cleared for victory', `(() => { g.startWave(10); for(let i=0;i<55;i++){g.update(.05);g.enemies.forEach(e=>e.cooldown=999);} g.enemies.filter(e=>e.alive).forEach(e=>g.damageEnemy(e,99999,false)); for(let i=0;i<30;i++)g.update(.05); return g.state.mode==='won' && !pve('result').hidden && pve('result-title').textContent==='隔离区已肃清'; })()`);
  await shot('pve-result.png');
  await check('restart resets run state', `g.startGame(); g.state.mode==='playing' && g.state.wave===1 && g.state.kills===0 && g.state.score===0 && g.state.upgrades.damage===0 && g.state.hp===100`);
  await check('lethal melee produces defeat', `(() => { for(let i=0;i<45;i++)g.update(.05); const e=g.enemies.find(e=>e.type==='runner'); e.root.position.set(g.camera.position.x,0,g.camera.position.z-1); e.cooldown=0; g.state.hp=1; g.update(.05); return g.state.mode==='lost' && g.state.hp===0 && !pve('result').hidden; })()`);
  await check('pause freezes simulation', `(() => { g.startGame(); window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'})); const elapsed=g.state.elapsed; g.update(.5); return g.state.mode==='paused' && g.state.elapsed===elapsed && !pve('pause').hidden; })()`);
  await check('return restores CFM without another page', `pve('pve-back').click(); document.getElementById('pve-app').hidden && !document.getElementById('cfm-app').hidden && g.state.mode==='menu' && CfmGame.state.mode==='menu' && location.pathname.endsWith('/index.html') && new URL(location.href).searchParams.get('mode')===null && document.title.includes('交火地带')`);
  await check('training game restarts after switching back', `(() => { CfmGame.startGame(); return CfmGame.state.mode==='playing' && !document.getElementById('hud').hidden; })()`);
  await evaluate(`document.getElementById('pve-entry').click()`);
  await check('PVE can reopen from the same index', `!document.getElementById('pve-app').hidden && document.getElementById('cfm-app').hidden && g.state.mode==='menu' && !pve('start').disabled`);

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
} finally {
  if (ws?.readyState === WebSocket.OPEN) { try { await send('Browser.close'); } catch {} ws.close(); }
  browser.kill();
  for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('Browser closed')); }
  await delay(250);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
}
