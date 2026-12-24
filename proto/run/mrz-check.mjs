/* 护照机读码：永远 40 格，每次掷出的点数都印全。node proto/run/mrz-check.mjs */
import fs from 'fs'; import assert from 'assert';
const at = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), line = s => (s.match(/^ *const mrz = .*$/m) || [])[0], src = line(at('src/fin/book.js'));
assert(src, 'book.js 里找不到 mrz'); assert.equal(line(at('site/run.js')), src, 'site/run.js 没有重新生成');
assert(/mrz\(T\.date, T\.stops\.length, m, rolls\(T\)\)/.test(at('src/fin/book.js')), '画的时候没有用 mrz');
const mrz = new Function(src + '; return mrz;')(), two = v => String(v).padStart(2, '0'); let n = 0;
const one = (s, m, D) => { const c = mrz('2026.12.24', s, m, D), q = D.map(v => 'D' + two(v)).join(''); assert.equal(c.length, 40, c); assert(c.replace(/<+$/, '').endsWith(q || 'M'), c); assert(c.startsWith('P<CHEIN<20261224<') || c.startsWith('P<CHEIN<<20261224<'), c); assert(c.includes(two(s) + 'ST<') && c.includes(String(Math.round(m)).padStart(4, '0') + 'M<'), c); n++; };
for (const s of [1, 8, 12, 99]) for (const m of [0, 2330.4, 9999, 12345, 123456]) { one(s, m, []); one(s, m, [7]); one(s, m, [20, 1]); for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) for (let c = 1; c <= 20; c++) one(s, m, [a, b, c]); }
console.log('通过', n, '组。样例', mrz('2026.12.24', 8, 2330, [12, 20, 17]));
