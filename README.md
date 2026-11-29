# 鲁家杭 · 个人档案（莱茵新版）

基于 `reverieach/rhine-lab-art` 的视觉骨架制作的个人介绍页。公开地址：<https://whsihad.github.io/rhine-lab/>。

## 本地打开

不要直接双击 `index.html`。页面使用 ES Modules、WebGL 和同源数据请求，必须通过 HTTP 服务运行。

- Windows：双击工作区根目录的 **双击打开-莱茵新版.cmd**，或同目录的 **莱茵新版-双击打开** 快捷方式，然后访问 <http://127.0.0.1:8801/>。
- 命令行：`npm ci` 后运行 `npm run dev`，默认地址为 <http://localhost:4199/>。

## 构建

```bash
npm run build
```

默认输出到 `public/`，使用根路径 `/`，用于本地预览和现有站点根目录。

发布到 GitHub Pages 项目子目录时：

```bash
SITE_URL=https://whsihad.github.io/rhine-lab/ BUILD_DIR=public-pages npm run build
```

`SITE_URL` 控制 `<base>`、canonical、社交封面和 manifest；`BUILD_DIR` 控制输出目录；`STATIC_DIR` 可复用已有静态资源目录。所有展品、CMS 和游戏资源都使用相对路径，因此同一份源码可部署到根目录或 `/rhine-lab/` 子目录。启动层提供真实百分比加载条、0% 等待动画和解码提示；自生成几何 JSON 保留 6 位小数，体积约减半。

独立发布仓库把构建产物放在仓库根目录、源码放在 `source/`。在 `source/` 中重新构建可运行：

```bash
STATIC_DIR=.. BUILD_DIR=../public-pages SITE_URL=https://whsihad.github.io/rhine-lab/ npm run build
PUBLIC_DIR=../public-pages MANIFEST_PATH=.artifacts/adaptation-manifest-pages.json HASH_ROUTING=1 npm run check
```

## 验证

```bash
npm run check
PLAYWRIGHT_CHANNEL=msedge npm run verify
PLAYWRIGHT_CHANNEL=msedge npm test
```

`npm test` 会在随机端口自行启动服务，依次执行构建、静态检查、桌面/手机浏览器回归和卡片媒体切换检查。

`check` 校验 13 个原版动效模块逐字节一致、2577 项 UIL 参数未被改动、GLSL 一致、14 张展品尺寸与哈希、深链接、Range 请求和双语检索。`verify` 使用真实浏览器覆盖桌面与手机的六场景、过渡、拖拽、详情、全屏、联系、筛选和中文搜索，并输出截图到 `.artifacts/screenshots/`。

GitHub Pages 是纯静态托管，页面、展品、游戏和前端检索均可直接使用；WebSocket 多人房间协议只在本地 Node 服务下可用。

## 目录

- `src/content.mjs`：14 格个人档案、联系方式、搜索关键词。
- `src/assets/rhine/`：个人作品截图与照片生成的 1600×900 展品位。
- `src/assets/bg/`：原仓库 CG，只作背景和社交封面；`sources.json` 保留上游出处。
- `scripts/prepare-media.mjs`：从个人站点素材重新生成展品位。
- `scripts/build.mjs`：内容补丁、子路径适配和静态前端检索。
- `scripts/server.mjs`：本地静态服务、SPA 深链接、Range、WebSocket 房间与检索 API。
- `public/`：根路径构建产物。
- `public-pages/`：`/rhine-lab/` 子目录构建产物。

原骨架的 3D 字体图集只含拉丁字形，因此标题与场景文字保留英文；中文标题、正文、筛选、联系信息和检索结果走 DOM 层显示。

## 版本入口

- 莱茵新版：站点根目录 `index.html`。
- 星空版：`starry.html`，保留改造前的单文件版本。
- 旧莱茵版：`rhine/index.html`，继续作为独立文件夹首页。

## 素材与授权边界

个人展品位来自鲁家杭本人的作品截图、照片或本人使用生成工具产出的意象图，来源记录在 `src/assets/rhine/sources.json`。

骨架来源：<https://github.com/reverieach/rhine-lab-art>。该来源仓库根目录未附 LICENSE 文件，且包含 Active Theory 运行时与明日方舟 / PRTS CG；这些第三方内容的版权归原权利人。本项目保留来源说明，但不声称获得额外授权。若要公开商业使用或再分发第三方素材，请先确认相应授权。
