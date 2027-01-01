#!/usr/bin/env bash
# Installed by TailorAgents (tools/install-repo.mjs): the toolchain of this repo in a cloud session. Runs at every session
# start and is quick when the tools are there. Each step says what failed; the others still run. Exit 1 = a step failed.
set -u
failed=0

# Adds one export line for the shells of this session (Claude Code reads $CLAUDE_ENV_FILE after the hook).
persist() {
  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then echo "export $1" >> "$CLAUDE_ENV_FILE"; fi
}

fail() {
  echo "$1"
  failed=1
}
