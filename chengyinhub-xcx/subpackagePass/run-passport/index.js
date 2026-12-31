'use strict';
/* run-passport · 护照。总控在结局讲完、路线图收掉以后挂它（run-stage 的 passport 那一场，先后在 pages/play/utils/play-order.js）。
   属性 show look pal reduced data。data：{ trips:[model.passport 的结果], at, ticket, wait, seen, actions }。
   seen 真：看过了，再进来的。不重演，直接是翻开、盖好章的那一页，手能翻；底下是 actions [{type, text}] 那几个入口，左上角能返回。星尘等第一帧再露面，备书时保留底下的星空。
   wait 真：先在底下备好，不露面；放开就演。结局最后一屏的字停住了 run-stage 就给 wait，点了收下再放开。
   hush 真：路线图正走着，手上的先停；还没开始备的先不备。hit 外面最后一次按下是什么时候：连着点过来的不算在护照上（_streak）。
   data 由外面拼：在故事页用 model.passport(run, 站点接口的 data)，在票夹用 model.load({send, topicId})。
   ticket {image 封面地址, title, sub, tag, go}：回来的那张票和它底下按钮的字，由 story/wallet.js 照票夹页同一套算法给。
   盖章后面还有得到的、数、路线卡（没有的整个不要，见 lib/model.js），最后是清点。停在哪一页都能合上：底下的「回到票夹」，或者最后一页再往上划；seen 的那本按左上角，合好了才 act back。
   没走完的（trip.open）：直接翻开在最近走过的那一站，没有盖章；合好了 act close，不去票夹。点页上一样东西（章、照片、贴纸、徽章、卡、清点的那些）拿起来看：翻面、放大、再点贴回去（pick.js 是哪一样、长什么样，hold.js 手里怎么动，hold-gl.js 怎么画）。
   路线卡那一页停稳了，书下面那一排换成「保存图片」「分享」（第一次走完的，「回到票夹」并进来排第三）。
   点「分享」「保存图片」：等手里的页落稳，画一张翻开盖好章的那一页（share.js），act share{path}、act save{path}，同一张；画不成 act share-failed。
   事件：done 演完了，停在票夹那一格；act{type} 点了哪个入口，back 是左上角返回；feel{name} 手感；time{step, ms, face} 每一步花了多少毫秒，给真机量用。
   每段停下时控制台打一条「[passport-time]」（仓库不许带数字），数字在 marks()：最近 20 段的 {name, from, to, worst 最长一格}。真机：getCurrentPages().pop().selectComponent('#diceStage').selectComponent('#run-passport').marks()
   四本书各一个文件，接法在 BOOK.md；走到哪了在 film.js，手翻在 hand.js。
   ticket 旁边的 road {ok 票夹的分包到了没有, again 试过几次都不行}：没到就停在合好的封面上等，again 时按钮写「再试一次」，点了是 act wallet-again。不给就当到了。
   画布画不出来就换成能翻的平页：一面纸画什么在 page.js，翻页的数在 book.js，翻的那一下在 turn-gl.js，底下一直有「回到票夹」。 */
const base = require('./lib/core/base-behavior.js');
const { canvasClock } = require('./lib/core/clock.js');
const { pending, invalidate, replaceCanvas } = require('../../utils/canvas-lifetime.js');
const { pickCanvas, fitScale, sizeCanvas, freeCanvas, loseContext, stillScale } = require('./lib/core/canvas.js');
const { faces, contents, late, routeCard } = require('./lib/model.js');
const { createPics, shows, wants } = require('./pics.js');
const share = require('./share.js');
const { SEAL, FOOT, measure, fit, seedOf } = require('./kit.js');
const { draw: seal } = require('./stamp.js');
const TONE = require('./skins/passport.js');
const { createBook } = require('./book.js');
const { createTurn } = require('./turn-gl.js');
const { paint } = require('./page.js');
const { sayTail } = require('./tail.js');
const pick = require('./pick.js');
const { createHold } = require('./hold.js');
const { createHoldGl } = require('./hold-gl.js');
const { petOf } = require('../run/core/pet.js');
const { mark } = require('./lib/card.js');
const { createFilm, warm, BACK } = require('./film.js');
const T = require('./times.js');
const sticker = require('./sticker.js');
const { createSound } = require('./sound.js');
const prefs = require('../../utils/sound-prefs.js');
const { poster, slot } = require('./ticket.js');
const { createAssets } = require('./lib/core/assets.js');
const { skin, rgb } = require('./skin.js');
const { wall, tone } = require('./stardust-ticket.js');

// 用到哪本才取哪本
const BOOKS = { survival: () => require('./survival.js'), paper: () => require('./paper.js'), stardust: () => require('./stardust.js'), cyber: () => require('./city.js') };
const lamps = (s) => [s.acc, s.acc2].map((c) => rgb(c).map((v) => v / 255));
const LATE = 400;        // 点了以后备了这么久还没好，就走短版
const BUSY = 8;          // 备书的时候一帧干不满这么多毫秒就不让，零碎的几步并在一帧里：让一次手机上就等一帧
const HASTE = 8, WARM = 3;   // 人已经停在看全程那一格等着：一帧多做几步，早点露面
const JOIN = 3;          // 最多连着并几步：画布的活是攒着的，并多了最后一次全算出来，一卡就是一百毫秒
const SHARP = 1.5;       // 画布比页面像素密几倍，四本都照这个量过

const RATIO = 1.63;      // 一页宽比高
const LIFT = 0.42;       // 纸掀起来会比书大，画布上下多留一页的这么多
const TAP = 6;           // 手指动不到这么多像素算点一下
const slipped = (start, t) => !t || Math.hypot(t.clientX - start.x, t.clientY - start.y) > TAP;
const OUT = 46;          // 停在最后一页，往上划过这么多像素就是合上
const FADE = 160;
const EXTRA = 1500, GRACE = 500; // 各站和背包的图最多等多久：人还在看结局、已经在等了
const CARD_SIDE = 1280; // 路线卡的图最长边多少
const STREAK = 700;      // 两下离得比这近，算同一阵连点
const FIRST = 5000;     // 给图片原有的四秒，画布不回帧也能换平页
const LEAVE = 1000;      // 演完了换页：动画里最后一格还看得见，走完了再放画布

// 页宽占屏宽 92%，矮屏按高度收
function layout(sw, sh) {
  const pw = Math.floor(Math.min(sw * 0.92, sh * 0.86 / (2 / RATIO)));
  const ph = Math.round(pw / RATIO);
  const pad = Math.round(ph * LIFT);
  return { pw, ph, x: Math.round((sw - pw) / 2), w: sw, h: 2 * ph + 2 * pad, mid: ph + pad, top: Math.round(sh / 2 - ph - pad) };
}
// 翻开的空页：两面纸，摆在那本书摊开的地方
function blank(look, sw, sh) {
  const Z = measure(sw, sh), F = fit(Z, FOOT), w = Z.W * F.s, h = Z.H * F.s;
  return { x: Math.round((sw - w) / 2 + F.open[0]), y: Math.round(sh / 2 + F.open[1] - h), w: Math.round(w), h: Math.round(h), up: TONE.blank[look][0], down: TONE.blank[look][1] };
}

// 点了还没备好：先飞进来一本合着的，落在第一格那本落下的地方。位置照 kit.js 的 fit，合着时占屏宽 84%
function closed(look, sw, sh) {
  const Z = measure(sw, sh), F = fit(Z, FOOT), w = Math.round(sw * .84), h = Math.round(Z.H * F.s0 * .95), [cover, desk] = TONE.shut[look];
  return { x: Math.round((sw - w) / 2), y: Math.round(sh * .49 - h / 2), w, h, cover, desk };
}

// 「音频」那个开关，和故事页同一份。读不到就不响，不耽误看
const audible = () => { try { const app = getApp(); return prefs.read(String((app.getUserID && app.getUserID()) || '')).musicOn; } catch (e) { return false; } };
const flatPen = (w, h) => wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
// 票、照片：取到了但画不出来的，当没有
const real = (list) => list.map((im) => { if (!im || shows(im, flatPen)) return im; console.warn('[passport-pic] 票或照片画出来是空的'); return null; });

// 换页的最后一格仍然可见。保留屏幕画布和场景的最后一帧，先放掉不再翻看的书页和图片。
function releaseScreen(canvases, gl, later, book) {
  const release = () => {
    try { if (book) book.off(); } finally {
      try { loseContext(gl); } finally { canvases.forEach(freeCanvas); }
    }
  };
  if (later) setTimeout(release, later); else release();
}

// 隐藏时等待同一本书重新显示。关闭也会唤醒等待者，由调用处核对书是否还在。
function resume(job) {
  if (job.wake) job.wake();
  job.rest = job.wake = null;
}
async function wait(job, ms) {
  if (job.rest) await job.rest;
  if (job.closed) return false;
  const ok = await job.clock.wait(ms);
  if (job.rest) await job.rest;
  return ok && !job.closed;
}
function images(job, limit, ms = 4000) {
  const assets = createAssets({ canvas: job.from, base: '', limit, wait: ms });
  if (!job.loading) job.loading = new Set();
  job.loading.add(assets);
  return assets;
}
function drop(job, assets) {
  if (assets && job.loading.delete(assets)) assets.free();
}

Component({
  options: { virtualHost: true },   // 组件外壳不自成一层：层级和掷骰那几层在同一处比，铺满的是 run-stage 的 .rs
  behaviors: [base],
  data: { on: false, away: false, scene: false, ready: false, box: null, turning: false, faded: false, up: false, shift: 0, say: '', btn: '', head: [], headTop: 0, headOn: false, lifted: false, wallet: false, go: '', was: '', wait: false, barTop: 0, barH: 0, seen: false, acts: [], busy: false, asked: '', blank: null, shut: null, near: '', hold: false, again: false, pair: false, leaving: false },
  observers: {
    // 只是票上的字晚到、别的数跟着重给一遍，不从头演
'show, data'(show) { if (this._job && this._key === this._sign() && !this._moved(this._job)) { this._wait(this._job); this._hold(); this._card(this._job); return; } if (show) this._open(); else this._close(); },
  },
  lifetimes: {
    attached() { this._ready = true; if (this.data.show) this._open(); },
    detached() { this._ready = false; this._close(false, this._job && this._job.over ? LEAVE : 0); },
  },
  pageLifetimes: { hide() { this.setData({ away: true }); this._rest(); }, show() { this.setData({ away: false }); this._wake(); }, resize() { if (this.data.on) this._open(true); } },
  methods: {
    _sign() { const { show, data } = this.data; const { at, trips } = data || {}, seen = (data || {}).seen || !!(trips && trips[0] && trips[0].open); return show ? JSON.stringify(seen ? [seen, (trips || []).map((t) => ({ ...t, card: null }))] : [at, (trips || []).map((t) => t && t.id)]) : ''; },
    // 底下备着、还没露面的时候各站变了（走过的站晚一步才记上）：这本按旧的备的，重备。演起来以后不动
    _walk() { return JSON.stringify(((this.data.data || {}).trips || []).map((t) => [t.stops, t.ending, t.dice, t.items])); },
    _moved(job) { return !job.gone && !job.seen && !(this.data.data || {}).hush && job.walked !== this._walk(); },
    // from：屏幕大小变了、显卡丢了，从原来那一刻接着
    _open(from, flat = false) {
      const { at, wait, actions, trips: given } = this.data.data || {}, open = !!(given && given[0] && given[0].open), seen = !!(this.data.data || {}).seen || open, none = !given || !given.length, trips = none ? [] : given.map((t) => ({ ...t, ...(t.open ? { photos: [] } : null), card: routeCard(t.card, t.id, t.open, t.stops.length, t.route) })); // 路线卡后来才补进来，记在自己这份里
      if (!this._ready || (none && !seen) || (this.data.data || {}).hush) { if (this._ready && this._hushed()) sticker.early((this.data.data || {}).pet || this.data.pet); return; }   // 贴纸那张图的文件先下着：不解开，不碰画布
      const was = from && this._job && this._job.film ? this._job.film.place : null;
      this._close(!flat);
      const win = wx.getWindowInfo();
      const books = trips.map((t) => contents(t)), all = none ? [] : faces(trips, books); // 图还没到，先是空的，到一张补一张
      const job = { open, all, books, trips, front: none ? 0 : books[0].pages.length, box: layout(win.windowWidth, win.windowHeight), dpr: win.pixelRatio || 2, sheets: new Map(), book: createBook(all.length, seen && !none ? 1 + books[0].pages.length : at || 0), clock: canvasClock(null), seen: !!seen };
      job.sound = createSound(wx, audible());
      if (flat !== 'plain' && !none) {
        // 手机上 WebGL 画布建的图，二维画布画出来是空的
        try { job.from = flatPen(1, 1); } catch (e) { flat = 'plain'; }
        if (!job.from) flat = 'plain';
      }
      job.still = !!this.data.reduced;
      job.was = was;
      job.simple = flat;
      job.replay = seen && !open && !none && !at;
      job.walked = this._walk();
      job.gone = wait ? 0 : Date.now();
      this._job = job;
      if (this.data.away) this._rest();
      this._key = this._sign();
      const g = (typeof getApp === 'function' && getApp() || {}).globalData || {};   // 导航实高同票夹页
      const plain = flat === 'plain' && !none ? [trips[0].route, trips[0].date, trips[0].serial].filter(Boolean).join('\n') || this._say(job, job.book.view()) : '';
      this.setData({ on: true, switching: false, barTop: g.statusBarHeight || 20, barH: g.navBarHeight || 44, scene: !flat && !none && !!BOOKS[this.data.look] && !at, ready: !!plain, plain, wait: !!wait, seen: job.seen, blank: seen ? blank(this.data.look, win.windowWidth, win.windowHeight) : null, acts: seen && !none && !open ? actions || [] : [], busy: false, btn: plain && !wait && !seen ? BACK : '', headOn: false, lifted: false, wallet: false, go: '', pair: false, leaving: false, box: job.box, turning: false, faded: false, say: none ? '护照' : this._say(job, job.book.view()) }, () => { if (none || this._job !== job) return; if (plain) { job.set = true; this._shown(job); return; } if (job.gone && !job.seen && !was && this.data.scene) this._come(job); this._mount(job).catch(() => this._fallback(job)); });
      this._watch(job);
    },
    // 显卡不再回帧时，画布自己的时钟也停了。只等本次可见的第一帧。
    _watch(job) {
      if (this._job !== job || job.rest || !job.gone || !job.all.length || this.data.ready) return;
      clearTimeout(job.first);
      job.first = setTimeout(() => this._fallback(job), FIRST);
    },
    _fallback(job) {
      if (this._job !== job || this.data.ready) return;
      if (job.rest) { job.failed = true; return; }
      if (this.data.scene) { this._open(false, true); return; }
      // 连两面二维纸都不可用：只读本趟已有内容，沿用原来的返回动作。
      this._open(false, 'plain');
    },
    // 节点查询可能晚于拆卸或换书，旧回调不能把旧画布写回组件。
    _canvas(job, id) {
      return pickCanvas(this, id, null, job);
    },
    async _mount(job, retry = true) {
      if (job.rest) await job.rest;
      if (this._job !== job) return;
      if (this.data.scene) {
        if (await this._scene(job) || this._job !== job) return;
        if (job.replay) { this._fallback(job); return; }
        // 场景初始化失败，平页会申请另一块画布，先还掉这块。
        if (job.hold) job.hold.off();
        if (job.sceneBook) job.sceneBook.off();
        const cv = job.glCanvas;
        if (job.glCanvas) {
          job.clock.free();
          job.clock = canvasClock(null);
          releaseScreen([job.glCanvas], job.gl);
          job.hold = job.sceneBook = job.gl = job.glCanvas = this._canvasNode = null;
        }
        const flat = () => {
          job.retiring = null;
          if (this._job === job) this.setData({ scene: false, switching: false }, () => {
            if (this._job === job) this._mount(job).catch(() => this._fallback(job));
          });
        };
        if (cv) job.retiring = replaceCanvas(cv, next => this.setData({ switching: true }, next), flat);
        else flat();
        return;
      }
      // 失败的显卡可能连翻页画布也不回帧。用平页本身的时钟画章、翻页。
      const ids = job.replay || job.simple ? ['#up', '#down'] : ['#up', '#down', '#turn'];
      const [up, down, gl] = await Promise.all(ids.map((id) => this._canvas(job, id)));
      if (job.rest) await job.rest;
      if (this._job !== job) return;
      if (!up || !down) {
        // 场景刚卸下时新节点可能还没挂好。不把没画的页报成已显示。
        if (retry && await wait(job, 16) && this._job === job) return this._mount(job, false);
        return this._fallback(job);
      }
      const { pw, ph, w, h } = job.box;
      job.flat = [up, down].map((q) => q && q.canvas);
      job.flat.forEach((c) => { if (c) job.k = sizeCanvas(c, pw, ph, job.dpr); });
      if (gl && !this.data.reduced) this._bend(job, gl.canvas, w, h);
      if (down || up) {
        const list = job.all[1].trip.photos.slice(0, 2), t0 = job.clock.now();
        this._pics(job, list);
        job.photos = [];
        if (job.replay || job.simple) {
          if (list.length) this._photos(job, list).catch(() => {});
        } else {
          await this._photos(job, list);
          if (this._job === job) await this._extra(job, t0);
        }
      }
      if (this._job === job) await this._ink(job);
      if (this._job !== job) return;
      if (job.rest) await job.rest;
      if (this._job !== job) return;
      this._lay(job);
      clearTimeout(job.first);
      this.setData({ ready: true, btn: job.gone && !job.seen ? BACK : '' }, () => { if (this._job === job) { job.set = true; this._shown(job); } });
    },
    // 平页先按原路线和印章画。照片晚到只补当前这本，不让首屏再等一次下载。
    async _photos(job, list) {
      const assets = images(job, 2);
      let keep = false;
      try {
        const got = await Promise.all(list.map(p => assets.image(p.url)));
        if (job.rest) await job.rest;
        if (this._job !== job) return;
        const photos = real(got), { pw, ph } = job.box;
        // page.shot 居中裁满，按单张占的最大宽高留足两边像素。小图不重复重采样。
        job.photos = photos.map((im, i) => {
          if (!im) return null;
          const url = list[i].url, scale = job.k * Math.max(.71 * pw / im.width, .7 * ph / im.height);
          job.pics.put(url, im, Math.max(640, Math.ceil(Math.max(im.width, im.height) * scale)));
          const copy = job.pics.get(url);
          return copy && copy.width >= .71 * pw * job.k && copy.height >= .7 * ph * job.k ? copy : im;
        }).filter(Boolean);
        photos.forEach((im, i) => {
          if (im && job.photos.includes(im)) keep = true;
          else assets.drop(list[i].url);
        });
        if ((job.replay || job.simple) && job.photos.length) this._fill(job);
      } finally { if (!keep) drop(job, assets); }
    },
    /* 各站、背包、那条线的图。放大过的不再取一遍，读好一张就补进这本书的数据里；画好的那几页停着的时候重画 */
    _pics(job, taken) {
      const { trip } = job.all[1], mine = new Set(taken.map((p) => p.url));
      if (job.pics) return; // 同一本书换平页，继续用已读好的二维画布和在途的图。
      job.pics = createPics({ canvas: job.from, make: flatPen, rest: () => this._calm(job), more: () => { if (this._job === job && !job.leaving) this._fill(job); } });
      job.asked = '';
      this._card(job);
      wants(trip, (urls, thing) => {
        if (mine.has(urls[0])) return;
        job.pics.want(urls, thing ? 320 : undefined);
      });
    },
    _fill(job) {
      const [book] = job.books, { film, trips } = job, n = book.tail.length, said = book.said, moved = late(book, trips[0], (url) => mark(job.pics.get(url), url), film ? film.open : !job.flat || (!job.book.moving && !job.touch && job.book.at <= 1 + job.front));
      job.pendingCard = film && !film.open && !book.card && trips[0].card && !!job.pics.get(trips[0].card.url);
      const end = book.pages.length + book.tail.length + 1;
      if (book.tail.length > n) {
        job.all = faces(trips, job.books); job.book.grow(job.all.length);
        if (film) {
          const card = book.tail.findIndex((p) => p.kind === 'card');
          if (card >= 0 && card < n) film.stock.insert(book.pages.length + 1 + card);
          film.grow();
        }
      }
      if (film) moved.filter((i) => i !== end).forEach((i) => film.stock.stale(i));
      if (book.said !== said || moved.includes(end)) {
        if (film) film.stock.again(book.said); else if (job.preparing) job.again = true;
      }
      if (this.data.ready && job.flat) { if (job.book.moving) job.redo = true; else this._redo(job); }
    },
    /* 路线卡的图由外面画好、晚几秒补进 data：书不重开。人还在盖章那一页或更前面、手里没拿着纸，就在后面加一个跨页；翻过去了这次就没有。
       不拿上一局或全程的图补中途书。已翻过、正在翻页时不改页序。 */
    _card(job) {
      if (!job || this._job !== job || job.leaving) return;
      const [next] = (this.data.data || {}).trips || [], [mine] = job.trips;
      if (!mine || !next || mine.id !== next.id || mine.open !== next.open) return;
      const card = routeCard(next.card, mine.id, mine.open, mine.stops.length, mine.route);
      // 中途卡被撤回或替换时，连已缓存的书页和在途图片一起作废。
      if (mine.open && mine.card && (!card || mine.card.url !== card.url)) { this._open(); return; }
      if (!card || !job.pics || job.books[0].card || job.asked === card.url) return;
      job.asked = card.url;
      mine.card = card;
      if (job.pics.get(card.url)) this._fill(job);
      else job.pics.want([card.url], CARD_SIDE);
    },
    // 平页：图到了，画过的都不作数，重摆这一页
    _redo(job) {
      job.redo = false;
      job.sheets.forEach((c, i) => { freeCanvas(c); if (job.turn && job.turn.has(i)) job.turn.drop(i); });
      job.sheets.clear();
      this._lay(job);
    },
    // 等各站的图：人还在看结局就多等一会儿，已经在等的人不多等。没到的先印替补
    async _extra(job, t0) {
      const live = () => this._job === job;
      while (live() && !job.pics.done && job.clock.now() - t0 < this._most(job)) await wait(job, 16);
      if (live()) this._fill(job);
    },
    // 路线图正走着：别抢它的手机
    _hushed() { return !!(this.data.data || {}).hush; },
    // 盖在上面的已经演完、停着等它
    _haste() { const d = this.data.data || {}; return !!(d.wait && d.cover) && !d.hush; },
    _most(job) { return job.gone || this._haste() ? GRACE : EXTRA; },
    // 让一帧。在演、手里拿着纸的时候一直让着
    async _calm(job) {
      await wait(job, 1);
      while (this._job === job && !job.leaving && (this._hushed() || job.film && !job.film.calm)) await wait(job, 16);
    },
    // 平页上的章。盖不上就只有字，不耽误看
    async _ink(job) {
      const { trip } = job.all[1], z = Math.round(SEAL.r * 2 * job.box.pw / 0.96 * (job.k || 1)), c = wx.createOffscreenCanvas({ type: '2d', width: z, height: z });
      job.seal = c;
      try { await seal(c, { stop: trip.to || trip.from, name: trip.to || trip.from, date: trip.date, route: trip.route, ink: TONE.text, seed: seedOf(trip.serial) }, async () => {
        if (!await wait(job, 1)) throw new Error('护照已关闭');
      }); } catch (e) { freeCanvas(c); job.seal = null; }
    },
    // 整条那本。成了回 true
    async _scene(job) {
      const q = await this._canvas(job, '#scene').catch(() => null);
      if (job.rest) await job.rest;
      if (!q || this._job !== job) return false;
      const alive = () => this._job === job;
      let assets = null;
      const prints = [];
      try {
        const { canvas } = q, { windowWidth: sw, windowHeight: sh } = wx.getWindowInfo(), dpr = Math.min(job.dpr, SHARP);
        job.glCanvas = canvas;
        canvas.width = Math.round(sw * dpr);
        canvas.height = Math.round(sh * dpr);
        const gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: false });
        if (!gl) return false;
        job.gl = gl;
        job.clock = canvasClock(canvas);
        const { trip } = job.all[1], { look, pal } = this.data, s = skin(look, pal);
        assets = images(job, 4); const cover = job.open ? '' : (this._ticket() || {}).image, side = cover && this._near(); // 照片下不来就不带它
        const list = trip.photos.slice(0, 2), t0 = job.clock.now(), pet = this._pet(job, assets).catch(() => {}); this._pics(job, list);
        const got = await Promise.all([cover, side, ...list.map((p) => p.url)].map((u) => (u ? assets.image(u) : null)));
        if (job.rest) await job.rest;
        if (!alive()) return false;
        const [image, near, ...photos] = real(got);
        // 印刷按书页原有双倍采样。只缩大于整张相纸的原图；放大与保存仍另取原图。
        const Z = measure(sw, sh), density = dpr * 2;
        const paper = photos.map((im, i) => {
          if (!im) return null;
          const url = list[i].url;
          job.pics.put(url, im);
          const scale = density * Math.max(.71 * Z.W / im.width, Z.H / im.height);
          if (scale >= 1 || url === cover || url === side) return im;
          const w = Math.ceil(im.width * scale), h = Math.ceil(im.height * scale), copy = job.pics.get(url);
          if (copy && copy.width >= w && copy.height >= h) return copy;
          const c = flatPen(w, h);
          prints.push(c);
          const x = c.getContext('2d');
          x.imageSmoothingQuality = 'high';
          x.drawImage(im, 0, 0, w, h);
          return shows(c, flatPen) ? c : im;
        });
        photos.forEach((im, i) => { if (im && !paper.includes(im)) assets.drop(list[i].url); });
        await this._extra(job, t0);
        if (!alive()) return false;
        await Promise.race([pet, wait(job, Math.max(0, t0 + this._most(job) - job.clock.now()))]); job.packed = true;
        if (job.rest) await job.rest;
        if (!alive()) return false;
        let t = Date.now(), woke = t, joined = 0;
        const kept = job.kept = list.filter((_, i) => photos[i]), ticket = job.open ? null : this._ticket();
        job.preparing = true;
        const book = await BOOKS[look]().open({
          gl, trip: { ...trip, photos: kept }, photos: paper.filter(Boolean), sw, sh, dpr, still: job.still, alive,
          ...job.books[0],
          ticket: ticket && { ...ticket, image, near }, sticker: job.sticker,
          lamps: lamps(s),
          make: (w, h) => wx.createOffscreenCanvas({ type: '2d', width: Math.round(w), height: Math.round(h) }),
          rest: async () => { joined += 1; if (job.rest || joined > (this._haste() ? HASTE : JOIN) || Date.now() - woke >= BUSY || this._hushed() || (job.film && !job.film.calm)) { await this._calm(job); woke = Date.now(); joined = 0; } t = Date.now(); },
          lap: (step) => { this._time('paint', t, step); t = Date.now(); },
        });
        prints.splice(0).forEach(freeCanvas);
        if (job.rest) await job.rest;
        if (alive() && this._hushed()) await this._calm(job);
        if (!alive()) { book.off(); return false; }
        job.sceneBook = book;
        // 书已上传，放大时另取原图。交接图只用票面和两侧，先还掉照片。
        for (const p of list) if (p.url !== cover && p.url !== side) assets.drop(p.url);
        if (ticket && image && !job.still) await this._poster(job, { ...ticket, image, near }, sw, sh);
        drop(job, assets);
        if (job.rest) await job.rest;
        if (!alive()) return false;
        try { job.hold = createHoldGl(gl, { sw, sh }); job.hold.warm(); } catch (e) {
          if (job.hold) { job.hold.back(); job.hold.off(); }
          job.hold = null;
        } // 备不好就只是拿不起来
        let n = 0; const go = () => alive() && !job.gone && !job.rest;
        if (!job.gone) await warm(book, () => { n += 1; return this._haste() && n % WARM && go() ? Promise.resolve(true) : this._calm(job).then(go); }, job.seen);
        if (job.rest) await job.rest;
        if (!alive()) return false;
        if (job.gone) { if (!job.film) this._late(job, trip); } else { job.set = true; this._shown(job); }   // 备好了：盖在上面的路线图可以收了
        return true;
      } catch (e) { if (alive()) console.warn('[run-passport] 画不出来，换平页'); return false; } finally { prints.forEach(freeCanvas); drop(job, assets); }   // 书备好了才放：图一放就空了，先放的话票和照片画出来是黑的、白的
    },
    // 从票夹进来的：那时候左右两张票露出来的那一截（subpackagePass/enter/sides.js）。不是同一张票的不用
    _near() { const e = ((typeof getApp === 'function' && getApp() || {}).globalData || {}).enterTicket, t = this._ticket(); return e && e.near && t && ((e.row || {}).cmsTopic || {}).name === t.title ? e.near : null; },
    // 票夹停稳的那一格先画成一张图留着。换过去盖在真票夹上，等它的画布和左右两张都好了再淡掉（signup/index.js 的 _handPic）。画不成就不盖
    async _poster(job, ticket, sw, sh) {
      let c = null;
      try {
        await this._calm(job); if (this._job !== job) return;
        c = poster(flatPen, ticket, Math.round(sw), Math.round(sh), Math.min(job.dpr, 2, stillScale(sw, sh)), this.data.look === 'stardust' ? wall : undefined);
        if (!await wait(job, 1) || this._job !== job) return;
        const path = await new Promise((f) => {
          const finish = pending(job, r => f(r && r.tempFilePath || ''));
          wx.canvasToTempFilePath({ canvas: c, fileType: 'jpg', quality: .92, success: finish, fail: finish });
        });
        if (path && this._job === job) job.poster = { path, title: ticket.title, tone: tone(flatPen, ticket.image, slot(sw, sh)) };
      } catch (e) { /* 照旧换过去 */ } finally { if (c) freeCanvas(c); }
    },
    // 这一局的宠物贴纸。没下来就不贴，不多等；走到一半的那本没有盖章那一页，不贴
    async _pet(job, assets) {
      const pet = (this.data.data || {}).pet || this.data.pet, src = job.open ? '' : await sticker.art(pet);
      if (job.rest) await job.rest;
      if (!src || this._job !== job || job.packed) return;
      const im = await assets.image(src);
      if (job.rest) await job.rest;
      if (im && this._job === job && !job.packed && shows(im, flatPen)) { job.sticker = sticker.cut(im, pet, flatPen); assets.drop(src); }
    },
    // data.wait：先在底下备好，不露面。放开了就演；放开以后还要等它备，就走短版，直接从摊开等盖章接，不让人干等再看一遍
    _wait(job) {
      const wait = !!(this.data.data || {}).wait;
      if (wait && job.gone) { this._open(); return; }   // 演到一半退回去的：重新备一本
      if (wait) { if (job.set) this._shown(job); return; }   // 早就备好了，刚轮到它
      if (job.gone) return;
      job.gone = Date.now();
      this.setData({ wait: false, ready: !this.data.scene && !!job.set });   // 预热帧不算首帧
      this._watch(job);
      if (job.sceneBook) { this._film(job, job.all[1].trip); return; }
      if (this.data.scene && !job.seen) this._come(job); else if (!job.seen && !this.data.scene && job.set && !(this.data.data || {}).at) this.setData({ btn: BACK }, () => { if (this._job === job) this._shown(); });
    },
    // 路线图还盖在上面：告诉总控备好了、第一格画出来了
    _shown(job) { const { cover, wait } = this.data.data || {}; if (!cover || (wait && job && job.told)) return; if (wait && job) job.told = true; this.fireAct('shown'); },
    // 这一下是不是上一屏连着点过来的。停过手以后按的第一下才归护照
    _streak(job) { const now = Date.now(), near = now - Math.max(this._hit || 0, (this.data.data || {}).hit || 0) < STREAK; this._hit = now; if (!job || job.mine || job.seen) return false; job.mine = !near; return near; },
    // 还没备好：合着的一本先飞进来落下，备着的时候轻轻浮着，不让整屏停住
    async _come(job) {
      if (job.rest) await job.rest;
      if (this._job !== job || job.film) return;
      if (this.data.look === 'stardust') { job.arriving = true; return; }
      if (job.coming) job.coming.free();
      const clock = job.coming = canvasClock(null), { windowWidth: sw, windowHeight: sh } = wx.getWindowInfo(), on = () => this._job === job && !job.film && this.data.scene;
      this.setData({ shut: closed(this.data.look, sw, sh), near: job.still ? 'is-in' : '' });
      if (job.still) return;
      await clock.wait(16);
      for (let i = 0; on(); i += 1) {
        if (job.rest) await job.rest;
        if (!on()) return;
        this.setData({ near: i % 2 ? 'is-in is-up' : 'is-in' });
        if (!await clock.wait(i ? 900 : 480)) return;
      }
    },
    // 点了以后才备好：等得不久，从那本落在桌上接着演；久了走短版，直接从摊开等盖章接
    _late(job, trip) {
      if (!job.seen && !job.was) { const t = job.gone + LATE < Date.now() ? job.sceneBook.ms.pass : (this.data.shut || job.arriving) ? T.pass.land : 0; if (t) job.was = { t, clock: t }; }
      this._film(job, trip);
    },
    // 等着去票夹：停在封面上时按钮是一根来回走的条；几次都不行写「再试一次」
    _road() { return (this.data.data || {}).road || { ok: true }; },
    _hold() {
      const job = this._job, road = this._road(), again = !!road.again && !!job && (!!job.held || !!job.over), hold = again || (!!job && !road.ok && (!!job.held || !!job.over));
      if (job && job.held && road.ok && job.film && !job.rest && !job.sharing) job.film.run();
      if (hold !== this.data.hold || again !== this.data.again) this.setData({ hold, again });
    },
    onAgain() { if (!this.data.again) return; this.fireFeel('press'); this.fireAct('wallet-again'); },
    // 按到了没用的地方也轻轻应一下
    _nod() { this.fireFeel('tick'); },
    // 真机上读：每一段从第几毫秒到第几毫秒、最长一格
    marks() { return this._marks || []; },
    _ticket() { return (this.data.data || {}).ticket || null; },
    // 没有路线卡的场次，在清点页用同一对保存、分享按钮。
    _canSave(job, face) {
      return !job.open && !!face && ((face.page || {}).kind === 'card' || (face.kind === 'end' && !face.book.card));
    },
    _film(job, trip) {
      const [, m, d] = trip.date.split('.').map(Number), name = [trip.to || trip.from || trip.route, m && d ? `${m}月${d}日` : ''].filter(Boolean), live = () => this._job === job, skip = 1 + job.front - (job.sceneBook.sheets || 0); // 前面那张是封面
      const { tail } = job.books[0];
      if (job.coming) job.coming.free();
      // 首帧在 _scene 返回以后才画，异步抛错不能留在空页上。后续帧仍走原时钟。
      const clock = job.clock;
      const first = { ...clock, raf: fn => clock.raf(t => {
        if (!live() || job.rest) return;
        try { fn(t); } catch (e) {
          if (this.data.ready) throw e;
          this._fallback(job);
        }
      }) };
      job.film = createFilm({
        tail: () => tail.length, book: job.sceneBook, clock: first, stiff: this.data.look === 'cyber', still: job.still, at: job.was, seen: job.seen, open: job.open, park: () => job.still || this._road().again, gate: job.open ? undefined : () => this._road().ok,
        on: {
          frame: () => {
            if (!live()) return;
            const gl = job.gl, error = gl.getError && gl.getError();
            if ((gl.isContextLost && gl.isContextLost()) || (typeof error === 'number' && error !== 0)) throw new Error('护照首帧不可用');
            first.raf = clock.raf;
            clearTimeout(job.first);
            this.setData({ ready: true, shut: null, near: '', headTop: job.sceneBook.F.title }, () => { if (live()) this._shown(); });
          },
          button: (btn) => { if (live()) this.setData({ btn, was: btn || this.data.was }); },   // was：淡出的时候字还在
          title: (v) => { if (live()) this.setData({ headOn: v !== null, head: v === null ? this.data.head : (v ? [v] : name).map((t, k) => ({ k, t })) }); },
          wallet: () => { if (live() && !this.data.wallet) this.setData({ wallet: true, go: (this._ticket() || {}).go || '' }); },
          page: (i, set) => {
            if (!live()) return;
            const up = 2 * (i + skip), down = up + 1;
            this.setData({ pair: set && this._canSave(job, job.all[down]), say: this._say(job, { up, down }) });
          },
          feel: (what) => this.fireFeel(what),
          sound: (what, k) => job.sound.play(what, k),
          wait: (v) => { if (live()) { job.held = v; this._hold(); } },
          hush: () => { if (job.pendingCard && job.film.open) this._fill(job); },
          down: () => {
            drop(job, job.fine);
            if (live() && job.down) job.down();
            job.down = null;
          },
          shut: () => { job.leaving = true; if (job.pics) job.pics.stop(); const g = (typeof getApp === 'function' && getApp() || {}).globalData; if (g && live()) g.walletPic = job.poster ? { ...job.poster, at: Date.now() } : null; if (live()) this.setData({ leaving: true, acts: [], pair: false }); if (live() && !job.open) this.triggerEvent('shut'); },   // shut：要回票夹了，页面把左上返回淡掉
          done: () => { job.over = true; if (job.seen) this.fireAct(job.open ? 'close' : 'back'); else this.fireDone(); },
          time: (m) => { this._marks = this.marks().concat(m).slice(-20); console.info('[passport-time]'); },
        },
      });
      if (job.again) job.film.stock.again(job.books[0].said);   // 书备到一半路线卡就到了：清点那页还写着那一句
      if (!job.rest) job.film.run();
    },
    onButton() {
      const job = this._job;
      if (!job || !this.data.btn || this.data.lifted || this._streak(job)) return;
      this.fireFeel('press');
      if (job.film) { job.film.press(); return; }
      this.setData({ btn: '' });   // 平页那一套没有合上，直接回去
      job.over = true;
      if (job.pics) job.pics.stop();
      this._hold();
      this.fireDone();
    },
    // 「再走一条线」：故事页说到哪一步了。wait 等着，again 没成
    waiting(op, state) { if (op === 'again' && this.data.asked !== state) this.setData({ asked: state }); },
    onAct(e) {
      if (this.data.lifted) return;   // 手里拿着一样，这几颗是暗的
      const { type } = e.currentTarget.dataset;
      this.fireFeel('press');
      const { film } = this._job || {};
      if (type === 'share' || type === 'save') this._share(this._job, type); else if (type === 'back' && film) film.press(); else this.fireAct(type === 'back' && this._job && this._job.open ? 'close' : type);
    },
    onHeld() { const { film } = this._job || {}; if (film && film.holding) film.holding.close(); },
    // 同一本只画一次。画的时候桌面停一停，把手机让给它
    async _share(job, type) {
      if (!job || job.open || job.rest || job.closed || this.data.busy) return;
      // 临时图可能已被清理。只在用户再次操作时检查，不自动重试相册写入。
      if (job.pic && typeof wx !== 'undefined' && wx && typeof wx.getFileSystemManager === 'function') {
        let fs;
        try { fs = wx.getFileSystemManager(); } catch (e) { /* 无法检查时沿用缓存 */ }
        if (fs && typeof fs.accessSync === 'function') {
          try { fs.accessSync(job.pic); } catch (e) { job.pic = ''; }
        }
      }
      if (!job.pic) {
        const alive = () => this._job === job;
        this.setData({ busy: true });
        while (alive() && job.film && job.film.hand.busy) await wait(job, 50);
        if (!alive()) return;
        job.sharing = true;
        if (job.film) job.film.pause();
        job.pic = await this._shoot(job, alive).catch(() => '');
        job.sharing = false;
        if (job.rest) await job.rest;
        if (!alive()) return;
        this.setData({ busy: false });
        if (job.film && !job.rest) job.film.run();
      }
      this.fireAct(job.pic ? type : 'share-failed', job.pic ? { path: job.pic } : {});
    },
    async _shoot(job, alive) {
      const { look, pal } = this.data, { trip } = job.all[1], s = skin(look, pal), { windowWidth: sw, windowHeight: sh } = wx.getWindowInfo(), assets = images(job, 2);
      try {
        const list = trip.photos.slice(0, 2), raw = await Promise.all(list.map((p) => assets.image(p.url)));
        if (job.rest) await job.rest;
        if (!alive()) return '';
        const got = real(raw), photos = got.filter(Boolean);
        if (job.sceneBook) {
          const pic = await share.scene({ open: BOOKS[look]().open, skin: s, trip: { ...trip, photos: list.filter((_, i) => got[i]) }, photos, sticker: job.sticker, ...job.books[0], sw, sh, still: job.still, alive, lamps: lamps(s), make: (w, h) => wx.createOffscreenCanvas({ type: '2d', width: Math.round(w), height: Math.round(h) }), rest: () => wait(job, 1), lap() {} }).catch(() => '');
          if (pic || !alive()) return pic;
        }
        if (job.rest) await job.rest;
        if (!alive()) return '';
        if (!job.seal) await this._ink(job);
        if (!alive()) return '';
        const { pw, ph } = job.box;
        return await share.flat({ pw, ph, faces: job.all.filter((f) => f && (f.kind === 'up' || f.kind === 'down')).slice(0, 2), seal: job.seal, photos, skin: s });
      } finally { drop(job, assets); }
    },
    // 拿不到 WebGL 就淡过去，不影响看
    _bend(job, canvas, w, h) {
      try {
        const k = fitScale(w, h, job.dpr);
        canvas.width = Math.round(w * k);
        canvas.height = Math.round(h * k);
        const ctx = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
        if (!ctx) { freeCanvas(canvas); return; }
        job.turnGl = ctx;
        job.turn = createTurn(ctx, job.box, k);
        job.glCanvas = canvas;
        job.clock = canvasClock(canvas);
      } catch (e) { releaseScreen([canvas], job.turnGl); job.turn = job.turnGl = null; }
    },

    // 一面纸只画一次，留着给静止的画布和贴图用
    _sheet(job, i) {
      const face = job.all[i];
      if (!face) return null;
      if (!job.sheets.has(i)) {
        const t = Date.now();
        const c = wx.createOffscreenCanvas({ type: '2d', width: 1, height: 1 });
        try {
          const { pw, ph } = job.box;
          const k = sizeCanvas(c, pw, ph, job.dpr);
          const ctx = c.getContext('2d');
          ctx.scale(k, k);
          paint(ctx, { w: pw, h: ph }, face, job.seal, job.photos, share.stuff(skin(this.data.look, this.data.pal)));
          job.sheets.set(i, c);
        } catch (e) { freeCanvas(c); throw e; }
        this._time('paint', t, face.kind);
      }
      return job.sheets.get(i);
    },
    _took(step, ms, face) { this.triggerEvent('time', { step, ms, face: face || '' }); },
    _time(step, from, face) { this._took(step, Date.now() - from, face); },

    // 摊平：把这一刻的两面摆到二维画布上，收起翻页那张
    _lay(job, then) {
      if (job.redo) { this._redo(job); if (then) then(); return; }
      const v = job.book.view(), far = (i) => i < v.up - 2 || i > v.down + 2; // 前后各留一页，别的放掉
      job.sheets.forEach((c, i) => { if (far(i)) { freeCanvas(c); job.sheets.delete(i); if (job.turn && job.turn.has(i)) job.turn.drop(i); } });
      [v.up, v.down].forEach((i, n) => {
        const c = job.flat[n];
        const sheet = c && this._sheet(job, i);
        if (sheet) c.getContext('2d').drawImage(sheet, 0, 0, c.width, c.height);
      });
      this.setData({ turning: false, up: !!job.all[v.up], shift: (v.open - 1) * job.box.ph / 2, say: this._say(job, v), pair: this._canSave(job, job.all[v.down]) }, then);
      this._ahead(job);
    },
    _say(job, v) {
      const face = job.all[v.down];
      const t = face.trip;
      if (face.kind === 'tail') return sayTail(face.page);
      if (face.kind === 'end') return [t.dice.map((d) => d.n).join('、'), face.book.items.filter((q) => !q.missed).map((q) => q.name || '道具').join('、'), face.book.clues[face.book.clues.length - 1], face.book.said].filter(Boolean).join('，') || t.route;
      if (face.kind === 'stop') return [...new Set([job.all[v.up], face].flatMap((f) => (f && f.page ? f.page.stops : [])))].map((s) => [s.name, s.time].filter(Boolean).join(' ')).join('，');
      return face.kind === 'cover' ? '护照，合着' : [t.route, t.from, t.to, t.date].filter(Boolean).join('，');
    },
    // 静下来以后把前后要露出来的面备好，一次一面，别挤在手指按下去那一刻
    _ahead(job) {
      if (!job.turn) return;
      const { at } = job.book;
      const want = [0, 1, 2, 3, -1, -2].map((n) => 2 * at + n).filter((i) => job.all[i] && !job.turn.has(i));
      if (!want.length) return;
      wait(job, 30).then((ok) => {
        if (!ok || this._job !== job || job.book.moving) return;
        this._load(job, want[0]);
        this._ahead(job);
      });
    },
    _load(job, i) {
      if (!job.turn || !job.all[i] || job.turn.has(i)) return;
      const sheet = this._sheet(job, i);
      const t = Date.now();
      try { job.turn.load(i, sheet); } catch (e) {
        // 贴图传不上去时保留已画好的两面，不重开整本书。
        job.turn.free();
        job.turn = job.touch = null;
        job.clock.free();
        job.clock = canvasClock(null);
        job.raf = 0;
        freeCanvas(job.glCanvas);
        job.book = createBook(job.all.length, job.book.at);
        this._lay(job);
        return;
      }
      this._time('load', t, job.all[i].kind);
    },

    // ---- 翻 ----
    _run(job) {
      if (job.raf || job.rest || job.closed || this._job !== job) return;
      job.last = job.clock.now();
      const frame = () => {
        job.raf = 0;
        if (this._job !== job || job.rest) return;
        const now = job.clock.now();
        const ms = now - job.last;
        job.last = now;
        job.slow = Math.max(job.slow || 0, ms);
        const landed = job.book.step(ms);
        this._show(job);
        if (!job.turn) return;
        if (landed) {
          this._took('frame', job.slow, '最慢');
          job.slow = 0;
          this._lay(job);
          this.fireFeel('snap');
          return;
        }
        job.raf = job.clock.raf(frame);
      };
      job.raf = job.clock.raf(frame);
    },
    _show(job) {
      const v = job.book.view();
      [v.up, v.down].concat(v.leaf ? [v.leaf.front, v.leaf.back] : []).forEach((i) => this._load(job, i));
      if (!job.turn) return;
      job.turn.draw(v);
      if (!this.data.turning && v.leaf) this.setData({ turning: true, pair: false });
    },
    _turn(job, d) {
      if (job.turn) { if (job.book.turn(d)) { job.sound.play('turn'); this._run(job); } return; }
      if (job.fading || !job.book.can(d)) return;
      job.sound.play('turn');
      job.fading = true;
      const { reduced } = this.data;
      this.setData({ faded: !reduced });
      wait(job, reduced ? 0 : FADE).then((ok) => {
        if (!ok || this._job !== job) return;
        job.fading = false;
        job.book.jump(d);
        this._lay(job, () => { if (this._job === job) this.setData({ faded: false }); });
        this.fireFeel('snap');
      });
    },

    // ---- 手指。y 换成离中缝几页高；中缝按手指按下那一刻的算，拖的中间不跟着书挪 ----
    _y(t, touch) { return (t.clientY - touch.spine) / this._job.box.ph; },
    onDown(e) {
      const job = this._job;
      if (job && !job.gone || this._streak(job)) { if (job) job.tap = null; return; }
      const t = e.touches[0];
      if (job && job.film && job.film.holding) { (e.changedTouches || e.touches).forEach((q) => job.film.holding.down(q.identifier || 0, q.clientX, q.clientY, Date.now())); job.tap = null; return; }
      if (job && job.film) { job.tap = e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY }; if (job.tap) job.film.down(t.clientX, t.clientY, Date.now()); return; }
      if (!job || !job.flat || e.touches.length > 1) return;
      job.touch = { spine: job.box.top + job.box.mid + (job.book.view().open - 1) * job.box.ph / 2, y: t.clientY, x: t.clientX, moved: false, tap: !job.book.moving };
      if (job.turn) job.book.grab(this._y(t, job.touch), Date.now());
    },
    onMove(e) {
      const job = this._job;
      const t = e.touches[0];
      if (job && job.film && job.film.holding) { e.touches.forEach((q) => job.film.holding.move(q.identifier || 0, q.clientX, q.clientY, Date.now())); return; }
      if (job && job.film && t) { if (job.tap && slipped(job.tap, t)) job.tap = null; job.film.move(t.clientX, t.clientY, Date.now()); return; }
      if (!job || !job.touch || !t) return;
      const { touch } = job;
      if (slipped(touch, t)) touch.moved = true;
      if (!touch.moved) return;
      if (!job.turn) return;
      job.book.move(this._y(t, touch), Date.now());
      if (job.book.moving) this._run(job);
    },
    onUp(e) {
      const job = this._job;
      if (job && job.film && job.film.holding) { e.changedTouches.forEach((q) => job.film.holding.up(q.identifier || 0, Date.now())); return; }
      // 最后一段位移可能只报在抬手上。已交给翻页手势的拖动仍照常落页。
      const t = e.changedTouches[0];
      // 减弱动态直接落页，同处连点会穿到下一页，甚至在末页把书合上。换方向和拖动仍接。
      const last = job && job.flipTap, now = Date.now();
      const repeat = last && now - last.at < STREAK && !slipped(last, t);
      if (job && job.film) {
        const { film, tap } = job;
        if (tap && (slipped(tap, t) || repeat || this._look(job))) { film.up(0, now, true); job.tap = null; return; }
        const at = job.still && film.hand.at;
        film.up(t && t.clientY, now);
        if (tap) {
          if (job.still && film.hand.at !== at) job.flipTap = { ...tap, at: now };
          film.tap(); this._nod();
        } else job.flipTap = null;
        job.tap = null;
        return;
      }
      if (!job || !job.touch) return;
      const { touch } = job;
      job.touch = null;
      if (job.turn) job.book.drop();
      if (!t || (!touch.moved && slipped(touch, t))) return;
      if (touch.moved && !job.book.moving && !job.book.can(1) && touch.y - t.clientY > OUT) { if (job.seen) this.fireAct(job.open ? 'close' : 'back'); else this.onButton(); return; } // 最后一页还往上划
      if (!touch.moved && touch.tap && !repeat) {
        const dir = this._y(t, touch) > 0 ? 1 : -1;
        if (job.still && job.book.can(dir)) job.flipTap = { x: touch.x, y: touch.y, at: now };
        this._turn(job, dir);
      } else if (!job.turn && touch.moved && Math.abs(t.clientY - touch.y) > 40) {
        job.flipTap = null;
        this._turn(job, t.clientY < touch.y ? 1 : -1);
      }
    },
    // 点在页上一样东西上：揭起来看，不翻页。先把正反两面画好，一步让一帧；画的时候翻走了就算了
    _look(job) {
      const { film } = job; if (!film.idle || !job.hold) return false; if (job.picking) return true;
      const { windowWidth: sw, windowHeight: sh } = wx.getWindowInfo(), at = film.hand.at, { look } = this.data, trip = { ...job.trips[0], photos: job.kept || [] };
      const pens = [];
      const make = (w, h) => { const c = flatPen(w, h); pens.push(c); return c; };
      const rest = async () => { if (!await wait(job, 1)) throw new Error('护照已关闭'); };
      const o = { look, book: job.sceneBook, content: job.books[0], trip, pet: petOf((this.data.data || {}).pet || this.data.pet).name, at, end: film.hand.end, sw, sh, image: (url) => job.pics.get(url), print: TONE.blank[look], make, rest }, q = pick.pick(o, job.tap.x, job.tap.y); if (!q) return false;
      const here = () => this._job === job && !job.rest && film.idle && !film.hand.held && film.hand.at === at; job.picking = true; this.fireFeel('press');
      pick.made(q, o).then((m) => {
        job.picking = false; if (!m) return; if (!here()) { m.free(); return; }
        try {
          film.hold((book) => createHold(job.hold, { sw, sh, thing: m.thing, from: m.from, book, print: m.print, gloss: m.gloss, still: job.still }), q.hide);
        } catch (e) { job.hold.back(); throw e; }
        const say = this.data.say; job.down = () => { this.fireFeel('tick'); this.setData({ say, lifted: false }); }; this.setData({ lifted: true, say: q.facts.filter(Boolean).join('，') });
        m.free();
        if (q.kind === 'photo') this._fine(job, q.url, film.holding).catch(() => {}); // 上传失败仍用原来的小图
      }).catch(() => {
        job.picking = false;
        pens.forEach(freeCanvas);
        if (this._job === job) console.warn('[passport-pic] 拿起来的那一样没画成');
      });
      return true;
    },
    // 照片先用页上那张缩过的，原图到了再换上，放大才清楚
    async _fine(job, url, h) {
      const assets = job.fine = images(job, 1, 8000);
      try {
        const im = await assets.image(url);
        if (job.rest) await job.rest;
        if (im && this._job === job && h.open && shows(im, flatPen)) {
          const c = pick.whole(im, flatPen);
          try { h.swap(c); } finally { freeCanvas(c); }
        }
      } finally { drop(job, assets); if (job.fine === assets) job.fine = null; }
    },
    onCancel() { const job = this._job; if (job && job.film && job.film.holding) { [0, 1, 2, 3, 4].forEach((i) => job.film.holding.up(i, Date.now(), true)); return; } if (job && job.film) { job.film.up(0, Date.now(), true); job.tap = null; } if (job && job.touch) { job.touch = null; job.book.drop(); } },

    // 离开这一页时手指可能还按着：放开，让它自己落稳。整条那本停在这一刻
    _rest() {
      const job = this._job;
      if (!job || job.rest) return;
      clearTimeout(job.first);
      this.onCancel();
      job.rest = new Promise((wake) => { job.wake = wake; });
      if (job.raf) { job.clock.caf(job.raf); job.raf = 0; }
      if (job.film) job.film.pause();
      job.sound.hush();
    },
    // 回来接着走。后台里显卡被收走了就重备一本，从停下的那一刻接
    _wake() {
      const job = this._job;
      if (!job) return;
      const gl = job.gl || job.turnGl;
      if (gl && gl.isContextLost && gl.isContextLost()) { this._open(true); return; }
      resume(job);
      if (job.failed) { this._fallback(job); return; }
      this._watch(job);
      if (job.film && !job.sharing) job.film.run();
      if (job.turn && job.book.moving) this._run(job);
    },
    // again：马上接着再开，画布可能还是那一块，画笔不能还，还了就再也画不出来。later：过这么久再放
    _close(again, later) {
      const job = this._job;
      if (!job) return;
      this._job = this._canvasNode = this._key = null;
      job.closed = true;
      clearTimeout(job.first);
      if (job.retiring) job.retiring();
      invalidate(job);
      resume(job);
      if (job.coming) job.coming.free();
      job.clock.free();
      if (job.film) job.film.off();
      if (job.over) setTimeout(job.sound.off, 600); else job.sound.off();
      if (job.loading) job.loading.forEach((assets) => drop(job, assets));
      if (job.pics) job.pics.off();
      if (job.turn) job.turn.free();
      if (job.hold) job.hold.off();
      [job.from, job.seal, job.sticker, ...job.sheets.values()].forEach(freeCanvas);
      job.sheets.clear();
      releaseScreen((job.flat || []).concat(job.glCanvas), again ? null : job.gl || job.turnGl, later, job.sceneBook);
      job.sceneBook = job.hold = job.turn = job.film = job.pics = job.flat = job.glCanvas = job.gl = job.turnGl = null;
      job.photos = job.from = job.seal = job.sticker = job.down = null;
      job.clock = job.coming = job.books = job.all = job.trips = job.kept = job.book = job.poster = job.was = null;
      if (this._ready) this.setData({ on: false, plain: '', shut: null, near: '', turning: false, btn: '', headOn: false, lifted: false, wallet: false, acts: [], busy: false, asked: '', blank: null, hold: false, again: false, pair: false, leaving: false });
    },
  },
});
