import { mulberry32 } from '../rand'

// Invented card-name parts. No real Magic card names.
const ADJ = ['Ashen', 'Brass', 'Cinder', 'Dusk', 'Ember', 'Frost', 'Gilded', 'Hollow', 'Iron', 'Jade', 'Kindled', 'Lantern', 'Moss', 'Night', 'Opal', 'Pale', 'Quiet', 'Rust', 'Salt', 'Thorn', 'Umber', 'Vale', 'Wild', 'Amber', 'Bramble', 'Copper', 'Drift', 'Fallow', 'Grim', 'Harbor', 'Lumen', 'Marrow', 'Riven', 'Silt', 'Storm', 'Tide', 'Verdant', 'Willow']
const NOUN = ['Adept', 'Bulwark', 'Courier', 'Drake', 'Envoy', 'Familiar', 'Gale', 'Herald', 'Invoker', 'Jackal', 'Keeper', 'Lancer', 'Mender', 'Nomad', 'Oracle', 'Prowler', 'Reckoning', 'Sentry', 'Tinker', 'Usurper', 'Vanguard', 'Warden', 'Accord', 'Blessing', 'Charm', 'Decree', 'Edict', 'Feast', 'Gambit', 'Hex', 'Insight', 'Jolt', 'Lure', 'Mirage', 'Pact', 'Rally', 'Snare', 'Tribute', 'Volley', 'Whisper']

/** `count` distinct invented names, stable for a given seed. */
export function inventNames(seed: number, count: number, avoid: ReadonlySet<string> = new Set()): string[] {
  const rand = mulberry32(seed)
  const out = new Set<string>()
  let guard = 0
  while (out.size < count && guard++ < 10_000) {
    const name = `${ADJ[Math.floor(rand() * ADJ.length)]} ${NOUN[Math.floor(rand() * NOUN.length)]}`
    if (!avoid.has(name)) out.add(name)
  }
  return [...out]
}
