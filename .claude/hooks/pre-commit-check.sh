#!/usr/bin/env bash
# Runs lint and type checks before Claude commits. Exit 2 blocks the commit and
# shows Claude the reason.
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
output="$(bash "$root/scripts/check.sh" quick 2>&1)"
code=$?

if [ "$code" -eq 0 ]; then
  exit 0
fi
if [ "$code" -eq 3 ]; then
  echo '{"systemMessage": "Checks are not set up, so this commit was not checked. Set the commands in scripts/check.sh."}'
  exit 0
fi
{
  echo "Commit blocked: lint or type checks failed. Fix the cause, then commit again."
  printf '%s\n' "$output" | tail -n 60
} >&2
exit 2
