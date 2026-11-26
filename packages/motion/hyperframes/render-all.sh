#!/bin/zsh
# Re-renders every #323 HyperFrames demo from rows/*.json into $OUT (default
# <data dir>/renders/motion-engines/hyperframes). Each render prints {name, ok, seconds, out}.
# Media assets (voice, Blender loop, VHS demo, music) are copied from the EP02 session first.
set -u
source "${0:A:h}/../../../scripts/lib/data-root.sh"
H=${0:A:h}; OUT=${OUT:-$REELWRIGHT_DATA_DIR/renders/motion-engines/hyperframes}
E=$REELWRIGHT_DATA_DIR/sessions/2026-10-06-cc-shorts-ep02
R() { bun $H/render.ts "$@" }
mkdir -p $OUT/episode/assets $OUT/puppet
A=$OUT/episode/assets L=$REELWRIGHT_DATA_DIR/renders/blender-loop-exp/polish1/ep02-loop-final.mp4
cp $L $A/loop.mp4; cp $E/2-raw/ep02.mp4 $A/demo.mp4; cp $E/2-raw/voice.wav $A/voice.wav
[ -f $A/music.wav ] || ffmpeg -nostdin -v error -y -i $REELWRIGHT_DATA_DIR/sessions/2026-10-04-eve-video/1-raw/music/Local_Forecast_-_Elevator.mp3 -t 46 -ac 2 -ar 48000 $A/music.wav
ffmpeg -nostdin -v error -y -ss 0.5 -i $L -frames:v 1 $A/task.png
ffmpeg -nostdin -v error -y -sseof -0.05 -i $L -frames:v 1 -update 1 $A/last.png
ffmpeg -nostdin -v error -y -sseof -0.05 -i $A/demo.mp4 -frames:v 1 -update 1 $A/demo-last.png
R hook $H/rows/hook.json $OUT/hook
for f in portrait square landscape; do R hook $H/rows/hook.json $OUT/multiformat/$f $f; done
R captions $H/rows/captions.json $OUT/captions --asset voice.wav=$E/2-raw/voice.wav
R diagram $H/rows/diagram.json $OUT/diagram
R chart $H/rows/chart.json $OUT/chart
R terminal $H/rows/terminal.json $OUT/terminal
R overlay $H/rows/overlay.json $OUT/overlay portrait webm
R overlay $H/rows/overlay.json $OUT/overlay portrait mov
R slide $H/rows/slide.json $OUT/slide portrait png-sequence --fps 1
R orbit3d $H/rows/orbit3d.json $OUT/orbit3d
bun $H/puppet-prep.ts $E/2-raw/voice.wav $OUT/puppet >/dev/null
R puppet $H/rows/puppet.json $OUT/puppet --assets $OUT/puppet
args=(); for f in voice.wav music.wav loop.mp4 demo.mp4 task.png last.png demo-last.png; do args+=(--asset $f=$A/$f); done
R episode $H/rows/episode.json $OUT/episode "${args[@]}"
R codediff $H/rows/codediff.json $OUT/codediff
R hook $H/rows/hook-localise.json $OUT/localise
R hook $H/rows/hook.json $OUT/gif portrait gif --fps 15
R hook $H/rows/hook.json $OUT/thumb landscape png-sequence --fps 1
ffmpeg -nostdin -v error -y -i $OUT/thumb/ep02-hook/frame_000003.png -vf scale=1280:720 $OUT/thumb/ep02-hook-1280x720.png
R longform $H/rows/longform.json $OUT/longform --asset voice.wav=$E/2-raw/voice.wav
# Native batch (validated by catalog.ts first): one output per row, manifest.json alongside.
bun -e 'import { validateRows, assemble, toVariables } from "'$H'/catalog"; const rows = validateRows("hook", await Bun.file("'$H'/rows/hook-batch.json").json()); assemble("hook", "'$OUT'/batch/.proj"); await Bun.write("'$OUT'/batch/rows.json", JSON.stringify(rows.map(toVariables)));'
HYPERFRAMES_NO_TELEMETRY=1 $H/../node_modules/.bin/hyperframes render $OUT/batch/.proj --batch $OUT/batch/rows.json --strict-variables -o "$OUT/batch/hook-{index}.mp4" -q looks --json >/dev/null
