#!/usr/bin/env bash
# Run after blood pkg fetch, on the Linux packaging host.
set -euo pipefail
toolchain=$(dirname "$(realpath "$(command -v blood)")")
packages="${XDG_CACHE_HOME:-$HOME/.cache}/blood/v1/pkgs"
if [[ $(sed -n 's/^      url: "\(.*\)"/\1/p' blood/package.lock | sort -u) != \
$'https://github.com/anomalyco/blood.git\nhttps://github.com/kbrock84/render.blood.git' ]]; then
  echo 'Review the new dependency licenses and update npm/notices.sh.' >&2
  exit 1
fi
render=$(awk '/name: "render.blood"/ {found=1} found && /hash: / {print $2; exit}' blood/package.lock | cut -d: -f2 | tr -d '"')
mkdir -p target/notices
{
  echo "Blood toolchain, runtime and standard packages"
  cat "$toolchain"/{LICENSE,THIRD-PARTY-NOTICES.md,UNICODE-LICENSE.txt}
  echo
  echo "render.blood"
  cat "$packages/$render/LICENSE"
} > target/notices/blood.txt
cp "${BLOOD_MUSL_SYSROOT:-}/usr/share/doc/musl-dev/copyright" target/notices/musl.txt
