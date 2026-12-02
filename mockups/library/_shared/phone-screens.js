// Screen builders for the phone-layout options. Same content in every option; each option picks
// a bar style, a dashboard treatment, a Coach composer placement and a More pattern.
// Needs phone-data.js (and coach-data.js for the Coach screen).
;(function () {
  const D = window.DASH, I = window.icon

  window.bar = (active, more = false) => `<nav class="pbar" aria-label="Sections">${
    window.NAV.filter((n) => n.phone === 'bar').map((n) => `<a href="#" class="pbar__i ${n.id === active ? 'is-on' : ''}" ${n.id === active ? 'aria-current="page"' : ''}><span class="pbar__ic">${I(n.icon, 22)}</span><span class="pbar__l">${n.label}</span></a>`).join('')
  }<button type="button" class="pbar__i ${more ? 'is-on' : ''}" aria-expanded="${more}"><span class="pbar__ic">${I('more', 22)}</span><span class="pbar__l">More</span></button></nav>`

  window.spark = (vals, w = 120, h = 36) => {
    const min = Math.min(...vals) - 2, max = Math.max(...vals) + 2
    const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${h - ((v - min) / (max - min)) * h}`).join(' ')
    const [lx, ly] = pts.split(' ').pop().split(',')
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-label="Weekly win rate, last 8 weeks: ${vals.join(', ')}%" role="img"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${lx}" cy="${ly}" r="3" fill="currentColor"/></svg>`
  }

  const top = (t, s) => `<div class="scr-top"><div><div class="t">${t}</div><div class="s">${s}</div></div><span class="demo-tag">Demo data</span></div>`
  const recent = () => `<h3 class="blk-h">Recent matches</h3><ul class="recent">${D.recent.map((m) => `<li><span class="res res--${m.res}">${m.res === 'W' ? 'Won' : 'Lost'}</span><span class="r-main"><b>${m.score} vs ${m.opp}</b><span>${m.deck} · ${m.when}</span></span>${m.flags ? `<span class="flagct"><i class="sq"></i>${m.flags} flag${m.flags > 1 ? 's' : ''}</span>` : ''}</li>`).join('')}</ul>`

  // A: headline card, 2x2 tiles, matchup rows with a bar.
  window.dashTiles = () => `${top('Dashboard', D.scope)}
    <div class="hero card"><div><div class="lbl">${D.headline.label}</div><div class="big num">${D.headline.value}</div><div class="sub">${D.headline.sub}</div></div><div class="hero__r">${window.spark(D.trend)}<div class="delta">${D.headline.delta}</div></div></div>
    <div class="tiles">${D.tiles.map((t) => `<div class="tile card"><div class="lbl">${t.label}</div><div class="val">${t.value}</div><div class="sub">${t.sub}</div></div>`).join('')}</div>
    <h3 class="blk-h">Matchups</h3><ul class="mrows">${D.matchups.map((m) => `<li><span class="mr-n">${window.pips(m.colors)} ${m.opp}</span><span class="mr-v num">${m.rec}</span><span class="mr-bar" aria-hidden="true"><i style="width:${m.wr}%"></i></span><span class="mr-p num">${m.wr}%</span></li>`).join('')}</ul>
    ${recent()}`

  // B: one hero number, then ledger rows (label left, value right).
  window.dashLedger = () => `${top('Dashboard', D.scope)}
    <div class="lhero"><div class="lbl">${D.headline.label}</div><div class="lhero__row"><span class="big num">${D.headline.value}</span>${window.spark(D.trend, 140, 40)}</div><div class="sub">${D.headline.sub} · <span class="up">${D.headline.delta}</span></div></div>
    <dl class="ledger">${D.tiles.map((t) => `<div><dt>${t.label}</dt><dd><b>${t.value}</b><span>${t.sub}</span></dd></div>`).join('')}</dl>
    <h3 class="blk-h">Matchups</h3><dl class="ledger">${D.matchups.map((m) => `<div><dt>${window.pips(m.colors)} ${m.opp}</dt><dd><b class="num">${m.rec}</b><span class="num">${m.wr}% · ${m.games} games</span></dd></div>`).join('')}</dl>
    ${recent()}`

  // C: a strip of three figures and a matchup table with a sticky first column.
  window.dashTable = () => `${top('Dashboard', D.scope)}
    <div class="strip card"><div><div class="lbl">Win rate</div><div class="val num">${D.headline.value}</div><div class="sub">${D.headline.sub.split(' in ')[0]}</div></div><div><div class="lbl">Rank</div><div class="val">Plat 2</div><div class="sub">3 pips to go</div></div><div><div class="lbl">This week</div><div class="val num">6–3</div><div class="sub">9 matches</div></div></div>
    <h3 class="blk-h">Matchups <span class="hint">Swipe the table for play / draw</span></h3>
    <div class="tscroll card" tabindex="0" role="region" aria-label="Matchups table"><table class="mt"><thead><tr><th scope="col">Opponent</th><th scope="col">Record</th><th scope="col">Win</th><th scope="col">On play</th><th scope="col">On draw</th><th scope="col">Games</th></tr></thead><tbody>${D.matchups.map((m) => `<tr><th scope="row">${window.pips(m.colors)} ${m.opp}</th><td class="num">${m.rec}</td><td class="num">${m.wr}%</td><td class="num">${m.play}</td><td class="num">${m.draw}</td><td class="num">${m.games}</td></tr>`).join('')}</tbody></table></div>
    ${recent()}`

  // The Coach on a phone: a short thread, the scope, and the composer near the bottom.
  window.coachScreen = (opts = {}) => {
    const C = window.COACH
    return `${top('Coach', 'Asks left this week: 3 of 5')}
    <div class="c-q">${C.question}</div>
    <div class="c-a"><div class="c-who">${I('coach', 16)} Coach · <span>Used: ${C.scope.all}</span></div><p>${C.answer[0]}</p><p class="c-cite"><span class="sq sq--o"></span> Dec 1 · Turn 5 · Tidal Purge took three creatures</p><p class="c-cite"><span class="sq"></span> Dec 1 · Turn 4 · Cinder Volley left in hand</p></div>
    ${opts.composer || ''}`
  }
  window.composer = (cls = '') => `<form class="composer ${cls}" onsubmit="return false"><div class="ctx"><span class="chip">${I('analysis', 14)} All your games · 68</span><button type="button" class="chip chip--ghost">Change</button></div><div class="cbox"><input aria-label="Ask the Coach" placeholder="Ask the Coach"><button class="send" aria-label="Send">${I('send', 18, 2)}</button></div></form>`

  // Behind the More sheet: the Analysis screen, dimmed.
  window.analysisBehind = () => `${top('Analysis', 'Ember Rush · 23 games')}<div class="tiles">${D.tiles.map((t) => `<div class="tile card"><div class="lbl">${t.label}</div><div class="val">${t.value}</div></div>`).join('')}</div>${recent()}`

  const moreItems = (g) => window.NAV.filter((n) => n.phone === 'more' && n.group === g)
  const groups = () => window.NAV_GROUPS.filter((g) => moreItems(g.id).length)

  // A: a sheet of grouped rows with a one-line description each.
  window.sheetRows = () => `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="More sections"><div class="grip" aria-hidden="true"></div><div class="sheet__head"><h3>More</h3><button class="x" aria-label="Close">${I('close', 18)}</button></div>${groups().map((g) => `<h4 class="sg-h" style="--grp:var(--grp-${g.id})">${g.label}</h4><ul class="srows">${moreItems(g.id).map((n) => `<li><a href="#" style="--grp:var(--grp-${g.id})"><span class="si">${I(n.icon, 20)}</span><span class="st"><b>${n.label}</b><span>${n.desc}</span></span>${I('arrow', 16)}</a></li>`).join('')}</ul>`).join('')}</div>`

  // B: More as its own screen: account first, then the groups as plain rows.
  window.morePage = () => `${top('More', 'Everything not in the bar')}<a href="#" class="acct card"><span class="av">AC</span><span class="st"><b>Your account</b><span>Free plan · demo data on</span></span>${I('arrow', 16)}</a>${groups().map((g) => `<h4 class="sg-h" style="--grp:var(--grp-${g.id})">${g.label}</h4><ul class="prow card">${moreItems(g.id).map((n) => `<li><a href="#" style="--grp:var(--grp-${g.id})"><span class="si">${I(n.icon, 20)}</span><b>${n.label}</b>${I('arrow', 16)}</a></li>`).join('')}</ul>`).join('')}`

  // C: today's 3-column grid sheet, with group headings.
  window.sheetGrid = () => `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="More sections"><div class="grip" aria-hidden="true"></div>${groups().map((g) => `<h4 class="sg-h" style="--grp:var(--grp-${g.id})">${g.label}</h4><ul class="sgrid">${moreItems(g.id).map((n) => `<li><a href="#" style="--grp:var(--grp-${g.id})">${I(n.icon, 22)}<span>${n.label}</span></a></li>`).join('')}</ul>`).join('')}</div>`
})()
