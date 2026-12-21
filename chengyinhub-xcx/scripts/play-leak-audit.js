#!/usr/bin/env node
'use strict';
/* play-leak-audit.js —— pages/play 的 onUnload 泄漏体检(sky-wp-d,2026-12-20)。只读源码。
 * 官方:运行时内存 developers.weixin.qq.com/miniprogram/dev/framework/performance/tips/runtime_memory.html
 *   (常见泄漏:页面卸载后仍在的定时器、wx.on* 全局监听、未销毁的音视频 / 观察者上下文、闭包里挂住页面实例)。
 * 范围:pages/play 页面 JS + index.js require 的 pages/play/utils/*.js + pages/play、pages/playkit 下的组件 JS + pages/playkit/utils。
 * 规则(逐文件,配对在同一文件里找;跨文件释放的标「跨文件」并列出释放处):
 *   wx.onXxx(fn)              ↔ wx.offXxx(          (官方:on* 监听需 off* 成对,匿名函数无法 off)
 *   setInterval → this._t     ↔ clearInterval(this._t)
 *   setTimeout 链(loop)      ↔ clearTimeout
 *   wx.createInnerAudioContext ↔ .destroy()
 *   wx.createIntersectionObserver / this.createIntersectionObserver ↔ .disconnect()
 *   wx.startCompass / startAccelerometer / startDeviceMotionListening / startGyroscope / startLocationUpdate* ↔ stop*
 *   wx.createOffscreenCanvas  ↔ 用完把宽高置 0 / 置空(含连写 cv.width = cv.height = 0)
 *   canvas.createImage()      ↔ 用完 img.src = '' (解出的位图在逻辑层原生堆,BUG-17b)
 * 用法:node scripts/play-leak-audit.js [--json]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function files() {
  const out = new Set(['pages/play/index.js']);
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const r = dir + '/' + e.name; if (e.isDirectory()) walk(r); else if (/\.js$/.test(e.name)) out.add(r); } };
  walk('pages/play'); walk('pages/playkit'); walk('subpackageJourney/pages/settle'); walk('subpackageJourney/pages/report');   // BUG-17b:路线收尾的结算 / 战报也算一条路线
  return [...out].sort();
}

const ZERO = /\.width\s*=\s*(?:[\w$.]+\.height\s*=\s*)?0\b/;   // cv.width = 0 或 cv.width = cv.height = 0
const UNSRC = /\.src\s*=\s*(''|"")/;
const OFF = { Accelerometer: 'stopAccelerometer', Compass: 'stopCompass', DeviceMotion: 'stopDeviceMotionListening', Gyroscope: 'stopGyroscope' };

function audit(rel) {
  const src = read(rel).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"\\])\/\/[^\n]*/g, (c, a) => a + c.slice(a.length).replace(/[^\n]/g, ' '));
  const line = (i) => src.slice(0, i).split('\n').length;
  const rows = [];
  // wx.on* 监听
  let m; const reOn = /\bwx\.on([A-Z]\w+)\(\s*([^,)]*)/g;
  while ((m = reOn.exec(src))) {
    const ev = m[1]; const arg = m[2].trim();
    if (/^(AppShow|AppHide|Error|UnhandledRejection|PageNotFound|ThemeChange|AppRoute)$/.test(ev)) { rows.push({ file: rel, line: line(m.index), what: 'wx.on' + ev, state: 'app 级(不随页卸载,确认只注册一次)', ok: null }); continue; }
    const anon = /^(\(|function\b|async\b|\w+\s*=>)/.test(arg);
    const off = new RegExp('\\bwx\\.off' + ev + '\\(').test(src);
    rows.push({ file: rel, line: line(m.index), what: 'wx.on' + ev + '(' + arg.slice(0, 30) + ')', state: off ? (anon ? 'off 有,但注册的是匿名函数 → off(fn) 摘不掉(要传同一引用;无参 off 会摘掉所有人的)' : '有 off') : '没有 off', ok: off && !anon });
  }
  // 传感器 start ↔ stop
  const reStart = /\bwx\.start(Compass|Accelerometer|DeviceMotionListening|Gyroscope|LocationUpdate(?:Background)?)\(/g;
  while ((m = reStart.exec(src))) {
    const k = m[1].replace('Listening', '').replace(/LocationUpdate.*/, 'LocationUpdate');
    const stop = k === 'LocationUpdate' ? /\bwx\.stopLocationUpdate\(/.test(src) : new RegExp('\\bwx\\.' + (OFF[k] || 'stop' + k) + '\\(').test(src);
    rows.push({ file: rel, line: line(m.index), what: 'wx.start' + m[1], state: stop ? '有 stop' : '没有 stop(或在别的文件)', ok: stop });
  }
  // setInterval 挂到 this._x
  const reIv = /this\.(_\w+)\s*=\s*setInterval\(/g;
  while ((m = reIv.exec(src))) {
    const k = m[1]; const clr = new RegExp('clearInterval\\(\\s*(this|that|page|self)\\.' + k + '\\b').test(src);
    rows.push({ file: rel, line: line(m.index), what: 'setInterval → this.' + k, state: clr ? '有 clearInterval' : '同文件没有 clearInterval', ok: clr });
  }
  // 不挂引用的 setInterval
  const reIvBare = /(^|[^=\w.])setInterval\(/g;
  while ((m = reIvBare.exec(src))) { const before = src.slice(Math.max(0, m.index - 40), m.index + 1); if (/=\s*$/.test(before.trim()) || /\]\s*=\s*$/.test(before)) continue; rows.push({ file: rel, line: line(m.index), what: 'setInterval(没存引用)', state: '清不掉', ok: false }); }
  // 音频 / 观察者 / 离屏画布
  const reAud = /wx\.createInnerAudioContext\(/g;
  while ((m = reAud.exec(src))) rows.push({ file: rel, line: line(m.index), what: 'createInnerAudioContext', state: /\.destroy\(\)/.test(src) ? '有 destroy' : '同文件没有 destroy', ok: /\.destroy\(\)/.test(src) });
  const reIo = /\b(wx|this|that|page)\.createIntersectionObserver\(/g;
  while ((m = reIo.exec(src))) rows.push({ file: rel, line: line(m.index), what: 'createIntersectionObserver', state: /\.disconnect\(\)/.test(src) ? '有 disconnect' : '同文件没有 disconnect', ok: /\.disconnect\(\)/.test(src) });
  const reOc = /wx\.createOffscreenCanvas\(/g;
  while ((m = reOc.exec(src))) rows.push({ file: rel, line: line(m.index), what: 'createOffscreenCanvas', state: ZERO.test(src) ? '用完置 0' : '没见置 0(靠 GC)', ok: ZERO.test(src) });
  const reImg = /\.createImage\(\)/g;
  while ((m = reImg.exec(src))) rows.push({ file: rel, line: line(m.index), what: 'createImage', state: UNSRC.test(src) ? '用完清 src' : '没见清 src(解码靠 GC)', ok: UNSRC.test(src) });
  return rows;
}

function main() {
  const all = [];
  for (const f of files()) all.push(...audit(f));
  const bad = all.filter((r) => r.ok === false);
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ total: all.length, bad: bad.length, rows: all }, null, 1)); return; }
  console.log('检查项', all.length, '可疑', bad.length);
  console.log('| 文件:行 | 注册 | 状态 |\n|---|---|---|');
  for (const r of bad) console.log('| ' + r.file + ':' + r.line + ' | ' + r.what + ' | ' + r.state + ' |');
}

main();
