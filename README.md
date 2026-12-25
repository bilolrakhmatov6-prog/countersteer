# Countersteer

A 3D motorcycle simulator that runs in the browser. React and TypeScript for the interface, Three.js for rendering, Rapier for physics, Web Audio for sound, and a small Node WebSocket server for multiplayer.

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
| S | Brake, both wheels | Up / Down arrow | Shift weight forward / back |
| A / D | Lean | C | Camera |
| Space | Front brake | R | Reset |
| Left Shift | Clutch | G | Drop a checkpoint (free roam) |

Every key can be rebound in Settings. Controllers and touch screens work too.

## How it fits together

| Folder | Contents |
| --- | --- |
| `src/sim` | Motorcycle model at 240 Hz: engine torque curves, gearbox, clutch, chain, fork and shock, tire slip, load transfer, rider weight, mud, water and snow. Rival riders use the same model through the same controls. Traffic, pedestrians, ragdoll. |
| `src/world` | The three maps, generated from code: terrain, tracks, rivers, streets, bridges, courses |
| `src/render` | Bikes, riders, vegetation, city, sky, water, particles, post-processing |
| `src/audio` | Engine synthesis by cylinder layout and firing interval, plus tires, wind, rain and crowd |
| `src/game` | Game loop, modes, races, saves, input, cameras |
| `src/net`, `server` | Multiplayer client and relay server |
| `src/ui` | Menus, garage, HUD |
| `src/data` | 93 motorcycles, 21 part categories, courses |

After changing a track, run `npx tsx scripts/courses.ts` to refresh the course list used by the menus.

## Limits

- New York is a scaled-down model, about 10 km across, with a simplified street grid. Landmarks are simple shapes. Long Island is a small strip at the eastern edge.
- Motorcycle specifications are approximate. The 3D bikes are original designs generated per category and engine layout, not replicas.
- The server relays riders' positions and trusts them. Riders do not collide with each other online, and there is no cheat protection or global leaderboard.
- Progress is stored in the browser.

## Credits

Borough outlines are simplified from New York City Department of City Planning open data. Fonts are Saira and Saira Condensed (SIL Open Font License). This is an unofficial fan project and is not affiliated with any motorcycle manufacturer; brand and model names are used descriptively.
