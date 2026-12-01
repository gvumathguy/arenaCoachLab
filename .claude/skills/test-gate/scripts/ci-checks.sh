#!/usr/bin/env bash
# Wait for a commit's CI checks on GitHub and report them, so the tester can
# judge Flutter (or any) checks that run in CI instead of in the session.
# Part of the test-gate skill.
#
# Usage: ci-checks.sh <owner/repo> <commit-sha-or-branch> [timeout-seconds]
# Prints one line per check run, then "ci-checks: PASS|FAIL|PENDING|NONE".
# Exit 0 when every check succeeded (or was skipped or neutral), 1 on any
# failure, 3 if checks were still running at the timeout (default 900 s),
# 4 when the commit has no checks at all. Needs `gh` (REST API).
set -uo pipefail

repo="${1:?usage: ci-checks.sh <owner/repo> <ref> [timeout-seconds]}"
ref="${2:?usage: ci-checks.sh <owner/repo> <ref> [timeout-seconds]}"
timeout="${3:-900}"
case "$repo" in */*) ;; *) echo "ci-checks: repo must be owner/repo" >&2; exit 2 ;; esac

waited=0
while :; do
  runs="$(gh api "repos/$repo/commits/$ref/check-runs?per_page=100" \
    --jq '.check_runs[] | "\(.name)\t\(.status)\t\(.conclusion // "-")\t\(.html_url)"' 2>/dev/null)" || {
    echo "ci-checks: could not read checks for $repo@$ref" >&2; exit 2; }
  if [ -z "$runs" ]; then
    # Checks can take a few seconds to appear after a push.
    [ "$waited" -ge 60 ] && { echo "ci-checks: NONE (no checks on $repo@$ref)"; exit 4; }
  elif ! printf '%s\n' "$runs" | cut -f2 | grep -qv completed; then
    break
  fi
  [ "$waited" -ge "$timeout" ] && break
  sleep 15; waited=$((waited + 15))
done

[ -z "$runs" ] && { echo "ci-checks: NONE (no checks on $repo@$ref)"; exit 4; }
printf '%s\n' "$runs" | awk -F'\t' '{ printf "- [%s] %s (%s)  %s\n", ($2=="completed" ? toupper($3) : "RUNNING"), $1, $2, $4 }'
if printf '%s\n' "$runs" | cut -f2 | grep -qv completed; then echo "ci-checks: PENDING after ${timeout}s"; exit 3; fi
if printf '%s\n' "$runs" | cut -f3 | grep -qvE '^(success|skipped|neutral)$'; then echo "ci-checks: FAIL"; exit 1; fi
echo "ci-checks: PASS"
