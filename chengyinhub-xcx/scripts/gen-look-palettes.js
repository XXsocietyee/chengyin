#!/usr/bin/env node
'use strict';
// 外观配色生成器(xfer-20261207,业主决定 1:用原型的配色)。
//
// 唯一来源:下面的 PAL 表 = 原型 web/src/world/palettes.css(4 种风格 × 5 档 + 星尘 × 圣诞)逐值抄来,
//   acc → a、acc2 → b、popc → pop;纸本 5 档 = 5 种真纸(乌金笺 / 牛皮纸 / 红格信笺 / 旧纸 / 宣纸),
//   夜城 5 档 = 一天的时段(夜晚 / 阴天 / 黎明 / 黄昏 / 白天),末世 5 档 = 天气色(雷暴 / 雪 / 雨 / 晴 / 雾)。
// 自动对比度(原型 ink.js 的思路,改成生成时算,不在运行时扫 DOM):
//   正文墨色 ink / 弱字 mute / 次字 dim 对 底 bg、卡片 card、弹窗 pop、控件 ctl 都要 ≥ 4.5:1,不够就往黑或白推到够;
//   主色 a / 次色 b 对 底 / 卡 / 弹窗 ≥ 4.5:1(r17-L32:它们也当小字用,原 3:1 只够大字;浅底往黑推不低于亮度 .036,
//   徽章在玩家黑上仍可见 —— 牛皮纸主色因此停在约 4:1);--lk-on-a = 主色块上的字(黑白里对比更高的那个)。
// 写到这些文件的 gen:look-palettes BEGIN/END 段里(段外不动):
//   pages/play/look-tokens.wxss(+ 按用到的部分生成 pages/publish/fabu/look-tokens.wxss)
//   pages/play/utils/look-colors.js、pages/topic/utils/look-preview.js(画布 / 权益卡取色的 JS 镜像)
//   pages/play/index.wxss(章节 atmosphere × 风格、转场层 --look-*)
//   pages/publishkit/components/look-preview/index.wxss(编辑器预览)、pages/publish/fabu/look-sheet.wxss(色板)
// 用法:node scripts/gen-look-palettes.js        改写文件
//       node scripts/gen-look-palettes.js --check 只比对(tests/unit/look-palettes-xfer-20261207.test.js 也调它)

const fs = require('fs');
const path = require('path');
const copies = require('./gen-shared-copies.js'); // 副本只留那个分包用到的部分,登记在 shared-copies.json

const ROOT = path.resolve(__dirname, '..');
const STYLES = ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER'];
const KEYS = ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE'];

// [bg, ink, mute, a, b, card, pop, ctl, dim]
const PAL = {
  STARDUST: {
    DEFAULT: ['#0A0A0A', '#F2F2F0', '#9AA0AA', '#E9E2D0', '#9AA0AA', '#1D1D1C', '#2A2A2A', '#343433', '#B1B1B0'],
    BLUE: ['#0E1914', '#F2F4EF', '#A6B4AB', '#DCE8D2', '#A6B4AB', '#202B26', '#2D3732', '#37413C', '#B5C1B9'],
    RED: ['#2A0E12', '#FFF4F5', '#E0AAB1', '#FFB8AC', '#E0AAB1', '#3B2024', '#482E32', '#50373B', '#C3B4B5'],
    YELLOW: ['#2A2208', '#FFFBEF', '#DFCD9A', '#F2D58A', '#DFCD9A', '#3B331A', '#484028', '#504932', '#C3BEAE'],
    WHITE: ['#F5F6F8', '#111318', '#575E6C', '#111318', '#575E6C', '#E3E4E6', '#D5D6D9', '#CCCDD0', '#515357'],
    // 圣诞(第 5 种外观 = 星尘 + XMAS):冬夜藏青、雪白、暖金;不用红绿做底
    XMAS: ['#1A2550', '#F4F6FC', '#AEB8D6', '#F2E6CF', '#D9545B', '#131D40', '#1A2650', '#22305C', '#C6CEE6'],
  },
  PAPER: {
    DEFAULT: ['#1C1A18', '#EEE6D2', '#BDB299', '#D9A93F', '#A89C80', '#2A2724', '#302C28', '#3A3631', '#C8BFA8'],
    BLUE: ['#B08C62', '#2A1E12', '#2A1E12', '#8E2A1E', '#2A1E12', '#BC9A70', '#C2A27A', '#A5845C', '#2A1E12'],
    RED: ['#F2EAD8', '#2A2420', '#5D524C', '#B02C24', '#5D524C', '#F6F0E2', '#F7F1E4', '#E4DCCB', '#5E554E'],
    YELLOW: ['#E4D0A6', '#2E2416', '#47381F', '#8A2B1C', '#55442B', '#EAD8B2', '#EDDDBA', '#D6C196', '#55462E'],
    WHITE: ['#F4F0E6', '#1F1C18', '#5F5950', '#B0302A', '#5F5950', '#F8F5EE', '#FAF7F1', '#E6E1D6', '#5A554D'],
  },
  SURVIVAL: {
    DEFAULT: ['#0E1012', '#E4E7E9', '#CACED2', '#A99BFF', '#8E959A', '#1F2123', '#2C2E30', '#353739', '#D2D5D7'],
    BLUE: ['#111A14', '#EAF0E6', '#D1D9CD', '#F2CF63', '#95A392', '#232B25', '#2F3831', '#38413A', '#D6DDD2'],
    RED: ['#1C0A0A', '#F3E3E0', '#EAD9D6', '#7FE6C4', '#B08A86', '#2D1B1B', '#3A2828', '#433131', '#EAD9D6'],
    YELLOW: ['#2A1D0C', '#FFF2DC', '#F0DFC3', '#8FD3FF', '#CDB38A', '#3B2E1D', '#483B29', '#504331', '#EDE0CB'],
    WHITE: ['#E3E9EE', '#14202B', '#3B4753', '#1F7A8C', '#475663', '#D2D9DE', '#C6CDD3', '#BEC5CB', '#4B555F'],
  },
  CYBER: {
    DEFAULT: ['#0B0B0F', '#ECEBE4', '#BEBEBF', '#F3E600', '#24E0E8', '#1D1D20', '#2B2A2D', '#1D1D20', '#BEBEBF'],
    BLUE: ['#1C2128', '#EEF2F6', '#C9D0D8', '#9FD0FF', '#99A2AD', '#262C34', '#2E353E', '#262C34', '#C9D0D8'],
    RED: ['#2A2442', '#FFF1EC', '#E4D2D8', '#FF9E7A', '#8FB8FF', '#352E52', '#3F3860', '#352E52', '#E4D2D8'],
    YELLOW: ['#2A1712', '#FFEBDD', '#E9C8B6', '#FFB347', '#FF6583', '#3A231C', '#462C24', '#3A231C', '#E9C8B6'],
    WHITE: ['#1A2230', '#FFFFFF', '#E1E6EC', '#FF3B4E', '#00C2D1', '#243042', '#2C384B', '#243042', '#E1E6EC'],
  },
};
// 开了掷骰的主题:末世整页用掷骰那一层的橙,纸本蓝用网页的底和强调(都和 pages/playrun/skins/table.js 同值),没开的不动。末世没列的两档本来就一样
const DICE = { SURVIVAL: { DEFAULT: '#FF8A3D', BLUE: '#FFB35C', WHITE: '#D4561E' }, PAPER: { BLUE: '#8E2A1E' } };
const DICE_BG = { PAPER: { BLUE: '#D2B286' } };
// 每种风格的五档叫什么(原型 palettes.js PAL_LABELS;星尘仍是颜色名)
const LABELS = {
  STARDUST: { DEFAULT: '黑', BLUE: '松绿', RED: '红', YELLOW: '黄', WHITE: '白', XMAS: '圣诞' },
  PAPER: { DEFAULT: '乌金笺', BLUE: '牛皮纸', RED: '红格信笺', YELLOW: '旧纸', WHITE: '宣纸' },
  SURVIVAL: { DEFAULT: '雷暴', BLUE: '雪', RED: '雨', YELLOW: '晴', WHITE: '雾' },
  CYBER: { DEFAULT: '夜晚', BLUE: '阴天', RED: '黎明', YELLOW: '黄昏', WHITE: '白天' },
};
// 每种风格的字体 / 圆角 / 切角(与配色无关,原样保留)
const BASE = {
  STARDUST: '--lk-fd:"Songti SC","STSong","Noto Serif SC",serif; --lk-fw:600; --lk-ls:.03em; --lk-fs:"Xingkai SC","Kaiti SC","STKaiti",cursive; --lk-fm:"Songti SC",serif; --lk-r:36rpx; --lk-rb:999rpx; --lk-cut:none;',
  PAPER: '--lk-fd:"Songti SC","STSong","Noto Serif SC",serif; --lk-fw:900; --lk-ls:.02em; --lk-fs:"Kaiti SC","STKaiti",serif; --lk-fm:"Courier New",Courier,monospace; --lk-r:6rpx; --lk-rb:6rpx; --lk-cut:none;',
  SURVIVAL: '--lk-fd:-apple-system,"PingFang SC","Helvetica Neue",sans-serif; --lk-fw:700; --lk-ls:.12em; --lk-fs:-apple-system,"PingFang SC",sans-serif; --lk-fm:Menlo,"SF Mono",monospace; --lk-r:4rpx; --lk-rb:4rpx; --lk-cut:polygon(0 6rpx,14rpx 0,calc(100% - 32rpx) 0,100% 12rpx,100% calc(100% - 18rpx),calc(100% - 12rpx) 100%,22rpx 100%,0 calc(100% - 8rpx));',
  CYBER: '--lk-fd:-apple-system,"PingFang SC","Helvetica Neue",sans-serif; --lk-fw:800; --lk-ls:.08em; --lk-fs:-apple-system,"PingFang SC",sans-serif; --lk-fm:Menlo,"SF Mono",monospace; --lk-r:0rpx; --lk-rb:0rpx; --lk-cut:polygon(0 0,calc(100% - 24rpx) 0,100% 24rpx,100% 100%,24rpx 100%,0 calc(100% - 24rpx));',
};
const STYLE_NAME = { STARDUST: '星尘', PAPER: '纸本', SURVIVAL: '末世', CYBER: '城市' };

// ---------- 颜色运算(WCAG 2.x) ----------
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
function luminance(h) {
  return rgb(h).reduce((s, v, i) => { v /= 255; v = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return s + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
}
function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/** 把 fg 往黑(浅底)或白(深底)推,直到对每个底都 ≥ min。floor:往黑推时亮度不低于它(到了就停在最近的一档)。 */
function ensure(fg, grounds, min, floor) {
  const worst = (c) => Math.min.apply(null, grounds.map((g) => contrast(c, g)));
  if (worst(fg) >= min) return fg;
  const light = luminance(grounds[0]) > 0.18, to = light ? [0, 0, 0] : [255, 255, 255], src = rgb(fg);
  let last = fg;
  for (let k = 1; k <= 100; k++) {
    const c = hex(src.map((v, i) => v + (to[i] - v) * k / 100));
    if (light && floor && luminance(c) <= floor) return last;
    if (worst(c) >= min) return c;
    last = c;
  }
  return hex(to);
}
// 主色还要给完成页徽章染色(玩家黑底上要看得见,tests/unit/play-look-polish-1122 亮度 > .035):往黑推到这里为止
const ACCENT_FLOOR = 0.036;
const onFill = (fill) => (contrast(fill, '#0B0B0C') >= contrast(fill, '#FFFFFF') ? '#0B0B0C' : '#FFFFFF');
const rgbStr = (h) => rgb(h).join(',');

/** 一档配色的全部派生量(含对比度修正)。 */
function resolve(style, key) {
  const [bg, ink0, mute0, a0, b0, card, pop, ctl, dim0] = PAL[style][key];
  // r17-L32 户外可读:正文 / 弱字 / 次字也要压得住控件底 ctl;主色 / 次色会当小字用(说话人、标题、强调),按正文 AA 4.5:1 对 底 / 卡 / 弹窗
  const grounds = [bg, card, pop, ctl];
  const ink = ensure(ink0, grounds, 4.5), mute = ensure(mute0, grounds, 4.5), dim = ensure(dim0, grounds, 4.5);
  // integ/r17:主色按基线 sky-b P1-1/2 每档都 ≥ 4.5:1(不留 L32 的牛皮纸亮度下限);次色保留 L32 的对底 / 卡 / 弹窗 ≥ 4.5:1
  const a = ensure(a0, [bg, card, pop], 4.5), b = ensure(b0, [bg, card, pop], 4.5, ACCENT_FLOOR);
  // 浅底 = 底比墨亮(深字配浅底;牛皮纸 #B08C62 亮度不到 .5 但仍是深字浅底,原型 PAL_LIGHT 同判)
  const light = luminance(bg) > luminance(ink);
  return { style, key, label: LABELS[style][key], bg, ink, mute, a, b, card, pop, ctl, dim, onA: onFill(a), light };
}
/** r17-L20(c4 P2-1):--lk-a 只按 3:1(大字 / 图形)校正,却被 23rpx 小字(章名眉标、说话人)拿去用。小字用的强调色:
 *  对底与卡面都 ≥ 4.5:1(WCAG 1.4.3),同色相往墨色推;已达标就是 --lk-a 本身。只在不达标的配色写 --lk-a-text(并进页面的配色规则,
 *  不另开选择器),小字 var(--lk-a-text, var(--lk-a)) 回落。 */
const aText = (p) => ensure(p.a, [p.bg, p.card], 4.5);
const aTextVar = (p) => (aText(p) === p.a ? '' : ` --lk-a-text:${aText(p)};`);
function all() {
  const out = [];
  STYLES.forEach((s) => Object.keys(PAL[s]).forEach((k) => out.push(resolve(s, k))));
  return out;
}
const get = (s, k) => resolve(s, k);
/** 开了掷骰时的这一档:换主色和压在主色上的字,纸本蓝连底一起换 */
function dice(s, k) { const p = get(s, k), a = (DICE[s] || {})[k]; return a ? Object.assign({}, p, { a, onA: onFill(a), bg: (DICE_BG[s] || {})[k] || p.bg }) : p; }

// ---------- 各文件的生成段 ----------
const lkVars = (p) => `--lk-bg:${p.bg}; --lk-ink:${p.ink}; --lk-mute:${p.mute}; --lk-a:${p.a}; --lk-b:${p.b}; --lk-ink-rgb:${rgbStr(p.ink)}; --lk-a-rgb:${rgbStr(p.a)}; --lk-b-rgb:${rgbStr(p.b)}; --lk-bg-rgb:${rgbStr(p.bg)}; --lk-card:${p.card}; --lk-pop:${p.pop}; --lk-ctl:${p.ctl}; --lk-dim:${p.dim}; --lk-on-a:${p.onA}; --lk-shade-rgb:${p.light ? '255,255,255' : '0,0,0'};`;

/** 底也换的那一档:故事流、章节、转场层读的四个底一起换 */
function diceBg(s, k) { const b = (DICE_BG[s] || {})[k]; return b ? `--lk-bg:${b}; --lk-bg-rgb:${rgbStr(b)}; --look-bg:${b}; --atmo-bg:${b}; ` : ''; }

function blockTokens() {
  const L = [];
  // 玩法宿主取外观色:Skyline 不支持属性选择器(原 [class*="look--"]),按 STYLES 逐个列出类名,WebView 命中同一批节点、同优先级
  const host = (pre) => STYLES.map((x) => pre + '.look--' + x.toLowerCase()).join(', ');
  L.push(host('.play') + ', ' + host('.pk-lookhost') + ' ' + "{ --pk-embed-bg:var(--lk-bg); --pk-embed-ink:var(--lk-ink); --pk-embed-sub:var(--lk-mute); --pk-embed-soft:rgba(var(--lk-ink-rgb), .1); --pk-embed-accent:var(--lk-a); --pk-embed-ok:var(--cy-color-status-success); --pk-embed-scrim:rgba(var(--lk-bg-rgb), .86); --pk-embed-cd-bg:rgba(255, 92, 92, .12); --pk-embed-cd-border:rgba(255, 92, 92, .28); --pk-embed-cd-fg:#FFD2D2; --pk-embed-cd-bar:rgba(255, 255, 255, .14); --pk-embed-cd-fill:#FF7676; } /* ds-ok */");
  L.push(host('.pk-lookhost') + ' ' + "{ --alb-bg:var(--lk-bg); --alb-ink:var(--lk-ink); --alb-sub:var(--lk-mute); --alb-line:rgba(var(--lk-ink-rgb), .35); --alb-hi:rgba(var(--lk-ink-rgb), .1); --alb-hi2:rgba(var(--lk-ink-rgb), .04); --alb-hi0:rgba(var(--lk-ink-rgb), 0); --alb-c0:var(--lk-pop); --alb-c1:var(--lk-card); --alb-c2:var(--lk-card); --alb-c3:var(--lk-bg); --alb-c4:var(--lk-bg); } /* ds-ok R3-2 相册查看器:主题内筒壁取外观底/卡面色(深色外观不再是白屏);无外观时仍是业主点名的白色相册空间 */");
  // 浅底配色:玩法整屏台面里写死白字的几处与错答冷却条改读高对比深色(#7B1212,户外 >= 7:1)
  const lights = all().filter((p) => p.light);
  const sel = [];
  lights.forEach((p) => { const st = p.style.toLowerCase(), k = p.key.toLowerCase(); sel.push(`.play.look--${st}.look-palette--${k}`, `.pk-lookhost.look--${st}.look-palette--${k}`, `.look--${st} .atmosphere--${k}`); });
  L.push('/* 浅底配色(由底色亮度算出):玩法整屏台面里写死白字的几处与错答冷却条改读高对比深色(#7B1212,户外>=7:1) */');
  L.push(sel.join(', ') + ' { --pk-embed-back:var(--lk-ink); --pk-embed-typed:var(--lk-ink); --pk-embed-fb-bg:rgba(var(--lk-ink-rgb), .08); --pk-embed-fb-ink:var(--lk-ink); --pk-cd-bg:rgba(123, 18, 18, .08); --pk-cd-border:rgba(123, 18, 18, .28); --pk-cd-fg:#7B1212; --pk-cd-bar:rgba(123, 18, 18, .14); --pk-cd-fill:#7B1212; --pk-embed-cd-bg:rgba(123, 18, 18, .08); --pk-embed-cd-border:rgba(123, 18, 18, .28); --pk-embed-cd-fg:#7B1212; --pk-embed-cd-bar:rgba(123, 18, 18, .14); --pk-embed-cd-fill:#7B1212; } /* ds-ok 外观墨色与浅底深红冷却条 */');
  // r17 #8(c4 P1-2):「答对了」绿 / 答错红原是深色主题 token(#22C55E 对牛皮纸 1.15:1)。浅底配色逐档把判定色压到 >= 4.5:1:
  // 仍是「成功=绿、失败=红」(业主规则),只是取更深的一档;起点用 tokens.wxss 浅色主题的 #0C7A50 / #D2263C。
  lights.forEach((p) => {
    const st = p.style.toLowerCase(), k = p.key.toLowerCase(), g = [p.bg, p.card];
    L.push(`.look--${st}.look-palette--${k},.look--${st} .atmosphere--${k}{--cy-color-status-success:${ensure('#0C7A50', g, 4.5)};--cy-color-status-danger:${ensure('#D2263C', g, 4.5)}} /* ds-ok */`);
  });
  STYLES.forEach((s) => {
    const st = s.toLowerCase(), d = get(s, 'DEFAULT');
    L.push(`.look--${st} { ${BASE[s]} ${lkVars(d)} } /* ds-ok 外观目录 ${STYLE_NAME[s]} · ${d.label} */`);
    if (s === 'CYBER') {
      L.push('.look--cyber.look-neon--cyan_pink { --lk-a:#2DE2E6; --lk-b:#FF3B6B; --lk-a-rgb:45,226,230; --lk-b-rgb:255,59,107; --lk-on-a:#0B0B0C; } /* ds-ok x-fix4 N-14 霓虹 青粉;放在配色规则之前:显式配色仍以配色为准 */');
      L.push('.look--cyber.look-neon--red_cyan { --lk-a:#FF2E4C; --lk-b:#2DE2E6; --lk-a-rgb:255,46,76; --lk-b-rgb:45,226,230; --lk-on-a:#0B0B0C; } /* ds-ok 霓虹 红青 */');
    }
    Object.keys(PAL[s]).forEach((k) => {
      const p = get(s, k), kk = k.toLowerCase();
      L.push(`.look--${st}.look-palette--${kk}, .look--${st} .atmosphere--${kk} { ${lkVars(p)} } /* ds-ok 外观目录 ${STYLE_NAME[s]} · ${p.label} */`);
    });
  });
  L.push('/* x-fix4 N-14:黑(默认)配色与默认章节配色下,霓虹参数照样生效(配色规则同级且靠后,会把强调色重置回黄青) */');
  L.push('.look--cyber.look-neon--cyan_pink.look-palette--default, .look--cyber.look-neon--cyan_pink .atmosphere--default { --lk-a:#2DE2E6; --lk-b:#FF3B6B; --lk-a-rgb:45,226,230; --lk-b-rgb:255,59,107; } /* ds-ok */');
  L.push('.look--cyber.look-neon--red_cyan.look-palette--default, .look--cyber.look-neon--red_cyan .atmosphere--default { --lk-a:#FF2E4C; --lk-b:#2DE2E6; --lk-a-rgb:255,46,76; --lk-b-rgb:45,226,230; } /* ds-ok */');
  Object.keys(DICE).forEach((s) => KEYS.filter((k) => s === 'SURVIVAL' || DICE[s][k]).forEach((k) => {
    const st = `.look-dice.look--${s.toLowerCase()}`, kk = k.toLowerCase(), p = dice(s, k);
    L.push(`${k === 'DEFAULT' ? st + ', ' : ''}${st}.look-palette--${kk}, ${st} .atmosphere--${kk} { ${diceBg(s, k)}--lk-a:${p.a}; --lk-a-rgb:${rgbStr(p.a)}; --lk-on-a:${p.onA}; --lk-a-text:${aText(p)}; --look-a:${p.a};${s === 'SURVIVAL' ? ` --gk-hi:${p.a}; --gk-on:${p.onA};` : ''} } /* ds-ok 掷骰 · ${STYLE_NAME[s]} · ${p.label} */`);
  }));
  return L.join('\n');
}

function blockColors() {
  const L = ['var LOOK_COLORS = {'];
  STYLES.forEach((s) => {
    const parts = Object.keys(PAL[s]).map((k) => { const p = get(s, k); return `${k}: { a: '${p.a}', ink: '${p.ink}', bg: '${p.bg}' }`; });
    L.push(`  ${s}: { ${parts.join(', ')} },`);
  });
  L.push('};');
  return L.join('\n');
}

const jsMap = (name, o) => 'var ' + name + ' = ' + JSON.stringify(o).replace(/"([A-Z]+)":/g, '$1: ').replace(/"/g, "'").replace(/,/g, ', ').replace(/\{/g, '{ ').replace(/\}/g, ' }') + ';';
const blockDice = () => jsMap('DICE_A', DICE) + '\n' + jsMap('DICE_BG', DICE_BG);

function blockAtmo() {
  const L = [];
  ['PAPER', 'SURVIVAL', 'CYBER'].forEach((s) => KEYS.forEach((k) => {
    const p = get(s, k), la = (s === 'CYBER' ? '' : ` --look-a:${p.a};`) + aTextVar(p);
    L.push(`.look--${s.toLowerCase()} .atmosphere--${k.toLowerCase()}{ --atmo-bg:${p.bg}; --atmo-card:${p.card}; --atmo-control:${p.ctl}; --atmo-text:${p.ink}; --atmo-muted:${p.mute};${la} } /* ds-ok ${STYLE_NAME[s]} · ${p.label} */`);
  }));
  const x = get('STARDUST', 'XMAS');
  L.push(`.look--stardust .atmosphere--xmas{ --atmo-bg:${x.bg}; --atmo-card:${x.card}; --atmo-control:${x.ctl}; --atmo-text:${x.ink}; --atmo-muted:${x.mute}; --look-a:${x.a}; } /* ds-ok 圣诞 */`);
  STYLES.forEach((s) => Object.keys(PAL[s]).forEach((k) => {
    const p = get(s, k), ab = (s === 'CYBER' ? '' : ` --look-a:${p.a}; --look-b:${p.b};`) + aTextVar(p);
    L.push(`.look--${s.toLowerCase()}.look-palette--${k.toLowerCase()}{ --look-bg:${p.bg};${ab} } /* ds-ok ${STYLE_NAME[s]} · ${p.label} */`);
  }));
  return L.join('\n');
}

function blockPreview() {
  const L = [];
  STYLES.forEach((s) => Object.keys(PAL[s]).forEach((k) => {
    const p = get(s, k), soft = p.light ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.06)';
    const acc = s === 'CYBER' ? '' : ` --lp-title: ${p.ink}; --lp-acc: ${p.a}; --lp-acc2: ${p.b};`;
    L.push(`.lpv.look--${s.toLowerCase()}.look-palette--${k.toLowerCase()} { --lp-bg: ${p.bg}; --lp-ink: ${p.ink};${acc} --lp-mute: ${p.mute}; --lp-soft: ${soft}; } /* ds-ok ${p.label} */`);
  }));
  Object.keys(DICE).forEach((s) => Object.keys(DICE[s]).forEach((k) => {
    L.push(`.lpv.look-dice.look--${s.toLowerCase()}.look-palette--${k.toLowerCase()} { ${(DICE_BG[s] || {})[k] ? `--lp-bg: ${DICE_BG[s][k]}; ` : ''}--lp-acc: ${aText(dice(s, k))}; } /* ds-ok 掷骰 · ${LABELS[s][k]} */`);
  }));
  return L.join('\n');
}

function blockSwatch() {
  const L = [];
  STYLES.forEach((s) => Object.keys(PAL[s]).forEach((k) => {
    const p = get(s, k);
    // 色卡字用主色(sky-b 复审 P2-1:配色名「黄 / 红」与主色是补色,真机测出「颜色不对」—— 让作者在选的地方就看到这一档的主色)
    L.push(`.look-pal--${s.toLowerCase()} .atmosphere-swatch--${k.toLowerCase()}{ background:${p.bg}; color:${p.a}; } /* ds-ok ${STYLE_NAME[s]} · ${p.label} */`);
  }));
  Object.keys(DICE).forEach((s) => Object.keys(DICE[s]).forEach((k) => {
    L.push(`.look-dice .look-pal--${s.toLowerCase()} .atmosphere-swatch--${k.toLowerCase()}{ ${(DICE_BG[s] || {})[k] ? `background:${DICE_BG[s][k]}; ` : ''}color:${aText(dice(s, k))}; } /* ds-ok 掷骰 · ${LABELS[s][k]} */`);
  }));
  return L.join('\n');
}

const TARGETS = [
  { file: 'pages/play/look-tokens.wxss', id: 'tokens', build: blockTokens, copyTo: 'pages/publish/fabu/look-tokens.wxss' },
  { file: 'pages/play/utils/look-colors.js', id: 'colors', build: blockColors, js: true },
  { file: 'pages/play/utils/look-colors.js', id: 'dice', build: blockDice, js: true, copyTo: 'pages/playkit/utils/look-colors.js' },
  { file: 'pages/topic/utils/look-preview.js', id: 'colors', build: blockColors, js: true },
  { file: 'pages/play/index.wxss', id: 'atmo', build: blockAtmo },
  { file: 'pages/publishkit/components/look-preview/index.wxss', id: 'preview', build: blockPreview },
  { file: 'pages/publish/fabu/look-sheet.wxss', id: 'swatch', build: blockSwatch },
];

function render(src, t) {
  const begin = t.js ? `// gen:look-palettes BEGIN ${t.id}` : `/* gen:look-palettes BEGIN ${t.id}`;
  const end = t.js ? `// gen:look-palettes END ${t.id}` : `/* gen:look-palettes END ${t.id} */`;
  const i = src.indexOf(begin), j = src.indexOf(end);
  if (i < 0 || j < i) throw new Error(t.file + ': 找不到 gen:look-palettes ' + t.id + ' 段');
  const lineEnd = src.indexOf('\n', i);
  return src.slice(0, lineEnd + 1) + t.build() + '\n' + src.slice(j);
}

/** 返回 [{file, want, have}],want = 生成后的全文。 */
function plan() {
  const out = [];
  TARGETS.forEach((t) => {
    const p = path.join(ROOT, t.file), have = fs.readFileSync(p, 'utf8'), want = render(have, t);
    out.push({ file: t.file, want, have });
    if (t.copyTo) out.push({ file: t.copyTo, want: copies.expectedCopy(t.copyTo, t.file, want), have: fs.readFileSync(path.join(ROOT, t.copyTo), 'utf8') });
  });
  return out;
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const stale = plan().filter((x) => x.want !== x.have);
  if (check) {
    if (stale.length) { console.error('过期:' + stale.map((x) => x.file).join(', ') + '\n运行 node scripts/gen-look-palettes.js'); process.exit(1); }
    console.log('look palettes up to date');
  } else {
    stale.forEach((x) => fs.writeFileSync(path.join(ROOT, x.file), x.want));
    console.log('wrote ' + stale.length + ' file(s)');
  }
}

module.exports = { aText, dice, DICE, PAL, LABELS, STYLES, KEYS, resolve, all, contrast, luminance, ensure, plan };
