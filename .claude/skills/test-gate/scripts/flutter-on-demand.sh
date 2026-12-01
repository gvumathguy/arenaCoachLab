#!/usr/bin/env bash
# Install the project's pinned Flutter only when a Flutter check needs it, and
# reuse it for the rest of the session. Cloud sessions start without Flutter so
# that sessions that never touch it stay fast; CI (flutter-ci.yml) is the main
# place Flutter runs. Part of the test-gate skill.
#
# Usage: eval "$(.claude/skills/test-gate/scripts/flutter-on-demand.sh [version])"
#   Prints `export PATH=...` for the Flutter bin directory, so `flutter` and
#   `dart` work in the same shell. Without a version it reads FLUTTER_VERSION
#   from the project's .github/workflows/*.yml, else 3.47.9.
#   --dry-run  print the version and install folder, install nothing
# First run takes about 45 s in a cloud session (clone ~5 s, Dart SDK download
# and first run ~40 s; ~0.9 GB on disk); later runs in the same container reuse it.
set -euo pipefail

dry=""
[ "${1:-}" = "--dry-run" ] && { dry=1; shift; }
version="${1:-}"
if [ -z "$version" ]; then
  version="$(grep -rhoE "FLUTTER_VERSION:\s*[\"']?[0-9]+\.[0-9]+\.[0-9]+" .github/workflows 2>/dev/null \
    | head -1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' || true)"
fi
version="${version:-3.47.9}"
case "$version" in *[!0-9.]*|'') echo "flutter-on-demand: bad version '$version'" >&2; exit 2 ;; esac

root="${SSS_FLUTTER_CACHE:-$HOME/.cache/sss-flutter}"
sdk="$root/$version"
if [ -n "$dry" ]; then echo "version=$version sdk=$sdk installed=$([ -x "$sdk/bin/flutter" ] && echo yes || echo no)"; exit 0; fi

if [ ! -x "$sdk/bin/flutter" ]; then
  mkdir -p "$root"
  echo "flutter-on-demand: installing Flutter $version into $sdk (first time only)" >&2
  rm -rf "$sdk.partial"
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$version" https://github.com/flutter/flutter.git "$sdk.partial" >&2
  "$sdk.partial/bin/flutter" --version --suppress-analytics >/dev/null 2>&1 || {
    echo "flutter-on-demand: Flutter $version downloaded but failed its first run" >&2; exit 1; }
  mv "$sdk.partial" "$sdk"
fi
echo "export PATH=\"$sdk/bin:\$PATH\""
