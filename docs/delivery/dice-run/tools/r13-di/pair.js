#!/usr/bin/env node
'use strict'
/* 对照图：就是 ../r11-zi/pair.js，只换掉显卡那一层（见 gl.js）。用法一样，--jobs 默认用这里的 jobs.js。拼图和量数用 join.py */
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const file = path.join(__dirname, '../r11-zi/pair.js'), m = new Module(file, module); m.filename = file; m.paths = module.paths
if (!process.argv.includes('--jobs')) process.argv.push('--jobs', path.join(__dirname, 'jobs.js'))
const src = fs.readFileSync(file, 'utf8').replace(/^#!.*\n/, '\n'), swap = (t, a, b) => { if (t.split(a).length !== 2) throw new Error('pair.js 变了：' + a); return t.replace(a, () => b) }
let out = swap(src, "require('./gl.js')", "require('../r13-di/gl.js')")
/* 要别组改的两处（status/r13-di-duel.patch），拍图时先接上：较量把镜头告诉地面；输赢那层天不盖住折纸城。--bare 1 就不接，看没改以前 */
if (!process.argv.includes('--bare')) { const mark = "html = swap(html, 'pixelRatio: 2'"; out = swap(out, mark, "html = swap(html, 'else view.dx += (cx - view.dx) * soft(dt, 5);', 'else view.dx += (cx - view.dx) * soft(dt, 5); if (o.pet.gaze) o.pet.gaze({ dz: view.dz, dx: view.dx });'); html = swap(html, 'ks=(1.-fl)*(1.-pp),pm=petAt();', 'ks=(1.-fl)*(1.-pp),pm=petAt();if(look==1)w*=smoothstep(80.,130.,-dn);'); " + mark) }
m._compile(out, file)
