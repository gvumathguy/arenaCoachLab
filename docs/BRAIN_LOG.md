# sssBrain log

Every point where the SSS brain (sssBrain @ b79b6d6) came into play while
building the Lab. Verdicts: **helped**, **conflicted**, **missing**, **n/a**.

| # | When | Brain part | What happened | Verdict | Proposed change |
|---|---|---|---|---|---|
| 1 | Setup | `standards.md` intro | Says SSS builds Flutter apps; nothing on web-only or React projects, so most sections (Flutter, Firebase, ads, store builds) don't apply and there's no guidance for what does. | missing | Add a short "Other stacks" pointer in standards to a web skill or lesson. |
| 2 | Setup | `new-project` skill | Entirely Flutter (bundle IDs, iOS/Android baseline, flutterfire). Step 3 (team files) and step 10 (one real test, git on main, decision record) carried over fine. | conflicted | Make the skill branch on stack; keep steps 3, 8, 10 stack-neutral. |
| 3 | Setup | `scripts/sync-brain.sh` | Worked first try on a non-SSS-org repo; clear output. | helped | — |
| 4 | Setup | `sync-brain.sh` forward workflow | Installs `sss-brain-forward.yml` unconditionally. For a personal/test repo that should never push to sssBrain automatically, it had to be deleted by hand. | missing | Add a `--no-forward` flag, or document removing it for test repos. |
| 5 | Setup | `templates/CLAUDE.md` | Flutter-only placeholders, and its Conventions text says the brain loads "through the sss-brain plugin enabled in `.claude/settings.json`", but sync-brain removes the plugin entries and uses a hook instead. | conflicted | Fix the Conventions line to match the hook; make Stack/Commands stack-neutral. |
| 6 | Setup | `templates/gitignore` | Secrets block was useful as-is; the rest is Flutter/Android/iOS noise for a web app. | helped | Split secrets from platform sections so web projects can take only the first. |
| 7 | Setup | `templates/PULL_REQUEST.md` | Stack-neutral; used unchanged. | helped | — |
| 8 | Services | `app-architecture` "Adding a service" | Abstract + fake + one container + "widgets never call the backend" translated cleanly to TS interfaces + React context. "Streams for live data, futures for actions" mapped to `subscribe` + promises with `useSyncExternalStore`. | helped | Note the React translation in a web section of the skill. |
| 9 | Services | `app-architecture` layout | `core/` + `features/` and "pure logic has no Flutter imports" carried over as "no React imports in `core/`" (only `appServices.tsx` touches React). | helped | Same. |
| 10 | Landing | whole brain | Nothing in the brain covers marketing or landing pages, web copy, or design quality; taste-skill carried all of it (its own gate, copy lint, layout checks). No conflict, but SSS apps do ship web pages (`sssWebsite` is in projects.txt). | missing | A short lesson pointing web/landing work at taste-skill + its gate, and noting the "kit in public/kit, not public/assets" Vite collision. |
| 11 | Landing | `standards.md` "Tests" | "Report tests as passing only after running them" and "every bug fix gets a test that fails without it" pushed a markup test for a static page (links, h1, Fan Content notice), proven by breaking a link first. | helped | — |
| 12 | Review | `code-review` skill | Generic steps (purpose, architecture, security, error handling, duplication, tests) applied. About 80% of the SSS-specific checks are Flutter/Firebase/ads/store and didn't apply. The Flutter item "never notify listeners during teardown / setState after dispose" translated to React and pointed at the real bug found: a ref written during render (StrictMode double render reversed back-navigation slides). | helped | Add a short "web/React" block of checks: no ref/state writes during render, effect cleanup, `useSyncExternalStore` for service data, reduced motion, CSS custom properties not overriding global tokens (a real bug here: per-deck color overrode `--accent`). |
| 13 | Review | `standards.md` "Every bug fix gets a test that fails without it" | Followed for the direction bug (StrictMode `renderHook` test RED first) and the 48/45-card fixture bug (deck-size test RED first). | helped | — |
| 14 | PR | `brain-update` skill | Says brain changes push straight to `main` with "no review step". The user wanted brain changes reviewed first, so they went to a branch and a pull request. | conflicted | Raised as a question in the PR: offer a PR path for larger brain changes. |

**Result:** [schroederssoftwaresolutionsllc/sssBrain#3](https://github.com/schroederssoftwaresolutionsllc/sssBrain/pull/3) covers entries 1, 2, 4, 5, 6, 8, 9, 10 and 12 (not merged, not synced).
