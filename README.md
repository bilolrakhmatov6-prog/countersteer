# Countersteer

A 3D motorcycle and ATV simulator that runs in the browser. React and TypeScript for the interface, Three.js for rendering, Rapier for physics, Web Audio for sound, and a small Node WebSocket server for multiplayer.

## Run it

```bash
npm install
npm run build && npm start      # game and multiplayer server on http://localhost:8787
```

For development, run `npm run server` and `npm run dev` side by side and open http://localhost:5173. Tests: `npm test`.

## Controls

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| W | Accelerate | Q / E | Gear down / up |
| S | Front brake lever | Up / Down arrow | Shift weight forward / back |
| Space | Rear brake pedal | Z | Back up |
| Left Shift | Clutch lever | K | Electric starter and kill switch |
| F | Kickstarter: hold to compression, let go to kick | | |
| Left Ctrl or X | Wheelie control (hold, then W) | C / R | Camera / reset |
| A / D | Lean, or steer an ATV | G | Drop a checkpoint (free roam) |

The two brakes are separate from the key all the way to the disc. Motorcycles, dirt bikes and ATVs each keep their own keys and options, and the right set loads with the vehicle; a custom set can be used for everything. Every key can be rebound in Settings. Controllers and touch screens work too.

Browsers close the tab on Ctrl+W and a page cannot prevent it in a normal window. Hold W before Ctrl, use X, or use Settings, Controls, Play full screen in Chrome or Edge.

**Clutch.** With automatic gears off you can also turn off the automatic clutch. Then the lever engages progressively, the engine stalls if you drop it, and K restarts it.

**Starting.** Free rides begin with the engine off (Settings, Riding turns that off; races start running). Each machine starts the way the real one does: kick only, electric only, or both. To kick, hold F until the bar turns green, then let go. A short jab rarely catches, a badly timed one can kick back, and a flooded engine clears with the throttle held open.

**Dirt, wear and care.** Mud, dust, water, scratches, soot and tire wear build up on the parts that get them and stay between rides. The garage has a wash, repairs, new tires and clean kit under Clean and repair, tire pressures under Tuning, and an engine view with the bodywork off under Inspect.

**Wheelies.** The assist never touches the chassis. It works the throttle, clutch, rear brake and body position, and the lift comes from drive torque and weight transfer. Turn it off for fully manual wheelies.

**Brakes.** Lines, pads, discs, calipers, master cylinder and levers change pressure build-up, bite, fade and lever travel. ABS (front, rear, three levels where the vehicle allows it), combined braking, traction control and brake response are stored per build.

## How it fits together

| Folder | Contents |
| --- | --- |
| `src/sim` | Motorcycle and four-wheeler models at 240 Hz: engine torque curves, gearbox, clutch, hydraulics, chain, fork and shock, tire contact with logs, rocks, roots and potholes, tire pressure, starting, tire slip, load transfer, rider weight, mud types, water and snow, and the condition of machine and rider (`condition.ts`). Rival riders use the same model through the same controls. Traffic, pedestrians, ragdoll. |
| `src/world` | The three maps, generated from code: terrain, tracks, rivers, streets, bridges, courses |
| `src/render` | Bikes, ATVs, engines (`engine.ts`), dirt and wetness shader (`grime.ts`), working controls, riders with jointed hands, vegetation, city, sky, water, particles, post-processing |
| `src/audio` | Engine synthesis by cylinder layout and firing interval, plus tires, wind, rain and crowd |
| `src/game` | Game loop, modes, races, saves, input, cameras |
| `src/net`, `server` | Multiplayer client and relay server |
| `src/ui` | Menus, garage, HUD |
| `src/data` | 93 motorcycles, 24 ATVs, 28 part categories, courses |

After changing a track, run `npx tsx scripts/courses.ts` to refresh the course list used by the menus.

## Limits

- Every bike is free to ride. Upgrades still cost in-game money unless "Unlock all parts" is on.
- New York is a scaled-down model, about 10 km across, with a simplified street grid. Landmarks are simple shapes. Long Island is a small strip at the eastern edge.
- Motorcycle specifications are approximate. The 3D bikes are original designs generated per category and engine layout, not replicas or scans.
- Sport and racing ATVs have a solid rear axle, as the real ones do, so their two rear wheels turn at the same speed. Models with independent rear suspension let each wheel turn at its own speed.
- Tires deform visually where they touch the ground or an obstacle, driven by load, pressure and penetration from the physics. The carcass itself is not simulated as a soft body.
- Panels crack and scratch in the paint but do not bend or fall off. Tires leave marks but do not dig real ruts into the terrain.
- The smallest youth ATVs do not have enough power to wheelie.
- The server relays riders' positions and trusts them. Riders do not collide with each other online, and there is no cheat protection or global leaderboard.
- Progress is stored in the browser.

## Credits

Borough outlines are simplified from New York City Department of City Planning open data. Fonts are Saira and Saira Condensed (SIL Open Font License). This is an unofficial fan project and is not affiliated with any motorcycle manufacturer; brand and model names are used descriptively.
