#!/bin/sh
set -eu
cd "$(dirname "$0")"
for project in fees slug shipping; do
  (
    cd "$project"
    for dir in blood-ports/*/; do
      node ../../src/cli.js record "$(basename "$dir")"
    done
    node ../../src/cli.js verify
  )
done
