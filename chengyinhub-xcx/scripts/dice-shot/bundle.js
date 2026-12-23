'use strict';
// 把 CommonJS 文件连同它 require 的相对文件打成一段浏览器脚本。只给截图和检查用。
// bundle(entry, name)：挂到 window.<name>。collect / modules：给组件渲染用，每开一个场景重新跑一遍，互不串。
const fs = require('node:fs');
const path = require('node:path');

function resolveFile(from, id) {
  if (!id.startsWith('.')) throw new Error(`${from} 引用了非相对路径 ${id}，截图工具只认相对路径`);
  const base = path.resolve(path.dirname(from), id);
  const hit = [base, `${base}.js`, `${base}.json`, path.join(base, 'index.js')].find(
    (f) => fs.existsSync(f) && fs.statSync(f).isFile(),
  );
  if (!hit) throw new Error(`${from} 引用的 ${id} 找不到`);
  return hit;
}

function collect(entries) {
  const mods = new Map();
  const visit = (file) => {
    if (mods.has(file)) return;
    const src = fs.readFileSync(file, 'utf8');
    const deps = {};
    mods.set(file, { src, deps });
    if (file.endsWith('.json')) return;
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    if (/^\s*(import\s[^(]|export\s)/m.test(code)) throw new Error(`${file} 用了 import / export，请写成 require / module.exports`);
    for (const m of code.matchAll(/\brequire(?:\.async)?\(\s*(['"])([^'"]+)\1\s*[,)]/g)) {
      const dep = resolveFile(file, m[2]);
      deps[m[2]] = dep;
      visit(dep);
    }
  };
  entries.forEach((f) => visit(path.resolve(f)));
  return mods;
}

// args：每个文件外面那层函数的形参
function modules(mods, args) {
  const list = [...mods.keys()];
  return list.map((file) => {
    const { src, deps } = mods.get(file);
    const map = Object.fromEntries(Object.entries(deps).map(([k, v]) => [k, list.indexOf(v)]));
    const code = file.endsWith('.json') ? `module.exports=${src}` : src;
    return `[function(${args}){(function(){${code}\n}).call(this);},${JSON.stringify(map)}]`;
  });
}

function bundle(entry, name) {
  const body = modules(collect([entry]), 'module,exports,require');
  return `window[${JSON.stringify(name)}]=(function(m){var c={};function r(i){if(c[i])return c[i].exports;var o=c[i]={exports:{}};m[i][0](o,o.exports,function(k){return r(m[i][1][k]);});return o.exports;}return r(0);})([${body.join(',\n')}]);`;
}

module.exports = { bundle, collect, modules };
