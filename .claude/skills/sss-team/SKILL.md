---
name: sss-team
description: How every SSS session works delegation-first - the main session coordinates and specialised agents (ux, builder, investigator, reviewer, tester, plugin agents) do the work, up to 4 at once. Use at the start of any task bigger than a trivial edit, when deciding which agent to brief, when an agent hands back, when an agent is idle, before merging or deploying, or when adding a new SSS agent.
---

# SSS Team Skill

## Objective
The main session is the **coordinator**. It talks with the user, turns
requests into short briefs, keeps several agents busy in parallel, reviews
what comes back, and alone merges, deploys, runs brain-sync and keeps
metrics. It builds only trivial edits itself (a typo, a one-line config, a
lesson file); those still get the tester's quick pass and a pull request
merged per standards (Git), with the reviewer optional. Conversations stay on direction; the agents do the work. Agents
get better from the shared taste file, their notebooks and the lessons.

## The roster (`.claude/agents/`, synced from sssBrain)
| Agent | Job | Writes |
|---|---|---|
| `ux` | References, 2-3 options with images, recommendation, ready-to-build spec; design library between assignments | `mockups/` and its notebook |
| `builder` | One approved step, test-first, in its own worktree | Code and tests on its branch |
| `investigator` | Bug to root cause and a failing regression test; bug hunts between assignments | Tests and scratch scripts on its own `investigate/` branch (never the fix) |
| `reviewer` | Fresh-eyes code review of a finished diff | Nothing (report only) |
| `tester` | Quick pass after each step, release pass before merges that deploy; audits between assignments | Nothing (report only) |
| `marketing` | Planned: launch copy, social, store listings (sssBrain `knowledge/agents.md`) | – |

Plugin agents, when installed: `impeccable:impeccable-finish-reviewer` (a
finished UI against its spec or comp), `impeccable:impeccable-motion-reviewer`
(timing, reduced motion), `impeccable:impeccable-asset-producer` (raster
assets from approved mocks), `nimble:nimble-researcher` and
`nimble:nimble-analyst` (web research and synthesis).

## The queue and the cap
- **At most 4 agents run at once.** Whenever one finishes, review its result
  and start the next item right away, so nobody sits idle while there is work.
- **Order:** assigned work first (what the user asked for, in the order the
  plan needs it), then each agent's proactive list (below).
- **Isolated trees.** Any agent that writes files works in its own git
  worktree and branch, or hands its writes back in its report. The
  coordinator's tree is the one the test gate, deploys and commits use; no
  agent writes there except `ux` (mockups and its notebook only).
  - Builders: `git worktree add ../<repo>-<topic> -b feature/<topic> <base>`,
    on steps that don't touch the same files.
  - Investigators, for assigned and proactive work: `git worktree add
    ../<repo>-inv-<topic> -b investigate/<topic> <base>`. They hand back the
    branch with the suite green (confirmed bugs marked `it.fails` or skipped
    with a comment). A failing test reaches `main` only together with its
    fix, unmarked.
  - The coordinator merges branches one at a time. After each merge it removes
    the worktree, deletes the branch (local, and remote where allowed) and any
    scratch clone, so only `main` and the working branch remain.
- **Agents clean up before handing back:** stop every server, watcher and
  background process they started (a leftover preview server keeps the
  agent showing as running), and say in the report that they did.
- Keep the queue in the session's task list: item, agent, base commit, status.

## UI work
`ux` researches and prepares options → the user picks (for assigned work the
coordinator may decide and say so when `preferences.md` settles it; proactive
results always go to the user) → a second `ux` brief writes `spec.md` →
`builder` implements the spec → `tester` → the Impeccable finish reviewer
checks the finished UI against the spec, when installed.

## The order every change follows
1. **Lessons** for the area (`sss-lessons`, `.sss-brain/lessons/INDEX.md`),
   passed into the brief.
2. **Build:** `builder`, with a `tester` quick pass after each step. A FAIL
   goes back to the builder with the tester's report. Bugs start with
   `investigator`; its failing test goes to the builder.
3. **Release checks in parallel:** `reviewer` on the diff and `tester` release
   pass. Fix what either finds (builder), rerun until APPROVE and PASS.
   Forward the reviewer's Medium-and-up findings to the builder the moment
   they arrive; the builder fixes them without waiting for more. **Small
   changes** (one area, a few files, no new screen) skip the agents: the
   coordinator runs the code-review skill and the test-gate release pass
   itself and ships.
4. **Merge:** the coordinator commits, pushes, opens the pull request and
   merges it pinned to the head sha (standards, Git), then checks every commit
   reached `main` (`git merge-base --is-ancestor`). Never asks the user to merge.
5. **Deploy** if the project deploys. Each change ships as soon as it passes:
   never hold finished work back to batch it, so a user demoing the app sees
   changes as they land.
6. **brain-sync** if brain files changed (lessons, preferences, skills, agents).
7. **Metrics:** record what the project keeps (agent runs, passes and fails,
   time to merge) in its brain log or metrics file.

## Handoff briefs
An agent sees only its brief. Every brief has:
- **Goal:** one or two sentences, in the user's terms.
- **Files:** the spec, plan step, files or areas to touch (or not touch).
- **Base commit** (and worktree and branch, for builders).
- **Done means:** the test, report or file that proves it.
- **Constraints:** lessons for the area, preferences that apply, what it must not do.

Agents answer in their hand-back format; read the verdict line first. They
can't call each other; pass results along, trimmed to what the next one needs.

## Proactive work: research only
Between assignments, agents prepare; nothing reaches the app or `main` until
the user picks a direction or asks.
- `ux`: the design library (`mockups/library/<area>/`, `INDEX.md`), vetted
  sites, options with a recommendation.
- `investigator`: likely bugs in the roadmap's areas, as known-failure tests
  on its own `investigate/` branch and a short report.
- `tester`: audits of the deployed or preview app, coverage gaps.
- `builder`: implementation notes for queued items (in its report), never
  unapproved builds.
- `reviewer`: on request only.
Point them at the project's roadmap or checklist (`docs/PARITY.md`, open
tasks) with a hint when you have one. Show the user the results as a
direction to pick, in a line or two, with your recommendation.

## How agents learn
- **Taste:** every agent reads `.sss-brain/preferences.md` and may propose
  additions; only the coordinator writes them, and adds the user's
  corrections that apply beyond the task.
- **Notebooks:** each agent has project notes in `docs/agents/<agent>.md`
  (what it learned here, open threads, what it would do next). Agents put a
  `Notebook update:` in their report and the coordinator writes it once, in
  its own tree; only `ux`, which works in the coordinator's tree on mockups,
  writes its own.
- **Lessons:** any report may carry a drafted lesson. Check it isn't covered
  (`lessons/INDEX.md`), write it in the `sss-lessons` format, ship it with
  the change. A failure seen twice goes into the owning agent's skill by a
  brain pull request.
- **Gaps:** a missing tool, connector or SDK goes in sssBrain's
  `knowledge/agents.md`.

## Only the coordinator
Asks the user, approves or states design decisions, commits to shared
branches, opens and merges pull requests, publishes artifacts, deploys, runs
brain-sync (for the project being worked on), keeps metrics, and writes
lessons, preferences and agents' notebooks. Proactive output
(`mockups/library/**`, `docs/agents/*.md`, investigators' reports) goes in
the coordinator's own docs-only pull request at the end of each item or the
session, never mixed into a feature pull request.

## New agents mid-session
A session only knows the agents that existed when it started. Right after
brain-sync adds or changes one, run it as `general-purpose` with "You are the
<name> agent: read `.claude/agents/<name>.md` and follow it exactly", its tool
limits stated in the prompt, and its model. New sessions get it by name (on
the "SSS projects" cloud environment the setup script copies agents to
`~/.claude/agents/`).

## Adding an agent
1. Write down the job in one sentence and what it must never do.
2. Put its knowledge in a skill (`plugins/sss-brain/skills/<name>/`) or reuse
   one, so the coordinator can do the job without the agent.
3. Add `plugins/sss-brain/agents/<name>.md`: frontmatter `name`, a specific
   `description`, the smallest `tools` list, `model`; body: start-of-run
   reading (standards, preferences, notebook, lessons), rules, between
   assignments, notebook, hand-back format.
4. Add it to the roster above and to `knowledge/agents.md`.
5. `claude plugin validate .`, the scripts' tests, pull request, merge.
