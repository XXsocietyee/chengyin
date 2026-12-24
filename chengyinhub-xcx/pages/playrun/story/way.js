// 一章的尽头：下一章的名字、自己进下一章、名字走到下一页标题的位置；还有站没走到就点结局时说哪一站。
// 只在开了掷骰的主题里：分包到了，dice-run.js 把这里的方法挂到页面上。规则和时间照网页 proto/run/src/echo.js、run.js。
const { seen, MS } = require('../components/story-side/carry.js');

const same = (a, b) => a != null && b != null && String(a) === String(b);
const PENDING = ['game', 'kit', 'journeyCheck', 'choice'];   // 正文最后是还没做完的一块，那一块自己就是下一步
const MAP = { w: 330, h: 150, pad: 200, dy: 18 };             // 网页 base.html nextCard 的那张图
const COVER = 120;
const LOOK = 40, TRIES = 25;   // 换章以后每 40 毫秒量一次新标题，最多一秒；量不到就直接显示
/* 盖在正文上面的：开着就不走（网页 echo.js:80 ready） */
const LAYERS = ['sheet', 'album', 'chapterPick', 'chapterGate', 'playKit', 'advancedPlay', 'quiz', 'journeyCheck', 'helpPanel', 'roleCard', 'medal', 'frag', 'leavePop', 'sceneConfirm', 'storyIntro', 'routeFly', 'chapStory'];
const FLAGS = ['storyMap', 'sessionToolsOpen', 'showJournal', 'showFinish', 'netOff'];
const covered = (d) => !d.chapterFull || !!(d.dice && d.dice.lock) || FLAGS.some((k) => !!d[k]) || LAYERS.some((k) => !!(d[k] && d[k].show));

/** 这一章正文里的站都走完了没有。一站都没有的章不算 */
function walked(card, nodes) {
  const ids = ((card && card.blocks) || []).filter((b) => b && b.type === 'node').map((b) => b.nodeId);
  return ids.length > 0 && ids.every((id) => (nodes || []).some((n) => same(n.nodeId, id) && n.done));
}

/** 最后一章正文讲到底了、这条路还没走完：还差的那一站。网页 run.js:72 只看这一章 */
function missing(d, run) {
  const ch = d.chapter || {}, next = d.nextNode, cards = (d.chapterCards || []).filter((c) => c && !c.opening && !c.ending);
  if (!run || !run.enabled || run.road.over || run.end || ch.ending || !next || !cards.length || !same(cards[cards.length - 1].id, ch.id)) return '';
  const node = (d.nodes || []).find((n) => same(n.nodeId, next.nodeId));
  return node && !node.done && same(node.chapterId, ch.id) && walked(ch, d.nodes) ? String(node.name || '') : '';
}

/** 「第 2 章」写成「第二章」，和网页一样；故事页的章名在 index.wxml 的 plim.no 里照同一个写法 */
const CN = '零一二三四五六七八九';
function chapterNo(s) {
  const m = /^第 ?(\d{1,2}) ?章$/.exec(s || ''), n = m ? +m[1] : 0, t = Math.floor(n / 10);
  return n ? '第' + (t > 1 ? CN[t] : '') + (t ? '十' : '') + (n % 10 ? CN[n % 10] : '') + '章' : s || '';
}
/** 下一章那两行字 */
const lines = (to, topic) => ({ kind: 'next', k: [chapterNo(to.idxLabel), topic].filter(Boolean).join(' · '), title: String(to.name || '') });

function methods({ trail, resume, toast, land }) {
  return {
    _wayRead() { return Object.assign({}, resume.read(this._runSessionScope()).trails, this._chapterTrailRead); },
    /** 走完一章先停在这一章。后面没有正文的，原来不停、直接换章：也停，等玩家自己滑过去 */
    _wayHold(card) { return !!card && card.id != null && !card.opening && !card.ending && !this._wayRead()[String(card.id)] && walked(card, this.data.nodes); },
    /** 换章落到新章名：平时照原来的慢慢滚，名字要飞过来的这一次一步到位，不然它追着跑 */
    _landCurrent() {
      const slow = () => land && land.call(this);
      if (!this._wayT || !this.data.dice.fly || !(this.data.chapterPrior || []).length) { slow(); return; }
      this.createSelectorQuery().select('.chfull__scroll').fields({ node: true }).exec((res) => {
        const node = res && res[0] && res[0].node;
        if (node && typeof node.scrollIntoView === 'function') node.scrollIntoView('#chapter-cur', { animated: false }); else slow();
      });
    },
    /* ---------- 下一站的地图卡（网页 base.html nextCard） ---------- */
    /** 这一章接着还有一站、要走过去的：给卡片的数据（story-side 认的 { stop }）。没有就是 null */
    _wayStop() {
      const d = this.data, next = d.nextNode, ch = d.chapter || {}, nodes = d.nodes || [], last = (d.chapterParas || []).filter((p) => !p.seat).pop();   // seat：点了站补上的那一行不算，卡留在原处
      if (!next || this._chapterTrailNext || d.isPreview || d.isMock || ch.ending || ch.opening || this._chapterReadCursor || !last || (PENDING.includes(last.kind) && !last.done) || d.chapterParas.some((x) => x.kind === 'gostart')) return null;   // 「去起点」卡就是这一站的，不再出第二张
      const i = nodes.findIndex((n) => same(n.nodeId, next.nodeId)), n = nodes[i], laid = this._quizLaid && nodes.find((x) => same(x.nodeId, this._quizLaid.id));
      // 刚做完、服务器还没回话：nextNode 还是这一站，往后找一站
      const to = laid && !laid.done && same(laid.nodeId, next.nodeId) ? nodes.slice(i + 1).find((x) => !x.done) : n, no = nodes.indexOf(to);
      if (!to || to.done || !same(to.chapterId, ch.id) || !to.name || !to.address && !(Number(to.lat) && Number(to.lng))) return null;   // 没写在哪的站没有地方可画，还是「轻点」那一行
      const min = this._wayMin(no), it = d.dice, mine = it.at && same(it.at, to.nodeId), map = this._wayPic && this._wayPic.id === String(to.nodeId) ? this._wayPic.url : '';
      if (!this._wayPic || this._wayPic.id !== String(to.nodeId)) this._wayDraw(to, no);
      return { stop: { id: to.nodeId, name: String(to.name), addr: String(to.address || ''), k: ['下一站', '第 ' + (no + 1) + ' 站', min && '步行约 ' + min + ' 分钟'].filter(Boolean).join(' · '),
        where: !!(Number(to.lat) && Number(to.lng)), map, obj: mine ? it.obj : '', what: mine ? it.what : '', hold: !!this._landWait } };
    },
    /** 走过去几分钟：有整条路的公里数照它分，没有照上一站到那里的直线。量不出来是 0 */
    _wayMin(no) {
      const nodes = this.data.nodes || [], to = nodes[no], km = this._routeKm ? this._routeKm() : 0, xy = (n) => n && Number(n.lat) && Number(n.lng);
      if (km > 0) return Math.max(2, Math.round(km * 1000 / nodes.length / 70)) + (no * 7) % 3;   // 和章首「约几分钟」同一条算式（flow-walk.js readingRoute），几站加起来对得上
      const from = xy(to) && nodes.slice(0, no).filter(xy).pop(), m = from ? this.haversine(Number(from.lat), Number(from.lng), Number(to.lat), Number(to.lng)) : 0;
      return m > 0 ? Math.max(1, Math.round(m / 70)) : 0;
    },
    /** 把这一段路画成一张图。没有路线图的主题不画，卡上只有字 */
    _wayDraw(to, no) {
      const id = String(to.nodeId), L = this._flyLayout, RF = this._flyRF && this._flyRF(), nodes = this.data.nodes || [];
      if (!L || !L.img || !RF || !wx.createOffscreenCanvas || L.stopPts.length < nodes.length) return;   // 路线图还没到：不记，下次再画
      this._wayPic = { id, url: '' };
      const k = no + (L.stopPts.length > nodes.length ? 1 : 0), a = L.stopPts[Math.max(0, k - 1)], b = L.stopPts[k];
      require.async('../../playkit/utils/flat-map.js').then((make) => new Promise((ok) => { this._flatImage((img) => ok([make(RF), img])); })).then(([FM, img]) => {
        if (!img || this._playDisposed || !this._wayPic || this._wayPic.id !== id) return;
        const { w, h, pad, dy } = MAP, view = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + dy, s: Math.min(1.6, w / (Math.abs(a.x - b.x) + pad), (h + 60) / (Math.abs(a.y - b.y) + pad)), rot: 0 };
        const cv = wx.createOffscreenCanvas({ type: '2d', width: w * 2, height: h * 2 }), g = cv.getContext('2d');
        g.scale(2, 2); FM.draw(g, w, h, L, img, this._flyKind(), view, { leg: [RF.routeDist(L, Math.max(0, k - 1)), RF.routeDist(L, k)], next: k, num: no + 1 });
        const url = cv.toDataURL('image/jpeg', 0.85); cv.width = cv.height = 0;
        this._wayPic = { id, url }; if (this._dice) this._dice.paint();
      }).catch(() => {});   // 画不出来：卡上只有字
    },
    /** 卡上点了哪个：到了照原来的到站，路线图开原来的弹层，怎么走交给微信地图 */
    _wayStopTap(type) {
      const c = this.data.dice.way && this.data.dice.way.stop, wait = this._quizHud && (this._quizHud() || {}).sum, n = c && (this.data.nodes || []).find((x) => same(x.nodeId, c.id));
      clearTimeout(this._wayW);
      if (!n || !wait && covered(this.data)) return;
      if (type === 'stop-arrive') this._wayCome(String(c.id), Date.now());
      else if (type === 'stop-map') this.openMapPopup();
      else if (type === 'stop-how') wx.openLocation({ latitude: Number(n.lat), longitude: Number(n.lng), name: n.name || '', address: n.address || '', scale: 17 });
    },
    /** 去这一站。刚做完的那一站服务器还没回话，就记着这一下，回来了自己开；中途换了站、又碰了屏幕就作废 */
    _wayCome(id, at) {
      const d = this.data, c = d.dice.way && d.dice.way.stop;
      if (this._playDisposed || !c || String(c.id) !== id) return;
      if (!covered(d) && same((d.nextNode || {}).nodeId, id)) { this.onStoryDone(); return; }
      if (this._quizHud && this._quizHud() && !(this._dice && this._dice.touched() > at)) this._wayW = setTimeout(() => this._wayCome(id, at), COVER);
    },
    /** 章底要画的。没有下一章是 null。wait：路上那颗还没掷，先让玩家看见它，不自己走 */
    _way(wait) {
      const d = this.data, next = this._chapterTrailNext, ch = d.chapter || {};
      if (!next || d.isPreview || ch.ending || this._chapterReadCursor) return null;
      const read = Object.assign(this._wayRead(), { [String(ch.id)]: true }), gap = trail.gapBefore(d.chapterCards, next.id, read, d.nodes);
      const way = lines(gap ? { idxLabel: gap.meta, name: gap.title } : next, d.topicName);
      if (!way.title) return null;
      const card = (d.chapterCards || []).find((c) => c && same(c.id, ch.id));
      way.hold = !!wait || trail.trailState(card, d.nodes, {}, this._trailDoneAtLoad) === 'unknown';   // 这一章的收尾还没拿到
      return { way };
    },
    _wayAt(at) { const d = this.data; return !this._playDisposed && !!d.dice.way && !d.dice.way.way.hold && [d.chapter.id, this._storyTop].join() === at; },
    /** 滑到底停稳了，或者点了那个名字。from = 名字此刻在屏幕上的位置 */
    _wayGo(from) {
      const d = this.data, w = d.dice.way && d.dice.way.way;
      clearTimeout(this._wayC);
      if (!w || this._wayT || this._playDisposed) return;
      if (covered(d)) {   // 上面还盖着东西：到底那一下只来一次，记着，掀开了、还是这一章的章底就接着走
        const at = [d.chapter.id, this._storyTop].join();
        if (d.chapterFull) this._wayC = setTimeout(() => { if (this._wayAt(at)) this._wayGo(from); }, COVER);
        return;
      }
      const was = String(d.chapter.id), scope = this._runSessionScope(), s = resume.read(scope), next = this._chapterTrailNext;
      const gap = trail.gapBefore(d.chapterCards, next.id, Object.assign(this._wayRead(), { [was]: true }), d.nodes), id = String((gap || next).id);
      const win = wx.getWindowInfo(), fly = !d.reducedMotion && seen(from, { h: win.windowHeight }) ? { k: w.k, title: w.title, from, to: null } : null;
      // 名字自己走过去就是转场：散字、骑行、第几章完成、章节门、章首入场都当作放过了，不叠在一起
      resume.patch(scope, { gates: (s.gates || []).concat(id), ends: (s.ends || []).concat(id), fx: Object.assign({}, s.fx, { ['dissolve:' + was]: 1, ['enter:' + id]: 1 }) });
      this._legOrd = null;
      this.setData({ 'dice.fly': fly && { fly } });
      this._wayT = setTimeout(() => this._wayLand(id, 0, null), LOOK);
      this.continueChapterStory();
    },
    /** 新标题落定了（两次量到同一个地方），名字从这里起飞 */
    _wayLand(id, n, last) {
      if (this._playDisposed) return;
      const again = (r) => { this._wayT = setTimeout(() => this._wayLand(id, n + 1, r), LOOK); };
      const fly = this.data.dice.fly && this.data.dice.fly.fly;
      if (!this.data.dice.on || n >= (fly ? TRIES : 3)) { this._wayDone(); return; }   // 不飞的也等三次，换章的滚动落定
      if (!fly || String(this.data.chapter.id) !== id) { again(null); return; }
      let told = false;
      const got = (r) => {
        if (told || this._playDisposed) return;
        told = true; clearTimeout(this._wayQ);
        if (!r || !r.height || !last || Math.abs(last.top - r.top) > 0.5) { again(r && r.height ? r : null); return; }
        if (r.top < 0 || r.top > wx.getWindowInfo().windowHeight) {   // 没滚到：退回原来的滚法，再等它落定
          if (!this._waySlow && land) { this._waySlow = true; land.call(this); }
          again(null); return;
        }
        this.setData({ 'dice.fly': { fly: Object.assign({}, fly, { to: { x: r.left, y: r.top } }) } });
        this._wayT = setTimeout(() => this._wayDone(), MS + 40);
      };
      this._wayQ = setTimeout(() => got(null), 200);   // Skyline 里不在屏上的行不回话
      this.createSelectorQuery().select('.chh .chh__t').boundingClientRect(got).exec();
    },
    _wayDone() {
      clearTimeout(this._wayT); clearTimeout(this._wayQ); clearTimeout(this._wayC); clearTimeout(this._wayW);
      this._wayT = this._wayQ = null; this._waySlow = false;
      if (!this._playDisposed && this.data.dice.fly) this.setData({ 'dice.fly': null });
    },
    /** 这一章走完了没有。刚做完一站，正文还只发到这一站，看不出后面还有没有：下一站还在这一章就不算 */
    _wayOver() {
      const ch = this.data.chapter || {}, hud = this._quizHud(), nodes = this._quizNodes(this.data.nodes || []), id = hud && (hud.sum ? hud.to : (this.data.nextNode || {}).nodeId), to = nodes.find((n) => same(n.nodeId, id));
      return !ch.ending && walked(ch, nodes) && !(to && !to.done && same(to.chapterId, ch.id));
    },
    _wayMiss(run) { return missing(this.data, run); },
    _wayTell(name) { toast('还有一站没到：' + name); },
  };
}

module.exports = { methods, missing, walked, covered, lines, chapterNo };
