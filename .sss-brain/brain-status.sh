#!/usr/bin/env bash
# Session-start note: is this project's copy of the SSS brain behind sssBrain?
# Projects pull brain changes only when someone working on them wants them
# (sssBrain decision 0004), so this only informs; it never changes anything.
# Silent when the copy is current or sssBrain can't be reached.
# SSS_BRAIN_LATEST overrides the lookup (tests).
dir="${CLAUDE_PROJECT_DIR:-.}/.sss-brain"
[ -f "$dir/README.md" ] || exit 0
have="$(grep -oE 'commit `[0-9a-f]{7,40}`' "$dir/README.md" | head -1 | grep -oE '[0-9a-f]{7,40}')"
[ -n "$have" ] || exit 0
latest="${SSS_BRAIN_LATEST:-}"
if [ -z "$latest" ]; then
  latest="$(timeout 4 git ls-remote https://github.com/schroederssoftwaresolutionsllc/sssBrain.git refs/heads/main 2>/dev/null | cut -c1-40)"
fi
case "$latest" in [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]*) ;; *) exit 0 ;; esac
case "$latest" in "$have"*) exit 0 ;; esac
echo
echo "SSS brain: this project's copy is at \`${have:0:7}\`; sssBrain main is at \`${latest:0:7}\`."
echo "Newer standards, lessons, skills or agents exist. Update this project's brain"
echo "(the brain-sync skill, for this project only) only if the person working here"
echo "wants it; mention it once, and don't update other projects."
exit 0
