# SSS agent team Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tester, UX and builder agents in sssBrain, a team playbook skill, brain-sync support for agents, and a written capability-and-gap map per agent.

**Architecture:** Agents are Markdown files in `plugins/sss-brain/agents/`, each loading brain skills. A `sss-team` skill is the conductor's playbook. `sync-brain.sh` copies agents into `.claude/agents/`.

**Tech Stack:** Bash (sync), Markdown (agents, skills), Node + preinstalled Playwright (web check script).

**Spec:** `sssBrain/knowledge/decisions/0003-agent-team.md` (branch `brain/agent-team`), plus Part 1 of `docs/superpowers/specs/2026-12-01-tester-agent-and-polish-design.md` for the tester.

## Global Constraints

- All sssBrain work is on branch `brain/agent-team` and goes up as one pull request; no merge without the user.
- Files under `plugins/sss-brain/` work byte-for-byte in projects (`.claude/skills/...`, `.claude/agents/...`).
- `standards.md` stays under 9,500 characters; `claude plugin validate .` passes.
- No new dependencies in projects; scripts use Node and the preinstalled Playwright.
- `projects.txt` doesn't change. Plugin and marketplace names don't change.
- Every shell chain that commits runs `set -o pipefail` first.

## Review Focus

1. A project that already has its own `.claude/agents/tester.md`: the sync must stop with a clear message, not overwrite it (Task 1 test).
2. A brain agent renamed or removed: the next sync deletes the old copy (Task 1 test).
3. The web check run against a page with no overflow and no console errors reports PASS, and against one with either reports FAIL with the route and width (Task 2 test).
4. An agent's tool list naming a tool that doesn't exist in a project: the agent still loads; MCP tools are optional and say so (Task 5 review).
5. The tester asked to "fix" a failing test: its instructions forbid edits (Task 2 review).

---

### Task 1: brain-sync copies agents
**Files:** Modify `scripts/sync-brain.sh`, `README.md` (layout), `plugins/sss-brain/README`-equivalents if any. Test: `scripts/test-sync-agents.sh` (new).
- Agents: `$plugin/agents/*.md` → `$target/.claude/agents/<name>.md`. The list goes in `$target/.sss-brain/agents.txt`, and the names listed there are removed before copying.
- A same-named file that's not in `agents.txt` stops the sync with `Project already has its own agent '<name>'; rename it or the brain agent.`
- [ ] Test script: builds a temp project with a fake plugin dir and checks three cases: (a) the agent is copied and listed; (b) after renaming it in the plugin, the old copy is gone; (c) a project-owned agent of the same name makes the sync exit non-zero with that message. Run it: FAIL.
- [ ] Implement. Run: PASS. Commit `Brain: brain-sync copies agents into projects`.

### Task 2: tester agent + test-gate skill
**Files:** Create `plugins/sss-brain/agents/tester.md`, `plugins/sss-brain/skills/test-gate/SKILL.md`, `plugins/sss-brain/skills/test-gate/scripts/web-check.mjs`, `plugins/sss-brain/skills/test-gate/scripts/web-check.test.mjs`.
- `web-check.mjs <dist-dir> --routes <file|comma list> [--widths 320,390] [--port N]`: serves the dir, opens each route at each width, and records overflow (`scrollWidth > innerWidth`) and console errors. It prints one line per problem, then `web-check: PASS (<n> checks)` or `web-check: FAIL (<k> of <n>)`, and exits 0 or 1.
- [ ] Test: the `.test.mjs` builds two temp sites (one clean; one with a 600px-wide element and a `console.error`) and asserts the exit codes and that the output names the route and width. Run: FAIL. Implement. Run: PASS.
- [ ] Write `SKILL.md`:
  - quick pass and release pass;
  - known failures by stack, pointing to lesson files, never copying them;
  - the report format;
  - the drafted-lesson rule.
- [ ] Write `tester.md`:
  - model `sonnet`; tools Read, Grep, Glob, Bash, Skill;
  - loads `test-gate`, `sss-lessons`, `write-tests` (to judge tests);
  - never edits files.
- [ ] Commit `Brain: tester agent and test-gate skill`.

### Task 3: UX agent + ux-research skill
**Files:** Create `plugins/sss-brain/agents/ux.md`, `plugins/sss-brain/skills/ux-research/SKILL.md`.
- Skill steps:
  1. Brief: who it's for, what to feel, and constraints (palette, platform).
  2. Find 6–10 candidate sites: the user's references first, then Firecrawl search on awwwards, dribbble, siteinspire and godly-style galleries plus direct competitors.
  3. Vet each to a short list of 3–4 with a one-line reason each.
  4. Extract systems with Taste Engine `extract_website` or Firecrawl `branding`.
  5. Build 2–3 theme mockups as static HTML on the taste-skill kit in `mockups/<date>-<topic>/`, one page per theme, using the same content.
  6. Screenshot each at 1440 and 390.
  7. Return a comparison: what each theme is, which references fed it, the trade-offs, and a recommendation.
- The agent: model `inherit`; tools Read, Glob, Grep, Bash, Write, Skill, `mcp__Firecrawl`, `mcp__Taste_Engine`, `mcp__Figma`. Write is allowed only under `mockups/`. It publishes nothing; the conductor does.
- [ ] Write both. Check every tool and skill name against what exists in this session. Commit `Brain: UX agent and ux-research skill`.

### Task 4: builder agent
**Files:** Create `plugins/sss-brain/agents/builder.md`.
- Model `inherit`; tools Read, Edit, Write, Glob, Grep, Bash, Skill.
- Loads `app-architecture`, `write-tests`, `superpowers:test-driven-development`, plus `emil:animate` and `taste-skill` when the step is UI.
- Takes exactly one planned step and works test-first.
- Hands back: files changed, the tests it ran with their output, and anything the tester should look at.
- Never publishes, merges or pushes to shared branches.
- [ ] Write it. Commit `Brain: builder agent`.

### Task 5: sss-team playbook, capability map, standards, docs
**Files:**
- Create `plugins/sss-brain/skills/sss-team/SKILL.md` and `knowledge/agents.md`.
- Modify `plugins/sss-brain/rules/standards.md` (one line), `README.md` (agents section), `CLAUDE.md` (structure line), `.claude-plugin`/`plugin.json` version bump if the repo does that.
- `sss-team` covers:
  - the roster;
  - when to call which agent;
  - handoff formats;
  - the order UX → builder → tester quick → tester release;
  - what only the conductor does: commit, publish, merge, ask the user;
  - the learning loop;
  - how to add a future agent (the marketing template).
- `knowledge/agents.md`: per agent, the job, the skills, the plugins and MCP tools available today, and **gaps** with what would fill them. It covers tester, UX, builder, plus marketing (planned).
- [ ] Write. Check `wc -c standards.md` < 9,500. Run `claude plugin validate .` (same single warning as main). Commit `Brain: sss-team playbook and agent capability map`.

### Task 6: try it in the Lab, open the PR
- [ ] Install from the branch into the Lab: `sync-brain.sh /home/user/arenacoach-lab feature/lab-full-build <branch-sha>`. Commit and push in the Lab.
- [ ] Run the tester's release pass on the Lab, and the UX agent on a small brief (a "dashboard themes" moodboard with 2 mockups). Record the results and any new gaps in `knowledge/agents.md` and the Lab Brain log (entries + `npm run brain-log`).
- [ ] Push the branch and open the sssBrain PR with the repo's PR template headings. Don't merge.
