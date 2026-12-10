'use strict';
// Chinese view of an i18n-wired source file, for source-contract tests written against Chinese copy.
// WXML: {{L.key}} → 中文, L.key inside {{ }} → '中文'. JS: t(I18N_NS, 'key') → '中文'.
// The dictionary is the nearest i18n/*.js above the file (one per package, see mp-i18n-contract.md).
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const XCX = path.resolve(__dirname, '../..');

function loadDict(file) {
  let dir = path.dirname(file);
  while (dir.startsWith(XCX) && dir !== XCX) {
    const i18nDir = path.join(dir, 'i18n');
    if (fs.existsSync(i18nDir)) {
      const merged = {};
      for (const name of fs.readdirSync(i18nDir).filter((n) => n.endsWith('.js')).sort()) {
        Object.assign(merged, dictZh(path.join(i18nDir, name)));
      }
      return merged;
    }
    dir = path.dirname(dir);
  }
  return null;
}

// Evaluate a dictionary file with a stub register() so the shared runtime state is untouched.
function dictZh(file) {
  let captured = {};
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  const req = (id) => (/i18n(\.js)?$/.test(id) ? { register: (ns, d) => { captured = (d && d.zh) || {}; } } : require(id));
  const wrapper = Module.wrap(fs.readFileSync(file, 'utf8'));
  // eslint-disable-next-line no-new-func
  const fn = require('node:vm').runInThisContext(wrapper, { filename: file });
  fn.call(mod.exports, mod.exports, req, mod, file, path.dirname(file));
  return captured;
}

function quote(text) {
  return "'" + String(text).replace(/'/g, "\\'") + "'";
}

function zhText(source, dict, file) {
  if (!dict) return source;
  const miss = (key) => { throw new Error(`i18n key ${key} missing from zh dictionary for ${file}`); };
  const value = (key) => (Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : miss(key));
  if (file.endsWith('.wxml')) {
    return source
      .replace(/\{\{L\.(\w+)\}\}/g, (m, key) => value(key))
      .replace(/\{\{([\s\S]*?)\}\}/g, (m, expr) => '{{' + expr.replace(/\bL\.(\w+)\b/g, (mm, key) => quote(value(key))) + '}}')
      .replace(/(, L(?:: L)?)(\}\}")/g, '$2');
  }
  return source.replace(/\bt\(I18N_NS, '(\w+)'\)/g, (m, key) => quote(value(key)));
}

function zhSource(file) {
  const abs = path.isAbsolute(file) ? file : path.join(XCX, file);
  return zhText(fs.readFileSync(abs, 'utf8'), loadDict(abs), abs);
}

module.exports = { zhSource, zhText, loadDict };
