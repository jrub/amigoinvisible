// A short burst of confetti when you find out whom you give to. Pure CSS
// animation: this only scatters the pieces. Skipped when the phone asks for
// less motion.
import { el } from './dom.js';

const PIECES = 90;
const COLORS = ['#1e4d3a', '#2f7d5b', '#7a1f2b', '#c0394b', '#d4a017', '#f2b8bf'];
const LIFETIME_MS = 5000;

const between = (min, max) => min + Math.random() * (max - min);

export function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = el('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < PIECES; i++) {
    const piece = el('span');
    // Custom properties through the CSSOM: allowed by the strict CSP, unlike
    // style attributes.
    piece.style.setProperty('--x', `${between(0, 100)}vw`);
    piece.style.setProperty('--drift', `${between(-15, 15)}vw`);
    piece.style.setProperty('--spin', `${between(-720, 720)}deg`);
    piece.style.setProperty('--delay', `${between(0, 0.6)}s`);
    piece.style.setProperty('--duration', `${between(2.2, 3.6)}s`);
    piece.style.setProperty('--color', COLORS[i % COLORS.length]);
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), LIFETIME_MS);
}
