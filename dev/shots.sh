#!/bin/bash
# usage: dev/shots.sh out query [w h wait]
cd "$(dirname "$0")/.."; timeout 200 node scripts/shot.cjs "http://127.0.0.1:5173/dev/$2" "$1" ${3:-1500} ${4:-900} ${5:-0}
