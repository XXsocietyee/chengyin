/* 最小宿主：把组件的真 index.js 跑起来，node 单测和无头浏览器共用。不是微信，只覆盖这个组件用到的那几样。 */
(function (root) {
  function mount(spec, props, env) {
    const defs = spec.properties, inst = { data: Object.assign({}, spec.data), events: [], sets: 0, properties: null };
    inst.properties = inst.data;
    Object.keys(defs).forEach((k) => { inst.data[k] = defs[k].value; });
    Object.assign(inst.data, props);
    Object.keys(spec.methods).forEach((k) => { inst[k] = spec.methods[k]; });
    inst.setData = function (patch) { inst.sets++; Object.assign(inst.data, patch); if (env.render) env.render(inst); };
    inst.triggerEvent = function (name, detail) { inst.events.push([name, detail || null]); };
    inst.createSelectorQuery = function () {
      let sel = ''; const q = { select(s) { sel = s; return q; }, fields() { return q; }, exec(fn) { setTimeout(() => fn([{ node: env.canvas ? env.canvas(sel) : null }]), 0); } };
      return q;
    };
    if (env.observe) inst.createIntersectionObserver = env.observe;
    /* 页面改属性 */
    inst.update = function (patch) { Object.assign(inst.data, patch); Object.keys(spec.observers).forEach((k) => spec.observers[k].call(inst)); };
    spec.lifetimes.attached.call(inst);
    inst.detach = function () { spec.lifetimes.detached.call(inst); };
    inst.names = function () { return inst.events.map((e) => (e[0] === 'act' ? 'act:' + e[1].type : e[0])); };
    return inst;
  }
  /* 只认本组件用到的 wxml：view / text / canvas，wx:if / else / for，{{表达式}} */
  function compile(src) {
    const re = /<(\/?)([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g, top = { kids: [] }, st = [top];
    let m;
    while ((m = re.exec(src))) {
      if (m[5]) { if (m[5].trim()) st[st.length - 1].kids.push({ text: m[5].trim() }); continue; }
      if (m[1]) { st.pop(); continue; }
      const n = { tag: m[2], at: {}, kids: [] };
      m[3].replace(/([\w:-]+)(?:="([^"]*)")?/g, (_, k, v) => { n.at[k] = v == null ? '' : v; return ''; });
      st[st.length - 1].kids.push(n); if (!m[4]) st.push(n);
    }
    return top;
  }
  const value = (t, d) => { const f = (x) => new Function('d', 'with(d){return (' + x + ')}')(d); const one = /^\{\{([^}]*)\}\}$/.exec(t); return one ? f(one[1]) : t.replace(/\{\{([^}]*)\}\}/g, (_, x) => { const v = f(x); return v == null ? '' : v; }); };
  function render(tree, inst, box) {
    const paint = (n, el, d) => {
      let prev = true, i = 0;
      const put = (k, dd) => {
        let e = el.childNodes[i];
        if (k.text !== undefined) { const t = value(k.text, dd); if (!e || e.nodeType !== 3) { const x = document.createTextNode(''); el.insertBefore(x, e || null); e = x; } if (e.data !== String(t)) e.data = t; i++; return; }
        const tag = 'wx-' + k.tag;
        if (!e || e._k !== k) { while (el.childNodes[i] && el.childNodes[i]._k !== k) el.childNodes[i].remove(); e = el.childNodes[i]; }
        if (!e) { e = document.createElement(k.tag === 'canvas' ? 'canvas' : tag); e._k = k; el.append(e); Object.keys(k.at).forEach((a) => { const b = /^(?:bind|catch):?(\w+)$/.exec(a); if (b) { const h = (ev) => { if (a.startsWith('catch')) ev.stopPropagation(); inst[k.at[a]](ev); }; e.addEventListener(b[1] === 'tap' ? 'click' : b[1], h, { passive: true }); } }); }
        Object.keys(k.at).forEach((a) => { if (/^(wx:|bind|catch|type)/.test(a)) return; const v = value(k.at[a], dd), n2 = a === 'aria-role' ? 'role' : a; if (e.getAttribute(n2) !== String(v)) e.setAttribute(n2, v); });
        paint(k, e, dd); i++;
      };
      n.kids.forEach((k) => {
        const a = k.at || {};
        if ('wx:if' in a) { prev = !!value(a['wx:if'], d); if (!prev) return; } else if ('wx:else' in a) { if (prev) return; }
        if (a['wx:for']) value(a['wx:for'], d).forEach((item, index) => { const kk = (k.reps = k.reps || {})[index] = k.reps && k.reps[index] || { tag: k.tag, at: Object.assign({}, k.at, { 'wx:for': '' }), kids: k.kids }; put(kk, Object.assign({}, d, { item, index })); });
        else put(k, d);
      });
      while (el.childNodes[i]) el.childNodes[i].remove();
    };
    paint(tree, box, inst.data);
  }
  root.HOST = { mount, compile, render };
  if (typeof module !== 'undefined') module.exports = root.HOST;
})(typeof window !== 'undefined' ? window : {});
