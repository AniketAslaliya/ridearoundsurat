// Cut a rough stone: stop the wheel over each facet in turn.
import { wallet } from './diamonds.js';
import { chime, sparkle, crashSound } from './audio.js';
import { $ } from './ui.js';
import { track } from './track.js';

const FACETS = 8, COST = 3, GOES = 5;
const GRADES = [[0.82, 'Flawless! હીરો!', 12], [0.62, 'A fine stone.', 7], [0.4, 'A bit rough, still sells.', 3], [0, 'The stone cracked.', 0]];

export function createCutting({ onDone }) {
  const canvas = $('cut-canvas'), g = canvas.getContext('2d');
  let cuts = null, spin = 0, frame = 0, last = 0, goes = 0;
  const open = () => !$('cutter').hidden;
  // facets are cut in an order that hops across the stone
  const angle = (i) => (((i * 3) % FACETS) / FACETS) * Math.PI * 2;

  function draw() {
    const c = canvas.width / 2, step = Math.PI * 2 / FACETS;
    const at = (a, r) => [c + Math.sin(a) * r, c - Math.cos(a) * r];
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.lineWidth = 12;
    g.strokeStyle = '#6c747d';
    g.beginPath();
    g.arc(c, c, 128, 0, 7);
    g.stroke();
    for (let k = 0; k < FACETS; k++) {
      const a = (k / FACETS) * Math.PI * 2;
      const n = cuts.findIndex((_, i) => Math.abs(angle(i) - a) < 0.01);
      const q = n >= 0 ? cuts[n] : null;
      g.fillStyle = q === null ? (k % 2 ? '#5b5f66' : '#4d5158') : `hsl(195 ${40 + q * 55}% ${28 + q * 55 + (k % 2) * 7}%)`;
      g.beginPath();
      g.moveTo(c, c);
      g.lineTo(...at(a - step / 2, 105));
      g.lineTo(...at(a + step / 2, 105));
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = 1.5;
      g.stroke();
    }
    if (cuts.length < FACETS) {
      g.strokeStyle = '#ffc629';
      g.lineWidth = 10;
      g.beginPath();
      g.arc(c, c, 118, angle(cuts.length) - Math.PI / 2 - 0.22, angle(cuts.length) - Math.PI / 2 + 0.22);
      g.stroke();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(...at(spin, 128), 9, 0, 7);
      g.fill();
    }
  }

  function loop(now) {
    if (!open()) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    spin = (spin + dt * (2.2 + cuts.length * 0.22)) % (Math.PI * 2);
    draw();
    frame = requestAnimationFrame(loop);
  }

  function cut() {
    if (!open() || !cuts || cuts.length >= FACETS) return;
    const off = Math.abs(Math.atan2(Math.sin(spin - angle(cuts.length)), Math.cos(spin - angle(cuts.length))));
    const q = Math.max(0, Math.min(1, 1.15 - off / 0.55));
    cuts.push(q);
    if (q > 0.7) sparkle(false);
    else crashSound(2);
    $('cut-note').textContent = `Facet ${cuts.length}/${FACETS} · ${q > 0.85 ? 'perfect' : q > 0.5 ? 'good' : 'off the mark'}`;
    if (cuts.length < FACETS) return;
    const [, verdict, pay] = GRADES.find(([min]) => cuts.reduce((a, b) => a + b, 0) / FACETS >= min);
    if (pay) wallet.earn(pay);
    track('cut', verdict);
    chime();
    $('cut-note').textContent = `${verdict} ${pay ? `+${pay} 💎` : ''}`;
    $('cut-go').hidden = true;
    $('cut-again').hidden = goes >= GOES;
  }

  function start() {
    if (goes >= GOES) return void ($('cut-note').textContent = 'The wheel needs rest. Come back tomorrow!');
    if (!wallet.spend(COST)) return void ($('cut-note').textContent = `A rough stone costs ${COST} 💎.`);
    goes++;
    cuts = [];
    spin = Math.PI;
    $('cutter').hidden = false;
    $('cut-go').hidden = false;
    $('cut-again').hidden = true;
    $('cut-note').textContent = 'Press Cut when the white dot is inside the gold mark.';
    cancelAnimationFrame(frame);
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }

  function close() {
    if (!open()) return;
    $('cutter').hidden = true;
    cancelAnimationFrame(frame);
    onDone();
  }

  $('cut-go').onpointerdown = cut;
  $('cut-again').onclick = start;
  $('cut-close').onclick = close;
  addEventListener('keydown', (e) => {
    if (!open() || e.repeat || (e.code !== 'Space' && e.code !== 'Enter')) return;
    e.preventDefault();
    cut();
  });

  return { start, close, get left() { return GOES - goes; } };
}
