#!/bin/zsh
# Render every scene (or the ones named) in two passes, average them, and take the last of the noise out.
# Usage: tools/render/all.sh <outdir> [scene ...]
cd "${0:h}"; out=$1; shift; mkdir -p $out/a $out/b
names=($@); [ $#names -eq 0 ] && names=(${(f)"$(node -p 'Object.keys(require("./scenes.json")).filter(k=>k!="base").join("\n")')"})
for n in $names; do
  PASS=0 timeout 45 node render.mjs $out/a scenes.json $n | cut -c1-40; PASS=1 timeout 45 node render.mjs $out/b scenes.json $n >/dev/null
  if [ -f $out/b/$n.png ]; then mix="[0][1]blend=all_mode=average,"; in=(-i $out/a/$n.png -i $out/b/$n.png); else mix=""; in=(-i $out/a/$n.png); fi
  ffmpeg -v error -y $in -filter_complex "${mix}format=gbrp,nlmeans=s=1.5:p=5:r=7" $out/$n.png
done
