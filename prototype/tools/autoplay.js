/* Auto-play every theme in web/app.html or web/mp.html (paste into the page). Result in window.__drv. */
window.__drv = 'running'; (async () => { try {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const live = s => [...document.querySelectorAll(s)].filter(e => !e.closest('.fade-out,.out')).pop();
  const errs = []; addEventListener('error', e => errs.push(e.message + ' @' + e.lineno)); const out = [];
  const only = window.__only;
  for (let gi = 0; gi < GAMES.length; gi++) { if (only != null && gi !== only) continue;
    OVR = {style: null, pal: null}; startGame(GAMES[gi]); await w(700);
    live('.brief__acts .b.pri').click(); await w(500);
    let g = 0; while (g++ < 500) {
      window.__drv = 'running ' + GAMES[gi].name + ' ci=' + S.ci + ' si=' + S.si;
      if (live('.fin,.fin2,.xdone')) break;
      { const fg2 = live('.xflip__go.on') || live('.xbau__go.on:not(:disabled)'); if (fg2) { fg2.click(); await w(1600); continue; } if (live('.xflip') || live('.xbau')) { await w(400); continue; } }
      { const xc = live('.xcard.in:not(.out) .xcard__lnk'); if (xc) { xc.click(); await w(700); continue; } }
      { const fg = live('.xfilm .xfilm__go.on'); if (fg) { fg.click(); await w(800); continue; } if (live('.xfilm')) { await w(400); continue; } }
      if (live('.xkv') && !live('.xkv.on')) { await w(400); continue; }
      const gg = live('.gate .gate__c.on .gate__go'); if (gg) { gg.click(); await w(1100); continue; }
      if (live('.gate')) { await w(400); continue; }
      const kv = live('.xkv.on .xkv__go'); if (kv) { kv.click(); await w(700); continue; }
      const xg = live('.xcity__go:not([disabled])'); if (xg) { xg.click(); await w(1000); continue; }
      const sk = live('.route__skip'); if (sk) { sk.click(); await w(500); continue; }
      const og = live('.op__end.on .op__go'); if (og) { og.click(); await w(900); continue; }
      const og2 = live('.op2__popw.on .op2__go'); if (og2) { og2.click(); await w(900); continue; }
      if (live('.op2') && !live('.op2__popw')) { live('.op2').click(); await w(500); continue; }
      const gp = live('.gpopw.on .gk, .gfull.on .gk, .nx__play .gk, .pvpop .gk');
      if (gp) { const bs = [...gp.querySelectorAll('.sbtn2')]; const by = x => bs.find(b => b.textContent === x);
        if (by('继续')) { by('继续').click(); await w(900); continue; }
        if (by('就这样')) { by('就这样').click(); await w(900); continue; }
        if (by('跳过拍照')) { by('跳过拍照').click(); await w(900); continue; }
        { const sk = gp.querySelector('.cp__skip'); if (sk) { sk.click(); await w(900); continue; } }
        const opts = [...gp.querySelectorAll('.opt:not(.no)')];
        if (opts.length && !gp.querySelector('.opt.yes')) { const st = S.stops.find(s => !s.done && s.ci === S.ci); let i = 0;
          if (st && st.n.kit.type === 'qa') i = Math.max(0, [...gp.querySelectorAll('.opt')].findIndex((o, k) => st.n.kit.options[k] && st.n.kit.options[k].ok));
          if (st && st.n.kit.type === 'branch' && opts.length === 2) i = (gi + (window.__endOff || 0)) % 2;   /* both endings: alternate by game */
          [...gp.querySelectorAll('.opt')][i].click(); await w(120); const go = by('确认'); go && go.click(); await w(900); continue; }
        await w(300); continue; }
      const rc = live('.rcard.on .rcard__acts .b.pri'); if (rc) { rc.click(); await w(600); continue; }
      const sh = live('.shw.on .sh');
      if (sh) { const bs = [...sh.querySelectorAll('.sbtn2')]; const by = x => bs.find(b => b.textContent === x);
        if (by('我到了')) { by('我到了').click(); await w(600); continue; }
        if (by('跳过拍照')) { by('跳过拍照').click(); await w(700); continue; }
        const cl = [...sh.querySelectorAll('.clue2')];
        if (cl.length) { for (const id of S.pov.order) { const c = S.clues.find(x => x.id === id) || S.pov.povs.find(p => p.clue.id === id).clue; [...sh.querySelectorAll('.clue2')].find(b => b.querySelector('b').textContent === c.t).click(); await w(150); } await w(800); continue; }
        const opts = [...sh.querySelectorAll('.opt')];
        if (opts.length && !sh.querySelector('.opt.yes')) { const st = S.stops.find(s => !s.done && s.ci === S.ci); let i = 0; const q = sh.querySelector('h2').textContent;
          if (S.pov && q === S.pov.q.title) i = S.pov.q.options.findIndex(o => o.ok); else if (st && st.n.kit.type === 'qa') i = st.n.kit.options.findIndex(o => o.ok);
          if (st && st.n.kit.type === 'branch' && opts.length === 2) i = (gi + (window.__endOff || 0)) % 2;   /* both endings */
          opts[i].click(); await w(120); const go = by('确认'); go && go.click(); await w(900); continue; }
        const p = sh.querySelector('.sbtn2.pri'); if (p) { p.click(); await w(800); continue; }
        await w(300); continue; }
      const rd = live('.rd');
      if (rd) { const povt = rd.querySelectorAll('.pov__tab');
        if (povt.length && !S.caseDone && S.clues.length < S.pov.povs.length) { for (let i = 0; i < povt.length; i++) { rd.querySelectorAll('.pov__tab')[i].click(); await w(100); const b = rd.querySelector('.pov__clue .b'); b && b.click(); await w(100); } const f = rd.querySelector('.pov__foot .b'); f && f.click(); await w(800); continue; }
        rd.scrollTop = 1e6; rd.dispatchEvent(new Event('scroll')); await w(600);
        if (live('.shw.on')) continue;
        const card = [...rd.querySelectorAll('.nx')].find(c => !c._st.done && !c.closest('[hidden]')); if (card) { card.click(); await w(600); continue; }
        const e = live('.endc .b'); if (e) { e.click(); await w(900); continue; } }
      await w(300); }
    out.push(GAMES[gi].name + ': fin=' + !!live('.fin,.fin2,.xdone') + ' stops=' + S.stops.filter(s => s.done).length + '/' + S.stops.length + ' case=' + S.caseDone + ' ending=' + (S.ending && S.ending.name)); }
  window.__drv = out.join('\n') + '\nerrors: ' + JSON.stringify(errs);
} catch (e) { window.__drv = 'EXC ' + e.message + ' ' + (e.stack || '').split('\n')[1]; } })(); 'ok'
