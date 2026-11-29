// 展品配图：把鲁家杭自己的作品截图与照片统一成骨架要求的 1600×900，写入 src/assets/rhine/。
// 原仓库的 14 张明日方舟 CG 已移到 src/assets/bg/，只作背景与社交封面，不再占用展品位。
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.resolve(root, '..');
const outDir = path.join(root, 'src/assets/rhine');
const WIDTH = 1600, HEIGHT = 900;

// [编号, 站点内相对路径, 中文说明]
const sources = [
  ['01', 'assets/projects/w1.jpg', '10×10 双人海战棋 项目截图'],
  ['02', 'assets/projects/w2.jpg', '霓虹方块 项目截图'],
  ['03', 'assets/projects/w3.jpg', '退房时间 项目截图'],
  ['04', 'assets/projects/w4.jpg', '雷霆战机 项目截图'],
  ['05', 'assets/projects/w5.jpg', '长征·从瑞金到会宁 项目截图'],
  ['06', 'assets/projects/w6.png', '交火地带·单人训练场 项目截图'],
  ['07', 'assets/gen/g-night.jpg', '深夜桌面意象（AI 生成）'],
  ['08', 'assets/gen/g-pad.jpg', '键盘与硬件意象（AI 生成）'],
  ['09', 'assets/gen/g-desk.jpg', 'DESK AT NIGHT 桌面意象（AI 生成）'],
  ['10', 'assets/photos/p03.jpg', '杭州电子科技大学 校园照片'],
  ['11', 'assets/gen/g-space.jpg', '太空意象（AI 生成）'],
  ['12', 'assets/photos/p06.jpg', '城市漫步 照片'],
  ['13', 'assets/planet-horizon.jpg', '星球地平线 背景图'],
  ['14', 'assets/photos/p09.jpg', '天空与云 照片'],
];

await fs.mkdir(outDir, { recursive: true });
const records = [];
for (const [number, relative, note] of sources) {
  const input = path.join(site, relative);
  const bytes = await fs.readFile(input);
  const before = await sharp(bytes).metadata();
  const png = await sharp(bytes)
    .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  await fs.writeFile(path.join(outDir, `${number}.png`), png);
  const scale = Math.max(WIDTH / before.width, HEIGHT / before.height);
  records.push({
    file: `${number}.png`,
    title: note,
    origin: `个人站点素材：${relative}`,
    author: '鲁家杭',
    rights: '本人作品截图、本人照片或本人用生成工具产出的意象图，随个人主页一同发布。',
    sourceWidth: before.width,
    sourceHeight: before.height,
    width: WIDTH,
    height: HEIGHT,
    aspect: '16:9',
    processing: `居中裁切成 16:9 后输出 1600×900 PNG（compressionLevel 9）；相对原图放大 ${scale.toFixed(2)}×。`,
    sha256: crypto.createHash('sha256').update(png).digest('hex'),
  });
  console.log(`${number}.png  ${before.width}×${before.height} -> ${WIDTH}×${HEIGHT} (${scale.toFixed(2)}x)  ${relative}`);
}
await fs.writeFile(path.join(outDir, 'sources.json'), JSON.stringify({
  generatedBy: 'scripts/prepare-media.mjs',
  note: '展品位全部换成个人素材；原仓库的 14 张 PRTS CG 保留在 src/assets/bg/，仅用于背景与社交封面。',
  entries: records,
}, null, 2));
console.log(`已生成 ${records.length} 张展品图与 sources.json`);
