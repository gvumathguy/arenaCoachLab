// Builders for the "ways into the Coach" mockups: a flagged turn on the match page, the deck header,
// and the Coach receiving that context. Needs match-data.js, coach-data.js and phone-data.js.
;(function () {
  const M = window.MATCH, C = window.COACH, I = window.icon
  const t4 = M.turns.find((t) => t.t === 4)

  window.ASK = {
    turn: {
      label: 'Turn 4', where: 'Dec 1 · Game 1 vs Dimir Control', chip: 'Turn 4 · Dec 1 vs Dimir',
      state: 'Life 20–15 · board 1–1 · hand 5–5',
      starters: ['Should I have cast Cinder Volley here?', 'What would they have done next?', 'How do I spot this next time?'],
      q: 'Should I have cast Cinder Volley here?',
      a: 'Yes. Mistfold Sentry was their only blocker, and Cinder Volley on it keeps Ashpath Scout attacking for 2 a turn. Holding it saved nothing: you cast it on turn 8 for 2 to their face, one turn before you lost.',
      used: 'Dec 1 · Game 1 · turns 1–8 · Ember Rush list',
      cites: [{ tag: 'flag', what: 'Turn 4 · Cinder Volley castable, Sentry their only blocker' }, { tag: 'note', what: 'Turn 8 · Cinder Volley to their face for 2' }],
    },
    deck: {
      label: C.deck.name, where: `${C.deck.format} · ${C.deck.record} · ${C.deck.wr} · ${C.deck.games} games`, chip: 'Ember Rush · 23 games',
      starters: C.suggestions.deck,
      q: 'Is 23 lands right for this curve?',
      a: 'Try 22. Nineteen of your spells cost one or two, and you drew five or more lands in 5 of your 9 losses. Cut a Plains: you are short on white sources less often than you flood.',
      used: 'Ember Rush list · 23 games',
      cites: [{ tag: 'note', what: 'Flooded in 5 of 9 losses (5+ lands drawn by turn 6)' }, { tag: 'note', what: 'Missed a white source in 1 game' }],
    },
  }
  const A = window.ASK
  const sq = (tag) => tag === 'flag' ? '<span class="sq"></span>' : tag === 'swing' ? '<span class="sq sq--o"></span>' : '<span class="sq sq--n"></span>'

  // The flagged turn as the match page shows it (rail row), with a slot for the entry point.
  window.turnRow = (entry = '', on = false) => `<article class="turn card ${on ? 'is-ctx' : ''}">
    <header class="turn__h"><h3>Turn 4</h3><span class="num life">Life ${t4.l[0]}–${t4.l[1]}</span></header>
    <div class="turn__cols"><div><div class="who">You</div><ul>${t4.you.map((x) => `<li>${x}</li>`).join('')}</ul></div><div><div class="who">Them</div><ul>${t4.them.map((x) => `<li>${x}</li>`).join('')}</ul></div></div>
    <div class="flag"><div class="flag__t">${sq('flag')} <b>Play flag</b></div><p>${t4.note}</p>${entry}</div>
  </article>`
  window.turnNext = () => `<article class="turn card turn--dim"><header class="turn__h"><h3>Turn 5</h3><span class="num life">Life 18–15</span></header><div class="flag flag--swing"><div class="flag__t">${sq('swing')} <b>Big swing</b></div><p>${M.turns[4].note}</p></div></article>`

  // The deck page header, with a slot for the entry point.
  window.deckHead = (entry = '', on = false) => {
    const d = C.deck, max = Math.max(...d.curve)
    return `<section class="deckh card ${on ? 'is-ctx' : ''}">
      <div class="deckh__top"><div><h3>${d.name}</h3><div class="deckh__meta">${window.pips(d.colors)} ${d.format} · ${d.lands} lands</div></div><div class="deckh__rec"><b class="num">${d.wr}</b><span>${d.record} in ${d.games} games</span></div></div>
      <div class="curve" role="img" aria-label="Mana curve: ${d.curve.join(', ')}">${d.curve.map((n, i) => `<div><i style="height:${Math.round((n / max) * 44) + 2}px"></i><span>${i === 6 ? '6+' : i}</span></div>`).join('')}</div>
      ${entry}
    </section>`
  }

  window.cites = (k) => `<ul class="cites">${A[k].cites.map((c, i) => `<li><span class="n">${i + 1}</span>${sq(c.tag)}<span>${c.what}</span></li>`).join('')}</ul>`
  window.answer = (k, extra = '') => `<div class="ans"><div class="c-who">${I('coach', 16)} Coach · <span>Used: ${A[k].used}</span></div><p>${A[k].a}</p>${window.cites(k)}${extra}<p class="useful">Answers can be wrong. <a href="#">Was this useful?</a></p></div>`
  window.starters = (k) => `<div class="starters">${A[k].starters.filter((s) => s !== A[k].q).map((s) => `<button type="button">${s}</button>`).join('')}</div>`
  window.ctxChip = (k, removable = true) => `<span class="chip">${I(k === 'turn' ? 'analysis' : 'decks', 14)} ${A[k].chip}${removable ? `<button type="button" class="chip__x" aria-label="Remove ${A[k].chip} from the question">${I('close', 12, 2)}</button>` : ''}</span>`
  window.askBox = (k, placeholder) => `<form class="cbox2" onsubmit="return false"><div class="cbox2__ctx">${window.ctxChip(k)}<span class="quota">3 of 5 asks left this week</span></div><div class="cbox2__row"><input aria-label="Ask the Coach" placeholder="${placeholder}"><button class="send" aria-label="Send">${I('send', 18, 2)}</button></div></form>`
})()
