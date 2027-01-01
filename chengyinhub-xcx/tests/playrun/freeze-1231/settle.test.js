'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { start, sleep } = require('../q-stuck/kit')
const { pick } = require('../m7-q/told')
const { page, pick: find } = require('../../lib/wxml-nodes')
const render = page(require('../../lib/play-wxml').playWxml())

async function branch(t) {
  const w = await start({ kinds:['story'], cut:true, look:{style:'PAPER'}, lookClass:'look--paper look-dice' })
  t.after(() => w.close())
  await w.opening()
  w.clear()
  await w.at(1)
  w.read(1)
  await w.until(() => w.kit.told && w.kit.kit.writable, '正文选项')
  const d = w.page.data
  assert.ok(!d.sky && d.dice.on)
  return w
}

test('WebView 弹球期间收到已完成站，回故事首帧不再有旧选项', async t => {
  const w = await branch(t), p = w.page, d = p.data
  const token = w.kit.told.token
  pick(w,0)
  await w.until(()=>w.kit.told?.token>token,'续写')
  const send = w.app.sendRequest
  let arrived
  w.app.sendRequest = r => {
    if (r.url.endsWith('/arrive')) arrived = () => send(r)
    else return send(r)
  }
  pick(w,1)
  await w.until(()=>arrived, '到站回执')
  const row = () => d.chapterParas.find(x=>x.nodeId==9001)
  p.setData({'dice.scene':'ball','dice.lock':true,'dice.quiet':true})
  assert.ok(row().told)
  arrived()
  await w.until(()=>d.nodes[0].done, '站完成')
  p.setData({'dice.scene':'ball','dice.lock':true,'dice.quiet':true})
  p.openChapterFull()
  assert.equal(row().kind,'stopdone')
  assert.ok(row().in)
  assert.ok(d.dice.cards[9001]?.card)
  const visible = () => d.chapterParas.map(({kind,text,nodeId})=>[kind,text,nodeId])
  const before = visible()
  const writes = t.mock.method(p,'setData')
  p.setData({'dice.scene':'story','dice.lock':false,'dice.quiet':false})
  p._diceLook.view()
  await sleep(100)
  assert.deepEqual(visible(),before)
  for (const { arguments:[patch] } of writes.mock.calls) {
    if (patch.chapterParas) assert.equal(patch.chapterParas.find(r=>r.nodeId==9001)?.kind,'stopdone')
    assert.ok(!patch.storyTo)
  }
})

test('WebView 弱网选项淡完依然占位，切正文与罗盘重测均不压短当前视口',async t=>{
  const w = await branch(t), p = w.page, d = p.data
  p._storyTop = 280
  p.setData({netOff:true})
  pick(w,0)
  await sleep(420)
  const rows = find(render(d),'tp__option')
  assert.equal(rows.length,2)
  assert.equal(find(render(d),'tp__fade').length,1)
  assert.ok(d.dice.floor >= 280 + d.dice.h)
  const h = d.dice.floor
  p._diceSet({ edge: {top:120, bottom:5} })
  assert.equal(d.dice.floor,h)
})

test('WebView 选项换短句和完成行，已读行不动，续写吃掉空位', async t => {
  const { chromium } = require('playwright')
  const { BASE, style } = require('../story-page/film-draw')
  const chrome = await chromium.launch({executablePath:process.env.CHROME || undefined})
  t.after(()=>chrome.close())
  const w = await branch(t), p = w.page, d = p.data
  const tab = await chrome.newPage({ viewport:{width:390,height:d.dice.h} })
  await tab.setContent('<style>'+BASE+style([])+'</style><main class="play look-dice"><div class="chfull has-cards is-proto"><section style="height:100vh;overflow:auto;overflow-anchor:none"></section></div></main>')
  const html = n => typeof n === 'string' ? n :
    '<div class="'+(n[1].class||'')+'" style="'+(n[1].style||'')+'">'+n[2].map(html).join('')+'</div>'
  const frame = async (height, first=false) => {
    const view = render(d)
    return tab.evaluate(({pad,body,first,style})=>{
      document.querySelector(".chfull").style.cssText = style
      const box = document.querySelector('section')
      box.innerHTML = pad+'<div style="height:85vh"></div><b>已读</b>'+body
      if(first) box.scrollTop = box.scrollHeight
      return [box.scrollTop,box.querySelector('b').getBoundingClientRect().top,box.scrollHeight]
    },{style:(find(view,'chfull')[0][1].style || '').replace('146rpx','75.92px'),pad:html(find(view,'chfull__pad')[0]),body:height ? '<div style="height:'+height+'px"></div>' : html(find(view,'tp')[0]),first})
  }
  p.setData({'chrome.contentTop':86, storyCue:null})
  const before = await frame(0,true)
  p.setData({storyCue:{kind:'notice', text:'有人应声'}})
  assert.deepEqual(await frame(0),before,'提示出现不改第一段起点')
  p.setData({storyCue:null})
  assert.deepEqual(await frame(0),before)
  assert.ok(before[0]>0)
  p._storyTop = before[0]
  p.setData({netOff:true})
  pick(w,0)
  assert.deepEqual(await frame(0),before)
  await sleep(410)
  assert.deepEqual(await frame(0),before)
  assert.deepEqual(await frame(30),before)
  const longer = await frame(600)
  assert.deepEqual(longer.slice(0,2),before.slice(0,2))
  p.setData({'dice.floor':0})
  assert.deepEqual(await frame(600),longer)
  assert.ok((await frame(30))[1]>before[1])
})

test('WebView 罗盘没挂时就从圆钮下沿收边，实际挂上不再压低渐隐',async t=>{
  const w = await branch(t), p = w.page, d = p.data
  const box = {top:0,width:390,height:844}, top = d.chrome.contentTop
  const dial = {width:60,height:60,top,bottom:top+60}
  const actions = {width:44,height:44,top,bottom:top+44}
  let compass = null
  const query = p.createSelectorQuery
  p.createSelectorQuery = () => {
    const q = query.call(p), select = q.select
    let story
    q.select = function(s) { story ||= s === '.chfull'; return select.call(q,s) }
    const exec = q.exec
    q.exec = function(cb) { if (story) cb([box,compass,null,actions]); else return exec.call(q,cb) }
    return q
  }
  const measure = async () => {
    p._diceLook.view()
    await sleep(130)
    return d.dice.edge.top
  }
  const component = p.selectComponent
  p.selectComponent = id => id === '#diceStage' ? null : component.call(p,id)
  p.setData({ enterIn:{short:true}, 'dice.edge':null, 'dice.floor':0 })
  p._diceLook.view()
  await sleep(130)
  assert.equal(d.dice.edge,null,'没量到角宠前，保留首帧的站卡下距')
  p.selectComponent = component
  p.setData({'dice.floor':1500})
  const before = await measure()
  assert.ok(find(render(d),'chfull__pad').some(n=>n[1].style?.startsWith('min-height:')))
  compass = dial
  assert.equal(await measure(),before)
  assert.ok(before>=dial.bottom)
  compass = {...dial,height:82,bottom:top+82}
  assert.equal(await measure(),before,'罗盘挂距离说明也不改正文上沿')
})

test('WebView 续玩已完成站从分包占位换成实字，后面站卡的起点不变', async t=>{
  const { chromium } = require('playwright')
  const { BASE, style } = require('../story-page/film-draw')
  const chrome = await chromium.launch({executablePath:process.env.CHROME || undefined})
  t.after(()=>chrome.close())
  const tab = await chrome.newPage({viewport:{width:390,height:844}})
  await tab.setContent('<style>'+BASE+style([])+'</style><main class="play look-dice"><section class="chfull">'+
    '<div class="dc-echo" style="display:block"></div>'.repeat(3)+'<div id="card">第四站</div></section></main>')
  const [first,last,full] = await tab.evaluate(()=>{
    const y = () => document.querySelector('#card').getBoundingClientRect().top
    const first = y()
    const past = [...document.querySelectorAll('.dc-echo')]
    for (const row of past) row.innerHTML='<div style="height:26.94px;margin-bottom:40px">已完成</div>'
    const last=y()
    past[0].firstChild.style.height='236px'
    return [first,last,y()]
  })
  assert.ok(first>195)
  assert.ok(Math.abs(first-last)<1)
  assert.ok(full-last>200,'有回看内容的高卡仍能撑开')
})
