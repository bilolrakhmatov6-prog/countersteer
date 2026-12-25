#!/bin/sh
# full AI lap report, maps split across processes
cd "$(dirname "$0")/.."
npx tsx scripts/laps.ts mx mx-national,mx-sx,mx-sand,mx-hill & npx tsx scripts/laps.ts mx mx-bog,mx-rocks,mx-road,mx-trail & npx tsx scripts/laps.ts forest fo-loop,fo-peak & npx tsx scripts/laps.ts forest fo-single,fo-bog,fo-snow & wait
