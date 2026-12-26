#!/usr/bin/env bash
# Puts the files of a folder on the branch "lists" as its next state, without
# touching what is checked out here (.github/workflows/list.yml).
#
#   PARENT=<the state the branch is in, or nothing> MADE=<when the list was made> scripts/put-list.sh <folder>
#
# The files go in byte for byte: the app knows the list by its fingerprint.
set -euo pipefail

folder=$1
export GIT_INDEX_FILE
GIT_INDEX_FILE=$(mktemp -u)
trap 'rm -f "$GIT_INDEX_FILE"' EXIT

for file in catalogue-1.txt catalogue-1.stamp README.md; do
  blob=$(git hash-object -w --no-filters "$folder/$file")
  git update-index --add --cacheinfo "100644,$blob,$file"
done
tree=$(git write-tree)

if [ -n "${PARENT:-}" ] && [ "$(git rev-parse "$PARENT^{tree}")" = "$tree" ]; then
  echo 'The branch has this list already.'
  exit 0
fi

state=$(git commit-tree "$tree" ${PARENT:+-p "$PARENT"} -m "The free pieces as they stood on ${MADE%%T*}")
git push --quiet origin "$state:refs/heads/lists"
echo "The branch is now at $state."
