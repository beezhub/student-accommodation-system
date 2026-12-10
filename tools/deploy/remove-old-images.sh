#!/bin/bash
# Runs ON the server, after a deploy is ready (tools/prod/start.sh). Removes the backend and frontend
# images that no container, running or stopped, was created from (GH-588).
#
#   bash tools/deploy/remove-old-images.sh <registry>
set -uo pipefail
registry=${1:?usage: remove-old-images.sh <registry>}

containers=$(docker ps -aq) || exit 1
# Without a container list every image would look unused, so stop rather than guess.
[ -n "$containers" ] || { echo "old images: no containers found, nothing removed"; exit 1; }
# shellcheck disable=SC2086  # one id per word
in_use=$(docker inspect --format '{{.Config.Image}}' $containers) || exit 1

removed=0
failed=0
for repository in student-accommodation-backend student-accommodation-frontend; do
  images=$(docker images --digests --format '{{.Repository}}@{{.Digest}}' "$registry/$repository") || exit 1
  for image in $images; do
    [[ "$image" == *@sha256:* ]] || continue
    grep -qxF -- "$image" <<< "$in_use" && continue
    # No --force, so Docker itself also refuses an image a container uses.
    if docker rmi "$image" > /dev/null; then removed=$((removed + 1)); else failed=$((failed + 1)); fi
  done
done
echo "old images: removed $removed, failed $failed"
[ "$failed" = 0 ]
