import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const root = path.dirname(fileURLToPath(import.meta.url));
const chrome = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p));
if (!chrome) throw new Error('Set CHROME_BIN to a Chromium browser executable.');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shooter-test-'));
const port = 9347;
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1440,900', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let ws;
let nextId = 0;
const pending = new Map();
const errors = [];
const checks = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function send(method, params = {}, sessionId, timeout = 15000) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, timeout);
    pending.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}
try {
  console.log('Launching isolated Chrome…');
  let endpoint;
  for (let n = 0; n < 40; n++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(700) });
      endpoint = (await response.json()).webSocketDebuggerUrl;
      if (endpoint) break;
    } catch {}
    await delay(150);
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
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  await cdp('Page.navigate', { url: process.env.GAME_URL || pathToFileURL(path.join(root, 'index.html')).href });
  for (let n = 0; n < 50; n++) {
    if (await evaluate(`!!document.getElementById('start') && !document.getElementById('start').disabled`)) break;
    await delay(100);
  }
  console.log('Game loaded; testing UI and combat…');
  assert.equal(await evaluate(`!document.getElementById('start').disabled`), true);
  await evaluate(`window.g = window.CfmGame; Boolean(window.g);`);
  const check = async (name, expression) => {
    // Keep each snippet's lexical declarations local while preserving its final expression value.
    const result = await evaluate(`(() => eval(${JSON.stringify(expression)}))()`);
    assert.equal(result, true, `${name}: ${JSON.stringify(result)}`);
    checks.push(name);
    console.log(`PASS ${name}`);
  };
  const shot = async name => {
    const result = await send('Page.captureScreenshot', { format: 'png' }, sessionId, 45000);
    fs.writeFileSync(path.join(os.tmpdir(), `cfm-${name}`), Buffer.from(result.data, 'base64'));
  };
  await evaluate(`
    window.prepare = (type, map) => {
      document.getElementById('back-menu').click();
      g.selectMap(map);
      g.equip(type);
      g.startGame();
      g.enemies.forEach(e => e.cooldown = 999);
    };
    window.onlyInventory = type => {
      const keys = ['ak', 'm4'].includes(type) ? [type] : [];
      return g.state.weapon === type &&
        JSON.stringify(Object.keys(g.state.mags).sort()) === JSON.stringify(keys) &&
        JSON.stringify(Object.keys(g.state.reserves).sort()) === JSON.stringify(keys);
    };
    window.onlyKnife = type => onlyInventory(type) && ['kukri', 'shovel'].every(name =>
      g.camera.children[0].getObjectByName(name).visible === (name === type));
    window.lockedSelection = () => {
      const type = g.state.weapon;
      const map = g.state.map;
      const before = JSON.stringify([g.state.mags, g.state.reserves, g.state.reload, g.state.cooldown]);
      const rejected = ['ak', 'm4', 'kukri', 'shovel'].filter(w => w !== type).every(w => g.equip(w) === false);
      for (const code of ['Digit1', 'Digit2', 'Digit3', 'Digit4']) {
        window.dispatchEvent(new KeyboardEvent('keydown', {code}));
        window.dispatchEvent(new KeyboardEvent('keyup', {code}));
      }
      g.equip(type);
      return rejected && onlyInventory(type) && before === JSON.stringify([g.state.mags, g.state.reserves, g.state.reload, g.state.cooldown]) &&
        g.selectMap(map === 'cargo' ? 'newyear' : 'cargo') === false && g.state.map === map;
    };
    window.advance = seconds => { for (let left = seconds; left > 1e-8; left -= .05) g.update(Math.min(.05, left)); };
    window.clearWave = () => g.enemies.filter(e => e.alive).forEach(e => g.damageEnemy(e, e.maxHp + 1, false));
    window.finishBreak = () => { for (let i = 0; i < 101 && g.state.waveBreak > 0; i++) g.update(Math.min(.05, g.state.waveBreak)); };
    window.waveStats = wave => g.enemies.length === 6 && g.enemies.every((e, index) =>
      e.alive && e.hp === 100 && e.attackDamage === 26 + (wave - 1) * 4 &&
      Math.abs(e.attackWindup - (.46 - (wave - 1) * .04)) < 1e-9 &&
      Math.abs(e.moveSpeed - (2.6 + index % 3 * .15 + (wave - 1) * .35)) < 1e-9);
  `);
  const clickStart = async () => {
    const point = await evaluate(`(() => {const r=document.getElementById('start').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    await delay(100);
  };
  const releasePointer = async () => {
    await evaluate(`document.pointerLockElement ? new Promise(resolve => {document.addEventListener('pointerlockchange', resolve, {once:true});document.exitPointerLock();}) : Promise.resolve()`);
  };
  const clickAttack = async button => {
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: 720, y: 450, button, clickCount: 1 });
    await evaluate(`g.update(.01)`);
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 720, y: 450, button, clickCount: 1 });
  };
  await check('menu and local graphics ready', `g.state.mode === 'menu' && g.enemies.length === 6 && document.querySelector('canvas').width > 1000`);
  await check('newyear default menu and knife cards', `g.state.map==='newyear'&&g.state.weapon==='kukri'&&document.querySelector('[data-weapon="ak"]').hidden&&!document.querySelector('[data-weapon="shovel"]').hidden`);
  await shot('newyear-menu.png');
  await check('menu fits 1440 by 900', `(() => {const r=document.getElementById('start').getBoundingClientRect();return r.bottom<innerHeight-65&&r.top>0;})()`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await check('menu fits 1280 by 720', `(() => {const r=document.getElementById('start').getBoundingClientRect();return r.bottom<innerHeight-60&&r.top>0;})()`);
  await shot('newyear-menu-720.png');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await check('cargo map selection restores rifle cards', `document.querySelector('[data-map="cargo"]').click();g.state.map==='cargo'&&g.state.weapon==='ak'&&!document.querySelector('[data-weapon="ak"]').hidden&&document.querySelector('[data-weapon="kukri"]').hidden`);
  await shot('shooter-menu.png');
  await check('M4 selection button', `document.querySelector('[data-weapon="m4"]').click(); g.state.weapon === 'm4' && document.querySelector('[data-weapon="m4"]').getAttribute('aria-pressed') === 'true'`);
  await evaluate(`document.querySelector('[data-weapon="ak"]').click()`);
  await clickStart();
  const started = await evaluate(`({mode:g.state.mode, locked:document.pointerLockElement === document.getElementById('game')})`);
  assert.equal(started.mode, 'playing', JSON.stringify(started));
  assert.equal(started.locked, true, 'Pointer lock should be acquired by Start');
  checks.push('start button acquires pointer lock');
  await evaluate(`g.enemies.forEach(e => e.cooldown = 999);`);
  await shot('shooter-playing.png');
  await check('left mouse fires AK', `window.dispatchEvent(new MouseEvent('mousedown',{button:0})); g.update(0.02); window.dispatchEvent(new MouseEvent('mouseup',{button:0})); g.state.mags.ak === 29 && g.state.shots === 1`);
  await check('AK round contains only AK and number keys cannot switch', `lockedSelection()&&onlyInventory('ak')&&g.state.mags.ak===29`);
  await releasePointer();
  await check('menu M4 starts a separate single-rifle round', `document.getElementById('back-menu').click();g.selectMap('cargo');document.querySelector('[data-weapon="m4"]').click();g.startGame();g.enemies.forEach(e=>e.cooldown=999);onlyInventory('m4')&&g.state.mags.m4===30&&g.state.reserves.m4===180`);
  await shot('shooter-m4.png');
  await check('M4 fires without creating AK inventory', `g.state.cooldown=0;const fired=g.fire();fired&&onlyInventory('m4')&&g.state.mags.m4===29&&lockedSelection()`);
  await check('reload blocks firing', `g.reload();g.state.cooldown=0;g.state.reload>0&&g.fire()===false&&g.state.mags.m4===29`);
  await check('rejected switch and same-weapon refresh preserve reload', `lockedSelection()&&g.state.reload>0&&g.state.mags.m4===29&&g.state.reserves.m4===180`);
  await check('menu AK selection starts fresh instead of sharing M4 ammo', `prepare('ak','cargo');g.state.cooldown=0;g.fire();onlyInventory('ak')&&g.state.mags.ak===29&&g.state.reserves.ak===180`);
  await check('reload conserves total ammo', `g.reload(); for(let i=0;i<50;i++)g.update(0.05); g.state.mags.ak === 30 && g.state.reserves.ak === 179`);
  await check('full magazine does not reload', `g.reload(); g.state.reload === 0`);
  await check('movement follows WASD', `const z=g.camera.position.z; window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'})); g.update(.05); window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'})); g.camera.position.z < z`);
  await check('jump and landing', `window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'})); g.update(.05); const airborne=g.camera.position.y>1.68; window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'})); for(let i=0;i<30;i++)g.update(.05); airborne && g.state.onGround && Math.abs(g.camera.position.y-1.68)<.001`);
  await check('outer wall prevents escape', `g.camera.position.set(22.8,1.68,20); g.state.yaw=0; window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'})); for(let i=0;i<25;i++)g.update(.05); window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD'})); g.camera.position.x<23.13`);
  await evaluate(`document.getElementById('game').requestPointerLock()`);
  await check('right mouse aims', `window.dispatchEvent(new MouseEvent('mousedown',{button:2})); g.update(.05); const aimed=g.state.aiming && g.camera.fov<76; window.dispatchEvent(new MouseEvent('mouseup',{button:2})); aimed && !g.state.aiming`);
  await check('mouse changes aim', `const yaw=g.state.yaw; window.dispatchEvent(new MouseEvent('mousemove',{movementX:20,movementY:0})); g.state.yaw<yaw`);
  await releasePointer();
  await check('body damage differs between separately selected rifles', `let valid=true;for(const [type,hp] of [['ak',62],['m4',70]]){prepare(type,'cargo');g.camera.position.set(-6,1.1,15);g.camera.rotation.set(0,0,0);g.state.aiming=true;g.state.cooldown=0;g.fire();valid=valid&&g.enemies[0].hp===hp&&onlyInventory(type);}valid`);
  await check('headshot ray kills target', `prepare('ak','cargo');g.enemies.forEach(e=>e.cooldown=999);g.camera.position.set(-6,1.68,15);g.state.yaw=0;g.state.pitch=0;g.camera.rotation.set(0,0,0);g.state.aiming=true;g.state.cooldown=0;g.fire();g.state.kills===1 && g.state.headshots===1 && !g.enemies[0].alive`);
  await check('cover blocks bullets', `g.camera.position.set(-11,1.68,16); const e=g.enemies[1];e.root.position.set(-11,0,0);g.state.pitch=0;g.camera.rotation.set(0,0,0);g.state.cooldown=0;g.fire(); e.hp===100`);
  await check('double kill banner', `g.damageEnemy(g.enemies[1],200,false);g.state.streak===2 && document.getElementById('kill-title').textContent==='DOUBLE KILL'`);
  await check('triple kill banner', `g.damageEnemy(g.enemies[2],200,false);g.state.streak===3 && document.getElementById('kill-title').textContent==='MULTI KILL'`);
  await check('expired streak starts again', `g.state.elapsed+=5;g.damageEnemy(g.enemies[3],200,false);g.state.streak===1`);
  await check('victory and summary', `g.damageEnemy(g.enemies[4],200,false);g.damageEnemy(g.enemies[5],200,true);for(let i=0;i<25;i++)g.update(.05);g.state.mode==='won' && !document.getElementById('result').hidden && document.getElementById('result-kills').textContent==='6'`);
  await shot('shooter-result.png');
  await check('cargo victory locks weapon and map with six-kill goal', `lockedSelection()&&document.getElementById('kill-goal').textContent===' / 06'`);
  await check('fresh game resets combat state and keeps only selected rifle', `g.startGame();g.enemies.forEach(e=>e.cooldown=999);g.state.hp===100&&g.state.kills===0&&g.state.shots===0&&onlyInventory('ak')&&g.state.mags.ak===30&&g.state.reserves.ak===180&&g.enemies.every(e=>e.alive&&e.hp===100)`);
  await check('empty magazine cannot fire', `g.state.mags.ak=0;g.state.cooldown=0;g.equip('ak');g.state.cooldown=0;g.fire()===false && g.state.shots===0`);
  await check('limited reserve reload transfers only available rounds', `g.state.reserves.ak=3;g.reload();for(let i=0;i<50;i++)g.update(.05);g.state.mags.ak===3&&g.state.reserves.ak===0`);
  await check('empty reserve does not reload', `g.reload();g.state.reload===0`);
  await check('pause freezes time', `window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));const t=g.state.time;g.update(.5);g.state.mode==='paused'&&!document.getElementById('pause').hidden&&g.state.time===t`);
  await check('paused rifle round locks weapons and map', `lockedSelection()&&onlyInventory('ak')`);
  await check('audio dialog preserves four loaded announcer clips', `document.querySelector('#pause .audio-open').click();document.getElementById('audio-dialog').open && document.querySelectorAll('#audio-inputs input').length===4 && document.getElementById('audio-count').textContent==='4 / 4'`);
  await evaluate(`(() => { const length=800;const buffer=new ArrayBuffer(44+length*2);const view=new DataView(buffer);const text=(at,s)=>[...s].forEach((c,i)=>view.setUint8(at+i,c.charCodeAt(0)));text(0,'RIFF');view.setUint32(4,36+length*2,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,8000,true);view.setUint32(28,16000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,length*2,true);for(let i=0;i<length;i++)view.setInt16(44+i*2,Math.sin(i*.2)*1500,true);const transfer=new DataTransfer();transfer.items.add(new File([buffer],'test-tone.wav',{type:'audio/wav'}));const input=document.getElementById('voice-double');input.files=transfer.files;input.dispatchEvent(new Event('change')); })()`);
  await delay(250);
  await check('local audio decodes and enables preview', `document.getElementById('audio-count').textContent==='4 / 4'&&!document.getElementById('voice-double').parentElement.querySelector('button').disabled`);
  await evaluate(`document.getElementById('voice-double').parentElement.querySelector('button').click()`);
  await evaluate(`(() => {const transfer=new DataTransfer();transfer.items.add(new File(['invalid'],'bad.wav',{type:'audio/wav'}));const input=document.getElementById('voice-headshot');input.files=transfer.files;input.dispatchEvent(new Event('change'));})()`);
  await delay(250);
  await check('invalid audio is rejected without replacing good clips', `document.getElementById('audio-message').textContent.includes('无法解码') && document.getElementById('audio-count').textContent==='4 / 4'`);
  await evaluate(`document.getElementById('audio-dialog').close();`);
  await check('timeout uses remaining time and produces failure screen', `g.startGame();g.state.time=.01;g.update(.05);g.state.mode==='lost'&&document.getElementById('result-title').textContent==='任务时间耗尽'`);
  await check('defeated rifle round locks weapons and map', `lockedSelection()&&onlyInventory('ak')`);
  await check('enemy can damage player and trigger defeat', `g.startGame();g.state.hp=1;g.camera.position.set(-6,1.68,13);g.enemies.forEach((e,i)=>e.cooldown=i===0?0:999); const old=Math.random;Math.random=()=>0;g.update(.05);Math.random=old;g.state.mode==='lost'&&g.state.hp===0`);
  await evaluate(`document.getElementById('back-menu').click();`);
  await check('back to menu resets target display', `g.state.mode==='menu'&&g.enemies.every(e=>e.alive)&&!document.getElementById('menu').hidden`);
  await evaluate(`window.prepareMelee = (type, distance=1.6) => {prepare(type,'newyear');g.enemies.forEach(e=>e.moveSpeed=0);g.enemies[0].root.position.set(0,0,10);g.camera.position.set(0,1.68,10+distance);g.state.pitch=-.3;g.state.yaw=0;g.camera.rotation.set(-.3,0,0);};`);
  await check('menu kukri card selects the only visible knife', `g.selectMap('newyear');document.querySelector('[data-weapon="kukri"]').click();g.startGame();onlyKnife('kukri')&&document.getElementById('ammo').textContent==='近战'&&document.getElementById('reserve').parentElement.hidden`);
  await shot('shooter-kukri.png');
  await check('kukri and shovel have distinct light and heavy timing', `g.weapons.kukri.windup<g.weapons.shovel.windup&&g.weapons.kukri.heavyWindup<g.weapons.shovel.heavyWindup&&g.weapons.kukri.interval<g.weapons.shovel.interval&&g.weapons.kukri.heavyInterval<g.weapons.shovel.heavyInterval&&g.weapons.kukri.active<g.weapons.shovel.active&&g.weapons.kukri.heavyActive<g.weapons.shovel.heavyActive`);
  await check('four melee windup poses are visually distinct', `const samples=[];for(const [type,heavy] of [['kukri',false],['kukri',true],['shovel',false],['shovel',true]]){prepareMelee(type,5);g.meleeAttack(heavy);const t=heavy?g.weapons[type].heavyWindup:g.weapons[type].windup;g.update(t*.7);const model=g.camera.children[0];samples.push(JSON.stringify([model.position.toArray(),model.rotation.toArray()]));}new Set(samples).size===4`);
  await check('active slash shows trail and drives camera lunge and kick', `prepareMelee('kukri');const z=g.camera.position.z;g.meleeAttack();g.update(.08);const trail=g.camera.children.find(o=>o.geometry?.type==='RingGeometry');trail.visible&&trail.material.opacity>0&&g.camera.position.z<z-.15&&Math.abs(g.camera.rotation.z)>.005&&g.camera.fov>76`);
  await check('melee hitstop freezes timer cooldown and enemy simulation', `prepareMelee('kukri');g.meleeAttack();g.update(.08);const snap=JSON.stringify([g.state.elapsed,g.state.time,g.state.cooldown,g.enemies[0].root.position.toArray(),g.enemies[0].flinch]);g.update(.01);snap===JSON.stringify([g.state.elapsed,g.state.time,g.state.cooldown,g.enemies[0].root.position.toArray(),g.enemies[0].flinch])`);
  await check('melee impact interrupts enemy strike and applies flinch knockback', `prepareMelee('shovel');const e=g.enemies[0];e.strike={elapsed:.2,hit:false,yaw:0};e.blade.rotation.x=-1.4;const z=e.root.position.z;g.meleeAttack();g.update(.12);e.strike===null&&e.blade.rotation.x===0&&e.flinch>0&&e.root.position.z<z`);
  await check('heavy hit produces stronger camera impulse than light hit', `const sample=heavy=>{prepareMelee('kukri');g.meleeAttack(heavy);g.update((heavy?g.weapons.kukri.heavyWindup:g.weapons.kukri.windup)+.005);return {fov:g.camera.fov,roll:Math.abs(g.camera.rotation.z)};};const light=sample(false),heavy=sample(true);heavy.fov>light.fov&&heavy.roll>light.roll`);
  await check('melee hitmarker plays a short pop animation', `prepareMelee('kukri');g.meleeAttack();g.update(.08);document.getElementById('hitmarker').getAnimations().length===1&&document.getElementById('hitmarker').style.opacity==='1'`);
  await check('light slashes alternate direction', `prepareMelee('kukri',5);g.meleeAttack();g.update(.09);const first=g.camera.children[0].rotation.z;advance(.5);const accepted=g.meleeAttack();g.update(.09);const second=g.camera.children[0].rotation.z;accepted&&first*second<0`);
  await check('both knives recover to idle and clear the trail', `let valid=true;for(const type of ['kukri','shovel']){prepareMelee(type,5);g.meleeAttack(true);advance(1.1);const p=g.camera.children[0].position,r=g.camera.children[0].rotation;const idle=type==='kukri'?[.36,-.3,-.72]:[.37,-.32,-.76];const trail=g.camera.children.find(o=>o.geometry?.type==='RingGeometry');valid=valid&&Math.hypot(p.x-idle[0],p.y-idle[1],p.z-idle[2])<.001&&Math.abs(r.x)+Math.abs(r.y)+Math.abs(r.z)<.001&&!trail.visible;}valid`);
  await check('wave clear cancels active trail and impact freeze', `prepareMelee('kukri');g.state.waveKills=5;g.enemies[0].hp=45;g.meleeAttack();g.update(.08);const trail=g.camera.children.find(o=>o.geometry?.type==='RingGeometry');const cleared=g.state.waveKills===6&&g.state.waveBreak===3&&!trail.visible;const before=g.state.waveBreak;g.update(.01);cleared&&g.state.waveBreak<before`);
  await evaluate(`prepareMelee('kukri',5);g.meleeAttack();g.update(.04);g.state.mode='paused';`);
  await shot('newyear-kukri-windup.png');
  await evaluate(`g.state.mode='playing';prepareMelee('kukri',5);g.meleeAttack();g.update(.09);g.state.mode='paused';`);
  await shot('newyear-kukri-strike.png');
  await evaluate(`g.state.mode='playing';prepareMelee('shovel',5);g.meleeAttack(true);g.update(.18);g.state.mode='paused';`);
  await shot('newyear-shovel-heavy-windup.png');
  await evaluate(`g.state.mode='playing';prepareMelee('shovel',5);g.meleeAttack(true);g.update(.27);g.state.mode='paused';`);
  await shot('newyear-shovel-heavy-strike.png');
  await evaluate(`g.state.mode='playing';prepareMelee('kukri');g.meleeAttack();g.update(.08);g.state.mode='paused';`);
  await shot('newyear-kukri-impact.png');
  await evaluate(`g.state.mode='playing';`);
  await check('light attack has windup and cooldown', `prepareMelee('kukri');g.meleeAttack();g.update(.01);g.enemies[0].hp===100&&g.state.cooldown>0&&g.meleeAttack()===false`);
  await check('kukri light attack hits once with empty rifle inventories', `advance(.2);const hp=g.enemies[0].hp;advance(.15);hp===45&&g.enemies[0].hp===hp&&g.state.shots===0&&onlyKnife('kukri')`);
  await check('melee does not reload or accept number-key switches', `g.reload();g.state.reload===0&&lockedSelection()&&onlyKnife('kukri')`);
  await releasePointer();
  await evaluate(`prepareMelee('kukri');document.getElementById('game').requestPointerLock()`);
  await delay(100);
  await clickAttack('left');
  await check('real left click performs one kukri light strike', `advance(.3);g.enemies[0].hp===45&&g.state.meleeAttempts===1&&g.state.meleeHits===1&&onlyKnife('kukri')`);
  await releasePointer();
  await evaluate(`prepareMelee('kukri');document.getElementById('game').requestPointerLock()`);
  await delay(100);
  await clickAttack('right');
  await check('real right click performs heavy attack without aiming', `advance(.5);!g.state.aiming&&g.state.kills===1&&g.state.meleeAttempts===1&&onlyKnife('kukri')`);
  await releasePointer();
  await check('menu shovel card selects the only visible knife', `document.getElementById('back-menu').click();g.selectMap('newyear');document.querySelector('[data-weapon="shovel"]').click();g.startGame();onlyKnife('shovel')&&lockedSelection()`);
  await shot('shooter-shovel.png');
  await check('shovel light damage and longer cooldown', `prepareMelee('shovel');g.meleeAttack();advance(.25);g.enemies[0].hp===35&&g.state.cooldown>0&&g.weapons.shovel.interval>g.weapons.kukri.interval`);
  await check('shovel heavy attack kills', `prepareMelee('shovel');g.meleeAttack(true);advance(.5);g.state.kills===1&&onlyKnife('shovel')`);
  await check('out of range melee misses', `prepareMelee('shovel',5);g.meleeAttack(true);advance(.5);g.enemies[0].hp===100&&g.state.kills===0&&g.state.meleeAttempts===1&&g.state.meleeHits===0`);
  await check('melee cannot hit through courtyard building', `prepareMelee('shovel');g.camera.position.set(-12,1.68,22.5);g.enemies[0].root.position.set(-12,0,20.8);g.meleeAttack(true);advance(.5);g.enemies[0].hp===100&&g.state.meleeHits===0`);
  await check('rejected knife switch preserves pending strike and cooldown', `prepareMelee('kukri');g.meleeAttack(true);const locked=lockedSelection()&&g.state.cooldown>0;advance(.5);locked&&g.state.kills===1&&onlyKnife('kukri')`);
  await check('menu map restrictions reject incompatible weapons', `document.getElementById('back-menu').click();g.selectMap('cargo');const cargo=g.equip('kukri')===false&&g.equip('shovel')===false;g.selectMap('newyear');cargo&&g.equip('ak')===false&&g.equip('m4')===false&&g.state.weapon==='kukri'`);
  await check('new round cancels pending melee and keeps selected knife', `prepareMelee('shovel');g.meleeAttack(true);g.startGame();g.enemies.forEach(e=>{e.cooldown=999;e.moveSpeed=0;});g.camera.position.set(0,1.68,11.6);g.state.pitch=-.3;advance(.5);g.enemies[0].hp===100&&g.state.cooldown===0&&g.state.meleeAttempts===0&&onlyKnife('shovel')`);
  await check('pause freezes pending melee and locks selection', `prepareMelee('kukri');g.meleeAttack(true);window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));g.update(1);g.enemies[0].hp===100&&g.state.mode==='paused'&&lockedSelection()`);
  await check('pause returns to menu and permits a new selection', `document.getElementById('pause-menu').click();const menu=g.state.mode==='menu'&&document.getElementById('pause').hidden&&!document.getElementById('menu').hidden;g.equip('shovel');g.startGame();g.enemies.forEach(e=>e.cooldown=999);advance(.5);const cleared=g.state.meleeAttempts===0&&g.enemies.every(e=>e.hp===100)&&onlyKnife('shovel');document.getElementById('back-menu').click();menu&&cleared`);
  await check('switch to newyear and choose shovel', `document.querySelector('[data-map="newyear"]').click();document.querySelector('[data-weapon="shovel"]').click();g.state.map==='newyear'&&g.state.weapon==='shovel'`);
  await clickStart();
  await check('newyear start button acquires pointer lock', `g.state.mode==='playing'&&document.pointerLockElement===document.getElementById('game')`);
  await evaluate(`g.enemies.forEach(e=>e.cooldown=999)`);
  await check('newyear first wave has six knife enemies and scaled stats', `g.camera.position.z===24&&g.enemies.every(e=>e.blade.children.length===2)&&onlyKnife('shovel')&&g.state.wave===1&&g.state.waveKills===0&&g.state.waveBreak===0&&waveStats(1)`);
  await check('newyear wave HUD uses eighteen-kill goal', `document.getElementById('kill-goal').textContent===' / 18'&&document.getElementById('wave-status').textContent.includes('1')&&document.getElementById('wave-countdown')!==null`);
  await check('cannot change map or any weapon during knife round', `lockedSelection()&&onlyKnife('shovel')&&g.state.map==='newyear'`);
  await check('all six spawns connected to player', `g.enemies.every(e=>g.navigationRoute(e.root.position,g.camera.position).length>0)`);
  await shot('newyear-playing.png');
  await check('newyear boundary blocks player', `g.camera.position.set(26.9,1.68,25);g.state.yaw=0;window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'}));for(let i=0;i<20;i++)g.update(.05);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD'}));g.camera.position.x<27.13`);
  await check('central bridge is traversable', `g.camera.position.set(0,1.68,5);g.state.yaw=0;window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));for(let i=0;i<50;i++)g.update(.05);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));g.camera.position.z < -5`);
  await check('courtyard building blocks movement', `g.camera.position.set(-12,1.68,23);g.state.yaw=0;window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));for(let i=0;i<30;i++)g.update(.05);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));g.camera.position.z>21.37`);
  await check('enemy follows route around courtyard', `g.startGame();g.enemies.forEach((e,i)=>{e.cooldown=999;if(i>0)e.alive=false;});g.enemies[0].root.position.set(-22,0,14);g.camera.position.set(0,1.68,14);for(let i=0;i<420;i++)g.update(.05);g.enemies[0].root.position.distanceTo(g.camera.position)<3.5&&g.state.hp===100`);
  await check('enemy never shoots from distance', `g.startGame();g.enemies.forEach((e,i)=>{e.cooldown=0;if(i>0)e.alive=false;});g.enemies[0].root.position.set(0,0,8);g.camera.position.set(0,1.68,24);for(let i=0;i<20;i++)g.update(.05);g.state.hp===100&&!g.enemies[0].muzzle.visible`);
  await check('knife enemy has readable windup', `g.enemies[0].root.position.set(0,0,22.3);g.enemies[0].cooldown=0;g.update(.05);g.state.hp===100&&g.enemies[0].strike!==null`);
  await check('stepping out of enemy range avoids hit', `g.camera.position.z=26;for(let i=0;i<11;i++)g.update(.05);g.state.hp===100`);
  await check('knife enemy hits once after windup', `g.startGame();g.enemies.forEach((e,i)=>{e.cooldown=i===0?0:999;if(i>0)e.alive=false;});g.enemies[0].root.position.set(0,0,22.3);for(let i=0;i<12;i++)g.update(.05);g.state.hp===74`);
  await check('pause freezes enemy windup', `g.startGame();g.enemies.forEach((e,i)=>{e.cooldown=i===0?0:999;});g.enemies[0].root.position.set(0,0,22.3);g.update(.05);window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));const elapsed=g.enemies[0].strike.elapsed;g.update(1);g.state.hp===100&&g.enemies[0].strike.elapsed===elapsed`);
  await releasePointer();
  await evaluate(`prepareMelee('kukri');`);
  await check('knife hit feedback and accuracy counters', `g.meleeAttack(true);for(let i=0;i<8;i++)g.update(.05);g.state.kills===1&&g.state.meleeAttempts===1&&g.state.meleeHits===1&&document.getElementById('melee-feedback').textContent.includes('命中')`);
  await check('single kill badge visible', `document.getElementById('kill-banner').classList.contains('visible')&&document.getElementById('kill-banner').dataset.rank==='kill'&&document.querySelector('#kill-badge svg')!==null`);
  await evaluate(`g.state.mode='paused'`);
  await shot('newyear-kill.png');
  await evaluate(`g.state.mode='playing'`);
  await check('double kill badge upgrades and restarts animation', `g.damageEnemy(g.enemies[1],200,false);document.getElementById('kill-count').textContent==='2'&&document.getElementById('kill-banner').dataset.rank==='double'&&document.getElementById('kill-badge').getAnimations().length===1`);
  await check('multi and ultra badge upgrade', `g.damageEnemy(g.enemies[2],200,false);const multi=document.getElementById('kill-banner').dataset.rank==='multi';g.damageEnemy(g.enemies[3],200,true);multi&&document.getElementById('kill-banner').dataset.rank==='ultra'&&document.getElementById('kill-count').textContent==='4'`);
  await evaluate(`g.state.mode='paused'`);
  await shot('newyear-ultra.png');
  await evaluate(`g.state.mode='playing'`);
  // Freeze between wave assertions so browser RAF/CDP latency cannot consume the exact countdown.
  await check('six kills start three-second break instead of winning', `g.state.hp=60;g.state.time=90;clearWave();g.update(.01);const ok=g.state.mode==='playing'&&g.state.wave===1&&g.state.waveKills===6&&g.state.kills===6&&g.state.waveBreak===3&&g.state.hp===85&&Math.abs(g.state.time-120)<.02&&document.getElementById('result').hidden;window.waveCarry={hp:g.state.hp,time:g.state.time,attempts:g.state.meleeAttempts,hits:g.state.meleeHits};g.state.mode='paused';ok`);
  await check('break HUD displays wave and countdown', `document.getElementById('wave-status').textContent.trim().length>0&&document.getElementById('wave-countdown').textContent.includes('3')&&document.getElementById('kill-goal').textContent===' / 18'`);
  await shot('newyear-wave-break.png');
  await check('break freezes timer and grants recovery only once', `g.state.mode='playing';advance(.25);const ok=Math.abs(g.state.waveBreak-2.75)<1e-8&&g.state.time===waveCarry.time&&g.state.hp===waveCarry.hp&&g.state.kills===6;g.state.mode='paused';ok`);
  await check('break rejects light heavy and fire without accuracy changes', `g.state.mode='playing';const blocked=g.meleeAttack()===false&&g.meleeAttack(true)===false&&g.fire()===false;window.dispatchEvent(new MouseEvent('mousedown',{button:0}));g.update(.05);window.dispatchEvent(new MouseEvent('mouseup',{button:0}));window.dispatchEvent(new MouseEvent('mousedown',{button:2}));g.update(.05);window.dispatchEvent(new MouseEvent('mouseup',{button:2}));const ok=blocked&&g.state.meleeAttempts===waveCarry.attempts&&g.state.meleeHits===waveCarry.hits&&g.state.shots===0&&onlyKnife('kukri');g.state.mode='paused';ok`);
  await check('break allows movement without consuming remaining time', `g.state.mode='playing';g.camera.position.set(0,1.68,24);g.state.yaw=0;window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));g.update(.05);window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));const ok=g.camera.position.z<24&&g.state.time===waveCarry.time&&g.state.hp===85;g.state.mode='paused';ok`);
  await check('Escape pause freezes wave countdown and locks selection', `g.state.mode='playing';window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));const remaining=g.state.waveBreak;g.update(1);g.state.mode==='paused'&&!document.getElementById('pause').hidden&&g.state.waveBreak===remaining&&g.state.time===waveCarry.time&&lockedSelection()`);
  await check('wave two automatically respawns six stronger enemies safely', `g.state.mode='playing';document.getElementById('pause').hidden=true;g.camera.position.set(6,1.68,24);window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));window.dispatchEvent(new MouseEvent('mousedown',{button:0}));finishBreak();const ok=g.state.mode==='playing'&&g.state.wave===2&&g.state.waveKills===0&&g.state.waveBreak===0&&g.state.kills===6&&waveStats(2)&&g.camera.position.distanceTo({x:0,y:1.68,z:24})<1e-8&&g.state.hp===waveCarry.hp&&Math.abs(g.state.time-waveCarry.time)<1e-8&&g.state.meleeAttempts===waveCarry.attempts&&g.state.meleeHits===waveCarry.hits&&onlyKnife('kukri');g.state.mode='paused';ok`);
  await check('wave transition clears held movement and attack input', `g.state.mode='playing';g.enemies.forEach(e=>{e.cooldown=999;e.moveSpeed=0;});g.enemies[0].root.position.set(0,0,22.4);g.state.pitch=-.3;g.camera.rotation.set(-.3,0,0);advance(.5);const ok=g.camera.position.distanceTo({x:0,y:1.68,z:24})<1e-8&&g.enemies.every(e=>e.hp===100)&&g.state.meleeAttempts===waveCarry.attempts&&g.state.meleeHits===waveCarry.hits&&g.state.cooldown===0;window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));window.dispatchEvent(new MouseEvent('mouseup',{button:0}));g.state.mode='paused';ok`);
  await check('second clear caps recovery at 100 health and 180 seconds', `g.state.mode='playing';g.state.hp=90;g.state.time=170;clearWave();g.update(.01);const ok=g.state.wave===2&&g.state.waveKills===6&&g.state.kills===12&&g.state.waveBreak===3&&g.state.hp===100&&g.state.time===180&&g.state.mode==='playing';g.state.mode='paused';ok`);
  await check('second break does not repeat heal or time bonus', `g.state.mode='playing';g.state.hp=95;g.state.time=175;advance(.5);const ok=g.state.hp===95&&g.state.time===175&&Math.abs(g.state.waveBreak-2.5)<1e-8;g.state.mode='paused';ok`);
  await check('wave three preserves totals and applies final enemy scaling', `g.state.mode='playing';finishBreak();const ok=g.state.wave===3&&g.state.waveKills===0&&g.state.kills===12&&g.state.waveBreak===0&&waveStats(3)&&g.state.hp===95&&Math.abs(g.state.time-175)<1e-8&&g.state.meleeAttempts===waveCarry.attempts&&g.state.meleeHits===waveCarry.hits&&onlyKnife('kukri')&&document.getElementById('wave-status').textContent.includes('3');g.state.mode='paused';ok`);
  await check('third clear waits for victory without a fourth wave or recovery', `g.state.mode='playing';clearWave();g.update(.01);advance(1);const ok=g.state.mode==='playing'&&g.state.wave===3&&g.state.waveKills===6&&g.state.kills===18&&g.state.waveBreak===0&&g.state.hp===95&&g.state.time===175;g.state.mode='paused';ok`);
  await check('eighteen-kill melee victory retains accuracy summary', `g.state.mode='playing';advance(.15);g.state.mode==='won'&&g.state.wave===3&&g.state.kills===18&&g.state.waveBreak===0&&!document.getElementById('result').hidden&&document.getElementById('result-kills').textContent==='18'&&document.getElementById('result-accuracy').textContent==='100%'&&g.state.meleeAttempts===waveCarry.attempts&&g.state.meleeHits===waveCarry.hits`);
  await shot('newyear-result.png');
  await check('melee victory locks weapon and map', `lockedSelection()&&onlyKnife('kukri')`);
  await check('new round resets waves health time badges and accuracy without changing knife', `g.startGame();g.state.wave===1&&g.state.waveKills===0&&g.state.waveBreak===0&&g.state.kills===0&&g.state.hp===100&&g.state.time===180&&g.state.meleeAttempts===0&&g.state.meleeHits===0&&onlyKnife('kukri')&&waveStats(1)&&!document.getElementById('kill-banner').classList.contains('visible')&&g.enemies.every(e=>e.strike===null)`);
  await check('newyear headshot badge and expiry', `g.enemies.forEach(e=>e.cooldown=999);g.damageEnemy(g.enemies[0],200,true);const head=document.getElementById('kill-banner').dataset.rank==='headshot';for(let i=0;i<40;i++)g.update(.05);head&&!document.getElementById('kill-banner').classList.contains('visible')`);
  await check('switching maps repeatedly does not duplicate scene', `document.getElementById('back-menu').click();const count=g.scene.children.length;for(let i=0;i<4;i++){g.selectMap('cargo');g.selectMap('newyear');}g.scene.children.length===count&&g.enemies.length===6`);
  await check('newyear enemy can trigger defeat', `g.startGame();g.state.hp=1;g.enemies.forEach((e,i)=>e.cooldown=i===0?0:999);g.enemies[0].root.position.set(0,0,22.3);for(let i=0;i<12;i++)g.update(.05);g.state.mode==='lost'&&g.state.hp===0`);
  await check('melee defeat locks knife and map', `lockedSelection()&&onlyKnife('kukri')`);
  await check('pending strike cannot leak into the next wave', `prepareMelee('shovel');g.meleeAttack(true);clearWave();g.update(.01);finishBreak();g.enemies.forEach(e=>{e.cooldown=999;e.moveSpeed=0;});g.enemies[0].root.position.set(0,0,22.4);g.state.pitch=-.3;g.camera.rotation.set(-.3,0,0);advance(.5);g.state.wave===2&&g.state.kills===6&&g.state.waveKills===0&&g.enemies.every(e=>e.hp===100)&&g.state.meleeAttempts===1&&g.state.meleeHits===0&&g.state.cooldown===0&&onlyKnife('shovel')`);
  await check('restart during wave two keeps shovel but resets the whole match', `g.startGame();g.state.mode==='playing'&&g.state.wave===1&&g.state.waveKills===0&&g.state.waveBreak===0&&g.state.kills===0&&g.state.hp===100&&g.state.time===180&&g.state.meleeAttempts===0&&g.state.meleeHits===0&&onlyKnife('shovel')&&waveStats(1)`);
  await check('newyear timeout also uses remaining time', `g.state.time=.01;g.update(.05);g.state.mode==='lost'&&document.getElementById('result-title').textContent==='任务时间耗尽'&&lockedSelection()&&onlyKnife('shovel')`);

  await evaluate(`document.getElementById('back-menu').click();document.querySelector('[data-game-mode="endless"]').click();document.querySelector('[data-difficulty="elite"]').click();`);
  await check('mode and difficulty controls update menu and accessibility state', `g.state.modeType==='endless'&&g.state.difficulty==='elite'&&document.getElementById('newyear-mode-label').textContent==='无尽刀战'&&document.getElementById('mission-target').textContent.includes('∞')&&document.getElementById('mode-rules').textContent.includes('专家')&&document.getElementById('start').textContent.includes('无尽')&&document.querySelector('[data-game-mode="endless"]').getAttribute('aria-pressed')==='true'&&document.querySelector('[data-difficulty="elite"]').getAttribute('aria-pressed')==='true'`);
  await shot('newyear-endless-menu.png');
  await check('elite difficulty scales health damage windup and speed', `g.startGame();g.state.waveGoal===6&&g.enemies.every((e,i)=>e.hp===125&&e.attackDamage===34&&Math.abs(e.attackWindup-.46*.82)<1e-9&&Math.abs(e.moveSpeed-(2.6+i%3*.15)*1.12)<1e-9)`);
  await check('recruit difficulty and score multiplier use their own profile', `document.getElementById('back-menu').click();document.querySelector('[data-game-mode="classic"]').click();document.querySelector('[data-difficulty="recruit"]').click();localStorage.removeItem('cfm-best:newyear:classic:recruit');g.startGame();const scaled=g.enemies.every((e,i)=>e.hp===80&&e.attackDamage===20&&Math.abs(e.attackWindup-.46*1.25)<1e-9&&Math.abs(e.moveSpeed-(2.6+i%3*.15)*.9)<1e-9);g.damageEnemy(g.enemies[0],200,false);scaled&&g.state.score===100&&localStorage.getItem('cfm-best:newyear:classic:recruit')==='100'`);
  await check('kill combo scoring updates HUD and saves a new record', `document.getElementById('back-menu').click();document.querySelector('[data-difficulty="veteran"]').click();localStorage.removeItem('cfm-best:newyear:classic:veteran');g.startGame();g.damageEnemy(g.enemies[0],200,false);const first=g.state.score===125;g.damageEnemy(g.enemies[1],200,false);first&&g.state.score===263&&g.state.bestScore===263&&g.state.newRecord&&localStorage.getItem('cfm-best:newyear:classic:veteran')==='263'&&document.getElementById('score').textContent==='263'`);
  await check('result screen reports score and new record', `g.state.time=.01;g.update(.05);g.state.mode==='lost'&&document.getElementById('result-tag').textContent==='NEW HIGH SCORE'&&document.getElementById('result-score').textContent==='263'`);
  await check('blocked local storage does not claim a record was saved', `const original=Storage.prototype.setItem;let fallback=false;try{Storage.prototype.setItem=()=>{throw new Error('blocked')};g.startGame();for(const e of g.enemies.slice(0,3))g.damageEnemy(e,9999,false);g.state.time=.01;g.update(.05);fallback=g.state.mode==='lost'&&g.state.newRecord&&document.getElementById('result-description').textContent.includes('本次刷新前保持新纪录');}finally{Storage.prototype.setItem=original;}fallback`);
  await check('menu restores best score and equal score is not a new record', `document.getElementById('back-menu').click();const shown=document.getElementById('menu-best').textContent==='263';g.startGame();const start=g.state.recordAtStart===263&&g.state.score===0;g.damageEnemy(g.enemies[0],200,false);g.damageEnemy(g.enemies[1],200,false);shown&&start&&g.state.score===263&&!g.state.newRecord`);
  await check('best scores are isolated by map mode and difficulty', `document.getElementById('back-menu').click();document.querySelector('[data-difficulty="elite"]').click();const elite=document.getElementById('menu-best').textContent==='0';g.selectMap('cargo');const cargo=document.getElementById('menu-best').textContent==='0';g.selectMap('newyear');document.querySelector('[data-difficulty="veteran"]').click();const veteran=document.getElementById('menu-best').textContent==='263';document.querySelector('[data-game-mode="endless"]').click();const endless=document.getElementById('menu-best').textContent==='0';document.querySelector('[data-game-mode="classic"]').click();elite&&cargo&&veteran&&endless&&document.getElementById('menu-best').textContent==='263'`);
  await check('endless wave two introduces rushers without changing the six-kill goal', `document.querySelector('[data-game-mode="endless"]').click();g.startGame({wave:2});g.state.waveGoal===6&&g.enemies.length===6&&g.enemies[1].role==='rusher'&&g.enemies[1].hp===70&&g.enemies[1].moveSpeed>g.enemies[0].moveSpeed&&!g.enemies.some(e=>e.role==='boss')`);
  await check('endless wave three introduces heavy armor and eight enemies', `g.startGame({wave:3});g.state.waveGoal===8&&g.enemies.length===8&&g.enemies[2].role==='heavy'&&g.enemies[2].hp===220&&g.enemies[2].attackDamage===51&&g.enemies[1].role==='rusher'`);
  await check('endless wave five spawns a commander with charge telegraph geometry', `g.startGame({wave:5});g.state.waveGoal===10&&g.enemies.length===10&&g.enemies[0].role==='boss'&&g.enemies[0].hp===650&&g.enemies[0].attackDamage===84&&g.enemies[0].chargeRing&&g.enemies[0].root.scale.x>1.5`);
  await evaluate(`g.enemies.forEach(e=>{e.cooldown=999;e.moveSpeed=0;});g.enemies[0].root.position.set(0,0,10);g.camera.position.set(0,1.68,24);g.camera.rotation.set(-.08,0,0);g.state.mode='paused';`);
  await shot('newyear-boss.png');
  await check('boss charge telegraph can be interrupted by a melee hit', `g.state.mode==='playing';g.startGame({wave:5});g.enemies.forEach((e,i)=>{e.cooldown=999;if(i)e.alive=false;});const boss=g.enemies[0];boss.root.position.set(0,0,17);g.camera.position.set(0,1.68,24);boss.cooldown=0;g.update(.05);g.update(.05);const warned=boss.charge&&boss.chargeRing.visible;g.damageEnemy(boss,1,false,true);warned&&boss.alive&&boss.charge===null&&!boss.chargeRing.visible`);
  await check('boss charge damages on contact and clears its ring afterward', `const boss=g.enemies[0];boss.cooldown=0;g.update(.05);advance(1.25);g.state.hp===16&&boss.charge===null&&!boss.chargeRing.visible`);
  await check('boss death drops medical and boost supplies and shows commander feedback', `const boss=g.enemies[0];g.damageEnemy(boss,9999,true,true);!boss.alive&&boss.charge===null&&!boss.chargeRing.visible&&g.pickups.some(p=>p.type==='medkit')&&g.pickups.some(p=>p.type==='boost')&&document.getElementById('kill-title').textContent==='COMMANDER DOWN'&&document.getElementById('kill-type').textContent==='COMMANDER ELIMINATED'`);
  await evaluate(`g.startGame({wave:3});g.state.hp=50;g.state.time=90;clearWave();g.update(.01);g.state.mode='paused';`);
  await shot('newyear-endless-break.png');
  await check('endless break heals twenty adds time and continues after wave three', `g.state.mode='playing';const ok=g.state.wave===3&&g.state.waveBreak===4&&g.state.hp===70&&g.state.time===120;finishBreak();ok&&g.state.mode==='playing'&&g.state.wave===4&&g.state.waveGoal===8&&document.getElementById('result').hidden`);
  await check('endless goals grow through twelve enemies and bosses never end the run', `g.startGame();const goals=[6,6,8,8,10,10,12,12];let valid=true;for(let wave=1;wave<=8;wave++){valid=valid&&g.state.wave===wave&&g.state.waveGoal===goals[wave-1]&&g.enemies.length===goals[wave-1];g.state.hp=50;g.state.time=90;clearWave();g.update(.01);valid=valid&&g.state.mode==='playing'&&g.state.waveBreak===4&&g.state.hp===70&&g.state.time===120;finishBreak();valid=valid&&g.state.mode==='playing'&&g.state.wave===wave+1&&g.state.waveGoal===goals[Math.min(wave,7)]&&g.state.waveKills===0;}valid&&g.state.wave===9&&g.state.waveGoal===12&&document.getElementById('result').hidden`);
  await check('medkit pickup heals and awards points only when needed', `document.getElementById('back-menu').click();document.querySelector('[data-game-mode="classic"]').click();prepareMelee('kukri');g.state.hp=60;g.spawnPickup('medkit',g.camera.position.x,g.camera.position.z);g.update(.01);g.state.hp===90&&g.state.score===50&&g.pickups.length===0&&document.getElementById('pickup-feedback').textContent.includes('生命 +30')`);
  await check('solid cover blocks pickup collection', `prepareMelee('kukri');g.state.hp=60;g.camera.position.set(-4.8,1.68,0);g.spawnPickup('medkit',-3.6,0);g.update(.01);g.state.hp===60&&g.state.score===0&&g.pickups.length===1&&g.pickups[0].type==='medkit'`);
  await check('fatal damage ends the frame before nearby supplies can heal or score', `prepareMelee('kukri');g.state.hp=1;g.spawnPickup('medkit',g.camera.position.x,g.camera.position.z);const e=g.enemies[0];e.root.position.set(g.camera.position.x,0,g.camera.position.z-1.1);e.cooldown=0;e.strike={elapsed:e.attackWindup-.01,hit:false,yaw:0};g.update(.05);g.state.mode==='lost'&&g.state.hp===0&&g.state.score===0&&g.pickups.length===1&&!document.getElementById('result').hidden`);
  await check('ammo pickup refills only the selected rifle reserve', `prepare('ak','cargo');g.state.reserves.ak=120;g.spawnPickup('ammo',g.camera.position.x,g.camera.position.z);g.update(.01);g.state.reserves.ak===180&&g.state.score===50&&onlyInventory('ak')&&g.pickups.length===0`);
  await check('tactical boost increases live weapon damage by twenty-five percent', `prepare('ak','cargo');g.spawnPickup('boost',g.camera.position.x,g.camera.position.z);g.update(.01);const active=g.state.boostTime>11.9;g.camera.position.set(-6,1.1,15);g.camera.rotation.set(0,0,0);g.state.aiming=true;g.state.cooldown=0;g.fire();active&&g.enemies[0].hp===52.5&&document.getElementById('boost-status').textContent.includes('伤害 +25%')`);
  await check('boost expires and normal weapon damage returns', `prepare('ak','cargo');g.spawnPickup('boost',g.camera.position.x,g.camera.position.z);g.update(.01);g.state.boostTime=.01;g.update(.05);const expired=g.state.boostTime===0;g.camera.position.set(-6,1.1,15);g.camera.rotation.set(0,0,0);g.state.aiming=true;g.state.cooldown=0;g.fire();expired&&g.enemies[0].hp===62`);
  await check('uncollected supplies expire without remaining in the scene', `prepareMelee('kukri');g.enemies.forEach(e=>e.moveSpeed=0);g.spawnPickup('boost',20,-20);advance(28.1);g.pickups.length===0&&!document.getElementById('pickup-feedback').classList.contains('visible')`);
  await check('dodge moves backward grants invulnerability and enters cooldown', `prepareMelee('kukri');const z=g.camera.position.z;const accepted=g.dodge();const cooldown=g.state.dodgeCooldown;g.update(.05);const invulnerable=g.state.invulnerable>0;advance(.2);const moved=g.camera.position.z;accepted&&cooldown===3&&invulnerable&&moved-z>2&&g.state.dodgeCooldown>2.7&&g.dodge()===false&&document.getElementById('dodge-status').textContent.includes('Q 闪避')`);
  await check('perfect dodge avoids damage and awards bonus score', `prepareMelee('kukri');g.dodge();const e=g.enemies[0];e.root.position.set(g.camera.position.x,0,g.camera.position.z-1.1);e.cooldown=0;e.strike={elapsed:e.attackWindup-.01,hit:false,yaw:0};g.update(.05);g.state.hp===100&&g.state.perfectDodges===1&&g.state.score===25&&document.getElementById('melee-feedback').textContent.includes('完美闪避')`);
  await check('one dodge awards its perfect bonus only once', `prepareMelee('kukri');g.dodge();for(const e of g.enemies.slice(0,2)){e.root.position.set(g.camera.position.x,0,g.camera.position.z-1.1);e.cooldown=0;e.strike={elapsed:e.attackWindup-.01,hit:false,yaw:0};}g.update(.05);g.state.hp===100&&g.state.perfectDodges===1&&g.state.score===25&&g.state.dodgeRewarded`);
  await check('dodge cooldown recovers and can be used again', `g.enemies.forEach(e=>e.cooldown=999);advance(3.1);g.state.dodgeCooldown===0&&g.dodge()&&g.state.dodgeTime>0`);
  await check('dodge cancels a pending melee strike instead of landing after the roll', `prepareMelee('kukri');g.meleeAttack();g.dodge();advance(.5);g.state.meleeAttempts===1&&g.state.meleeHits===0&&g.enemies[0].hp===100&&!g.camera.children.find(o=>o.geometry?.type==='RingGeometry').visible`);
  await check('Q keyboard binding triggers tactical dodge', `prepareMelee('kukri');window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyQ'}));const active=g.state.dodgeTime>0&&g.state.dodgeCooldown===3;window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyQ'}));active`);
  await check('cargo elite enemies use scaled damage speed and cooldown', `document.getElementById('back-menu').click();document.querySelector('[data-game-mode="classic"]').click();g.selectMap('cargo');document.querySelector('[data-difficulty="elite"]').click();g.startGame();const scaled=g.enemies[0].attackDamage===10&&Math.abs(g.enemies[0].moveSpeed-1.5*1.12)<1e-9;g.camera.position.set(-6,1.68,13);g.enemies.forEach((e,i)=>e.cooldown=i===0?0:999);const old=Math.random;Math.random=()=>0;g.update(.05);Math.random=old;scaled&&g.state.hp===90&&g.enemies[0].cooldown>0&&g.enemies[0].cooldown<1.6*.82+.66`);
  await check('cargo endless uses the same roster with rifle-scale boss stats', `document.getElementById('back-menu').click();document.querySelector('[data-game-mode="endless"]').click();g.startGame({wave:5});g.state.waveGoal===10&&g.enemies[0].role==='boss'&&g.enemies[0].hp===813&&g.enemies[0].attackDamage===21&&g.enemies[0].chargeRing===undefined&&g.enemies[1].role==='rusher'&&g.enemies[2].role==='heavy'`);
  await check('endless timeout produces an endless challenge result', `g.startGame({wave:5});g.state.time=.01;g.update(.05);g.state.mode==='lost'&&document.getElementById('result-title').textContent==='无尽挑战结束'&&document.getElementById('result-description').textContent.includes('第 5 波')`);
  assert.deepEqual(errors, []);
  checks.push('no runtime or console errors');
  console.log(JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
} finally {
  if (ws?.readyState === WebSocket.OPEN) { try { await send('Browser.close'); } catch {} ws.close(); }
  browser.kill();
  for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('Browser closed')); }
  await delay(300);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
}
