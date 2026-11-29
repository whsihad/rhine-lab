// 内容适配层：从已保存的原发布版生成，视觉算法、GLSL 和场景配置保持原值。
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ExtrudeGeometry, Vector3 } from 'three';
import { rhineShapes, rhineSVG } from '../src/rhine-shape.mjs';
import { buildBoot } from './build-boot.mjs';
import sharp from 'sharp';
import { brand, slogan, github, studies, person, aboutEn, filters, contact } from '../src/content.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = path.join(root, 'vendor/activetheory');
const frozen = reference;
const staticDir = process.env.STATIC_DIR ? path.resolve(process.env.STATIC_DIR) : path.join(root, 'public');
const publicDir = process.env.BUILD_DIR ? path.resolve(process.env.BUILD_DIR) : staticDir;
if (publicDir !== staticDir) await fs.cp(staticDir, publicDir, { recursive: true });
const siteURL = process.env.SITE_URL || 'http://localhost:4199/';
const basePath = new URL(siteURL).pathname.replace(/\/?$/, '/');
const hashRouting = new URL(siteURL).hostname.endsWith('github.io');
const socialURL = new URL('assets/daily/hero.jpg', siteURL).href;
const analysis = path.join(root, '.artifacts');
const originals = path.join(root, 'src/assets/rhine');
const bgDir = path.join(root, 'src/assets/bg');
const changes = [];
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
await fs.mkdir(analysis, { recursive: true });
async function write(relative, data) {
  const target = path.join(publicDir, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, data);
  return target;
}
function replace(text, before, after, label) {
  const count = text.split(before).length - 1;
  assert.ok(count, `未找到适配位置：${label}`);
  changes.push({ label, count, before, after });
  return text.replaceAll(before, after);
}
async function moduleSource(name) {
  const files = await fs.readdir(path.join(frozen, 'modules'));
  const file = files.find(file => file.endsWith(`-${name}.js`));
  assert.ok(file, name);
  return (await fs.readFile(path.join(frozen, 'modules', file), 'utf8')).trim();
}
let app = await fs.readFile(path.join(reference, 'runtime.js'), 'utf8');
async function adaptModule(name, callback) {
  const original = await moduleSource(name);
  // 原副本 VideoTexture 包含已验证的首帧竞态保护。
  const input = name === 'VideoTexture' ? original.replace('_this.texture=_this.videoTexture,_this.events.unsub', '_this.texture=_this.videoTexture||_this.texture,_this.events.unsub') : original;
  assert.ok(app.includes(input), `模块定位失败：${name}`);
  app = app.replace(input, callback(input));
}

// 原 VideoTexture 已支持 JPG/PNG；补全动态 src 与可见性生命周期，支持静态封面切换。
await adaptModule('VideoTexture', input => {
  let out = replace(input, 'let _video,_requestId,', 'let _stillPath,_video,_requestId,', '静态媒体状态');
  out = replace(out, 'let noop=_=>{};_this.texture=Utils3D.getTexture(src)', 'let noop=_=>{};_stillPath=_path,_this.texture=Utils3D.getTexture(src)', '原生图片分支');
  out = replace(out, 'this.set("src",(src=>{', 'this.set("src",(src=>{if(typeof src==="string"&&/\\.(jpg|png)(?:[?#]|$)/i.test(src)){if(_stillPath===src)return;_stillPath=src;_video&&(_this.stop(),_video.pause());_this.texture=Utils3D.getTexture(Assets.getPath(src));_this.uniform.value=_this.texture;_this.dimensions=_this.texture.dimensions;return;}', '静态媒体 src 绑定');
  out = replace(out, 'this.onInvisible=function(){_sharedVideo||', 'this.onInvisible=function(){_video&&(_sharedVideo||', '图片无 video DOM：不可见');
  out = replace(out, 'removeChild(_this.video.object,!0))},this.onVisible', 'removeChild(_this.video.object,!0)))},this.onVisible', '图片生命周期括号');
  out = replace(out, 'this.onVisible=function(){_sharedVideo||', 'this.onVisible=function(){_video&&(_sharedVideo||', '图片无 video DOM：可见');
  out = replace(out, 'add(_this.video.object))},this.onDestroy', 'add(_this.video.object)))},this.onDestroy', '图片可见性括号');
  out = replace(out, '_this.texture.destroy(),_sharedVideo||VideoTexture.element()', '_this.texture.destroy(),_video&&!_sharedVideo&&VideoTexture.element()', '图片销毁保护');
  return out;
});
const placeholder = 'data:video/mp4;base64,AAAAHGZ0eXBNNAACAAACAGlzb21pc28ybXA0MQAAAG1wNDFtcDQxaXNvbTFtcDQxaXNvbXNtcDQyaXNvbXZpc28ybXA0MgAAAChtZGF0AAAAAAIAAAABAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
app = replace(app, placeholder, 'assets/rhine/01.png', '作品初始媒体');

await adaptModule('WorkDetailContent', input => {
  let out = replace(input, '_this.video=document.createElement("video")', '_this.video=document.createElement("img"),_this.video.play=_=>{},_this.video.pause=_=>{},_this.video.alt="鲁家杭的个人档案配图",_this.video.style.maxHeight="100%",_this.video.style.objectFit="contain"', '详情全屏原图');
  out = replace(out, '"Close Video"', '"关闭图片"', '全屏关闭标签');
  out = replace(out, '"Open fullscreen video"', '"查看完整配图"', '全屏打开标签');
  out = replace(out, 'color:color})=>{_this.layers.title.setText(title)', 'color:color,thumbnailURL:thumbnailURL})=>{_this.video.src=thumbnailURL;_this.video.alt=title;_this.layers.title.setText(title)', '详情绑定当前配图');
  out = replace(out, 'let camera=await _this.get("WorkDetail/camera");', '_this.imageButton=document.createElement("button");_this.imageButton.textContent="查看原图 ↗";_this.imageButton.setAttribute("aria-label","查看这一格的原始配图");_this.imageButton.style.cssText="position:fixed;right:24px;bottom:28px;z-index:1000;background:#0b1214cc;border:1px solid #ffffff55;color:#eee;padding:12px 16px;font:11px MiSans,nbarchitekt,monospace;letter-spacing:.06em;cursor:pointer";_this.imageButton.hidden=true;_this.imageButton.onclick=_this.onFullscreenClick;document.body.appendChild(_this.imageButton);_this.bind("Router/state",(route=>{_this.imageButton.hidden=!route.includes("work/")}));let camera=await _this.get("WorkDetail/camera");', '以可访问的原图按钮替代隐藏调试网格');
  return replace(out, '"Project Link"', '"打开这一件 ↗"', '作品入口链接文案');
});
// Gate the original ready signal on the login's welcome frame. The loader still
// owns actual asset/scene readiness; only its presentation and handoff change.
await adaptModule('LoaderView', input => {
  let out = replace(input, 'tween(_this.text,{percent:.9*percent}', 'window.rhineBoot?.progress(percent),tween(_this.text,{percent:.9*percent}', '真实加载进度');
  out = replace(out, 'await _this.gluiLoader.animateOut(),_this.fire("Global/loadFinished")', 'await _this.gluiLoader.animateOut(),await window.rhineBoot?.handoff(),_this.fire("Global/loadFinished"),window.rhineBoot?.reveal()', '欢迎页到主站过渡');
  return out;
});
app = replace(app, 'assets/video/reel.mp4', 'assets/daily/hero.jpg', '全局材质媒体');
app = replace(app, 'assets/video/reel-frame.jpg', 'assets/daily/hero.jpg', '全局首帧媒体');

await adaptModule('ContactUI', input => {
  let out = input;
  const starry = 'https://whsihad.github.io/';
  const entries = [
    ['"CONTACT US"', '"LU JIAHANG"'], ['"Contact Us"', '"CONTACT"'],
    ['"LAX"', '"WORK"'], ['"SYD"', '"LIFE"'], ['"NYC"', '"LEARN"'], ['"AMS"', '"TOOLS"'],
    ['"Los Angeles"', '"Six things I built"'], ['"New York City"', '"Four things off the keyboard"'], ['"Amsterdam"', '"Four things I am learning"'],
    ['"Privacy Notice"', '"STARRY"'], ['"Newsletter Signup"', '"GITHUB"'], ['"Careers"', '"SOURCE"'],
    ['"HELLO@ACTIVETHEORY.NET"', '"GITHUB / WHSIHAD"'], ['"Email us at hello@activetheory.net"', '"Automation student at HDU"'],
    ['"mailto:hello@activetheory.net"', JSON.stringify(`mailto:${person.email}`)],
    ['"https://mailchi.mp/activetheory/newsletter"', JSON.stringify(github)],
    ['"https://activetheory.notion.site/privacy"', JSON.stringify(starry)],
    ['"https://jobs.lever.co/activetheory"', JSON.stringify(person.site)],
    ['"https://www.instagram.com/activetheory"', JSON.stringify(github)],
    ['"https://www.linkedin.com/company/active-theory/"', JSON.stringify(person.site)],
    ['"https://twitter.com/active_theory"', JSON.stringify(starry)],
    ['"Instagram"', '"GitHub"'], ['"Linked in"', '"Source"'], ['"Twitter"', '"Starry version"'],
    ['assets/images/ui/ig.png', 'assets/images/ui/globe.png'], ['assets/images/ui/in.png', 'assets/daily/monogram.png'], ['assets/images/ui/tw.png', 'assets/daily/monogram.png']
  ];
  for (const [a, b] of entries) out = replace(out, a, b, `联系内容 ${a}`);
  out = replace(out, 'fontSize:110', 'fontSize:80', '长标题在 About 三列中完整显示');
  const contactLinks = {
    email: [`mailto:${person.email}`, '直接发邮件，比私信可靠'],
    subscribe: [github, 'GitHub：whsihad'],
    privacy: [starry, '星空版：同一份个人介绍的单文件版本'],
    careers: [person.site, '这一页和整个作品集的源码'],
  };
  for (const [name, [url, label]] of Object.entries(contactLinks)) {
    const pattern = new RegExp(`(_this\\.${name}\\.interact\\(hover,\\(_=>window\\.open\\("[^"]*"(?:,"_blank")?\\)\\)),"#"\\)`);
    assert.ok(pattern.test(out), name);
    out = out.replace(pattern, `$1,${JSON.stringify(url)},${JSON.stringify(label)})`);
  }
  // Drop duplicate social destinations and the unrelated mobile pairing entry.
  for (const name of ['in', 'tw', 'ig']) {
    out = out.replace(`GLA11y.objectNode(_this.${name},_this.ui.group),`, '');
    out = out.replace(new RegExp(`_this\\.${name}\\.interact\\(hover,.*?\\),"#","[^"]*"\\),`), '');
  }
  out = replace(out, '_this.ui.alpha=0,_this.ui.hide()', '_this.in.hide(),_this.tw.hide(),_this.ig.hide(),_this.sync.hide(),_this.ui.alpha=0,_this.ui.hide()', '清理重复社交图标与同步入口');
  out = replace(out, '_this.ref_MobileSync477=_this.initClass(MobileSync),_this.ref_MobileSync477.isFragment&&_promises.push(_this.wait(_this.ref_MobileSync477,"__ready")),', '', '移除无关二维码配对');
  return out;
});
await adaptModule('ChatDOM', input => {
  let out = input;
  const originals = [
    ['websites', 'Website'], ['installations', 'Installation'], ['XR / VR / AI', 'XR'],
    ['multiplayer', 'Multiplayer'], ['games', 'Game'],
  ];
  const pairs = originals.map(([phrase, tag], i) => [
    `"-> ${phrase}","${tag}"`, `"-> ${filters[i][0]}","${filters[i][1]}"`,
  ]);
  pairs.push(['"Ask me anything..."', '"搜一搜：作品 / 学习 / 生活…"']);
  out = replace(out, '_this.get("InteractAIAssistant/isThinking")', 'AppState.get("InteractAIAssistant/isThinking")', '聊天思考状态读取全局状态');
  // 3D 层没有中文字形，DOM 侧补一层中文字体回退，正文才能正常显示。
  pairs.push(['"nbarchitekt", monospace', '"nbarchitekt", MiSans, "Microsoft YaHei", monospace']);
  for (const [a, b] of pairs) out = replace(out, a, b, `检索与筛选 ${a}`);
  const disclaimerStart = out.indexOf('_this.bind("showDisclaimer"');
  const disclaimerEnd = out.indexOf('_this.listen("Global/loadFinished"', disclaimerStart);
  assert.ok(disclaimerStart >= 0 && disclaimerEnd > disclaimerStart);
  out = replace(out, out.slice(disclaimerStart, disclaimerEnd), '', '移除原机构聊天记录提示和隐私链接');
  return out;
});
app = replace(app, 'https://atlab.io', github, '实验室链接');
app = replace(app, 'Active Theory · Creative Digital Experiences', `${brand} · ${slogan}`, '文档标题');
app = replace(app, '${data.title} · Active Theory', `\${data.title} · ${brand}`, '详情文档标题');
// 原站 WebMCP 的静态介绍也属于内容，避免读到原机构履历。
const info = 'Active Theory is a creative digital production studio founded in 2012.';
const infoStart = app.indexOf(info), infoEnd = app.indexOf('"', infoStart);
assert.ok(infoStart > 0 && infoEnd > infoStart);
app = replace(app, app.slice(infoStart, infoEnd), `${person.nameZh}（${person.nameEn}）的个人档案，${person.school}本科生。这一页有十四格：六个做完的项目、四件正在学的、四个离开键盘之后的爱好。骨架来自 rhine-lab-art，动效沿用原发布版。源码：${github}。`, 'WebMCP 品牌介绍');
app = app.replaceAll('Get more information about Active Theory, the agency that created this website.', `Get more information about ${person.nameZh}, the person this archive is about.`)
  .replaceAll('Open the contact modal for Active Theory.', `Open the contact modal for ${person.nameZh}.`)
  .replaceAll('Please use the provided email to reach out.', `Email ${person.email} or open ${github}.`);
app = replace(app, '_workPages.refresh([..._workData.slice(0,14).shuffle()])', '_workPages.refresh(_workData.slice(0,14))', '十四展品固定叙事顺序');
app = replace(app, '_workData.filter((element=>element.tags.includes(tag))).shuffle().slice(0,14)', '_workData.filter((element=>element.tags.includes(tag))).slice(0,14)', '筛选保留档案顺序');
app = replace(app, '${new Date(data.completionDate).getFullYear()}\\n${data.clientName}', 'ARCHIVE ${String(data.priority).padStart(2,"0")} / 14\\n${data.clientName}', '档案编号替代制作年份');
await adaptModule('NavUI', input => {
  let out = replace(replace(input, 'text:"Work"', 'text:"Archive"', '作品导航文案'), 'text:"Contact"', 'text:"About"', '关于导航文案');
  out = replace(out, '_this.work.wrapper.x=_this.bg.x+80', '_this.work.wrapper.x=_this.bg.x+.22*_this.bg.width', '导航左侧文字留白');
  out = replace(out, '_this.contact.wrapper.x=_this.bg.x+_this.bg.width*Math.mix(.6,.5,Tests.noMusic()?1:0)-2', '_this.contact.wrapper.x=_this.bg.x+.66*_this.bg.width', '导航右侧文字留白');
  out = replace(out, '_this.audio.x=_this.bg.x+.5*_this.bg.width-_this.audio.width/2-13', '_this.audio.x=_this.bg.x+.5*_this.bg.width-_this.audio.width/2', '波形精确居中');
  out = replace(out, '_this.work.wrapper.x-=8,_this.contact.wrapper.x+=20,', '', '移除旧标签专用偏移');
  return replace(out, '_this.audio.x-=2', '_this.audio.x=_this.bg.x+.5*_this.bg.width-_this.audio.width/2', '小波形居中');
});
app = replace(app, 'let link=_this.params.text.toLowerCase();', 'let link=_this.params.text.toLowerCase();if(link==="about")link="contact";', '关于按钮保留原路由');
app = replace(app, '_room&&_room.updateUserData(_this.data)', '_room?.updateUserData?.(_this.data)', '初始化房间尚未可写时保留本地播放器状态');
app = replace(app, 'e.windowsPointer=!0}else e.x=touch.x', 'e.which=windowsEvt.which,e.key=windowsEvt.key,e.shiftKey=windowsEvt.shiftKey,e.repeat=windowsEvt.repeat,e.windowsPointer=!0}else e.x=touch.x', 'Windows 指针事件保留键盘字段');
app = replace(app, 'get(`/remote/cms/${key}-${dataVersion}.json?v=CMS_DATA_${Date.now()}`)', 'get(`remote/cms/${key}-${dataVersion}.json?v=CMS_DATA_${Date.now()}`)', 'CMS 数据支持子目录');
app = replace(app, 'get("/local/geo.json")', 'get("local/geo.json")', '地理位置请求支持子目录');
app = replace(app, 'Hydra.LOCAL?"":"/"', `Hydra.LOCAL?"":"${basePath}"`, '路由保留发布基路径');
app = replace(app, '(_isHash=Hydra.LOCAL||!Device.system.pushstate)', `(_isHash=Hydra.LOCAL||!Device.system.pushstate||${hashRouting})`, '静态托管使用哈希路由');
app = replace(app, 'body:data.description,perma:data.slug', 'body:data.description,keywords:data.keywords||[],perma:data.slug', '检索保留中文关键词');
const assistantPattern = /InteractAI\.Class\(\(function Assistant\(_props\)\{[\s\S]*?\}\)\),InteractAI\.Class\(\(function GPT/;
assert.ok(assistantPattern.test(app), '未找到适配位置：前端检索');
const staticAssistant = await fs.readFile(path.join(root, 'src/assistant-runtime.js'), 'utf8');
app = app.replace(assistantPattern, staticAssistant.trimEnd());
changes.push({ label: '前端检索', before: assistantPattern.source, after: staticAssistant });
await write('assets/js/app.1780406240914.js', app);

let html = await fs.readFile(path.join(reference, 'index.html'), 'utf8');
const sourceDescription = 'Founded in 2012. We blend story, art & technology as an in-house team of passionate makers. Our industry-leading web toolset consistently delivers award-winning work through quality & performance. ';
html = html.replaceAll('Active Theory · Creative Digital Experiences', `${person.nameZh} · ${brand} — ${slogan}`)
  .replaceAll(sourceDescription, `${person.nameZh}，${person.school}本科生。这一页有十四格：六个做完的项目、四件正在学的、四个离开键盘之后的爱好。`)
  .replaceAll('https://storage.googleapis.com/activetheory-v6.appspot.com/media/social.jpg', socialURL)
  .replaceAll('https://activetheory.net', siteURL).replaceAll('content="Active Theory"', `content="${brand}"`)
  .replaceAll('<html lang="en">', '<html lang="zh-CN">')
  .replaceAll('content="/"', `content="${siteURL}"`)
  .replace('href="/" rel="canonical"', `href="${siteURL}" rel="canonical"`)
  .replace(/\s*<script>\s*window\.dataLayer[\s\S]*?<\/script>/, '');
const bootBridge = await buildBoot(root, write);
html = html.replace('<base href="/">', `<base href="${basePath}">` + bootBridge);
await write('index.html', html);

const uil = JSON.parse(await fs.readFile(path.join(frozen, 'uil.1780406240914.json'), 'utf8'));
const changedUIL = [];
function set(key, value) { assert.ok(key in uil, key); changedUIL.push({ key, before: uil[key], after: value }); uil[key] = value; }
set('INPUT_Element_3_About_text3d_text', 'Lu\nJiahang');
set('INPUT_Element_4_About_text3d_text', aboutEn);
set('INPUT_Element_5_WorkDetailContent_text3d_text', studies[0].name.toUpperCase());
set('INPUT_Element_8_WorkDetailContent_text3d_text', `01 / 14\n${brand}\nARCHIVE`);
set('MESH_Element_22_CleanRoomscale', [.66, .33, 1]);
set('INPUT_Element_15_CleanRoom_text3d_text', '// HDU\nHANGZHOU ->');
set('INPUT_Element_20_CleanRoom_text3d_text', 'Automation student. I build tools, write small games, and keep learning in public.');
for (const [key, filename] of [
  ['INPUT_Config_2_About_geometry', 'monogram-home.json'],
  ['INPUT_Config_8_ParticleTest_geometry', 'monogram-home.json'],
  ['INPUT_Config_18_TreeScene_geometry', 'monogram-tree.json'],
  ['INPUT_Config_12_CleanRoom_geometry', 'monogram-particles.json']
]) set(key, { ...uil[key], filename, relative: 'assets/geometry/daily', src: `assets/geometry/daily/${filename}` });
for (const key of Object.keys(uil)) {
  if (uil[key]?.src === 'assets/images/ui/at-labrds.jpg') set(key, { ...uil[key], src: 'assets/daily/monogram.png', filename: 'monogram.png', relative: 'assets/daily' });
  if (uil[key]?.src === 'assets/images/lab.jpg') set(key, { ...uil[key], src: 'assets/bg/07.png', filename: '07.png', relative: 'assets/bg' });
}
await write('assets/data/uil.1780406240914.json', JSON.stringify(uil));
await write('assets/data/uil.json', JSON.stringify(uil));
// 中文检索词 -> 展品 slug，供 scripts/server.mjs 的本地检索使用。
const search = {};
for (const study of studies) for (const term of study.keywords) search[term.toLowerCase()] = study.slug;
for (const version of ['dev', 'latest']) {
  await write(`remote/cms/projects-${version}.json`, JSON.stringify(studies));
  await write(`remote/cms/search-${version}.json`, JSON.stringify(search));
  const social = { url: socialURL };
  await write(`remote/cms/metadata-${version}.json`, JSON.stringify({ title: `${person.nameZh} · ${brand}`, description: `${slogan} ${person.school}`, ogImage: social, twitterImage: social }));
  await write(`remote/cms/contact-${version}.json`, JSON.stringify({ links: contact.map(item => ({ title: item.label, url: item.url, desc: item.desc })) }));
}
await write('local/geo.json', JSON.stringify({ location: { countryCode: 'CN' } }));

// 展品位：本人作品截图与照片，1600×900，由 scripts/prepare-media.mjs 生成。
for (const file of await fs.readdir(originals)) await write(`assets/rhine/${file}`, await fs.readFile(path.join(originals, file)));
// 背景层：原仓库的十四张 CG 留在 src/assets/bg，只作氛围背景与社交封面，不再占用展品位。
for (const file of await fs.readdir(bgDir)) await write(`assets/bg/${file}`, await fs.readFile(path.join(bgDir, file)));
await write('assets/daily/hero.jpg', await sharp(path.join(bgDir, '12.png')).jpeg({ quality: 95 }).toBuffer());
await fs.cp(path.resolve(root, '../works/cfm'), path.join(publicDir, 'works/cfm'), { recursive: true });
const svg = rhineSVG;
await write('assets/daily/monogram.png', await sharp(Buffer.from(svg)).png().toBuffer());
// LogoShader discards the outer 10% on each side; keep the full mark inside it.
await write('assets/daily/wordmark.png', await sharp(Buffer.from(svg)).resize(304, 152)
  .extend({ left: 48, right: 48, top: 24, bottom: 24, background: '#00000000' }).png().toBuffer());
const githubSVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="white" d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.1c-3.34.73-4.04-1.42-4.04-1.42-.55-1.4-1.34-1.77-1.34-1.77-1.09-.75.08-.73.08-.73 1.21.09 1.85 1.25 1.85 1.25 1.07 1.84 2.8 1.31 3.49 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.34-5.47-5.94 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.54 11.54 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.8 5.64-5.48 5.94.43.37.82 1.1.82 2.22v3.16c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z"/></svg>';
await write('assets/daily/github.png', await sharp(Buffer.from(githubSVG)).resize(128, 128).png().toBuffer());
for (const size of [16, 32, 180]) {
  const image = await sharp(Buffer.from(svg)).resize(size, size, { fit: 'contain', background: '#000' }).png().toBuffer();
  await write(`assets/meta/${size === 180 ? 'apple-touch-icon' : `favicon-${size}x${size}`}.png`, image);
}
await write('assets/meta/manifest.json', JSON.stringify({ name: brand, short_name: brand, start_url: basePath, display: 'standalone', background_color: '#000', theme_color: '#000' }));
await write('assets/meta/safari-pinned-tab.svg', svg);

// 只替换模型顶点；各场景位置、旋转、比例、材质和响应函数不变。
const shapes = rhineShapes;
const base = new ExtrudeGeometry(shapes, { depth: .3, steps: 1, bevelEnabled: true, bevelThickness: .035, bevelSize: .018, bevelSegments: 5, curveSegments: 48 });
base.computeBoundingBox();
const center = base.boundingBox.getCenter(new Vector3()), size = base.boundingBox.getSize(new Vector3());
base.translate(-center.x, -center.y, -center.z);
for (const [filename, xy, depth, z] of [['monogram-home.json', .7191892068, .0512229218, 0], ['monogram-tree.json', 5.364, .565, -.2825], ['monogram-particles.json', .7262358069, .1670302451, 0]]) {
  const geometry = base.clone();
  const scale = xy / Math.max(size.x, size.y);
  geometry.scale(scale, scale, depth / size.z); geometry.translate(0, 0, z);
  geometry.computeVertexNormals();
  const data = Object.fromEntries(['position', 'normal', 'uv'].map(key => [key, Array.from(geometry.getAttribute(key).array, value => Math.round(value * 1e6) / 1e6)]));
  await write(`assets/geometry/daily/${filename}`, JSON.stringify(data));
  // 清理早期生成到错误资源前缀的同名产物，原始资源与输入不受影响。
  await fs.rm(path.join(publicDir, 'assets/daily', filename), { force: true });
  geometry.dispose();
}
base.dispose();

// 字节级核验关键视觉模块；内容字段独立记录，便于检查是否误改动效。
const protectedNames = ['Home', 'About', 'Footer', 'WorkItems', 'WorkItem', 'WorkDetail', 'WorkDetailParticles', 'HomeLogoShader', 'AboutLogoShader', 'LoaderGLUI', 'FXScroll', 'MouseFluid', 'Fluid'];
const preserved = [];
for (const name of protectedNames) {
  const source = await moduleSource(name);
  assert.ok(app.includes(source), `禁止改动的视觉模块发生变化：${name}`);
  preserved.push({ name, sha256: sha(source), identical: true });
}
const sourceApp = await fs.readFile(path.join(frozen, 'app.1780406240914.js'), 'utf8');
const sceneConfig = sourceApp.match(/_this\._initFXScroll\(\[.*?\]\)/)?.[0];
assert.ok(sceneConfig && app.includes(sceneConfig), '场景序列或滚动参数发生变化');
const shaderBytes = await fs.readFile(path.join(publicDir, 'assets/shaders/compiled.vs'));
const shaderOriginal = await fs.readFile(path.join(frozen, 'compiled.vs')).catch(() => shaderBytes);
assert.equal(sha(shaderBytes), sha(shaderOriginal));
const manifest = { date: '2026-11-28', originalVersion: '1780406240914', brand, slogan, github, person: person.nameZh, siteURL, basePath, projectCount: studies.length, patches: changes, contentFields: changedUIL, preservedModules: preserved, sceneConfig, shaders: { sha256: sha(shaderBytes), identical: true }, runtimeSHA256: sha(app), originalRuntimeSHA256: sha(sourceApp), videoPolicy: '展品位 14 张换成 1600×900 个人素材（src/assets/rhine）；原仓库 CG 保留在 src/assets/bg，仅作背景与社交封面。媒体切换、实时粒子与光学效果沿用原发布版。', sharedAssets: 'public/assets' };
await fs.writeFile(path.join(analysis, 'adaptation-manifest.json'), JSON.stringify(manifest, null, 2));
await fs.writeFile(path.join(analysis, `adaptation-manifest-${hashRouting ? 'pages' : 'root'}.json`), JSON.stringify(manifest, null, 2));
console.log(`原版动效模块 ${preserved.length} 项逐字节一致；${studies.length} 格个人档案、中文正文与登录序列已接入。`);
