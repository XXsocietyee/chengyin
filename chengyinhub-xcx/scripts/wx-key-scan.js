#!/usr/bin/env node
'use strict';
/* wx-key-scan.js —— 游玩页列表 wx:key 会不会取到空值(真机 Q107c z49:vConsole「Some keys are not unique while list updates: ""」)。
 * 官方:wx:key 只能是「item 的某个属性名」或保留字 *this(列表渲染 list.html#wx:key);属性不存在 / 为空串时 key 就是 ""。
 * 范围 = pages/play/index.json 递归 usingComponents(含 componentPlaceholder 异步组件)的全部组件 wxml + pages/play 目录下页面 include 的 wxml。
 * 逐个 wx:for 判:
 *   ① for-index 名 / index 当 key —— key 写的是属性名,不是下标变量 → item 上没有这个属性 → 全是 ""(必错)
 *   ② *this —— 列表元素本身作 key,元素可能是空串或重复值;只放行字面量数组 / 单元素包装 [x] / 清单里写明理由的(KNOWN)
 *   ①② 里元素确有该属性 / 保证非空不重的,逐条进 KNOWN 写理由;清单条目对不上源码也报
 *   ③ 缺 wx:key 不管(框架只提示,不报重复)
 * 用法:node scripts/wx-key-scan.js [--json];有问题退出码 1。单测 tests/unit/wx-key-empty-q107c.test.js 跑同一份。 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** 已核过的 index / *this:元素上确有该属性,或元素保证非空且不重复。键 = 文件|wx:for 原文|wx:key,值 = 理由(改了数据来源要回来重核) */
const KNOWN = {
  'components/cy/dropdown/index.wxml|{{idx}}|*this': 'idx = labels.map((_, i) => i):下标数组,值各不相同',
  'components/cy/merchant-card/index.wxml|{{_tags}}|*this': '_tags = Array.from(new Set(values)),values 只放非空的固定文案',
  'components/cy/option-sheet/index.wxml|{{rows}}|index': 'rows 每项都带 index 属性(option-sheet/index.js rows map 里写入)',
  'components/cy/result-sheet/index.wxml|{{sparks}}|*this': 'sparks 恒为 [0..7]',
  'components/cy/sheet/index.wxml|{{stepList}}|*this': 'stepList = Array.from({length}, (_, i) => i)',
  'components/cy/skeleton/index.wxml|{{items}}|*this': 'items = seq(n):0..n-1',
  'pages/play/cast-play.wxml|{{cast.card.clues.open}}|*this': 'clueView:只收非空 k.text,出口 Array.from(new Set(open))',
  'pages/playkit/components/scene-roam-discover/index.wxml|{{hotTags}}|*this': 'HOT_TAGS 常量,六个不同标签',
  'pages/play/index.wxml|{{item.stars}}|index': 'user-character.js 星级每项 { index, filled }',
  'pages/playrun/components/story-veil/index.wxml|{{slats}}|*this': 'slats = Array.from({length}, (_, i) => i)',
  'pages/play/index.wxml|{{stageEnd.changed}}|*this': 'stage-end:只收非空字符串,Array.from(new Set(...))',
  'pages/play/play-overlays.wxml|{{charOv.view.pop.log}}|*this': 'play-hud-overlays charView:filter(Boolean) + Set 去重',
  'pages/play/theme-backpack.wxml|{{block.images}}|*this': 'theme-backpack.js 内容块图片 filter(Boolean) + Set 去重',
  'pages/play/theme-backpack.wxml|{{themeCostChoice.row.costOptions}}|index': 'theme-gameplay options():每项带 index',
  'pages/playkit/components/carol-end/index.wxml|{{picks}}|*this': 'carol-end:photos filter(Boolean) + Set 去重',
  'pages/playkit/components/cy/spin-card/index.wxml|{{preload}}|*this': 'preload = Array.from(this._pending)(Set)',
  'pages/playkit/components/medal-screen/index.wxml|{{sparks}}|*this': 'SPARKS 六个落点各不相同,样式串各不相同',
  'pages/playkit/components/play-stage/index.wxml|{{triesDots}}|*this': 'triesDots = Array.from({length: n}, (_, i) => i)',
  'pages/playkit/components/playkit-ballshake/index.wxml|{{stageKeys}}|*this': 'stageKeys 恒为单元素 [key](换一轮整块重挂)',
  'pages/playkit/components/playkit-compass/index.wxml|{{stageKeys}}|*this': 'stageKeys 恒为单元素 [key]',
  'pages/playkit/components/playkit-quiethold/index.wxml|{{stageKeys}}|*this': 'stageKeys 恒为单元素 [key]',
  'pages/playkit/components/playkit-shout/index.wxml|{{stageKeys}}|*this': 'stageKeys 恒为单元素 [key]',
  'pages/playkit/components/playkit-blindtaste/index.wxml|{{stepIcons}}|index': 'playkit-steps stepIcons():每项带 index',
  'pages/playkit/components/playkit-dailysign/index.wxml|{{outcomeCard.images}}|*this': 'outcomeCard 配图 URL 列表(去重展示)',
  'pages/playkit/components/playkit-objectcard/index.wxml|{{outcomeCard.images}}|*this': 'outcomeCard 配图 URL 列表(去重展示)',
  'pages/playkit/components/playkit-qa/index.wxml|{{still.columns}}|*this': '证据表静态列名列表',
  'pages/playkit/components/playkit-qa/index.wxml|{{item.cells}}|*this': '证据表行单元格纯文本列表',
  'pages/playrun/components/q-table/index.wxml|{{frame.columns}}|*this': '证据表静态列名列表',
  'pages/playrun/components/q-table/index.wxml|{{item.cells}}|*this': '证据表行单元格纯文本列表',
  'pages/playkit/components/playkit-note/index.wxml|{{presetList}}|*this': 'presets observer:filter(Boolean) + Set 去重',
  'pages/playkit/components/playkit-scan/index.wxml|{{wave}}|*this': 'wave 常量 [16,30,42,24,36,18,26] 各不相同',
  'pages/playkit/components/playkit-typein/index.wxml|{{row.keys}}|*this': '键盘一行是不重的字母',
  'pages/playkit/components/playkit-typein/index.wxml|{{extraKeys}}|*this': 'extraKeysFor:seen 去重、跳过空格',
  'pages/playkit/components/playkit/index.wxml|{{kit.terminalImages || []}}|*this': 'playkit-view terminalImages:filter(Boolean) + Set 去重',
  'pages/playkit/components/proto-bag/index.wxml|{{empties}}|*this': 'slotModel:递增下标 i',
  'pages/playkit/components/proto-sheets/index.wxml|{{v.chips || []}}|*this': 'proto-sheets build chips:c && all.indexOf(c) === i(去空去重)',
  'pages/playkit/components/xmas-wish/index.wxml|{{night}}|*this': 'NIGHT_LINES 常量,各句不同',
  'subpackageMember/components/cy/scene-game-coupon-wallet/index.wxml|{{tabs}}|*this': 'tabs 常量四个不同标签',
  'subpackageMember/components/cy/scene-play-activity-detail/index.wxml|{{item.rating}}|*this': 'wx:for 一个数字 = 0..n-1',
  'subpackageMember/components/cy/scene-play-activity-detail/index.wxml|{{starsBox}}|*this': 'starsBox 恒为 [0,1,2,3,4]',
  'subpackageMember/components/cy/scene-play-activity-detail/index.wxml|{{uploadImages}}|*this': '选图后 filter(Boolean) + Set 去重',
  'subpackageMember/components/cy/scene-roam-poi-detail/index.wxml|{{tags}}|*this': 'visibleTags 自带去重;商家标签 Set 去重',
  'subpackageMember/components/cy/scene-roam-poi-detail/index.wxml|{{gallery}}|*this': '三处写入都 filter(Boolean) + Set 去重',
  'subpackageMember/components/cy/scene-roam-poi-detail/index.wxml|{{ratingOptions}}|*this': 'ratingOptions 恒为 [1..5]',
  'subpackageRoam/components/cy/scene-roam-history/index.wxml|{{item.medals}}|*this': 'medals:filter(Boolean) + Set 去重',
  'subpackageRoam/components/cy/scene-roam-task-list/index.wxml|{{tabs}}|*this': 'tabs 常量三个不同标签',
};

function closure() {
  const seen = new Set(); const out = [];
  const visit = (jsonRel) => {
    let j; try { j = JSON.parse(read(jsonRel)); } catch (e) { return; }
    const base = path.posix.dirname(jsonRel);
    const refs = Object.values(j.usingComponents || {});
    for (const v of refs) {
      if (/^plugin:|^weui-/.test(v)) continue;
      const rel = (v.startsWith('/') ? v.slice(1) : path.posix.normalize(path.posix.join(base, v))).replace(/\/$/, '');
      if (seen.has(rel)) continue; seen.add(rel);
      if (!exists(rel + '.json')) continue;
      out.push(rel); visit(rel + '.json');
    }
  };
  visit('pages/play/index.json');
  return out.sort();
}

/** 组件目录里的全部 wxml(index + include / import 的片段)+ pages/play 目录下的页面片段 */
function files() {
  const set = new Set();
  const addDir = (dir, recurse) => {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      const rel = path.posix.join(dir, f);
      const st = fs.statSync(path.join(ROOT, rel));
      if (st.isDirectory()) { if (recurse) addDir(rel, false); continue; }
      if (f.endsWith('.wxml')) set.add(rel);
    }
  };
  addDir('pages/play', false);
  for (const c of closure()) addDir(path.posix.dirname(c), false);
  return [...set].sort();
}

const attr = (tag, name) => { const m = tag.match(new RegExp('\\s' + name.replace(/[:*]/g, (c) => '\\' + c) + '\\s*=\\s*"([^"]*)"')); return m ? m[1] : null; };

/** 文件里每个带 wx:for 的开标签(跨行) */
function forTags(src) {
  const out = []; const s = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  const re = /<[a-zA-Z][\w-]*\b[^>]*?\swx:for\s*=\s*"[^"]*"[^>]*>/g; let m;
  while ((m = re.exec(s))) out.push({ tag: m[0], line: s.slice(0, m.index).split('\n').length });
  return out;
}

function isLiteral(expr) {
  const e = expr.replace(/^\{\{\s*|\s*\}\}$/g, '').trim();
  if (/^\[[^\]]*\]$/.test(e)) { const parts = e.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean); return parts.length <= 1 || parts.every((x) => /^(-?\d+(\.\d+)?|'[^']+'|"[^"]+")$/.test(x)) && new Set(parts).size === parts.length; }
  if (/\?\s*\[[^\]]*\]\s*:\s*\[\s*\]$/.test(e)) return true;   // cond ? [x] : []
  return false;
}

/** 一个 wxml 源码里的问题(KNOWN 命中的记进 used) */
function checkSource(rel, src, used, known) {
  const issues = []; const table = known || KNOWN;
  for (const t of forTags(src)) {
    const list = attr(t.tag, 'wx:for'); const key = attr(t.tag, 'wx:key');
    const idx = attr(t.tag, 'wx:for-index') || 'index';
    if (key == null) continue;
    const k = key.trim();
    const at = rel + ':' + t.line;
    if (table[rel + '|' + list + '|' + k]) { if (used) used.add(rel + '|' + list + '|' + k); continue; }
    if (k === idx || k === 'index') issues.push({ at, list, key: k, why: 'key 写成下标名「' + k + '」:wx:key 取的是 item.' + k + ',元素上没有就是 ""' });
    else if (k === '*this' && !isLiteral(list)) issues.push({ at, list, key: k, why: '*this:元素本身作 key,空串 / 重复值时 key 不唯一' });
    else if (/\{\{|\s/.test(k)) issues.push({ at, list, key: k, why: 'wx:key 不能写表达式(只认属性名或 *this)' });
  }
  return issues;
}

function scan() {
  const issues = []; const used = new Set();
  for (const rel of files()) issues.push(...checkSource(rel, read(rel), used));
  // 清单里有、源码里已经没有的条目 = 写偏了或该删了
  Object.keys(KNOWN).filter((k) => !used.has(k)).forEach((k) => issues.push({ at: k.split('|')[0], list: k.split('|')[1], key: k.split('|')[2], why: '清单条目没对上任何 wx:for(删掉或改准)' }));
  return issues;
}

if (require.main === module) {
  const issues = scan();
  if (process.argv.includes('--json')) console.log(JSON.stringify(issues, null, 1));
  else { issues.forEach((x) => console.log('✗ ' + x.at + '  wx:for=' + x.list + ' wx:key=' + x.key + '  ' + x.why)); console.log('WX-KEY-SCAN ' + (issues.length ? 'FAIL' : 'PASS') + ': ' + files().length + ' 个 wxml,' + issues.length + ' 处'); }
  process.exit(issues.length ? 1 : 0);
}
module.exports = { scan, checkSource, files, closure, isLiteral, forTags, KNOWN };
