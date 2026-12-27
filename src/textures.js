// Surface textures painted on canvases at start-up, so there are no image files to load.
import * as THREE from 'three';

let seed = 11;
const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function texture(c, colour = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function speckle(g, w, h, n, shades, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = shades[(r() * shades.length) | 0];
    g.fillRect(r() * w, r() * h, size * r() + 1, size * r() + 1);
  }
}

// rain streaks and damp patches that make plaster read as real
function weather(g, w, h) {
  for (let i = 0; i < 70; i++) {
    const x = r() * w, y = r() * h, len = 20 + r() * 90;
    const grad = g.createLinearGradient(0, y, 0, y + len);
    grad.addColorStop(0, 'rgba(60,50,40,.16)');
    grad.addColorStop(1, 'rgba(60,50,40,0)');
    g.fillStyle = grad;
    g.fillRect(x, y, 2 + r() * 7, len);
  }
  speckle(g, w, h, 2500, ['rgba(0,0,0,.07)', 'rgba(255,255,255,.12)']);
}

// Four bays by four floors. Returns the day map and the lit-windows-at-night map.
function facade(style) {
  const [c, g] = canvas(512), [e, n] = canvas(512);
  g.fillStyle = style === 'glass' ? '#cfd4d6' : '#eee9df';
  g.fillRect(0, 0, 512, 512);
  n.fillStyle = '#000';
  n.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 128, y = row * 128;
      const wide = style === 'glass';
      const wx = x + (wide ? 4 : 26), wy = y + (wide ? 14 : 24), ww = wide ? 120 : 76, wh = wide ? 98 : style === 'balcony' ? 92 : 66;
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.fillRect(wx - 5, wy - 8, ww + 10, 8); // chajja shadow
      const glass = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
      glass.addColorStop(0, wide ? '#7fa9c2' : '#39454f');
      glass.addColorStop(0.5, wide ? '#3d6178' : '#1f272e');
      glass.addColorStop(1, wide ? '#5d86a0' : '#2b343c');
      g.fillStyle = glass;
      g.fillRect(wx, wy, ww, wh);
      g.strokeStyle = wide ? '#c9d2d8' : '#d8d2c4';
      g.lineWidth = 4;
      g.strokeRect(wx, wy, ww, wh);
      g.beginPath();
      g.moveTo(wx + ww / 2, wy);
      g.lineTo(wx + ww / 2, wy + wh);
      g.stroke();
      if (style !== 'glass' && r() < 0.4) { // curtains, half-drawn the way homes leave them
        g.fillStyle = ['rgba(232,220,200,.85)', 'rgba(198,120,110,.8)', 'rgba(140,170,190,.8)'][(r() * 3) | 0];
        const cw = ww * (0.22 + r() * 0.2);
        g.fillRect(wx + 2, wy + 2, cw, wh - 4);
        if (r() < 0.6) g.fillRect(wx + ww - cw - 2, wy + 2, cw, wh - 4);
      }
      if (r() < 0.34) {
        n.fillStyle = ['#ffd9a0', '#fff1cf', '#cfe4ff'][(r() * 3) | 0];
        n.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
      }
      if (style !== 'glass') {
        g.strokeStyle = 'rgba(40,36,32,.75)';
        g.lineWidth = 2;
        if (style === 'balcony') {
          const by = y + 82;
          g.fillStyle = 'rgba(0,0,0,.2)';
          g.fillRect(x + 10, by + 34, 108, 10);
          g.fillStyle = '#d5cdbd';
          g.fillRect(x + 8, by + 26, 112, 9);
          for (let k = 0; k <= 12; k++) { g.beginPath(); g.moveTo(x + 12 + k * 8.7, by - 2); g.lineTo(x + 12 + k * 8.7, by + 26); g.stroke(); }
          g.strokeRect(x + 10, by - 2, 108, 2);
          if (r() < 0.45) { // tulsi and money plants along the railing
            for (let k = 0; k < 4; k++) {
              const px = x + 20 + k * 26 + r() * 8;
              g.fillStyle = '#a8542f';
              g.fillRect(px - 5, by + 14, 10, 12);
              g.fillStyle = `hsl(${95 + r() * 35},45%,${26 + r() * 16}%)`;
              g.beginPath();
              g.ellipse(px, by + 6, 11, 9, 0, 0, 7);
              g.fill();
            }
          }
          if (r() < 0.35) { // washing on the line
            for (let k = 0; k < 3; k++) {
              g.fillStyle = ['#c9453b', '#2f6fb0', '#e8b33a', '#3f8f6a', '#c7468a'][(r() * 5) | 0];
              g.fillRect(x + 18 + k * 30, by + 1, 20, 14 + r() * 14);
            }
          }
        } else {
          for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(wx + (ww * k) / 6, wy); g.lineTo(wx + (ww * k) / 6, wy + wh); g.stroke(); }
          g.fillStyle = '#cfc8b8';
          g.fillRect(wx - 6, wy + wh + 2, ww + 12, 7);
        }
        if (r() < 0.25) { // air-conditioner
          g.fillStyle = '#d9dcdd';
          g.fillRect(x + 84, y + 96, 34, 22);
          g.fillStyle = '#6d747a';
          g.fillRect(x + 90, y + 100, 16, 14);
        }
      }
    }
    g.fillStyle = 'rgba(0,0,0,.14)';
    g.fillRect(0, row * 128 + 124, 512, 4);
  }
  weather(g, 512, 512);
  return { map: texture(c), glow: texture(e) };
}

function shops() {
  const [c, g] = canvas(512, 128), [e, n] = canvas(512, 128);
  g.fillStyle = '#d8d0c0';
  g.fillRect(0, 0, 512, 128);
  n.fillStyle = '#000';
  n.fillRect(0, 0, 512, 128);
  const signs = ['#b8332b', '#1f5ea8', '#e0a11b', '#1f7a55', '#7b3f8c', '#d65a1f'];
  for (let i = 0; i < 4; i++) {
    const x = i * 128;
    const open = i % 2 === 0 || r() < 0.3;
    g.fillStyle = open ? '#2c2622' : '#7d848a';
    g.fillRect(x + 10, 36, 108, 92);
    if (open) {
      for (let k = 0; k < 60; k++) {
        g.fillStyle = `hsl(${r() * 360},55%,${35 + r() * 30}%)`;
        g.fillRect(x + 14 + r() * 92, 50 + r() * 62, 6 + r() * 9, 6 + r() * 12);
      }
      n.fillStyle = '#ffdca0';
      n.fillRect(x + 14, 42, 100, 82);
    } else {
      g.strokeStyle = 'rgba(0,0,0,.35)';
      for (let y = 40; y < 128; y += 7) { g.beginPath(); g.moveTo(x + 10, y); g.lineTo(x + 118, y); g.stroke(); }
    }
    const colour = signs[(r() * signs.length) | 0];
    g.fillStyle = colour;
    g.fillRect(x + 6, 6, 116, 28);
    n.fillStyle = colour;
    n.fillRect(x + 6, 6, 116, 28);
    // real Gujarati shop words instead of painted-on gibberish
    const words = ['લોચો', 'ખમણ', 'ચા', 'સાડી', 'હીરા', 'કાપડ', 'ઘારી', 'ભજિયા', 'પાન', 'મીઠાઈ', 'કોલ્ડ કોકો', 'ફરસાણ'];
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 19px "Nirmala UI", system-ui, sans-serif';
    g.fillText(words[(r() * words.length) | 0], x + 64, 21, 108);
  }
  weather(g, 512, 128);
  return { map: texture(c), glow: texture(e) };
}

function asphalt(marked) {
  const [c, g] = canvas(256);
  g.fillStyle = '#55565a';
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 9000, ['#47484c', '#63646a', '#5c5b58', '#3f4044'], 2);
  for (let i = 0; i < 14; i++) { // patched tar
    g.fillStyle = 'rgba(25,25,28,.18)';
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 6 + r() * 30, 4 + r() * 14, r() * 3, 0, 7);
    g.fill();
  }
  if (marked) {
    g.fillStyle = '#d9d6c8';
    g.fillRect(9, 0, 4, 256);
    g.fillRect(243, 0, 4, 256);
    if (marked === 'oneway') g.fillRect(126, 20, 4, 110); // a lane line, not a centre line
    else {
      g.fillStyle = '#e8c65a';
      g.fillRect(125, 20, 6, 110);
    }
  }
  return texture(c);
}

function noise(base, shades, n, size) {
  const [c, g] = canvas(256);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, n, shades, size);
  return texture(c);
}

function roof() {
  const [c, g] = canvas(256);
  g.fillStyle = '#c9c4ba';
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 5000, ['#b5afa3', '#d8d3c9', '#a8a298'], 3);
  for (let i = 0; i < 25; i++) {
    g.fillStyle = 'rgba(70,60,45,.12)';
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 8 + r() * 34, 6 + r() * 22, r() * 3, 0, 7);
    g.fill();
  }
  return texture(c);
}

function leaves() {
  const [c, g] = canvas(256);
  for (let i = 0; i < 950; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 118;
    g.fillStyle = `hsl(${88 + r() * 40},${38 + r() * 25}%,${18 + r() * 26}%)`;
    g.beginPath();
    g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 9, 4, r() * 6.28, 0, 7);
    g.fill();
  }
  return texture(c);
}

// bumpy normal map for the moving river
function ripples() {
  const [c, g] = canvas(256);
  const img = g.createImageData(256, 256);
  const h = (x, y) => Math.sin((x * 6.283 * 3 + y * 6.283) / 256) * 0.5
    + Math.sin((x * 6.283 * -2 + y * 6.283 * 5) / 256) * 0.3 + Math.sin((x * 6.283 * 9 + y * 6.283 * 7) / 256) * 0.14;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      img.data[i] = 128 + (h(x - 2, y) - h(x + 2, y)) * 200;
      img.data[i + 1] = 128 + (h(x, y - 2) - h(x, y + 2)) * 200;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return texture(c, false);
}

export function makeTextures() {
  return {
    facades: [facade('grill'), facade('balcony'), facade('glass')],
    shops: shops(),
    road: asphalt(true),
    oneway: asphalt('oneway'),
    lane: asphalt(false),
    paving: noise('#b3aa9a', ['#9c9383', '#c4bcad', '#8d8475'], 4000, 4),
    ground: noise('#8f8c68', ['#7b7a55', '#a39a76', '#667347', '#98865f', '#70804a'], 9000, 5),
    roof: roof(),
    leaves: leaves(),
    ripples: ripples(),
  };
}

// The banners strung across Surat's big roads: textile and diamond ads,
// festival greetings and food taunts, in Gujarati first like the real ones.
export const BANNERS = [
  ['કાપડ માર્કેટ', 'TEXTILE MARKET · RING ROAD', '#a62c25'],
  ['હીરા બજાર', 'DIAMOND MARKET · MAHIDHARPURA', '#154d8c'],
  ['લોચો ખાધો?', 'SURAT RUNS ON LOCHO', '#b5561a'],
  ['ઉત્તરાયણ આવી રહ્યું છે!', 'KAYPO CHE! · 14 JANUARY', '#7a2f7a'],
  ['ચા પીશો?', 'CUTTING CHAI · RS 10', '#0f6b4a'],
  ['સુરત જમણવાર', 'EAT LIKE A SURTI', '#8c1d5a'],
  ['સાડી સેલ', 'SAREE SALE · FACTORY RATE', '#c2185b'],
  ['તાપી કિનારે', 'EVENINGS ON THE TAPI', '#0d5a6b'],
];

export function bannerTexture([title, sub, background]) {
  const [c, g] = canvas(1024, 160);
  g.fillStyle = background;
  g.fillRect(0, 0, 1024, 160);
  g.fillStyle = 'rgba(255,255,255,.16)';
  for (let x = 0; x < 1024; x += 64) g.fillRect(x, 0, 30, 160); // printed-cloth stripes
  g.strokeStyle = 'rgba(255,255,255,.92)';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 1004, 140);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 64px "Nirmala UI", system-ui, sans-serif';
  g.fillText(title, 512, 58, 960);
  g.font = '700 34px system-ui, sans-serif';
  g.fillStyle = 'rgba(255,255,255,.88)';
  g.fillText(sub, 512, 122, 960);
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// A green highway direction board: Gujarati first, English under it,
// arrow and kilometres on the right, the way Surat's junctions signpost.
export function directionTexture(rows) {
  const [c, g] = canvas(640, 112 * rows.length + 24);
  g.fillStyle = '#0b5d3b';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#fff';
  g.lineWidth = 6;
  g.strokeRect(8, 8, c.width - 16, c.height - 16);
  g.textBaseline = 'middle';
  rows.forEach(([gu, en, arrow, km], i) => {
    const y = 24 + i * 112;
    if (i) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(24, y - 8, c.width - 48, 2); }
    g.fillStyle = '#fff';
    g.textAlign = 'left';
    g.font = '800 44px "Nirmala UI", system-ui, sans-serif';
    g.fillText(gu, 28, y + 30, 380);
    g.font = '700 30px system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.fillText(en.toUpperCase(), 28, y + 76, 380);
    g.textAlign = 'right';
    g.fillStyle = '#ffd34d';
    g.font = '800 54px system-ui, sans-serif';
    g.fillText(arrow, c.width - 118, y + 44);
    g.fillStyle = '#fff';
    g.font = '800 38px system-ui, sans-serif';
    g.fillText(km, c.width - 26, y + 44);
  });
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// A painted signboard with a real name on it.
export function signTexture(text, background) {
  const [c, g] = canvas(512, 112);
  g.fillStyle = background;
  g.fillRect(0, 0, 512, 112);
  g.strokeStyle = 'rgba(255,255,255,.9)';
  g.lineWidth = 5;
  g.strokeRect(6, 6, 500, 100);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 54;
  do g.font = `700 ${size}px "Nirmala UI", system-ui, sans-serif`;
  while (g.measureText(text).width > 476 && (size -= 3) > 20);
  g.fillText(text, 256, 58, 480);
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
