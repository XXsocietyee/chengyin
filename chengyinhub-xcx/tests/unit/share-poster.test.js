'use strict';
// 分享海报(业主 2026-12-09 选定 B「黑白电影海报」,docs/handoff/proto-parity-1208/share-poster):选图规则、标题拆行、街名、读数,
// 以及卡片版式与画布版式同一套尺寸。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../../pages/playkit/components/proto-sheets/poster.js');

const ROSE = 'https://oss/covers/9913301.jpg';
const nodes = [
  { nodeId: 1, name: '东方华尔街的第一排石柱', description: '解放北路的花岗岩柱廊', imgUrl: 'https://oss/n1.jpg', address: '天津市和平区解放北路80号(原横滨正金银行旧址)' },
  { nodeId: 2, name: '窗间浮雕的小心思', imgUrl: 'https://oss/n2.jpg' },
];

test('选图:按站序第一张建筑 / 街景的站点照片', () => {
  assert.equal(P.pickPosterPhoto(nodes, ROSE), 'https://oss/n1.jpg');
});

test('选图:站点照片都不是建筑或街景(或被服务端遮掉)时用封面', () => {
  assert.equal(P.pickPosterPhoto([{ name: '一封信', imgUrl: 'https://oss/letter.jpg' }], ROSE), ROSE);
  assert.equal(P.pickPosterPhoto([{ name: '老洋行大楼', imgUrl: 'https://oss/x.jpg', imgHidden: true }], ROSE), ROSE, '遮图的站不取,不剧透');
  assert.equal(P.pickPosterPhoto([{ name: '老洋行大楼', imgUrl: '' }, { name: '红砖街角', imgUrl: ['https://oss/a.jpg', 'https://oss/b.jpg'] }], ROSE), 'https://oss/a.jpg');
  assert.equal(P.pickPosterPhoto([], 'https://oss/c1.jpg,https://oss/c2.jpg'), 'https://oss/c1.jpg');
});

test('标题拆成等长两行,奇数字上行多一个', () => {
  assert.deepEqual(P.splitTitle('迟到情书'), ['迟到', '情书']);
  assert.deepEqual(P.splitTitle('旧物罢工'), ['旧物', '罢工']);
  assert.deepEqual(P.splitTitle('老街烟火与古井'), ['老街烟火', '与古井']);
  assert.deepEqual(P.splitTitle('城'), ['城', '']);
});

test('首站街名', () => {
  assert.equal(P.streetOf('天津市和平区解放北路80号(原横滨正金银行旧址)'), '解放北路');
  assert.equal(P.streetOf('上海市黄浦区武夷路155号'), '武夷路');
  assert.equal(P.streetOf(''), '');
});

test('海报读数:城市 · 首站街名,站 / 公里 / 分钟;缺的不编', () => {
  const m = P.posterModel({ topicName: '迟到情书', city: '天津', nodes, km: '0.66', minutes: 75, cover: ROSE });
  assert.equal(m.kicker, '天津 · 解放北路');
  assert.deepEqual([m.t1, m.t2], ['迟到', '情书']);
  assert.deepEqual(m.stats, [{ v: '2', k: '站' }, { v: '0.66', k: '公里' }, { v: '75', k: '分钟' }]);
  assert.equal(m.photo, 'https://oss/n1.jpg');
  assert.deepEqual(P.posterModel({ topicName: 'x', nodes: [] }).stats, []);
});

test('卡片与画布同一版式(260×372,墨黑底,照片下留 70px,黑白提对比);WXML 不读 .length', () => {
  const root = path.join(__dirname, '../..');
  const css = fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.wxss'), 'utf8');
  assert.match(css, /\.cb \{[^}]*width: 500rpx; height: 715rpx;[^}]*background: #0E0D0C/);
  assert.match(css, /\.cb__ph \{[^}]*width: 500rpx; height: 581rpx;/);   // 260×302,裁切与黑白在画布里做(WeChat <image> 不认 CSS filter)
  assert.equal(P.W, 260); assert.equal(P.H, 372);
  const src = fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/poster.js'), 'utf8');
  assert.match(src, /const PH = H - 70/);
  assert.match(src, /\(g - 128\) \* 1\.5 \+ 128/);
  const wxml = fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.wxml'), 'utf8');
  assert.ok(!/\.length/.test(wxml));
  assert.match(fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.js'), 'utf8'), /Poster\.paint\(/);
});

test('选图:先取游玩页签好的 photo;media-asset: 引用与退回封面的站不算;卡片照片在画布里转黑白,码位不留空', () => {
  const cover = 'https://oss/rose.jpg';
  assert.equal(P.pickPosterPhoto([{ name: '东方华尔街的第一排石柱', imgUrl: 'media-asset:1484', photo: 'https://oss/signed-bank.jpg' }], cover), 'https://oss/signed-bank.jpg');
  assert.equal(P.pickPosterPhoto([{ name: '老银行大楼', imgUrl: 'media-asset:9', photo: cover }, { name: '红砖街角', photo: 'https://oss/street.jpg' }], cover), 'https://oss/street.jpg');
  assert.equal(P.pickPosterPhoto([{ name: '老银行大楼', imgUrl: 'media-asset:9' }], 'media-asset:1'), '');
  const m = P.posterModel({ topicName: '爷爷的画', nodes: [{ name: '老街', photo: '/x.jpg' }], resolve: (u) => 'https://cdn' + u });
  assert.equal(m.photo, 'https://cdn/x.jpg');
  assert.equal(m.qrMark, '/images/cy_logo_mark.png');
  const root = path.join(__dirname, '../..');
  const wxml = fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.wxml'), 'utf8');
  assert.match(wxml, /<image wx:if="\{\{v\.photoBw\}\}" class="cb__ph"/);
  assert.match(wxml, /<image wx:else class="cb__qri" src="\{\{v\.qrMark\}\}"/);
  const css = fs.readFileSync(path.join(root, 'pages/playkit/components/proto-sheets/index.wxss'), 'utf8');
  assert.match(css, /\.sc__go \{[^}]*background: #0E0D0C; color: #F4EFE4;/);   // 业主 12-09:保存图片用墨黑
  assert.match(css, /\.sc__p \{[^}]*color: #6B6B70;/);
});

test('海报照片:页面里的绝对图址原样用(试玩夹具 http 回环也显示),只有相对路径过 getImgUrl;先出原图再换画布黑白图', () => {
  const app = { getImgUrl: (u) => (/^http:/.test(u) ? '' : 'https://cdn' + u) };   // 线上 getImgUrl:不可信 http 返回空
  const r = P.resolveWith(app);
  assert.equal(r('http://127.0.0.1:8765/fx/yeye-1.jpg'), 'http://127.0.0.1:8765/fx/yeye-1.jpg');
  assert.equal(r('https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.jpg'), 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.jpg');
  assert.equal(r('/profile/upload/x.jpg'), 'https://cdn/profile/upload/x.jpg');
  const m = P.posterModel({ topicName: '爷爷的画', nodes: [{ name: '大井巷口的剪刀传奇', photo: 'http://127.0.0.1:8765/fx/yeye-1.jpg' }], cover: 'http://127.0.0.1:8765/fx/cover.jpg', resolve: r });
  assert.equal(m.photo, 'http://127.0.0.1:8765/fx/yeye-1.jpg', '海报有照片,不因回环 http 变空');
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/proto-sheets/index.wxml'), 'utf8');
  assert.match(wxml, /<image wx:if="\{\{v\.photoBw\}\}" class="cb__ph"[^>]*\/>\s*<image wx:elif="\{\{v\.photo\}\}" class="cb__ph cb__ph--raw" src="\{\{v\.photo\}\}"/, '画布那一步失败或没回来时也有原图');
  assert.match(fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/proto-sheets/index.wxss'), 'utf8'), /\.cb__ph--raw \{ filter: grayscale\(1\) contrast\(1\.5\); \}/);
});

test('通关卡照片与海报无关:通关卡封面仍取主题封面;分享卡代码不写页面数据、不改封面', () => {
  const flip = require('../../pages/play/utils/chapter-flip-data.js');
  const f = flip.buildFinale({ cards: [{ title: '第一章', cover: 'http://127.0.0.1:8765/fx/ch1.jpg' }], nodes: [{ name: '大井巷口', done: true, imgUrl: 'http://127.0.0.1:8765/fx/n1.jpg' }], topicCover: 'http://127.0.0.1:8765/fx/yeye-cover.jpg', topicName: '爷爷的画' });
  assert.equal(f.card.cover, 'http://127.0.0.1:8765/fx/yeye-cover.jpg');
  for (const file of ['index.js', 'build.js', 'poster.js']) {
    const src = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/proto-sheets', file), 'utf8');
    assert.ok(!/page\.setData|topicCover\s*=|\.finale\s*=|require\([^)]*chapter-flip|pickPosterPhoto\(.*finale/.test(src), file + ' 不碰页面数据、封面和通关卡');
  }
});
