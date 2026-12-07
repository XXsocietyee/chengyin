/* gameskin.js — one small corner badge per game kind (see gameskin.css). No game logic is touched:
   the shells are wrapped only to tag the card with its kind and add the badge; the badge is re-added if a game
   rebuilds its card (branch clears the box). */
(function () {
  const svg = d => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>${d}</svg>`)}")`;
  const IC = {
    qa: svg("<path d='M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'/>"),
    reason: svg("<circle cx='5' cy='6' r='3'/><circle cx='19' cy='6' r='3'/><circle cx='12' cy='19' r='3'/><path d='M6 7l6 11 6-11' fill='none' stroke='#000' stroke-width='2.2'/>"),
    play: svg("<rect x='2' y='2' width='9' height='9' rx='2.5'/><rect x='13' y='2' width='9' height='9' rx='2.5' opacity='.45'/><rect x='2' y='13' width='9' height='9' rx='2.5' opacity='.45'/><rect x='13' y='13' width='9' height='9' rx='2.5'/>"),
    challenge: svg("<path d='M13.5 1L4 14h7l-1.5 9L20 10h-7z'/>"),
    luck: svg("<path fill-rule='evenodd' d='M5 2h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm2.5 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm9 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'/>"),
    scan: svg("<path d='M2 2h7v3H5v4H2zM15 2h7v7h-3V5h-4zM2 15h3v4h4v3H2zM19 15h3v7h-7v-3h4z'/><rect x='8' y='8' width='8' height='8' rx='1.5'/>"),
  };
  const KIND = {};
  [['qa', 'qaPick qaText music musiccorner hangman branch accusation blindTaste'], ['reason', 'sort match classify barter compare'],
   ['play', 'estimate pricePair hidden predict random profile note mixer objectCard bingo album diyname silentorder'],
   ['challenge', 'steps react shake quiet compass shout countdown stopwatch photoCheck qaShot check d20 typeIn dailySign slowtask'],
   ['luck', 'coin dice'], ['scan', 'scan']].forEach(([k, l]) => l.split(' ').forEach(x => { KIND[x] = k; }));
  const kindOf = key => KIND[key] || 'play';
  const badge = kind => { const b = document.createElement('span'); b.className = 'gk__ic'; b.setAttribute('aria-hidden', 'true'); const i = document.createElement('i'); i.style.setProperty('--ic', IC[kind]); b.append(i); return b; };
  const dress = (box, key) => {
    if (!box || box.dataset.gk) return; const kind = kindOf(key); box.dataset.gk = kind; box.dataset.kit = key;
    const put = () => { if (!box.querySelector(':scope>.gk__ic')) box.prepend(badge(kind)); };
    put(); new MutationObserver(put).observe(box, {childList: true});
  };
  // the shells are global function declarations, so rebinding them reaches every caller (playGame, tryGame, playStop)
  try {
    if (typeof inlineShell === 'function') { const f = inlineShell; inlineShell = function (key) { const r = f.apply(this, arguments); try { dress(r, key); } catch (e) {} return r; }; }
    if (typeof fullShell === 'function') { const f = fullShell; fullShell = function (key) { const r = f.apply(this, arguments); try { dress(r && r.querySelector('.gk'), key); r && (r.dataset.gk = kindOf(key)); } catch (e) {} return r; }; }
    if (typeof popShell === 'function') { const f = popShell; popShell = function (key) { const r = f.apply(this, arguments); try { dress(r && r.querySelector('.gk'), key); } catch (e) {} return r; }; }
    if (typeof entryCard === 'function') { const f = entryCard; entryCard = function (key) { const r = f.apply(this, arguments);
      try { const i = r.querySelector('.gentry__i'); if (i) { i.classList.add('has-ic'); i.append(badge(kindOf(key))); } r.dataset.gk = kindOf(key); } catch (e) {} return r; }; }
  } catch (e) {}
})();
