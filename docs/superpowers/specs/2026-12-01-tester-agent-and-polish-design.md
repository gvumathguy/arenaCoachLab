# Tester agent (in sssBrain) + Lab palette, cards and theme toggle: design

Date: 2026-12-01
Status: Part 2 approved 2026-12-01 and built first; Part 1 (tester agent) deferred by the user to a later session, design kept as written
Builds on: `2026-12-01-lab-polish-design.md`

## Part 1: The tester agent

### Intent

The user plans several SSS agents; the tester is the first. It has
specialized, focused testing knowledge and learns from everything that has
broken before, in any project. While code is being built it quickly spots
errors before the building continues, and it checks again before any
deployment. The Lab is where it starts; the brain carries it to every SSS
project and is where it keeps learning.

### Goals

- **A tester agent** (`plugins/sss-brain/agents/tester.md`): short
  definition of who it is: its job, read-only tools, a quick model. It never
  edits product code.
- **A `test-gate` skill** (`plugins/sss-brain/skills/test-gate/`) holding
  what it knows how to do, usable by the agent or by the main session:
  - **Quick pass,** after each build step: find what changed; run the tests for
    that area, the typecheck or analyzer, and every known-failure check that
    matches the area. Aim: a few minutes.
  - **Release pass,** before any deploy or publish: full suite, production
    build, and the stack's release checks. Web: phone overflow at 320 and 390px,
    console errors, reduced motion, the taste-skill gate when there's a landing
    page. Flutter: analyze, tests, the `release-prep` checklist.
  - **Known failures by stack,** drawn from the brain's lessons, each with the
    check that catches it.
  - **Runnable scripts** for checks done by hand today, starting with a web
    check (serve a build, open given routes at given widths, report sideways
    overflow and console errors).
  - **Report format:** PASS or FAIL per check; for each failure, what broke,
    how to reproduce it, and the lesson it matches or "new".
- **Learning loop:**
  - A failure with no matching lesson is reported as "new" with a drafted lesson.
  - The main session writes that lesson in the project's `.sss-brain/lessons/`,
    and brain-sync carries it to sssBrain.
  - A failure seen twice (two projects or two times) is promoted into the
    skill's known-failures list, by a brain pull request.
- **Delivery to projects:** brain-sync copies brain agents into each project's
  `.claude/agents/`, tracked in `.sss-brain/manifest.txt` so renamed or deleted
  agents go away, the same way skills work today.
- **One standards line:** run the tester's quick pass after each build step
  and its release pass before any deploy or publish.
- **In the Lab:** I call the tester after each plan task and before each
  publish, and its hits go in the Brain log.

### Non-goals

- Automatic hooks that run checks by themselves (approach C; a later add-on).
- The other future agents.
- Rewriting `write-tests` (the tester runs and judges tests; writing them stays with that skill).

### Anti-goals

- A tester that changes product code, or "fixes" a test to make it pass.
- A pass slow enough that it gets skipped.
- Findings that say "looks fine" without the command and its output.
- Lessons duplicated between the skill and `lessons/`: the skill points at lessons; it doesn't copy them.

### Constraints

- Files under `plugins/sss-brain/` are copied byte-for-byte; paths must work
  in projects (`.claude/skills/test-gate/scripts/...`).
- Keep `standards.md` under 9,500 characters (7,537 now).
- Plugin and marketplace names don't change. Run `claude plugin validate .`.
- sssBrain changes go by pull request; `projects.txt` doesn't change.
- Scripts use only what projects already have (Node, the preinstalled
  Playwright); no new dependencies.

### Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | One agent file that reads the lessons and runs checks | Simplest; checks live as prose only one agent can use | Rejected |
| B | Agent (who) + `test-gate` skill with checklist and scripts (what it can do) + lessons (what it learned) | Two pieces to keep in step | **Picked by the user** |
| C | Hooks that run checks automatically, no agent | Fast and can't be skipped; no judgment or learning | Later add-on |

### My calls (correct any of these)

- **Model:** the agent runs on Sonnet for speed and cost; the release pass may
  ask for the most capable model when a deploy is on the line.
- **Read-only:** the agent has Read, Grep, Glob and Bash (to run tests and
  scripts) but no Edit or Write; it drafts lessons in its report and the main
  session writes them.
- **Try before merge:** after the sssBrain PR is up, I install the brain from
  that branch into the Lab with `sync-brain.sh` and use the tester on Part 2,
  so the PR shows it working. The merge stays your call.
- **First known-failures list:** built from today's lessons. Web: hidden table
  height, class-name collisions, pipes hiding failures, static hosting routes,
  cache headers, raw markdown in rendered text. Flutter and Firebase: the
  existing lessons by topic.

## Part 2: Lab palette, cards and theme toggle

### Goals

1. **Replace espresso** with colors that sit with the muted blues:
   - **Petrol `#4f8f9a`** (muted teal) as the second color, and the Lab group's color.
   - **Brass `#d4b06a`** in place of crema, matching the logo's gold arrow
     (Formats group, meters, the "Lab" tag, the logo edge).
   - **Card surfaces** back to cool blue-black (`#161b21` / `#1f262e`), keeping the stronger card edges.
   - **Light theme:** petrol and brass darkened to pass contrast.
   - Chart colors and contrast re-checked.
2. **Clickable vs info cards.**
   - Linked cards get a small corner arrow, a pointer cursor, a slight lift
     with an edge in the section color on hover, and a small press-down.
   - Info cards stay flat with no hover.
   - A test makes every linked card carry the clickable style.
3. **Theme toggle:** a moon in dark mode and a sun in light mode.
   - The icons crossfade with a small rotation (about 200ms); under reduced motion it's a plain swap.
   - The label stays "Switch to light/dark theme".

### Non-goals

- New screens or data.
- Changing WUBRG shades or chart series unless a check fails.

## Left to the builder

- The exact checklist wording and script options.
- The arrow icon, the hover lift amount, and the sun and moon drawings.
- The light-theme hex values, within contrast.
