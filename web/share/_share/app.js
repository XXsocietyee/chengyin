/*
 * 城瘾分享落地页的 DOM 部分：按 core.js 的结果画四种状态（加载、可看、不可看、网络失败）和通用落地页。
 * 服务端文本只经 textContent；属性只写 src/alt/href 三种，值都来自 core.js 的白名单函数。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else factory(root, root.document, root.CheinShareCore, root.CHEIN_SHARE_CONFIG).start();
})(typeof self !== 'undefined' ? self : this, function (win, doc, core, config) {
  'use strict';

  var lang = core.pickLang(win.navigator && (win.navigator.languages || [win.navigator.language]));
  var t = core.COPY[lang];

  function el(tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function main() { return doc.getElementById('main'); }

  function setTitle(name) { doc.title = name ? name + ' · ' + t.title : t.title; }

  function actions(view) {
    var box = el('div', 'actions');
    var link = view ? core.appLink(view, config) : '';
    var way = link ? core.openWay(win.navigator) : 'none';
    var open = way === 'app' ? link : '';
    var store = core.storeLink(config);
    if (open) {
      var a = el('a', 'cta primary', t.open);
      a.setAttribute('href', open);
      box.appendChild(a);
    }
    if (way === 'browser') box.appendChild(el('p', 'hint', t.inBrowser));
    if (store) {
      var b = el('a', open ? 'cta secondary' : 'cta primary', t.get);
      b.setAttribute('href', store);
      b.setAttribute('rel', 'noopener noreferrer');
      box.appendChild(b);
    }
    var code = core.miniCode(config);
    if (code) {
      var fig = el('figure', 'mini');
      var img = el('img', 'mini-code');
      img.setAttribute('src', code);
      img.setAttribute('alt', t.miniAlt);
      img.setAttribute('width', '160');
      img.setAttribute('height', '160');
      fig.appendChild(img);
      fig.appendChild(el('figcaption', null, t.mini));
      box.appendChild(fig);
    }
    return box.firstChild ? box : null;
  }

  function finish(node) {
    var m = main();
    clear(m);
    m.appendChild(node);
    m.removeAttribute('aria-busy');
  }

  function showLoading() {
    var m = main();
    clear(m);
    m.setAttribute('aria-busy', 'true');
    var box = el('div', 'loading');
    box.appendChild(el('div', 'cover skeleton'));
    var s = el('p', 'status', t.loading);
    s.setAttribute('role', 'status');
    box.appendChild(s);
    m.appendChild(box);
  }

  function showLanding() {
    setTitle('');
    var box = el('section', 'landing');
    box.appendChild(el('h1', 'title', t.brand));
    box.appendChild(el('p', 'summary', t.line));
    var act = actions(null);
    if (act) box.appendChild(act);
    finish(box);
  }

  function showMissing(view) {
    setTitle('');
    var box = el('section', 'notice');
    box.appendChild(el('h1', 'title', t.missing));
    var act = actions(view);
    if (act) box.appendChild(act);
    finish(box);
  }

  function showOffline(retry) {
    setTitle('');
    var box = el('section', 'notice');
    box.appendChild(el('h1', 'title', t.offline));
    var btn = el('button', 'cta primary', t.retry);
    btn.setAttribute('type', 'button');
    btn.addEventListener('click', retry);
    box.appendChild(btn);
    finish(box);
    btn.focus();
  }

  function showReady(view) {
    setTitle(view.name);
    var art = el('article', 'detail');
    if (view.cover) {
      var img = el('img', 'cover');
      img.setAttribute('src', view.cover);
      img.setAttribute('alt', t.cover + (lang === 'en' ? ': ' : '：') + view.name);
      img.setAttribute('decoding', 'async');
      img.setAttribute('referrerpolicy', 'no-referrer');
      img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); });
      art.appendChild(img);
    }
    art.appendChild(el('h1', 'title', view.name));
    var when = view.when ? core.eventTime(view.when, lang) : '';
    var members = core.memberText(view.members, lang);
    if (when || view.place || members) {
      var dl = el('dl', 'facts');
      if (when) { dl.appendChild(el('dt', null, t.time)); dl.appendChild(el('dd', null, when)); }
      if (view.place) { dl.appendChild(el('dt', null, view.kind === 'club' ? t.city : t.place)); dl.appendChild(el('dd', null, view.place)); }
      if (members) { dl.appendChild(el('dt', null, t.members)); dl.appendChild(el('dd', null, members)); }
      art.appendChild(dl);
    }
    if (view.summary) art.appendChild(el('p', 'summary', view.summary));
    var act = actions(view);
    if (act) art.appendChild(act);
    finish(art);
  }

  function run() {
    var info = core.route(win.location.pathname, win.location.search);
    if (info.kind === 'landing') return Promise.resolve(showLanding());
    showLoading();
    return core.load(info, { fetch: win.fetch.bind(win), config: config }).then(function (result) {
      if (result.state === 'ready') return showReady(result.view);
      if (result.state === 'offline') return showOffline(run);
      return showMissing({ kind: info.kind, id: info.id, path: info.path });
    });
  }

  function start() {
    doc.documentElement.setAttribute('lang', lang === 'en' ? 'en' : 'zh-CN');
    var brand = doc.getElementById('brand');
    if (brand) brand.textContent = t.brand;
    return run();
  }

  return { start: start, run: run, lang: lang };
});
