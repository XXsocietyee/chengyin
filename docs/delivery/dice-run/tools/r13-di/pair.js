#!/usr/bin/env node
'use strict'
/* 对照图：就是 ../r11-zi/pair.js，只换掉显卡那一层（见 gl.js）。用法一样，--jobs 默认用这里的 jobs.js。拼图和量数用 join.py */
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const file = path.join(__dirname, '../r11-zi/pair.js'), m = new Module(file, module); m.filename = file; m.paths = module.paths
if (!process.argv.includes('--jobs')) process.argv.push('--jobs', path.join(__dirname, 'jobs.js'))
const src = fs.readFileSync(file, 'utf8').replace(/^#!.*\n/, '\n'), out = src.replace("require('./gl.js')", "require('../r13-di/gl.js')"); if (out === src) throw new Error('pair.js 变了')
m._compile(out, file)
