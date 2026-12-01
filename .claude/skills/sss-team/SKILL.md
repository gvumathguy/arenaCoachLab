---
name: sss-team
description: How work moves through the SSS agents (tester, UX, builder, and later marketing) and what only the main session does. Use when a task spans design, building and testing, when deciding which agent to call, when an agent hands back a result, or when adding a new SSS agent.
---

# SSS Team Skill

## Objective
One brain, several focused agents, one conductor. Every agent reads the same
standards and lessons, does one job well, and hands back a short structured
result. The main session (the conductor) decides, commits, publishes and talks
to the user. What any agent learns becomes a lesson every agent reads next time.

## The roster (`.claude/agents/`, synced from sssBrain)
| Agent | Job | Skill it runs | Writes |
|---|---|---|---|
| `ux` | Find and vet inspiration, mock up 2-3 themes, recommend one | `ux-research` | `mockups/` only |
| `builder` | One planned step, test-first | `app-architecture`, `write-tests`, TDD | Code and tests |
| `tester` | Quick pass after each step, release pass before deploys | `test-gate` | Nothing (report only) |
| `marketing` | Planned: launch copy, social, store listings (see `knowledge/agents.md` in sssBrain) | – | – |

Plugin agents the conductor can add to the flow when installed:
`impeccable:impeccable-finish-reviewer` (a finished UI against its comp),
`impeccable:impeccable-motion-reviewer` (timing and reduced motion),
`impeccable:impeccable-asset-producer` (raster assets from approved mocks),
`nimble:nimble-researcher` and `nimble:nimble-analyst` (fast web research and synthesis).

## The flow
1. **Is the look open?** (new product, redesign, new theme) → `ux`. Show the
   user the mockups and get a pick before building screens.
2. **Plan** in the main session (superpowers brainstorming and writing-plans).
3. **For each plan step:** `builder` → `tester` quick pass. A FAIL goes back to
   `builder` with the tester's report; don't start the next step on a FAIL.
4. **Before any deploy, publish, or merge that deploys:** `tester` release pass.
   Merge and publish only on PASS (standards: Claude merges its own pull
   requests once checks pass).
5. **After:** write any drafted lessons to `.sss-brain/lessons/`, merge, and run
   brain-sync to send brain changes to sssBrain (never to other projects).

Small, clear tasks can skip agents: the conductor can run the `test-gate`
skill itself. Use an agent when a fresh, focused context helps: long builds,
independent checks, research that would flood the main context.

## Handoffs
- Give an agent everything it needs in the request: the step or brief, the
  spec path, the base commit, what "done" means. It sees nothing else.
- Agents answer in their report format (`ux-research`, the builder's hand-back,
  `test-gate`). Read the verdict line first.
- Agents can't call each other; the conductor passes results along, trimmed to what the next one needs.
- On the "SSS projects" cloud environment, the setup script copies the agents to
  `~/.claude/agents/`, so they are callable by name in every new session.
- A session only knows the agents that existed when it started. Right after
  brain-sync adds or changes one, run it as `general-purpose` with "You are the
  <name> agent: read `.claude/agents/<name>.md` and follow it exactly", the
  same tool limits stated in the prompt, and its model; new sessions get it by name.

## Only the conductor
Asks the user, approves designs, commits to shared branches, opens and merges
pull requests, publishes artifacts, deploys, runs brain-sync (for the project
being worked on), and writes
lessons into the brain.

## The learning loop
- Any report may carry a drafted lesson. The conductor checks it isn't already
  covered (`lessons/INDEX.md`), writes it with the `sss-lessons` format, and
  ships it with the change.
- A failure seen twice (two projects or twice in one) is promoted into the
  owning agent's skill: a known failure in `test-gate`, a rule in `ux-research`,
  a pitfall in `app-architecture`, by a brain pull request.
- When an agent couldn't do something (missing tool, connector, SDK), add it
  to the gaps in sssBrain's `knowledge/agents.md`.

## Adding an agent
1. Write down the job in one sentence and what it must never do.
2. Put its knowledge in a skill (`plugins/sss-brain/skills/<name>/`), so the
   conductor can use it without the agent.
3. Add `plugins/sss-brain/agents/<name>.md`: frontmatter `name`, a specific
   `description` (it decides when the agent is used), the smallest `tools` list,
   `model`; body: start-of-run reading, rules, hand-back format.
4. Add it to the roster above and to `knowledge/agents.md` with its capabilities and gaps.
5. `claude plugin validate .`, pull request, merge. Projects get it when someone
   working on them updates their brain.
