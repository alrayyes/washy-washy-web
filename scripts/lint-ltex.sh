#!/bin/sh
# The one place LTeX is invoked, so the pre-push hook and the CI job cannot
# disagree about what it checks.
#
# Both run the image docker/ltex/Dockerfile pins, so no machine keeps its own
# copy of a ~300 MB JDK-bundling tarball current.
#
# The container runs as the image's own user (root here), not the caller's: the
# image keeps its install under a 0700 /opt owned by uid 1001, so any other
# `--user` mapping gets "Permission denied" on the binary. The mount is read-only
# because LTeX only reads, which also means root can't leave root-owned files in
# the checkout.
#
# ltex-cli-plus exits 3 on findings, not 1; this script passes whatever code it
# gets straight through, so any non-zero fails the caller.
#
# The files are named rather than passing `.`: LTeX traverses recursively and
# reads plain text as prose, so a bare dot lints the committed Vale vocabulary
# as though it were a document. The two directories hold nothing but prose, so
# naming them is safe. dev-docs/*.md skips dev-docs/design, which is images.
set -eu

cd "$(dirname "$0")/.."

set -- --client-configuration=.ltex.json README.md CONTRIBUTING.md SECURITY.md \
  src/content/docs/docs dev-docs/*.md

image=$(sed -n 's/^FROM //p' docker/ltex/Dockerfile)
exec docker run --rm -v "$PWD":/work:ro -w /work "$image" "$@"
