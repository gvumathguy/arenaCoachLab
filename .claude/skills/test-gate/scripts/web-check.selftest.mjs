// Checks web-check.mjs on two throwaway sites: one clean, one that overflows a
// phone screen and logs a console error. Run: node web-check.selftest.mjs
// (Named .selftest, not .test: projects that run Vitest or Jest would pick up a
// .test file as a suite and fail on it; lessons/testing-selftests-outside-runner-globs.md.)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const script = join(dirname(fileURLToPath(import.meta.url)), 'web-check.mjs')
const site = (body) => {
  const dir = mkdtempSync(join(tmpdir(), 'web-check-'))
  writeFileSync(join(dir, 'index.html'), `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0">${body}</body>`)
  return dir
}
// Run from inside the site, which has its own index.html: a route must never be read as a routes file.
const run = (dir) => {
  try {
    return { code: 0, out: execFileSync('node', [script, dir, '--routes', 'index.html', '--widths', '320,390'], { encoding: 'utf8', cwd: dir }) }
  } catch (e) {
    return { code: e.status, out: `${e.stdout}${e.stderr}` }
  }
}

const clean = run(site('<p>Hello</p>'))
assert.equal(clean.code, 0, clean.out)
assert.match(clean.out, /web-check: PASS \(2 checks\)/)

const bad = run(site('<div style="width:600px">wide</div><script>console.error("boom")</script>'))
assert.equal(bad.code, 1, bad.out)
assert.match(bad.out, /overflow .*index\.html.* 320px/)
assert.match(bad.out, /console .*index\.html.*boom/)
assert.match(bad.out, /web-check: FAIL/)

console.log('web-check.selftest: PASS')
