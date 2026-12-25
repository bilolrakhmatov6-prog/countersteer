import * as THREE from 'three';
import type { Build } from '../data/parts';
import { bikeById, isDirt } from '../data/bikes';
import { rng } from '../core/math';
import { canvas, tex } from './textures';
export const FONT = '"Saira Condensed","Saira",Impact,"Arial Narrow",sans-serif';
export function drawSticker(x: CanvasRenderingContext2D, k: string, cx: number, cy: number, s: number, col: string) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 0.09; x.lineJoin = 'round'; const poly = (...p: number[]) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) i ? x.lineTo(p[i], p[i + 1]) : x.moveTo(p[0], p[1]); x.closePath(); x.fill(); };
  if (k === 'bolt') poly(0.1, -0.5, -0.32, 0.08, -0.03, 0.08, -0.14, 0.5, 0.32, -0.1, 0.03, -0.1, 0.2, -0.5);
  else if (k === 'star') { x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.5, a = i / 10 * 6.283 - 1.571; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill(); }
  else if (k === 'skull') { x.beginPath(); x.arc(0, -0.1, 0.38, 0, 7); x.fill(); x.fillRect(-0.22, 0.12, 0.44, 0.32); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(-0.15, -0.08, 0.1, 0, 7); x.arc(0.15, -0.08, 0.1, 0, 7); x.fill(); poly(0, 0.03, -0.05, 0.14, 0.05, 0.14); for (const i of [-0.1, 0, 0.1]) x.fillRect(i - 0.012, 0.26, 0.024, 0.18); x.globalCompositeOperation = 'source-over'; }
  else if (k === 'crown') { poly(-0.45, -0.25, -0.22, 0.02, 0, -0.4, 0.22, 0.02, 0.45, -0.25, 0.36, 0.3, -0.36, 0.3); }
  else if (k === 'eagle') { poly(0, -0.12, 0.12, -0.02, 0.5, -0.32, 0.4, 0.02, 0.22, 0.14, 0.09, 0.14, 0.13, 0.4, 0, 0.3, -0.13, 0.4, -0.09, 0.14, -0.22, 0.14, -0.4, 0.02, -0.5, -0.32, -0.12, -0.02); x.beginPath(); x.arc(0, -0.18, 0.09, 0, 7); x.fill(); }
  else if (k === 'wrench') { x.rotate(0.78); x.fillRect(-0.07, -0.25, 0.14, 0.6); x.beginPath(); x.arc(0, -0.3, 0.2, 0, 7); x.fill(); x.globalCompositeOperation = 'destination-out'; x.fillRect(-0.075, -0.55, 0.15, 0.26); x.globalCompositeOperation = 'source-over'; x.beginPath(); x.arc(0, 0.38, 0.13, 0, 7); x.fill(); }
  else if (k === 'mountain') { poly(-0.5, 0.35, -0.12, -0.35, 0.08, 0.0, 0.2, -0.16, 0.5, 0.35); }
  x.restore();
}
const lum = (c: string) => { const q = new THREE.Color(c); return q.r * 0.3 + q.g * 0.6 + q.b * 0.1; };
/** Side-view livery: top half of the canvas is the left side of the bike, bottom half the right side. */
export function liveryTexture(b: Build, size = 1024): THREE.CanvasTexture {
  const [c, x] = canvas(size), P = b.paint, bike = bikeById(b.bike), W = 1024, H = 512, dirt = isDirt(bike.cat) || bike.cat === 'supermoto', contrast = lum(P.c1) > 0.25 ? '#101113' : '#f5f4f0';
  for (const side of [0, 1]) {
    x.save(); x.scale(size / 1024, size / 1024); x.translate(0, side * H); x.beginPath(); x.rect(0, 0, W, H); x.clip(); if (side) { x.translate(W, 0); x.scale(-1, 1); } // front of the bike is at x = 0 while drawing
    x.fillStyle = P.c1; x.fillRect(0, 0, W, H); const r = rng(42), poly = (col: string, ...p: number[]) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i < p.length; i += 2) i ? x.lineTo(p[i], p[i + 1]) : x.moveTo(p[0], p[1]); x.closePath(); x.fill(); };
    switch (P.graphic) {
      case 'factory': if (dirt) { poly(P.c2, 250, 512, 330, 210, 470, 120, 560, 120, 430, 300, 400, 512); poly(contrast, 400, 512, 440, 300, 575, 120, 600, 120, 470, 310, 440, 512); poly(P.c2, 640, 230, 1024, 60, 1024, 130, 660, 270); }
        else if (bike.cat === 'classic' || bike.cat === 'custom' || bike.cat === 'cruiser') { x.fillStyle = P.c2; x.beginPath(); x.ellipse(470, 170, 190, 52, -0.06, 0, 7); x.fill(); x.strokeStyle = contrast; x.lineWidth = 4; x.beginPath(); x.ellipse(470, 170, 204, 62, -0.06, 0, 7); x.stroke(); x.fillStyle = P.c2; x.fillRect(720, 190, 300, 10); }
        else { poly(P.c2, 90, 330, 420, 225, 640, 512, 300, 512); poly(contrast, 420, 225, 450, 216, 690, 512, 640, 512); poly(P.c2, 600, 200, 1024, 60, 1024, 105, 640, 235); poly(contrast, 60, 250, 380, 160, 385, 170, 60, 265); } break;
      case 'slash': for (let i = 0; i < 7; i++) poly(i % 2 ? P.c2 : contrast, 150 + i * 130, 512, 260 + i * 130, 0, 290 + i * 130 + (i % 3) * 22, 0, 180 + i * 130 + (i % 3) * 22, 512); break;
      case 'retro': [['#d9452b', 0], ['#e88a2a', 26], ['#f1c74a', 52]].forEach(([k, o]) => { x.strokeStyle = k as string; x.lineWidth = 24; x.beginPath(); x.moveTo(0, 330 + (o as number)); x.bezierCurveTo(330, 330 + (o as number), 380, 130 + (o as number), 1024, 110 + (o as number)); x.stroke(); }); break;
      case 'camo': for (let i = 0; i < 170; i++) { x.fillStyle = [P.c2, contrast, P.c1][i % 3]; x.globalAlpha = i % 3 === 1 ? 0.55 : 0.9; x.beginPath(); const px = r() * W, py = r() * H; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, q = 16 + r() * 34; x.lineTo(px + Math.cos(a) * q * 1.5, py + Math.sin(a) * q); } x.closePath(); x.fill(); } x.globalAlpha = 1; break;
      case 'splatter': for (let i = 0; i < 260; i++) { x.fillStyle = i % 4 ? P.c2 : contrast; const px = r() * W, py = r() * H, q = r() * r() * r() * 46 + 2; x.beginPath(); x.arc(px, py, q, 0, 7); x.fill(); if (q > 14) for (let k = 0; k < 9; k++) { const a = r() * 6.28, d = q * (1.2 + r()); x.beginPath(); x.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, q * 0.15, 0, 7); x.fill(); } } break;
      case 'hex': for (let j = 0; j < 13; j++) for (let i = 0; i < 22; i++) { const px = i * 48 + (j % 2) * 24, py = j * 42, t = px / W + (r() - 0.5) * 0.5; if (t < 0.4) continue; x.fillStyle = t > 0.75 ? P.c2 : contrast; x.globalAlpha = Math.min(1, t); x.beginPath(); for (let k = 0; k < 6; k++) x.lineTo(px + Math.cos(k * 1.047 + 0.5236) * 24, py + Math.sin(k * 1.047 + 0.5236) * 24); x.closePath(); x.fill(); } x.globalAlpha = 1; break;
      case 'flames': for (const [k, s] of [[P.c2, 1], ['#f3b52a', 0.72], ['#fff0b0', 0.42]] as const) for (let i = 0; i < 8; i++) { const y = 40 + i * 62, L = (420 + r() * 330) * s; x.fillStyle = k; x.beginPath(); x.moveTo(0, y - 34 * s); x.bezierCurveTo(L * 0.4, y - 60 * s, L * 0.5, y + 20 * s, L, y - 22); x.bezierCurveTo(L * 0.6, y + 34 * s, L * 0.4, y + 10, 0, y + 34 * s); x.fill(); } break;
      case 'checker': for (let j = 0; j < 13; j++) for (let i = 0; i < 25; i++) if ((i + j) % 2 && i > 12 - j * 0.3) { x.fillStyle = P.c2; x.fillRect(i * 42, j * 42, 42, 42); } break;
      case 'fade': { const g = x.createLinearGradient(150, 0, 900, 200); g.addColorStop(0, P.c1); g.addColorStop(1, P.c2); x.fillStyle = g; x.fillRect(0, 0, W, H); break; }
      case 'pinstripe': x.strokeStyle = P.c2; x.lineWidth = 5; for (const o of [0, 13]) { x.beginPath(); x.moveTo(0, 300 + o); x.bezierCurveTo(250, 290 + o, 330, 150 + o, 560, 150 + o); x.bezierCurveTo(720, 150 + o, 800, 120 + o, 1024, 80 + o); x.stroke(); } break;
      case 'topo': x.strokeStyle = P.c2; x.lineWidth = 3; for (let i = 0; i < 30; i++) { x.beginPath(); for (let k = 0; k <= 64; k++) { const a = k / 64 * 6.283, q = i * 22 + 20 * Math.sin(a * 3 + i * 0.24) + 14 * Math.sin(a * 5 - i * 0.1); x.lineTo(420 + Math.cos(a) * q * 1.4, 220 + Math.sin(a) * q); } x.stroke(); } break;
    }
    // lettering is unmirrored on both sides
    const text = (t: string, px: number, py: number, s: number, col: string, a = 0, mw = 400) => { x.save(); x.translate(px, py); if (side) x.scale(-1, 1); x.rotate(side ? -a : a); x.font = `italic 800 ${s}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, 0, 0, mw); x.restore(); };
    const short = bike.model.replace(/ (SP|S|R|Hardenduro|1100|1200)$/, ''); if (dirt) text(short, 395, 235, 44, '#ffffff', -0.32, 120); else if (['classic', 'custom', 'cruiser'].includes(bike.cat)) text(bike.brand.replace(' Motorrad', ''), 470, 170, 58, lum(P.c2) > 0.3 ? '#101113' : '#f5f4f0', -0.05); else { text(short.toUpperCase(), 415, 462, 56, P.graphic === 'factory' || lum(P.c2) < 0.3 ? (lum(P.graphic === 'factory' ? P.c2 : P.c1) > 0.3 ? '#101113' : '#f5f4f0') : '#101113', -0.06, 190); }
    if (P.sticker !== 'none') { const mx = (px: number) => px; drawSticker(x, P.sticker, mx(560), 160, 80, contrast); drawSticker(x, P.sticker, 860, 150, 60, contrast); drawSticker(x, P.sticker, 250, 330, 90, contrast); }
    x.restore();
  }
  return tex(c, true, false);
}
export function plateTexture(text: string, bg: string, fg: string, w = 256, h = 256, plate = false): THREE.CanvasTexture { const [c, x] = canvas(w, h); x.fillStyle = bg; x.fillRect(0, 0, w, h); if (plate) { x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(6, 6, w - 12, h - 12); } x.fillStyle = fg; x.font = `800 ${h * (plate ? 0.52 : 0.82)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h * 0.54, w * 0.88); return tex(c, true, false); }
