#!/bin/zsh
# Packs the two scenes: world.js -> pond.min.js (/interactive), gallery/walk.js -> gallery.min.js (photography), and what both use (three.js, trees, houses, sky) -> shared.min.js, so the second page has it already. ahead-worker.js -> ahead.min.js, the background helper (parts/ahead.js).
# Run after editing any of them, or ../ride/ride.js (its version stamp is set here too).
# "build.sh light" works out the daylight in the gallery again (about a minute). Only needed after the shape of the building (gallery/form.js) changes.
cd "${0:A:h}"; export PATH="$(ls -d ~/.nvm/versions/node/*/bin | tail -1):$PATH"; ES=~/Desktop/Vantage/node_modules/.bin/esbuild
# every file is asked for by its contents (name.js?v=...), so a browser can keep it for good and still never mixes old and new
stamp(){ local T=$1 h; tag(){ md5 -q "$1" | cut -c1-8 }; put(){ local n=$1 h=$2; shift 2; sed -i '' -E "s#(${n//./\\.})(\?v=[0-9a-f]+)?(['\"])#\\1?v=$h\\3#g" "$@" }
  h=$(tag $T/shared.min.js); put shared.min.js $h $T/pond.min.js $T/gallery.min.js
  local R=../ride/ride.js P=(../../../interactive.html ../../../photography.html); for f in shared pond gallery ahead; do put pond/v2/$f.min.js $(tag $T/$f.min.js) $R $P; done; put pond/ride/ride.js $(tag $R) $P; put pond/still.js $(tag ../still.js) $P }
pack(){ local T=$(mktemp -d); $ES pond=world.js gallery=gallery/walk.js --bundle --splitting --minify --format=esm --target=es2020 --outdir=$T --entry-names='[name].min' --chunk-names=shared.min --log-level=warning || return 1
  [[ $(ls $T | wc -l) -eq 3 ]] || { echo "error: expected pond, gallery and shared, got: $(ls $T)"; return 1 }
  # the background helper gets small stand-ins for three.js, so it stays small
  local B=$(mktemp -d); cp -R kit.js parts ahead-worker.js $B/ && cp ahead-three.js $B/three.module.js && $ES $B/ahead-worker.js --bundle --minify --format=iife --target=es2020 --outfile=$T/ahead.min.js --log-level=error --log-override:import-is-undefined=silent || return 1
  stamp $T
  cp $T/*.js . && rm -rf "$T" "$B" && for f in pond gallery shared ahead; do echo "$f $(gzip -c $f.min.js | wc -c) bytes gzipped"; done }
if [[ $1 == light ]]; then T=$(mktemp -d)/bake.mjs; $ES gallery/bake.js --bundle --platform=node --format=esm --outfile=$T --log-level=warning && node $T "$PWD/gallery/baked.js"; exit; fi
pack
