'use strict';

const fs = require('node:fs');
const path = require('node:path');
const S = require('./xcx-scan');

// import 不等于 include。只展开宿主用 is 点名的模板，并跟随同文件里的嵌套模板。
function importedHandlers(file, wxml) {
  const source = S.maskWxmlComments(wxml);
  const names = new Set();
  const uses = text => [...text.matchAll(/<template\s+is=["']([\w-]+)["']/g)].map(m => m[1]);
  if (!source.includes('<import')) return names;
  const definition = /<template\s+name=["']([\w-]+)["']\s*>([\s\S]*?)<\/template>/g;
  const local = new Map();
  const root = source.replace(definition, (_, name, body) => { local.set(name, body); return ''; });
  const pendingLocal = uses(root);
  const active = new Set();
  while (pendingLocal.length) {
    const name = pendingLocal.pop();
    if (active.has(name)) continue;
    active.add(name);
    if (local.has(name)) pendingLocal.push(...uses(local.get(name)));
  }
  for (const [, rel] of source.matchAll(/<import\s+src=["']([^"']+)["']/g)) {
    const target = path.resolve(path.dirname(file), rel);
    if (!fs.existsSync(target)) continue;
    const text = S.maskWxmlComments(fs.readFileSync(target, 'utf8'));
    const templates = new Map();
    for (const [, name, body] of text.matchAll(definition)) {
      templates.set(name, body);
    }
    const pending = [...active].filter(name => !local.has(name));
    while (pending.length) {
      const name = pending.pop();
      const body = templates.get(name);
      if (!body) continue;
      templates.delete(name);
      pending.push(...uses(body));
      for (const binding of S.findEventBindings(body)) {
        const cls = S.classifyBinding(binding.value);
        if (cls.kind === 'identifier') names.add(cls.name);
      }
    }
  }
  return names;
}

// 沿调用所在的分支找最近的绑定。其它方法里的局部导入和被形参遮住的导入都不算。
function usesImport(node, alias, start, pos, bound = false) {
  if (node.params?.some(p => p.name === alias) || node.param?.name === alias) bound = false;
  if (node.type === 'BlockStatement' || node.type === 'Program') {
    const decl = node.body.find(s => s.id?.name === alias || s.declarations?.some(d => d.id.name === alias));
    if (decl) bound = decl.start === start;
  }
  if (node.type === 'CallExpression' && node.start === pos) return bound;
  for (const field of Object.values(node)) {
    for (const child of Array.isArray(field) ? field : [field]) {
      if (child?.type && child.start <= pos && pos < child.end && usesImport(child, alias, start, pos, bound)) return true;
    }
  }
  return false;
}

// 跟随页面调用的外部函数：helper.fn(this) → page.selectComponent('#id') → child.method()。
// 同名方法不能跨组件互相作证。只接受局部常量、静态 id 和实际导出的具名函数。
function componentCalls(files) {
  const out = new Map();
  for (const file of files) {
    const wxml = file.replace(/\.js$/, '.wxml');
    if (!fs.existsSync(wxml)) continue;
    const view = S.maskWxmlComments(fs.readFileSync(wxml, 'utf8'));
    if (!view.includes('id=')) continue;
    const source = fs.readFileSync(file, 'utf8');
    const code = S.maskNonCode(source);
    const using = S.loadUsingComponents(file);
    const ids = new Map();
    for (const tag of S.scanTags(view)) {
      const base = using.get(tag.name);
      if (!base) continue;
      const id = /\sid=["']([\w-]+)["']/.exec(view.slice(tag.start, tag.end))?.[1];
      if (id) ids.set(id, ids.has(id) ? null : base + '.js');
    }
    if (!ids.size) continue;
    let host;
    for (const match of source.matchAll(/\bconst\s+(\w+)\s*=\s*require\(['"](\.[^'"]+)['"]\)/g)) {
      if (!code.startsWith('const', match.index)) continue;
      const [, alias, rel] = match;
      const calls = [...code.matchAll(new RegExp('\\b' + alias + '\\.(\\w+)\\(this\\s*\\)', 'g'))];
      if (!calls.length) continue;
      const helper = S.resolveRequireFile(path.dirname(file), rel);
      if (!helper || !helper.endsWith('.js')) continue;
      const body = fs.readFileSync(helper, 'utf8');
      if (!body.includes('selectComponent')) continue;
      const ast = S.parseJavaScript(body).body;
      const exported = ast.find(n => n.expression?.left?.object?.name === 'module'
        && n.expression.left.property?.name === 'exports')?.expression.right;
      host ||= S.parseJavaScript(source);
      for (const call of calls) {
        const name = call[1];
        if (!usesImport(host, alias, match.index, call.index)) continue;
        if (!exported?.properties?.some(p => p.shorthand && p.key.name === name)) continue;
        const fn = ast.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
        const page = fn?.params[0]?.name;
        if (!page) continue;
        const blocks = [fn.body.body];
        for (const block of blocks) {
          for (const decl of block) {
            if (decl.type === 'IfStatement' && decl.consequent.type === 'BlockStatement') blocks.push(decl.consequent.body);
            if (decl.kind !== 'const') continue;
            const { id, init } = decl.declarations[0];
            if (init?.callee?.object?.name !== page || init.callee.property?.name !== 'selectComponent') continue;
            const selector = init.arguments[0]?.value;
            if (typeof selector !== 'string' || !selector.startsWith('#')) continue;
            const target = ids.get(selector.slice(1));
            if (!target) continue;
            for (const next of block) {
              if (next.start < decl.end) continue;
              const call = (next.consequent || next).expression;
              if (call?.type !== 'CallExpression' || call.callee.computed || call.callee.object?.name !== id.name) continue;
              if (!out.has(target)) out.set(target, new Set());
              out.get(target).add(call.callee.property.name);
            }
          }
        }
      }
    }
  }
  return out;
}

module.exports = { importedHandlers, componentCalls };
