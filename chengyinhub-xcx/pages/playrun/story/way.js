// 一章的尽头：下一章的名字、自己进下一章、名字走到下一页标题的位置；还有站没走到就点结局时说哪一站。
// 只在开了掷骰的主题里：分包到了，dice-run.js 把这里的方法挂到页面上。规则和时间照网页 proto/run/src/echo.js、run.js。
const { win, seen, MS } = require('../components/story-side/carry.js');

const same = (a, b) => a != null && b != null && String(a) === String(b);
const COVER = 120, SETTLE = 2500;
const LOW = 0.45, HIGH = 60, SEAT = 420;   // 章名过了半屏、钻到顶栏底下都算没对准；飞完等这么久再看一眼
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
const lines = (to) => ({ kind: 'next', k: chapterNo(to.idxLabel), title: String(to.name || '') });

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
    /** 章底要画的。没有下一章是 null。wait：路上那颗还没掷，多停一会儿让玩家看见它；不掷也走，它跟到下一章 */
    _way(wait) {
      const d = this.data, next = this._chapterTrailNext, ch = d.chapter || {};
      if (!next || d.isPreview || ch.ending || this._chapterReadCursor) return null;
      const read = Object.assign(this._wayRead(), { [String(ch.id)]: true }), gap = trail.gapBefore(d.chapterCards, next.id, read, d.nodes);
      const way = lines(gap ? { idxLabel: gap.meta, name: gap.title } : next);
      if (!way.title) return null;
      const card = (d.chapterCards || []).find((c) => c && same(c.id, ch.id));
      if (wait) way.slow = true;
      way.hold = trail.trailState(card, d.nodes, {}, this._trailDoneAtLoad) === 'unknown';   // 这一章的收尾还没拿到
      return { way };
    },
    _wayAt(at) { const d = this.data; return !this._playDisposed && !!d.dice.way && !d.dice.way.way.hold && [d.chapter.id, this._storyTop].join() === at; },
    /** 滑到底停稳了，或者点了那个名字。from = 名字此刻在屏幕上的位置 */
    _wayGo(from) {
      const d = this.data, w = d.dice.way && d.dice.way.way;
      clearTimeout(this._wayC);
      // 手动翻章已取走下一章，旧章底的位置回调可能在揭幕前才到。
      if (!w || !this._chapterTrailNext || this._wayT || this._playDisposed) return;
      if (w.slow && d.dice.lock) return;   // 正要掷：掷完再说
      if (covered(d)) {   // 上面还盖着东西：到底那一下只来一次，记着，掀开了、还是这一章的章底就接着走
        const at = [d.chapter.id, this._storyTop].join();
        if (d.chapterFull) this._wayC = setTimeout(() => { if (this._wayAt(at)) this._wayGo(from); }, COVER);
        return;
      }
      const was = String(d.chapter.id), scope = this._runSessionScope(), s = resume.read(scope), next = this._chapterTrailNext;
      const gap = trail.gapBefore(d.chapterCards, next.id, Object.assign(this._wayRead(), { [was]: true }), d.nodes), id = String((gap || next).id);
      const fly = !d.reducedMotion && seen(from, { h: win('Height') }) ? { k: w.k, title: w.title, from, to: null } : null;
      // 名字自己走过去就是转场：散字、骑行、第几章完成、章节门、章首入场都当作放过了，不叠在一起
      resume.patch(scope, { gates: (s.gates || []).concat(id), ends: (s.ends || []).concat(id), fx: Object.assign({}, s.fx, { ['dissolve:' + was]: 1, ['enter:' + id]: 1 }) });
      this._legOrd = null;
      // 章名飞行时保留滚动区参与排版，只在落定后露正文。地图另有原生层，同帧收起。
      this._wayHush = !!fly && !d.dice.hush;
      this.setData(fly ? { 'dice.fly': { fly }, 'dice.hush': true, 'dice.maps': false, 'dice.mini': null } : { 'dice.fly': null });
      this._wayS = Date.now();
      this._wayT = setTimeout(() => this._wayLand(id, 0, null), LOOK);
      this.continueChapterStory();
    },
    /** 新标题落定了（两次量到同一个地方），名字从这里起飞 */
    _wayLand(id, n, last) {
      if (this._playDisposed) return;
      const again = (r) => { this._wayT = setTimeout(() => this._wayLand(id, n + 1, r), LOOK); };
      const fly = this.data.dice.fly && this.data.dice.fly.fly;
      if (!this.data.dice.on || n >= (fly ? TRIES : 3) || fly && (Date.now() - this._wayS > TRIES * LOOK || this._storyTouchAt > this._wayS)) { this._wayDone(); return; }   // 不飞的也等三次，换章的滚动落定。手机上问不到时一次要 240 毫秒，照钟算；玩家又滑了就不飞，不压在正文上
      if (!fly || String(this.data.chapter.id) !== id) { again(null); return; }
      let told = false;
      const got = (r) => {
        if (told || this._playDisposed) return;
        told = true; clearTimeout(this._wayQ);
        if (!r || !r.height || !last || Math.abs(last.top - r.top) > 0.5) { again(r && r.height ? r : null); return; }
        const off = r.top < 0 || r.top > win('Height');
        if (off || !this._waySlow && r.top > win('Height') * LOW) {   // 没滚到，或者下面的字还没排出来、只滚了一半：退回原来的滚法，再等它落定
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
      clearTimeout(this._wayT); clearTimeout(this._wayQ); clearTimeout(this._wayC);
      this._wayT = this._wayQ = null; this._waySlow = false;
      if (this._playDisposed) return;
      if (this.data.dice.fly || this._wayHush) {
        const reveal = this._wayHush;
        this._wayHush = false;
        this.setData(reveal ? { 'dice.fly': null, 'dice.hush': false } : { 'dice.fly': null });
        if (this._next && this._next.track) this._next.track();
      }
      this._wayC = setTimeout(() => this._waySeat(), SEAT);
    },
    /** 收尾再看两眼：章名停在下半屏、滚出了上沿（Skyline 屏外的行不回话），玩家没碰过，就再对准。真机 12-26：换章那一下新正文没排好，有时滚到一半，有时滚过头 */
    _waySeat(again) {
      const id = String((this.data.chapter || {}).id), from = this._wayS;
      let told = false;
      const got = (r) => {
        if (told) return;
        told = true; clearTimeout(this._wayQ);
        if (this._playDisposed || this._wayT || this._storyTouchAt > from || String((this.data.chapter || {}).id) !== id || covered(this.data)) return;
        if (land && (!r || !r.height || r.top < HIGH || r.top > win('Height') * LOW)) land.call(this);
        if (!again) this._wayC = setTimeout(() => this._waySeat(true), SEAT * 2);
      };
      this._wayQ = setTimeout(() => got(null), 250);
      this.createSelectorQuery().select('.chh .chh__t').boundingClientRect(got).exec();
    },
    /** 这一章走完了没有。结局没有站要走，也算。刚做完一站，正文还只发到这一站，看不出后面还有没有：下一站还在这一章就不算 */
    _wayOver() {
      const ch = this.data.chapter || {}, hud = this._quizHud(), nodes = this._quizNodes(this.data.nodes || []), id = hud && (hud.sum ? hud.to : (this.data.nextNode || {}).nodeId), to = nodes.find((n) => same(n.nodeId, id));
      return !!ch.ending || walked(ch, nodes) && !(to && !to.done && same(to.chapterId, ch.id));
    },
    // 刚做完一站，下一站的卡要过一会儿才接上：这当口不算「还差一站」，不然结尾那颗会闪一下
    _wayMiss(run) {
      const name = missing(this.data, run), now = Date.now();
      if (!name) { clearTimeout(this._missT); this._missAt = 0; return ''; }
      if (!this._missAt) {
        this._missAt = now;
        this._missT = setTimeout(() => { if (!this._playDisposed && this._missAt && this._dice) this._dice.laid(); }, SETTLE + 20);
      }
      return now - this._missAt < SETTLE ? '' : name;
    },
    _wayTell(name) { toast('还有一站没到：' + name); },
  };
}

module.exports = { methods, missing, walked, covered, lines, chapterNo };
