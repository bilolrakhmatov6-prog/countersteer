/** COUNTERSTEER multiplayer relay and static host. Rooms are in memory; nothing is stored. */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
const PORT = Number(process.env.PORT ?? 8787), DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url))), MAX_ROOM = 12, MAX_ROOMS = 500;
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
interface Client { id: string; ws: WebSocket; room: string; card: unknown; budget: number; alive: boolean; }
const rooms = new Map<string, Map<string, Client>>(); let next = 1;
const http = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x'); if (url.pathname === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ game: 'countersteer', rooms: rooms.size, riders: [...rooms.values()].reduce((a, r) => a + r.size, 0) })); return; }
  let path: string; try { path = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; } let file = resolve(join(DIST, normalize(path))); if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; } if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html'); if (!existsSync(file)) { res.writeHead(404).end('Run "npm run build" first.'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': file.includes(sep + 'assets' + sep) ? 'public, max-age=31536000, immutable' : 'no-cache' }); createReadStream(file).pipe(res);
});
const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 8192 });
const cast = (c: Client, o: object) => { const s = JSON.stringify(o); for (const p of rooms.get(c.room)?.values() ?? []) if (p !== c && p.ws.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(s); };
wss.on('connection', (ws) => {
  const c: Client = { id: 'r' + (next++).toString(36) + Math.random().toString(36).slice(2, 6), ws, room: '', card: null, budget: 80, alive: true }; ws.on('pong', () => (c.alive = true)); ws.on('error', () => ws.close());
  ws.on('message', (raw) => { if (--c.budget < 0) return; let m: Record<string, unknown>; try { m = JSON.parse(String(raw)); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'join' && !c.room) { const code = String(m.room ?? '').toUpperCase(); if (!/^[A-Z0-9]{3,12}$/.test(code)) return ws.close(4000, 'That room code is not valid.'); let r = rooms.get(code); if (!r) { if (rooms.size >= MAX_ROOMS) return ws.close(4001, 'The server is full.'); rooms.set(code, (r = new Map())); } if (r.size >= MAX_ROOM) return ws.close(4002, 'That room is full.'); c.room = code; c.card = m.card ?? null; ws.send(JSON.stringify({ t: 'welcome', id: c.id, peers: [...r.values()].map((p) => ({ id: p.id, card: p.card })) })); r.set(c.id, c); cast(c, { t: 'card', id: c.id, card: c.card }); return; }
    if (!c.room) return; if (m.t === 's') cast(c, { t: 's', id: c.id, s: m.s }); else if (m.t === 'card') { c.card = m.card; cast(c, { t: 'card', id: c.id, card: m.card }); } else if (m.t === 'e') cast(c, { t: 'e', id: c.id, e: m.e }); });
  ws.on('close', () => { const r = rooms.get(c.room); if (!r) return; r.delete(c.id); cast(c, { t: 'leave', id: c.id }); if (!r.size) rooms.delete(c.room); });
});
setInterval(() => { for (const r of rooms.values()) for (const c of r.values()) c.budget = Math.min(80, c.budget + 40); }, 1000);
setInterval(() => { for (const r of rooms.values()) for (const c of r.values()) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 15000);
http.listen(PORT, () => console.log(`COUNTERSTEER server on http://localhost:${PORT}`));
