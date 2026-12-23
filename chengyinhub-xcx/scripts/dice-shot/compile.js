'use strict';
// 一个组件目录 + 它用到的子组件 → 一段浏览器脚本 window.PACK。
const fs = require('node:fs');
const path = require('node:path');
const { collect, modules } = require('./bundle.js');
const { compileWxml } = require('./wxml.js');
const { compileWxss, blank } = require('./wxss.js');

const ROOT = path.resolve(__dirname, '../..');
// 小程序里没有的全局名一律盖成 undefined，手机上会坏的在这里也坏
const ARGS = 'module,exports,require,wx,Component,Behavior,getApp,getCurrentPages,setTimeout,clearTimeout,setInterval,clearInterval,Date,Math,getDate,getRegExp,Page,App,window,document,self,location,navigator,localStorage,fetch,Image,Audio,requestAnimationFrame,cancelAnimationFrame,performance';

function readStyle(file, seen = new Set()) {
  if (seen.has(file)) return [];
  seen.add(file);
  const out = [];
  const src = blank(fs.readFileSync(file, 'utf8')).replace(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*;?/g, (m, p) => {
    const f = p.startsWith('/') ? path.join(ROOT, p) : path.resolve(path.dirname(file), p);
    if (!fs.existsSync(f)) throw new Error(`${file} @import 的 ${p} 找不到`);
    out.push(...readStyle(f, seen));
    return m.replace(/[^\n]/g, ' ');
  });
  out.push({ file, src });
  return out;
}

function compile(dir, loose) {
  const comps = new Map();
  const notes = new Set();
  const problems = [];
  const virtual = new Map(); // 写在 wxml 里的 <wxs>
  const wxsFiles = new Set();
  const rel = (f) => path.relative(ROOT, f).startsWith('..') ? f : path.relative(ROOT, f);
  const visit = (base) => {
    if (comps.has(base)) return;
    const need = (ext) => { const f = base + ext; if (!fs.existsSync(f)) throw new Error(`组件缺文件：${rel(f)}`); return f; };
    const json = JSON.parse(fs.readFileSync(need('.json'), 'utf8'));
    if (!json.component) throw new Error(`${rel(base)}.json 没写 "component": true`);
    const id = `c${comps.size}`;
    const me = { id, base, js: need('.js'), isolation: json.styleIsolation, using: {} };
    comps.set(base, me);
    Object.entries(json.usingComponents || {}).forEach(([tag, p]) => {
      if (/^(plugin|ext):/.test(p)) throw new Error(`${rel(base)}.json 用了 ${p}，截图工具没实现插件组件`);
      let b = p.startsWith('/') ? path.join(ROOT, p) : path.resolve(path.dirname(base), p);
      if (!fs.existsSync(`${b}.json`) && fs.existsSync(path.join(b, 'index.json'))) b = path.join(b, 'index');
      visit(b);
      me.using[tag] = comps.get(b).id;
    });
    me.view = compileWxml(need('.wxml'), me.using, {
      note: (t) => notes.add(t),
      wxs(x) {
        if (typeof x === 'string') { if (!fs.existsSync(x)) throw new Error(`wxs 找不到：${rel(x)}`); wxsFiles.add(x); return x; }
        const key = `${x.file}#${virtual.size}.wxs`;
        virtual.set(key, x.code);
        return key;
      },
    });
    me.css = '';
    if (fs.existsSync(`${base}.wxss`)) {
      readStyle(`${base}.wxss`).forEach(({ file, src }) => {
        let r;
        try { r = compileWxss(src, id); } catch (e) { throw new Error(`${rel(file)} ${e.message}`); }
        // 相对路径的图换成绝对的
        me.css += `${r.css.replace(/url\(\s*(['"]?)(?!data:|https?:|\/)([^'")]+)\1\s*\)/g, (m, q, p) => `url("asset:${path.resolve(path.dirname(file), p)}")`)}\n`;
        r.issues.forEach((x) => (x.level === 'error' ? problems.push(`${rel(file)}:${x.line} ${x.msg}`) : notes.add(`${rel(file)}:${x.line} ${x.msg}`)));
      });
    }
  };
  const base = path.join(path.resolve(dir), 'index');
  visit(base);
  if (problems.length && !loose) throw new Error(`样式在 Skyline 里会坏，先改掉（共 ${problems.length} 处）：\n${problems.join('\n')}`);
  const demo = path.join(path.resolve(dir), 'demo.js');
  const mods = collect([demo, ...[...comps.values()].map((c) => c.js), ...wxsFiles]);
  virtual.forEach((src, key) => mods.set(key, { src, deps: {} }));
  const idx = [...mods.keys()];
  const table = [...comps.values()].map((c) => `${JSON.stringify(c.id)}:{js:${idx.indexOf(c.js)},dir:${JSON.stringify(path.dirname(c.base))},name:${JSON.stringify(rel(c.base))},isolation:${JSON.stringify(c.isolation || '')},css:${JSON.stringify(c.css)},view:${c.view}}`);
  return {
    notes: [...notes],
    problems,
    code: `window.PACK=(function(){
function G(s,k){for(;s;s=s.up)if(s.v&&k in s.v)return s.v[k];}
function M(o,k){return o===null||o===undefined?undefined:o[k];}
function F(f,o,a,src){if(typeof f!=='function')throw new Error('{{'+src+'}} 里只能调 wxs 的函数');return f.apply(o,a);}
function Y(v){return v===null||v===undefined?'':String(v);}
return {root:${JSON.stringify(comps.get(base).id)},xcx:${JSON.stringify(ROOT)},demo:0,demoDir:${JSON.stringify(path.resolve(dir))},files:${JSON.stringify(idx)},comps:{${table.join(',\n')}},mods:[${modules(mods, ARGS).join(',\n')}]};
})();`,
  };
}

module.exports = { compile, ROOT };
