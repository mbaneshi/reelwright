#!/bin/zsh
# strip.sh <video> <out.png> <crop-h-fraction> t1 t2 ... — frames side by side, scaled to 300 px wide.
v=$1; out=$2; crop=$3; shift 3
tmp=$(mktemp -d); i=0; inputs=()
for t in "$@"; do i=$((i+1)); ffmpeg -nostdin -v error -y -ss $t -i "$v" -frames:v 1 -vf "crop=iw:ih*$crop:0:0,scale=300:-2" $tmp/$i.png; inputs+=(-i $tmp/$i.png); done
ffmpeg -nostdin -v error -y "${inputs[@]}" -filter_complex "hstack=inputs=$i" "$out"; rm -rf $tmp
