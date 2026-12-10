'use strict';
// Chinese view of an i18n-wired source file, for source-contract tests written against Chinese copy.
// WXML: {{L.key}} → 中文, L.key inside {{ }} → '中文'. JS: t(I18N_NS, 'key') → '中文'.
// The dictionary is the one the file (or its sibling JS) requires, else the nearest package i18n/ folder.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const XCX = path.resolve(__dirname, '../..');  // scripts/lib → chengyinhub-xcx

// The dictionary a file uses: its own (or, for WXML, its sibling JS's) `I18N_NS = require('…/i18n/<ns>.js')`.
function ownDict(file) {
  const js = file.endsWith('.wxml') ? file.replace(/\.wxml$/, '.js') : file;
  if (!fs.existsSync(js)) return null;
  const m = /I18N_NS = require\((['"])([^'"]*\/i18n\/[\w-]+\.js)\1\)/.exec(fs.readFileSync(js, 'utf8'));
  return m ? dictZh(path.resolve(path.dirname(js), m[2])) : null;
}

function loadDict(file) {
  const own = ownDict(file);
  if (own) return own;
  let dir = path.dirname(file);
  while (dir.startsWith(XCX) && dir !== XCX) {
    const i18nDir = path.join(dir, 'i18n');
    if (fs.existsSync(i18nDir)) {
      const merged = {};
      // included WXML (no JS of its own) belongs to the package page: its dictionary, the largest one, wins
      const size = (n) => fs.statSync(path.join(i18nDir, n)).size;
      for (const name of fs.readdirSync(i18nDir).filter((n) => n.endsWith('.js')).sort((a, b) => size(a) - size(b))) {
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
  const req = (id) => (/i18n(\.js)?$/.test(id) ? { register: (ns, d) => { captured = (d && d.zh) || {}; }, lang: () => 'zh' } : require(id));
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

// For vm sandboxes that stub require(): hand back the real i18n runtime / package dictionaries.
// Returns undefined for every other request so the sandbox's own stubs keep working.
const dictIndex = new Map();
function i18nRequire(request) {
  const id = String(request);
  if (/(^|\/)utils\/i18n(\.js)?$/.test(id)) return require(path.join(XCX, 'utils/i18n.js'));
  const m = /\/i18n\/([\w-]+)\.js$/.exec(id);
  if (!m) return undefined;
  if (!dictIndex.size) {
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (path.basename(dir) === 'i18n' && entry.name.endsWith('.js') && !dictIndex.has(entry.name)) dictIndex.set(entry.name, full);
      }
    };
    walk(XCX);
  }
  const file = dictIndex.get(m[1] + '.js');
  return file ? require(file) : undefined;
}

module.exports.i18nRequire = i18nRequire;
