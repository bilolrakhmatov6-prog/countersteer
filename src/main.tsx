import '@fontsource/saira/latin-400.css'; import '@fontsource/saira/latin-600.css'; import '@fontsource/saira-condensed/latin-700.css'; import '@fontsource/saira-condensed/latin-800.css';
import './ui/style.css';
import { createRoot } from 'react-dom/client';
import { Game, poke, ui } from './game/Game';
import { App } from './ui/App';
import { GameCtx } from './ui/kit';
const canvas = document.getElementById('view') as HTMLCanvasElement, root = createRoot(document.getElementById('root')!);
try { const g = new Game(canvas); if (import.meta.env.DEV) (window as unknown as { __cs: unknown }).__cs = { game: g, ui }; root.render(<GameCtx.Provider value={g}><App /></GameCtx.Provider>); canvas.addEventListener('pointermove', (e) => { if (e.buttons && ui.screen !== 'ride') g.studio.orbit(-e.movementX * 0.006, e.movementY * 0.004); }); void g.boot(); } catch (e) { console.error(e); poke({}); document.getElementById('root')!.innerHTML = '<div class="nogl"><h1>Countersteer</h1><p>This game needs WebGL 2. Turn on hardware acceleration in your browser settings, or try a current version of Chrome, Edge, Firefox or Safari.</p></div>'; }
