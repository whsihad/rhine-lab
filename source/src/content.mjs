// 内容层：14 段个人档案。骨架来自 https://github.com/reverieach/rhine-lab-art
// 3D 文字层只有拉丁字形，所以标题一律英文；中文正文走 DOM（ChatDOM / 联系浮层 / 登录层）。
export const github = 'https://github.com/whsihad';
export const brand = 'LU JIAHANG';
export const slogan = '保持好奇，持续探索。';

export const person = {
  nameZh: '鲁家杭',
  nameEn: 'Lu Jiahang',
  school: '杭州电子科技大学 · 自动化',
  city: '杭州 · HANGZHOU',
  email: 'l18868142811@163.com',
  site: 'https://github.com/whsihad/whsihad.github.io',
};

// About 场景的三维文字，只能用拉丁字形。
export const aboutEn = 'Lu Jiahang\n\nAutomation student at HDU, in Hangzhou.\n\nFourteen drawers: six things I built,\nfour things I am still learning,\nfour things I do away from the keyboard.';

const chapters = [
  {
    en: 'Battleship', zh: '双人海战棋', group: 'Work', color: '8da8bd',
    tags: 'Work, Game', url: github,
    keywords: ['海战棋', '双人', '棋', '对战'],
    body: '给高中同学做的一盘棋：10×10 双人对战，规则逐条对齐。第一版只能本地对点，第二版补上规则校验，第三版才把摆船、开火、判负串成一条完整流程。 / EVIDENCE 3 版迭代 · HTML / CSS / JS · CANVAS',
  },
  {
    en: 'Neon Blocks', zh: '霓虹方块', group: 'Work', color: 'd5a07f',
    tags: 'Work, Game', url: github,
    keywords: ['俄罗斯方块', '方块', 'tetris', 'canvas'],
    body: 'AI 社团的前端考核题。没有框架，方块旋转、幽灵预览、消行计分全部在 canvas 里手写跑起来，记录存在 localStorage。 / EVIDENCE 纯 Canvas · 无框架',
  },
  {
    en: 'Checkout', zh: '退房时间', group: 'Work', color: 'afa6bf',
    tags: 'Work, Game', url: github,
    keywords: ['退房时间', '解谜', '3d', '叙事'],
    body: '第一人称 3D 探索：你是临时清洁员，在饭店拆除前清点三间封存客房，拼出十年前的最后一晚。三间客房，一个雨夜，剧情和空间一起搭。 / EVIDENCE 3 间客房 · 3D 场景 · 叙事解谜',
  },
  {
    en: 'Neon Thunder', zh: '雷霆战机', group: 'Work', color: 'b7c6a6',
    tags: 'Work, Game', url: github,
    keywords: ['雷霆战机', '弹幕', '射击', '游戏'],
    body: '竖屏弹幕射击。美术、音频、特效、玩法拆成四层各写各的，做了无尽跑分和星海征途两种模式，音效也是自己合成的。 / EVIDENCE 2 种模式 · 四层模块 · 音效合成',
  },
  {
    en: 'The Long March', zh: '长征 · 从瑞金到会宁', group: 'Work', color: '9cbbc1',
    tags: 'Work, Campus', url: github,
    keywords: ['长征', '瑞金', '会宁', '思政'],
    body: '把思政实践作业做成可以翻阅的「七个坐标」：瑞金、遵义、四渡赤水、巧渡金沙江、大渡河、过草地、会宁会师。纸感排版，配一张会问问题的地图。 / EVIDENCE 7 个坐标 · 编辑排版 · 地图问答',
  },
  {
    en: 'Crossfire', zh: '交火地带 · 单人训练场', group: 'Work', color: 'c1b49f',
    tags: 'Work, Game', url: 'works/cfm/index.html',
    keywords: ['交火地带', '射击', 'fps', 'three', '训练场'],
    body: '独立运行的浏览器 FPS 原型：货运站步枪训练与新年广场近战挑战，AK / M4 / 尼泊尔刀 / 军用铁铲四种武器，经典与无尽两种模式，三档难度、连杀反馈和本地最佳纪录。 / PLAYABLE 这一件现在就能点开玩',
  },
  {
    en: 'CET-4', zh: '英语四级', group: 'Learn', color: '95afc4',
    tags: 'Learn, Campus', url: github,
    keywords: ['四级', '英语', 'cet'],
    body: '在背，也在用。看得懂英文文档比分数更要紧——现在读报错信息已经不用先在心里翻一遍了。 / STATUS 在学',
  },
  {
    en: 'Microcontroller', zh: '硬件与单片机', group: 'Learn', color: 'b4a7bd',
    tags: 'Learn, Campus', url: github,
    keywords: ['单片机', '硬件', 'keil', '自动化'],
    body: '课上的主线：Keil 写代码，板子跑起来。软的和硬的都得亲手摸过，才算真的理解一件事。 / STATUS 在学',
  },
  {
    en: 'Working With AI', zh: 'AI 协作', group: 'Learn', color: 'b7c4d1',
    tags: 'Learn, Tools', url: github,
    keywords: ['ai', '协作', 'codex', 'qoder', 'dsh'],
    body: 'DSH、Codex、Qoder 轮着用。方法很固定：先拆问题，再让 AI 一块一块落地，最后自己验证结果。把工具接进工作流，而不是列在工具箱里。 / STATUS 在实践',
  },
  {
    en: 'HDUHelp', zh: '校园助手', group: 'Learn', color: 'b2afc8',
    tags: 'Learn, Tools, Campus', url: 'https://github.com/whsihad/hduhelp-feishu-bot',
    keywords: ['hduhelp', '飞书', 'bot', '校园', '空教室', '课表'],
    body: '正在做的飞书 Bot：把散落的空教室、座位、课表接成一条真能用的通道。校园里的需求，变成一个可以实际使用的助手。 / BUILDING 在做',
  },
  {
    en: 'Games', zh: '游戏，不止是消遣', group: 'Life', color: 'd6b990',
    tags: 'Life, Game', url: github,
    keywords: ['游戏', '三角洲', '天际线', ' minecraft', '崩铁'],
    body: '三角洲、天际线、MC、崩铁。算账、规划、把地图走完，都会认真做。也喜欢把喜欢的东西，变成自己写的小游戏。 / OFFLINE 生活切片',
  },
  {
    en: 'City Walk', zh: '不赶时间的城市漫步', group: 'Life', color: 'a3b8d5',
    tags: 'Life, Campus', url: github,
    keywords: ['漫步', '城市', '湖滨', '运河', '摄影'],
    body: '湖滨、北山街、运河。看街边小店换了几家，也看看当天的天色。走够了才按下快门，这一页里的照片大半是这么来的。 / OFFLINE 生活切片',
  },
  {
    en: 'Sci-Fi', zh: '去别人的世界待一会儿', group: 'Life', color: 'b5c8bc',
    tags: 'Life, Dream', url: github,
    keywords: ['三体', '科幻', '剧情', '阅读'],
    body: '三体这类科幻，和吃剧情的游戏，本质上是同一件事：想去别人的世界待一会儿，看看更大的世界。首页那三颗太阳就是这么算出来的。 / OFFLINE 生活切片',
  },
  {
    en: 'Running', zh: '跑下去，也走远一点', group: 'Life', color: 'c7bba6',
    tags: 'Life, Sky', url: github,
    keywords: ['跑步', '旅行', '攻略', '吃'],
    body: '不赶速度，只求一直跑下去。出门前先看攻略，吃往往排在景点前面。 / OFFLINE 生活切片',
  },
];

// 搜索建议：骨架原来给的是机构业务分类，这里换成个人档案的分类。
export const filters = [
  ['works', 'Work'], ['learning', 'Learn'], ['life', 'Life'], ['tools', 'Tools'], ['campus', 'Campus'],
];

export const contact = [
  { label: 'GITHUB', value: 'github.com/whsihad', desc: '代码、作业和正在折腾的东西。', url: github },
  { label: 'EMAIL', value: person.email, desc: '有事直接发邮件，比私信可靠。', url: `mailto:${person.email}` },
  { label: 'THIS SITE', value: '这一页，也是一个作品', desc: '星空版是单文件 HTML，这一版是莱茵骨架。', url: person.site },
];

export const studies = chapters.map((chapter, index) => {
  const number = String(index + 1).padStart(2, '0');
  const slug = chapter.en.toLowerCase().replaceAll(' ', '-').replaceAll(/[^a-z0-9-]/g, '');
  const thumbnail = `assets/rhine/${number}.png`;
  return {
    id: `archive-${number}`,
    name: chapter.en,
    titleZh: chapter.zh,
    group: chapter.group,
    slug,
    description: `${chapter.zh} · ${chapter.body}`,
    uiColor: chapter.color,
    tags: chapter.tags,
    keywords: chapter.keywords,
    clientName: `${brand} / ARCHIVE ${number}`,
    completionDate: '2026-11-28T00:00:00.000Z',
    priority: index + 1,
    projectURL: chapter.url,
    projectLogo: { url: 'assets/daily/wordmark.png', width: 400, height: 200 },
    video: { url: thumbnail, thumbnail },
  };
});
