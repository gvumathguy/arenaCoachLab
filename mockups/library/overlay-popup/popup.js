// Renders the draft pop-up for option A, B or C (window.VARIANT), in every state and size,
// plus the placeholder game scene and the option page. ?only=frame&state=p1p1&size=l
// (&view=picks for the "Your picks" view) and ?only=scene&n=1 render one frame or scene for screenshots.
(() => {
  const P = window.POP
  const V = window.VARIANT
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const ORDER = ['W', 'U', 'B', 'R', 'G']
  const MANA_VAR = { W: 'var(--mana-w)', U: 'var(--mana-u)', B: 'var(--mana-b)', R: 'var(--mana-r)', G: 'var(--mana-g)' }
  const BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }
  const ICON = {
    chevron: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg>',
    right: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 3 7.5 6 4.5 9"/></svg>',
    left: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 3 4.5 6 7.5 9"/></svg>',
    lock: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
    back: '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="2" width="9" height="8" rx="1"/><path d="M4 7.5 7 4.5M5 4.5h2v2"/></svg>',
    close: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3 3 9"/></svg>',
    check: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5 5 9l4.5-6"/></svg>',
  }

  // ---------- the user's rule: one list on P1P1, then "Best overall" and "Best in your colours" ----------
  function lists(st) {
    const cards = st.cards.map((c) => ({ ...c, gr: grade(c.g), yours: !c.c.length || c.c.every((x) => st.yours.includes(x)) }))
    const overall = [...cards].sort((a, b) => b.g - a.g)
    const yours = overall.filter((c) => c.yours)
    return { overall, yours, total: cards.length }
  }
  const lettersOf = (yours) => yours.join('-')
  const pips = (c) => `<span class="pips" aria-hidden="true">${(c.length ? c : ['C']).map((x) => `<i class="pipdot pipdot--${x}"></i>`).join('')}</span><span class="letters">${c.length ? c.join('') : 'C'}</span>`
  // In "Best overall", every card says whether it is in your colours or adds one (letters, plus a filled or hollow square).
  const fitTag = (c, st) => (c.yours ? '<span class="fit fit--on">Yours</span>' : `<span class="fit fit--off">Adds ${c.c.filter((x) => !st.yours.includes(x)).join('')}</span>`)
  const gradeEl = (c, top, cls = '') => `<b class="grade ${top ? 'grade--top' : ''} ${cls}" aria-label="Grade ${c.gr}">${c.gr}</b>`
  const pct = (c) => `<span class="pct">${c.g.toFixed(1)}%</span>`
  const yourHead = (st) => `Best in your colours <span class="mono">${lettersOf(st.yours)}</span>`

  // ---------- shared pieces ----------
  const live = (still) => (still ? '<span class="live live--still"><i></i>Done</span>' : '<span class="live" title="Reads the log every second"><i></i>Live</span>')
  const newChip = (st) => (st.isNew ? '<span class="chip-new">New pack</span>' : '')
  // "Your colours: R 8 · W 5 · not counted 3": letters and counts, never colour alone.
  function yoursLine(st, size) {
    if (!st.pickedCount) return '<p class="yours">No picks yet: every colour is open</p>'
    const parts = ORDER.filter((k) => st.counted[k]).sort((a, b) => st.counted[b] - st.counted[a])
    const nc = st.notCounted ? `<span class="nc"> · not counted ${st.notCounted}</span>` : ''
    return `<p class="yours">Your colours: <b class="mono">${parts.map((k) => `${k} ${st.counted[k]}`).join(' · ')}</b>${parts.length === 1 && size === 'l' ? ` <span class="nc">(${st.counted[parts[0]]} pick)</span>` : ''}${nc}</p>`
  }
  function lane(st) {
    const parts = ORDER.filter((k) => st.counted[k]).sort((a, b) => st.counted[b] - st.counted[a])
    if (!parts.length) return ''
    const total = parts.reduce((a, k) => a + st.counted[k], 0)
    return `<span class="lane" aria-hidden="true">${parts.map((k) => `<i style="width:${(st.counted[k] / total) * 100}%;background:${MANA_VAR[k]}"></i>`).join('')}</span>`
  }
  function curve(st, h = 34) {
    const max = Math.max(...st.curve)
    return `<div class="curve" style="height:${h}px" role="img" aria-label="Counted picks by mana value: ${st.curve.map((n, i) => `${n} at ${i === 5 ? '6+' : i + 1}`).join(', ')}">${st.curve.map((n, i) => `<div><b style="height:${Math.max(2, (n / max) * (h - 15))}px"></b><small>${i === 5 ? '6+' : i + 1}</small></div>`).join('')}</div>`
  }
  const credit = (size) => (size === 'l' ? `<p class="credit">Ratings from <a href="#">17Lands</a> public data · ${P.set} ${P.event} · ${P.games.toLocaleString()} games · ${P.updated}</p>` : `<p class="credit">Ratings: <a href="#">17Lands</a> public data · ${P.set} · ${P.updated}</p>`)
  const more = (n, label) => `<button class="more" aria-expanded="false"><span>${label || `All ${n} cards`}</span>${ICON.chevron}</button>`
  // The collapsed "Your picks" bar: opens the picks view where cards are set aside.
  function picksBar(st, size) {
    if (!st.picks) return ''
    const aside = st.picks.find((p) => p.aside)
    const bits = [st.aside ? `${st.aside} set aside` : '', st.lateN ? `${st.lateN} late` : ''].filter(Boolean).join(' · ')
    const parts = ORDER.filter((k) => st.counted[k]).sort((a, b) => st.counted[b] - st.counted[a]).map((k) => `${k} ${st.counted[k]}`).join(' · ')
    const detail = size === 's' ? `${parts}${st.notCounted ? ` · ${st.notCounted} not counted` : ''}` : aside && !st.lateN ? `Set aside: ${esc(aside.n)}` : bits || 'Set aside throwaways'
    return `<button class="picksbar"><span>Your picks <span class="mono">${st.pickedCount}</span></span><span class="pb-d">${detail}</span>${ICON.right}</button>`
  }

  function lockBody(st, size) {
    return `<div class="lock"><h3>${ICON.lock}Pick ${st.pick}: live pick help is part of Pro</h3>
      <p>Free ranks the first pick of each pack. Pack 3, pick 1 is free again.</p>
      ${size === 'l' ? '<p>Pro ranks every pick in two lists (best overall and best in your colours) and suggests your 40.</p>' : ''}
      <a href="#">See Pro</a></div>`
  }
  function waitBody(st, size) {
    return `<div class="waitbox"><p class="w-title">Waiting for the next pack</p>
      <p class="meta">You took ${esc(st.last)}. Pick ${st.pick} shows here as soon as it reaches the log.</p></div>`
  }
  function picksSummary(st, size) {
    return `<div class="picks">${yoursLine(st, size)}${lane(st)}${st.curve && size === 'l' ? curve(st, 40) : ''}</div>`
  }
  function doneBody(st, size) {
    const basics = ORDER.filter((k) => st.basics[k])
    const ink = { W: '#1b1815', R: '#fff4f2', U: '#0b2238', B: '#17121a', G: '#0d2616' }
    return `<div class="done">
      <h2 class="d-title">Draft complete: ${st.pickedCount} cards</h2>
      <p class="meta">R-W from ${st.pickedCount - st.notCounted} counted picks: <span class="mono">${st.playables}</span> playables for <span class="mono">${st.spells}</span> slots</p>
      <div class="landctl" role="group" aria-label="Lands in your build"><button aria-label="Fewer lands">−</button><output><span class="mono">${st.lands}</span> lands · <span class="mono">${st.spells}</span> spells</output><button aria-label="More lands">+</button></div>
      <div class="split" role="img" aria-label="${basics.map((k) => `${st.basics[k]} ${BASIC[k]}`).join(', ')}">${basics.map((k) => `<div style="flex:${st.basics[k]};background:${MANA_VAR[k]};color:${ink[k]}">${st.basics[k]} ${BASIC[k]}</div>`).join('')}</div>
      ${size === 'l' ? `<p class="sub">Your 23 by mana value</p>${curve(st, 40)}` : ''}
      <div class="d-act"><button class="btn-brass">Copy for Arena</button><span class="okmsg" role="status">${size === 'l' ? 'Copied: in Arena, import it into your deck.' : 'Copied.'}</span></div>
      <button class="linkbtn">Open the full build in the Lab</button>
    </div>`
  }

  // The "Your picks" view: each pick can be set aside; late low-value picks start as "not counted".
  function picksView(st, size) {
    const row = (p) => {
      const state = p.aside ? 'is-aside' : p.late ? 'is-late' : ''
      const tag = p.aside ? '<span class="ptag">Set aside</span>' : p.late ? '<span class="ptag">Late · not counted</span>' : ''
      const btn = p.aside ? `<button class="tog" aria-pressed="true">${ICON.check}Set aside</button>` : p.late ? '<button class="tog">Count it</button>' : '<button class="tog" aria-pressed="false">Set aside</button>'
      return `<li class="prow ${state}"><div><p class="pn">${esc(p.n)} ${pips(p.c)}</p><p class="meta"><span class="mono">${p.p}</span>${tag ? ` · ${tag}` : ''}</p></div>${btn}</li>`
    }
    const shown = size === 'l' ? st.picks : st.picks.slice(0, 3)
    return `<div class="pv-hd"><button class="back" aria-label="Back to the pack">${ICON.left}Pack ${st.pack} · pick ${st.pick}</button>${live(false)}</div>
      ${yoursLine(st, size)}${lane(st)}
      <p class="sub">Your picks <span class="mono">${st.pickedCount}</span></p>
      <ul class="plist">${shown.map(row).join('')}</ul>
      ${more(st.pickedCount - shown.length, `${st.pickedCount - shown.length} earlier picks`)}
      <p class="hint">Throwaway picks? Set them aside so they don’t steer your colours.${size === 'l' ? ' Late picks graded C or lower start set aside; Count it brings one back.' : ''}</p>`
  }

  // ---------- Option A: stacked lists, each list's top pick large ----------
  const A = {
    head: (st) => `<div class="hd"><span class="where">Pack ${st.pack} · pick ${st.pick}</span>${newChip(st)}${live(st.done)}</div>`,
    hero(c, st, size, tagged) {
      const ph = size === 'l' ? 34 : 0
      return `<article class="a-hero enter" aria-label="Top pick: ${esc(c.n)}">${ph ? `<div class="ph" style="width:${ph}px;height:${Math.round(ph * 1.4)}px">card</div>` : ''}
        <div class="a-body"><h3 class="a-name">${esc(c.n)}</h3><p class="meta">${pips(c.c)}${tagged ? ` ${fitTag(c, st)}` : ''}${c.why && !(tagged && size === 's') ? ` · ${esc(c.why)}` : ''}</p></div>
        <div class="a-grade">${gradeEl(c, true, 'grade--xl')}${pct(c)}</div></article>`
    },
    row: (c, i, st, tagged) => `<li class="a-row enter enter-${Math.min(i, 3)}"><span class="a-rank mono">${i}</span>${gradeEl(c, false)}<p class="a-rn">${esc(c.n)} ${pips(c.c)}</p>${tagged ? fitTag(c, st) : pct(c)}</li>`,
    pack(st, size) {
      const L = lists(st)
      if (st.single) {
        const [h, ...r] = L.overall
        return `<section class="list"><h2 class="lh">Best cards <span class="mono">on card quality</span></h2>${A.hero(h, st, size, false)}<ol class="a-list">${r.slice(0, 2).map((c, i) => A.row(c, i + 2, st, false)).join('')}</ol></section>${more(L.total)}`
      }
      const nO = size === 'l' ? 2 : 1
      const nY = size === 'l' ? 2 : 1
      return `<section class="list"><h2 class="lh">Best overall</h2>${A.hero(L.overall[0], st, size, true)}<ol class="a-list">${L.overall.slice(1, 1 + nO).map((c, i) => A.row(c, i + 2, st, true)).join('')}</ol></section>
        <section class="list list--yours"><h2 class="lh">${yourHead(st)}</h2>${A.hero(L.yours[0], st, size, false)}<ol class="a-list">${L.yours.slice(1, 1 + nY).map((c, i) => A.row(c, i + 2, st, false)).join('')}</ol></section>`
    },
  }

  // ---------- Option B: two columns side by side (one strip on P1P1) ----------
  const B = {
    head: (st) => `<div class="hd"><span class="where">Pack ${st.pack} · pick ${st.pick}</span>${newChip(st)}${live(st.done)}</div>`,
    tile: (c, i, st, tagged) => `<article class="b-tile ${i === 0 ? 'b-tile--first' : ''} enter enter-${i + 1}"><div class="b-top"><span class="b-rank mono">${i + 1}</span>${gradeEl(c, i === 0, 'grade--l')}${pct(c)}</div><h3 class="b-name">${esc(c.n)}</h3><span class="meta">${pips(c.c)}${tagged ? ` ${fitTag(c, st)}` : ''}</span></article>`,
    pack(st, size) {
      const L = lists(st)
      if (st.single) {
        return `<section class="list"><h2 class="lh">Best cards <span class="mono">on card quality</span></h2><div class="b-strip">${L.overall.slice(0, 3).map((c, i) => B.tile(c, i, st, false)).join('')}</div>
          <ol class="b-why">${L.overall.slice(0, 3).map((c, i) => `<li><span class="b-rank mono">${i + 1}</span>${esc(c.why)}</li>`).join('')}</ol></section>${more(L.total)}`
      }
      const n = size === 'l' ? 3 : 2
      return `<div class="b-cols"><section class="list"><h2 class="lh">Best overall</h2>${L.overall.slice(0, n).map((c, i) => B.tile(c, i, st, true)).join('')}</section>
        <section class="list list--yours"><h2 class="lh">Your colours <span class="mono">${lettersOf(st.yours)}</span></h2>${L.yours.slice(0, n).map((c, i) => B.tile(c, i, st, false)).join('')}</section></div>`
    },
  }

  // ---------- Option C: pick number first, with the colour and curve tracker ----------
  const C = {
    head(st) {
      const ticks = [1, 2, 3].map((p) => `<span class="c-pack">${Array.from({ length: 14 }, (_, i) => {
        const n = i + 1
        const cls = p < st.pack || (p === st.pack && n < st.pick) ? 'is-done' : p === st.pack && n === st.pick ? (st.waiting ? 'is-next' : 'is-now') : ''
        return `<i class="${cls}"></i>`
      }).join('')}</span>`).join('')
      return `<div class="c-hd"><div class="c-pick"><b>${st.done ? 'Done' : `Pick ${st.pick}`}</b><span>${st.done ? '42 of 42' : `Pack ${st.pack} of 3`}</span></div><div class="c-right">${newChip(st)}${live(st.done)}</div></div>
        <div class="c-ticks" role="img" aria-label="Pick ${st.pick} of pack ${st.pack}">${ticks}</div>`
    },
    tracker: (st, size) => `<div class="c-track"><div class="c-tl">${yoursLine(st, size)}${st.picks ? `<button class="c-pl">Your picks${ICON.right}</button>` : ''}</div>${size === 'l' && st.curve ? `<div class="c-lc">${lane(st)}${curve(st, 26)}</div>` : lane(st)}</div>`,
    row: (c, i, st, tagged, size) => `<li class="c-row ${i === 0 ? 'c-row--top' : ''} enter enter-${Math.min(i + 1, 3)}"><span class="c-n mono">${i + 1}</span>${gradeEl(c, i === 0)}<div class="c-body"><p class="c-name">${esc(c.n)} ${pips(c.c)}</p>${i === 0 && c.why && size === 'l' ? `<p class="meta">${esc(c.why)}</p>` : ''}</div>${tagged ? fitTag(c, st) : pct(c)}</li>`,
    pack(st, size) {
      const L = lists(st)
      if (st.single) return `<section class="list"><h2 class="lh">Best cards <span class="mono">on card quality</span></h2><ol class="c-list">${L.overall.slice(0, size === 'l' ? 5 : 3).map((c, i) => C.row(c, i, st, false, size)).join('')}</ol></section>${more(L.total)}`
      const n = size === 'l' ? 3 : 2
      return `<section class="list"><h2 class="lh">Best overall</h2><ol class="c-list">${L.overall.slice(0, n).map((c, i) => C.row(c, i, st, true, size)).join('')}</ol></section>
        <section class="list list--yours"><h2 class="lh">${yourHead(st)}</h2><ol class="c-list">${L.yours.slice(0, n).map((c, i) => C.row(c, i, st, false, size)).join('')}</ol></section>`
    },
  }

  const OPT = { a: A, b: B, c: C }[V]

  // ---------- one window ----------
  function body(state, size, view) {
    const st = P.states[state]
    if (view === 'picks') return `<div class="pad stack">${picksView(st, size)}</div><div class="foot pad">${credit(size)}</div>`
    const o = OPT
    let main
    if (st.locked) main = lockBody(st, size) + (V === 'c' ? '' : picksSummary(st, size))
    else if (st.waiting) main = waitBody(st, size) + (V === 'c' ? '' : picksSummary(st, size))
    else if (st.done) main = doneBody(st, size)
    else main = o.pack(st, size) + (st.late ? `<p class="hint">${size === 'l' ? 'Late pick: what you take now won’t count toward your colours unless you count it.' : 'Late pick: it won’t count toward your colours.'}</p>` : '')
    const tracker = V === 'c' && !st.done ? C.tracker(st, size) : ''
    const active = !st.locked && !st.waiting && !st.done
    const showYours = V !== 'c' && active && !st.single && size === 'l'
    const foot = `${showYours ? yoursLine(st, size) : ''}${active && V !== 'c' ? picksBar(st, size) : ''}${credit(size)}`
    return `${st.isNew ? '<span class="newline" aria-hidden="true"></span>' : ''}<div class="pad stack">${o.head(st, size)}${tracker}${main}</div>
      <div class="foot pad">${foot}</div>`
  }
  function win(state, size, view) {
    return `<div class="win" data-state="${state}" data-size="${size}"${view ? ` data-view="${view}"` : ''}><div class="winbar"><span class="origin">arenacoach-lab.web.app</span><span class="wbtn" title="Back to tab">${ICON.back}</span><span class="wbtn" title="Close">${ICON.close}</span></div>
      <div class="pop pop--${size} v-${V}" role="region" aria-label="Draft pop-up">${body(state, size, view)}</div></div>`
  }

  // ---------- placeholder game scene (abstract: grey rectangles for a pack, no game interface) ----------
  function scene(n) {
    const left = n === 1 ? 120 : 400
    const cards = Array.from({ length: n === 1 ? 14 : 10 }, (_, i) => `<span class="card" style="left:${left + (i % 7) * 126}px;top:${200 + Math.floor(i / 7) * 176}px"></span>`).join('')
    const w = n === 1 ? win('p1p2', 'l') : win('p2p5', 's')
    const pos = n === 1 ? 'left:1040px;top:96px' : 'left:28px;top:150px'
    return `<div class="scene" role="img" aria-label="Placeholder game window with the pop-up on top">
      <span class="slab" style="left:0;right:0;top:0;height:44px;border-radius:0"></span>
      <span class="slab" style="left:${left}px;top:120px;width:300px;height:40px"></span>
      ${cards}
      <span class="slab" style="right:60px;bottom:48px;width:180px;height:52px"></span>
      <span class="tag" style="left:${left}px;top:580px">Game window: placeholder (grey cards stand for a pack; no game interface drawn)</span>
      <div style="position:absolute;${pos}">${w}</div></div>`
  }

  // ---------- page ----------
  const STATES = [
    ['p1p1', 'Pack 1, pick 1: one list on card quality', 'No colours yet, so the pop-up shows one list, Best cards, ranked on card quality alone (17Lands win rate when drawn). The petrol line sweeps across once when a pack arrives; the “New pack” chip stays until the pick is made.'],
    ['p1p2', 'Pack 1, pick 2: two lists after a red first pick', 'The first pick was red, so Best overall shows the strongest cards in any colour (each says “Yours” or which colour it adds) and Best in your colours shows the best for staying mono-red.'],
    ['p2p5', 'Pack 2, pick 5: both lists, with a set-aside card', 'Your colours are R 8 · W 5 from the picks that count: the blue card set aside and two late picks are left out. The third frame is the Your picks view where a card is set aside.', true],
    ['late', 'Pack 2, pick 12: late picks flagged and ignored', 'Late low-value picks (proposed: from pick 10, graded C or lower) start as “Late · not counted”, so end-of-pack throwaways don’t pull your colours. Count it brings one back.', true],
    ['wait', 'Waiting for the next pack', 'The pick is made; the window says what you took and that it is still reading the log.'],
    ['done', 'Draft finished: the land plan', 'The Lab’s land plan from the counted picks: 17 lands to start (12 to 20), playables against slots, basics split by colour symbols, Copy for Arena.'],
    ['lock', 'Free plan: a lock on pick 5', 'The free plan ranks pick 1 of each pack (FREE.overlayPicks). Later picks show a quiet lock with what Pro adds and when the next free pick comes.'],
  ]
  function page() {
    const meta = window.OPTION
    document.body.innerHTML = `<header class="topbar"><span class="brand">Arena Coach <em>LAB</em></span><span class="mocknote">Draft pop-up · option ${V.toUpperCase()}</span><button class="themebtn" onclick="toggleTheme()">Light / dark</button></header>
      <main class="page">
        <h1>Draft pop-up ${V.toUpperCase()}: ${meta.name}</h1>
        <p class="lede">${meta.lede}</p>
        <p class="note">A small always-on-top window opened from the Lab (Document Picture-in-Picture). Content sizes 360×560 and 300×420; the thin bar on top is the browser’s own, drawn here as a grey placeholder. Demo data, invented card names, grey placeholders for card images.</p>
        <h2>Over the game</h2>
        <p class="note">A neutral placeholder scene (grey rectangles for a pack). The player drags the window where it covers nothing they need; the page cannot place it.</p>
        <div class="scenewrap">${scene(1)}</div>
        <p class="note" style="margin-top:14px">Compact size on the other side, mid-draft.</p>
        <div class="scenewrap">${scene(2)}</div>
        ${STATES.map(([s, h, n, picks]) => `<h2>${h}</h2><p class="note">${n}</p>
          <div class="row"><figure>${win(s, 'l')}<figcaption>360 × 560</figcaption></figure><figure>${win(s, 's')}<figcaption>300 × 420</figcaption></figure>${picks ? `<figure>${win(s, 'l', 'picks')}<figcaption>Your picks view, 360 × 560</figcaption></figure>` : ''}${s === 'p1p1' ? '<figure><button class="replay" onclick="replayNew()">Replay “new pack”</button></figure>' : ''}</div>`).join('')}
        <h2>Motion</h2><ul class="motion">${meta.motion.map((m) => `<li>${m}</li>`).join('')}</ul>
        <p class="fan">Sketches for comparison, not final artwork. Card ratings in the real overlay come from 17Lands public data (CC BY 4.0), credited on screen. Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</p>
      </main>`
    fitScenes()
    addEventListener('resize', fitScenes)
  }
  function fitScenes() {
    document.querySelectorAll('.scenewrap').forEach((w) => {
      const s = Math.min(1, w.clientWidth / 1440)
      w.querySelector('.scene').style.transform = `scale(${s})`
      w.style.height = `${810 * s}px`
    })
  }
  window.replayNew = () => {
    document.querySelectorAll('.win[data-state="p1p1"] .pop').forEach((el) => {
      el.querySelectorAll('.newline, .enter').forEach((n) => { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = '' })
    })
  }
  window.toggleTheme = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light' }

  const q = new URLSearchParams(location.search)
  addEventListener('DOMContentLoaded', () => {
    if (q.get('theme')) document.documentElement.dataset.theme = q.get('theme')
    if (q.get('only') === 'frame') { document.body.className = 'only'; document.body.innerHTML = win(q.get('state'), q.get('size'), q.get('view')) }
    else if (q.get('only') === 'scene') { document.body.className = 'only'; document.body.innerHTML = scene(Number(q.get('n'))) }
    else page()
  })
})()
