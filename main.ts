// news-image-20261206 — Sunday 6 December 2026, drawn as a newspaper front page.
//
// A single self-contained Node program (standard library only, no network):
// it rasterises a 1024x1024 front page in memory — masthead, lead story and
// illustrated panels for the day's real news — encodes it as a PNG with a
// from-scratch encoder (zlib deflate + CRC32), and writes it to
// $MAKEFUN_OUTPUT_DIR/entry.png (or /output/entry.png in the sandbox).
// Deterministic: no clock, no randomness except a fixed-seed generator,
// so two runs produce identical bytes.
//
// Run locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------------------
// 5x7 bitmap font, drawn from scratch for this page. Upper and lower case,
// digits and common punctuation. Each glyph is 7 rows of 5 cells ('#' = ink).
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  a: ['00000', '00000', '01110', '00001', '01111', '10001', '01111'],
  b: ['10000', '10000', '11110', '10001', '10001', '10001', '11110'],
  c: ['00000', '00000', '01110', '10000', '10000', '10001', '01110'],
  d: ['00001', '00001', '01111', '10001', '10001', '10001', '01111'],
  e: ['00000', '00000', '01110', '10001', '11111', '10000', '01110'],
  f: ['00110', '01000', '01000', '11110', '01000', '01000', '01000'],
  g: ['00000', '00000', '01111', '10001', '10001', '01111', '00001', '01110'].slice(0, 7),
  h: ['10000', '10000', '11110', '10001', '10001', '10001', '10001'],
  i: ['00000', '00100', '00000', '01100', '00100', '00100', '01110'],
  j: ['00010', '00000', '00110', '00010', '00010', '00010', '01100'],
  k: ['10000', '10000', '10010', '10100', '11000', '10100', '10010'],
  l: ['01100', '00100', '00100', '00100', '00100', '00100', '01110'],
  m: ['00000', '00000', '11010', '10101', '10101', '10101', '10101'],
  n: ['00000', '00000', '11110', '10001', '10001', '10001', '10001'],
  o: ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
  p: ['00000', '00000', '11110', '10001', '10001', '11110', '10000'],
  q: ['00000', '00000', '01111', '10001', '10001', '01111', '00001'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  s: ['00000', '00000', '01111', '10000', '01110', '00001', '11110'],
  t: ['00100', '00100', '11110', '00100', '00100', '00100', '00011'],
  u: ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
  v: ['00000', '00000', '10001', '10001', '10001', '01010', '00100'],
  w: ['00000', '00000', '10001', '10101', '10101', '10101', '01010'],
  x: ['00000', '00000', '10001', '01010', '00100', '01010', '10001'],
  y: ['00000', '00000', '10001', '10001', '01111', '00001', '01110'],
  z: ['00000', '00000', '11111', '00010', '00100', '01000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  ';': ['00000', '01100', '01100', '00000', '01100', '00100', '01000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'],
  '"': ['01010', '01010', '00000', '00000', '00000', '00000', '00000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '•': ['00000', '00000', '01100', '01100', '00000', '00000', '00000'],
  '*': ['00000', '10101', '01110', '11111', '01110', '10101', '00000'],
  '—': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
};

// ---------------------------------------------------------------------------
// Tiny raster canvas: an RGB buffer plus rectangles, circles, triangles,
// lines, polygons and bitmap-font text. Colours are [r, g, b] triples.
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

class Canvas {
  readonly w: number;
  readonly h: number;
  private px: Uint8Array;

  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.fill(0, 0, w, h, bg);
  }

  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }

  fill(x: number, y: number, w: number, h: number, c: RGB): void {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(this.w, x + w);
    const y1 = Math.min(this.h, y + h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) this.set(xx, yy, c);
    }
  }

  // Filled circle.
  disc(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = -r; y <= r; y++) {
      const half = Math.floor(Math.sqrt(r * r - y * y));
      for (let x = -half; x <= half; x++) this.set(cx + x, cy + y, c);
    }
  }

  // Bresenham line, with a square brush of the given width.
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, width = 1): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.fill(x - Math.floor(width / 2), y - Math.floor(width / 2), width, width, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  // Filled triangle.
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: RGB): void {
    const minX = Math.max(0, Math.min(ax, bx, cx));
    const maxX = Math.min(this.w - 1, Math.max(ax, bx, cx));
    const minY = Math.max(0, Math.min(ay, by, cy));
    const maxY = Math.min(this.h - 1, Math.max(ay, by, cy));
    const d = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): number =>
      (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1);
    const area = d(ax, ay, bx, by, cx, cy);
    if (area === 0) return;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = d(bx, by, cx, cy, x, y);
        const w1 = d(cx, cy, ax, ay, x, y);
        const w2 = d(ax, ay, bx, by, x, y);
        if ((area > 0 && w0 >= 0 && w1 >= 0 && w2 >= 0) || (area < 0 && w0 <= 0 && w1 <= 0 && w2 <= 0)) this.set(x, y, c);
      }
    }
  }

  // Horizontal band blend: paint rows from top colour to bottom colour.
  vband(x: number, y: number, w: number, h: number, top: RGB, bottom: RGB): void {
    for (let r = 0; r < h; r++) {
      const t = h <= 1 ? 0 : r / (h - 1);
      const c: RGB = [
        Math.round(top[0] + (bottom[0] - top[0]) * t),
        Math.round(top[1] + (bottom[1] - top[1]) * t),
        Math.round(top[2] + (bottom[2] - top[2]) * t),
      ];
      this.fill(x, y + r, w, 1, c);
    }
  }

  // ---- text ---------------------------------------------------------------
  // Width of `text` at the given scale (6 px per glyph cell at scale 1).
  textWidth(text: string, scale: number): number {
    let w = 0;
    for (const ch of text) w += (GLYPHS[ch] ? 6 : 6) * scale;
    return w - scale;
  }

  // Draw one line of text; `bold` overprints one pixel to the right.
  text(x: number, y: number, text: string, scale: number, c: RGB, bold = false): void {
    let cx = x;
    for (const ch of text) {
      const g = GLYPHS[ch];
      if (g) {
        for (let r = 0; r < 7; r++) {
          const row = g[r]!;
          for (let col = 0; col < 5; col++) {
            if (row[col] === '1') {
              this.fill(cx + col * scale, y + r * scale, scale, scale, c);
              if (bold) this.fill(cx + col * scale + 1, y + r * scale, scale, scale, c);
            }
          }
        }
      }
      cx += 6 * scale;
    }
  }

  // Word-wrap `text` into lines no wider than maxW, at the given scale.
  wrap(text: string, maxW: number, scale: number): string[] {
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const word of words) {
      const trial = cur ? `${cur} ${word}` : word;
      if (this.textWidth(trial, scale) <= maxW || !cur) cur = trial;
      else {
        lines.push(cur);
        cur = word;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  // Draw a wrapped paragraph; returns the y just below the last line.
  para(x: number, y: number, text: string, maxW: number, scale: number, c: RGB, leading = 1.6): number {
    const lines = this.wrap(text, maxW, scale);
    const lh = Math.round(7 * scale * leading);
    lines.forEach((ln, i) => this.text(x, y + i * lh, ln, scale, c));
    return y + lines.length * lh;
  }

  // Centred one-line text.
  centre(y: number, text: string, scale: number, c: RGB, bold = false): void {
    this.text(Math.round((this.w - this.textWidth(text, scale)) / 2), y, text, scale, c, bold);
  }

  // Encode the buffer as a PNG (truecolour, filter 0 per row).
  toPng(): Buffer {
    const raw = Buffer.alloc(this.h * (1 + this.w * 3));
    for (let y = 0; y < this.h; y++) {
      raw[y * (1 + this.w * 3)] = 0;
      raw.set(this.px.subarray(y * this.w * 3, (y + 1) * this.w * 3), y * (1 + this.w * 3) + 1);
    }
    const idat = deflateSync(raw, { level: 9 });
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 2; // colour type 2 = RGB
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', idat),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

// CRC-32 (IEEE) over a buffer.
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Fixed-seed generator so star fields and texture are identical every run.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

const PAPER: RGB = [246, 241, 227];
const INK: RGB = [20, 20, 20];
const RED: RGB = [176, 30, 36];
const GREY: RGB = [90, 86, 78];
const LIGHT: RGB = [233, 226, 208];

// ---------------------------------------------------------------------------
// Illustrated panels — each scene is drawn from rectangles, discs, triangles
// and lines, no external assets.
// ---------------------------------------------------------------------------

// Gaza City at night: skyline, lit windows, smoke column, blast burst.
function drawGaza(c: Canvas, x: number, y: number, w: number, h: number): void {
  c.vband(x, y, w, h, [43, 38, 58], [214, 122, 62]);
  // Distant skyline.
  const rng = mulberry32(61);
  let bx = x;
  while (bx < x + w) {
    const bw = 26 + Math.floor(rng() * 44);
    const bh = 40 + Math.floor(rng() * 90);
    c.fill(bx, y + h - bh - 26, bw, bh + 26, [28, 26, 38]);
    // Lit windows.
    for (let wy = y + h - bh - 18; wy < y + h - 34; wy += 14) {
      for (let wx = bx + 5; wx < bx + bw - 6; wx += 11) {
        if (rng() < 0.45) c.fill(wx, wy, 4, 6, [245, 201, 92]);
      }
    }
    bx += bw + 4;
  }
  // Ground line.
  c.fill(x, y + h - 26, w, 26, [18, 16, 24]);
  // Blast burst above the centre building.
  const cx = x + Math.floor(w * 0.58);
  const cy = y + Math.floor(h * 0.42);
  for (const [r, col] of [
    [64, [232, 90, 32]],
    [46, [245, 150, 40]],
    [30, [250, 205, 80]],
    [16, [255, 238, 170]],
  ] as [number, RGB][]) c.disc(cx, cy, r, col);
  // Blast rays.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    c.line(cx, cy, Math.round(cx + Math.cos(a) * 92), Math.round(cy + Math.sin(a) * 92), [245, 150, 40], 3);
  }
  // Smoke column rising straight up from the blast.
  for (let i = 0; i < 5; i++) {
    const sx = cx + 8 + i * 3;
    const sy = cy - 52 - i * 11;
    c.disc(sx, sy, 20 - i * 2, [96, 92, 96]);
    c.disc(sx + 6, sy - 3, 13 - i, [128, 124, 128]);
  }
  // Caption strip.
  c.fill(x, y + h - 30, w, 30, [16, 16, 16]);
  c.text(x + 12, y + h - 22, 'GAZA CITY - OVERNIGHT STRIKE', 2, [246, 241, 227]);
}

// Reko Diq open-pit mine in the Balochistan desert.
function drawMine(c: Canvas, x: number, y: number, w: number, h: number): void {
  c.vband(x, y, w, h, [238, 214, 168], [226, 182, 120]);
  c.disc(x + Math.floor(w * 0.82), y + 26, 18, [250, 226, 150]);
  // Mountains.
  c.tri(x, y + 78, x + 120, y + 12, x + 230, y + 78, [169, 124, 80]);
  c.tri(x + 150, y + 78, x + 300, y + 4, x + w, y + 78, [138, 95, 61]);
  c.fill(x, y + 78, w, h - 78, [196, 143, 78]);
  // Terraced pit: nested V-shaped cuts, widest at the top, down to the
  // caption strip.
  const cx = x + Math.floor(w * 0.5);
  const pitTop = y + 28;
  const pitBot = y + h - 26;
  const layers: [number, RGB][] = [
    [130, [150, 92, 46]],
    [105, [172, 110, 58]],
    [80, [150, 92, 46]],
    [55, [172, 110, 58]],
    [30, [120, 72, 36]],
  ];
  for (const [hw, col] of layers) c.tri(cx - hw, pitTop, cx + hw, pitTop, cx, pitBot, col);
  // Haul truck on the flat ground left of the pit.
  const tx = x + 30;
  const ty = pitBot - 4;
  c.fill(tx, ty - 12, 34, 12, [60, 52, 40]);
  c.fill(tx + 24, ty - 20, 12, 8, [60, 52, 40]);
  c.disc(tx + 8, ty, 5, [30, 28, 24]);
  c.disc(tx + 28, ty, 5, [30, 28, 24]);
  c.fill(x, y + h - 26, w, 26, [16, 16, 16]);
  c.text(x + 12, y + h - 19, 'REKO DIQ, BALOCHISTAN', 2, [246, 241, 227]);
}

// Fort Hood: US flag over a dark field.
function drawFortHood(c: Canvas, x: number, y: number, w: number, h: number): void {
  c.fill(x, y, w, h, [32, 40, 66]);
  // Flag.
  const fx = x + 14;
  const fy = y + 6;
  const fw = w - 28;
  const fh = h - 38;
  for (let s = 0; s < 13; s++) {
    c.fill(fx, fy + Math.floor((s * fh) / 13), fw, Math.ceil(fh / 13), s % 2 === 0 ? [178, 34, 52] : [246, 241, 227]);
  }
  const cw = Math.floor(fw * 0.4);
  const ch = Math.floor((fh * 7) / 13);
  c.fill(fx, fy, cw, ch, [36, 54, 110]);
  const rng = mulberry32(7);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 6; col++) {
      if (rng() < 0.9) c.disc(fx + 9 + col * 18 + (r % 2) * 9, fy + 4 + r * 6, 2, [246, 241, 227]);
    }
  }
  c.fill(x, y + h - 26, w, 26, [16, 16, 16]);
  c.text(x + 12, y + h - 19, 'FORT HOOD, TEXAS', 2, [246, 241, 227]);
}

// Strait of Hormuz: tankers on fire at dusk. The sea band sits above the
// caption strip; the tanker hulls and flames are kept inside it.
function drawHormuz(c: Canvas, x: number, y: number, w: number, h: number): void {
  c.vband(x, y, w, h, [222, 138, 74], [122, 62, 52]);
  const seaY = y + 30;
  const capY = y + h - 26;
  c.fill(x, seaY, w, capY - seaY, [24, 58, 82]);
  c.fill(x, seaY, w, 3, [90, 140, 170]);
  // Sun low on the horizon.
  c.disc(x + Math.floor(w * 0.86), seaY - 8, 14, [250, 200, 110]);
  // Tanker one (left, burning).
  const t1x = x + 24;
  c.fill(t1x, seaY + 8, 190, 14, [20, 20, 22]);
  c.fill(t1x, seaY + 20, 190, 4, [140, 40, 30]);
  c.fill(t1x + 130, seaY - 6, 34, 14, [220, 214, 200]);
  c.fill(t1x + 168, seaY - 2, 8, 10, [178, 34, 52]);
  // Flames above tanker one.
  const fx = t1x + 70;
  const fy = seaY + 6;
  for (const [r, col] of [
    [22, [232, 90, 32]],
    [16, [245, 150, 40]],
    [10, [250, 205, 80]],
  ] as [number, RGB][]) c.disc(fx, fy - 6, r, col);
  c.tri(fx - 12, fy, fx, fy - 32, fx + 12, fy, [245, 150, 40]);
  c.tri(fx - 5, fy, fx + 6, fy - 38, fx + 15, fy, [250, 205, 80]);
  // Smoke rising straight up.
  for (let i = 0; i < 4; i++) c.disc(fx + 6 + i * 2, fy - 26 - i * 8, 11 - i * 2, [120, 116, 120]);
  // Tanker two (right, distant).
  const t2x = x + w - 210;
  c.fill(t2x, seaY + 12, 150, 10, [30, 32, 38]);
  c.fill(t2x + 100, seaY + 2, 26, 10, [200, 194, 180]);
  // Sea shimmer, kept inside the sea band above the caption strip.
  const rng = mulberry32(99);
  for (let i = 0; i < 18; i++) {
    c.fill(x + Math.floor(rng() * w), seaY + 18 + Math.floor(rng() * 5), 18 + Math.floor(rng() * 26), 2, [70, 120, 150]);
  }
  c.fill(x, capY, w, 26, [16, 16, 16]);
  c.text(x + 12, capY + 7, 'STRAIT OF HORMUZ', 2, [246, 241, 227]);
}

// Small icons for the "Also today" strip.
function drawIcon(c: Canvas, kind: string, x: number, y: number, s: number): void {
  const rng = mulberry32(kind.length * 31 + 5);
  if (kind === 'dam') {
    c.fill(x, y, s, s, [190, 200, 210]);
    c.fill(x + 4, y + s - 14, s - 8, 4, [40, 90, 140]);
    c.fill(x + 4, y + s - 8, s - 8, 4, [40, 90, 140]);
    c.fill(x, y + 8, s, 6, [120, 120, 120]);
  } else if (kind === 'jobs') {
    c.fill(x, y, s, s, [246, 241, 227]);
    c.fill(x + 4, y + 14, 8, s - 18, [40, 90, 140]);
    c.fill(x + 16, y + 20, 8, s - 24, [176, 30, 36]);
    c.fill(x + 28, y + 8, 8, s - 12, [40, 90, 140]);
    c.line(x + 2, y + s - 4, x + s - 2, y + s - 4, INK, 2);
  } else if (kind === 'stars') {
    c.fill(x, y, s, s, [18, 20, 40]);
    for (let i = 0; i < 26; i++) {
      const r = rng();
      c.disc(x + 3 + Math.floor(rng() * (s - 6)), y + 3 + Math.floor(rng() * (s - 6)), r < 0.2 ? 2 : 1, [255, 255, 255]);
    }
    c.disc(x + Math.floor(s / 2), y + Math.floor(s / 2), 3, [250, 205, 80]);
  } else if (kind === 'vote') {
    c.fill(x, y, s, s, [246, 241, 227]);
    c.fill(x + 6, y + s - 16, s - 12, 12, [120, 90, 60]);
    c.fill(x + 4, y + s - 20, s - 8, 4, [90, 66, 44]);
    c.fill(x + Math.floor(s / 2) - 3, y + 4, 6, 14, [246, 241, 227]);
    c.line(x + Math.floor(s / 2) - 3, y + 4, x + Math.floor(s / 2) + 8, y - 2, INK, 2);
  } else {
    // Chequered flag.
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        c.fill(x + (col * s) / 4, y + (r * s) / 4, s / 4, s / 4, (r + col) % 2 === 0 ? INK : [246, 241, 227]);
      }
    }
    c.line(x, y, x, y + s, INK, 2);
  }
}

// ---------------------------------------------------------------------------
// The front page.
// ---------------------------------------------------------------------------

function buildPage(): Canvas {
  const W = 1024;
  const H = 1024;
  const c = new Canvas(W, H, PAPER);

  // Frame.
  c.fill(0, 0, W, 4, INK);
  c.fill(0, H - 4, W, 4, INK);
  c.fill(0, 0, 4, H, INK);
  c.fill(W - 4, 0, 4, H, INK);

  // ---- Masthead ------------------------------------------------------------
  c.centre(18, 'THE WORLD TODAY', 6, INK, true);
  c.fill(20, 84, W - 40, 3, INK);
  c.fill(20, 90, W - 40, 1, INK);
  c.text(20, 100, 'SUNDAY, 6 DECEMBER 2026', 3, RED, true);
  const right = 'ONE DAY - ONE PAGE';
  c.text(W - 20 - c.textWidth(right, 2), 106, right, 2, GREY, true);

  // ---- Lead story: Gaza ----------------------------------------------------
  let y = 136;
  c.text(20, y, 'GAZA  •  MIDDLE EAST', 2, RED, true);
  y += 26;
  const leadLines = c.wrap('ISRAEL SAYS IT KILLED HAMAS MILITARY CHIEF IN GAZA', 984, 4);
  leadLines.forEach((ln, i) => c.text(20, y + i * Math.round(7 * 4 * 1.15), ln, 4, INK, true));
  y += leadLines.length * Math.round(7 * 4 * 1.15) + 8;
  const sceneY = y;
  const sceneH = 170;
  drawGaza(c, 20, sceneY, 560, sceneH);
  const tx = 600;
  const tw = 404;
  let ty = sceneY + 2;
  ty = c.para(tx, ty, 'Netanyahu and Katz say an overnight strike killed Nafez Sabih, the fifth Hamas military chief since October 2023.', tw, 2, INK, 1.5);
  ty += 6;
  c.para(tx, ty, 'Four killed and nine wounded in the Gaza City apartment hit; Hamas has not confirmed his death.', tw, 2, INK, 1.5);
  y = sceneY + sceneH + 12;
  c.fill(20, y, W - 40, 2, INK);
  y += 12;

  // ---- Row two: Reko Diq + Fort Hood ---------------------------------------
  const row2Y = y;
  const colW = 482;
  const headH = (head: string): number => c.wrap(head, colW, 3).length * Math.round(7 * 3 * 1.15);
  // Left: Reko Diq.
  c.text(20, row2Y, 'PAKISTAN', 2, RED, true);
  c.para(20, row2Y + 26, 'GUNMEN KILL 8 AT PAKISTAN MINE', colW, 3, INK, 1.15);
  const scene2Y = row2Y + 26 + headH('GUNMEN KILL 8 AT PAKISTAN MINE') + 6;
  drawMine(c, 20, scene2Y, colW, 80);
  c.para(20, scene2Y + 90, "Gunmen stormed the Reko Diq copper and gold mine in Balochistan, run by Canada's Barrick. Eight hostages were killed, including three foreigners. Pakistan blamed an 'Indian proxy'; India called it baseless.", colW, 2, INK, 1.45);
  // Right: Fort Hood.
  const rx = 522;
  c.text(rx, row2Y, 'UNITED STATES', 2, RED, true);
  c.para(rx, row2Y + 26, 'FIRING SQUAD EXECUTES FORT HOOD GUNMAN', colW, 3, INK, 1.15);
  drawFortHood(c, rx, scene2Y, colW, 80);
  c.para(rx, scene2Y + 90, 'Nidal Hasan, 56, was shot dead on Saturday at the Texas base where he killed 13 people in 2009. The first US military execution since 1961 - and the first by firing squad since 1945.', colW, 2, INK, 1.45);
  y = scene2Y + 90 + 5 * Math.round(7 * 2 * 1.45) + 10;
  c.fill(20, y, W - 40, 2, INK);
  y += 12;

  // ---- Row three: Hormuz ----------------------------------------------------
  const row3Y = y;
  c.text(20, row3Y, 'THE GULF', 2, RED, true);
  c.para(20, row3Y + 26, 'FIVE TANKERS ABLAZE IN THE STRAIT OF HORMUZ', 984, 3, INK, 1.15);
  const hzY = row3Y + 56;
  drawHormuz(c, 20, hzY, 420, 80);
  c.para(460, hzY + 2, 'Iran said five tankers caught fire in a ship-to-ship transfer. A US F-16 went down nearby; its pilot was rescued off Oman.', 544, 2, INK, 1.5);
  y = hzY + 80 + 10;
  c.fill(20, y, W - 40, 2, INK);
  y += 10;

  // ---- Also today ------------------------------------------------------------
  c.text(20, y, 'ALSO TODAY', 2, RED, true);
  y += 24;
  const briefs: [string, string, string][] = [
    ['dam', 'UKRAINE', '12 killed in Russian strikes on Kyiv; Kaniv dam hit. Zaporizhzhia back on grid.'],
    ['jobs', 'US JOBS', 'Payrolls fell 6,000 in November; jobless rate 4%.'],
    ['stars', 'SPACE', "ESA's Gaia releases a map of 2 billion stars."],
    ['vote', 'GAMBIA', 'Gambians vote as President Barrow seeks a third term.'],
    ['flag', 'SPORT', 'Isack Hadjar takes his first F1 pole at the Abu Dhabi finale.'],
  ];
  const bw = 192;
  briefs.forEach(([kind, head, body], i) => {
    const bx = 20 + i * (bw + 2);
    drawIcon(c, kind, bx, y, 28);
    c.text(bx, y + 34, head, 2, INK, true);
    c.para(bx, y + 52, body, bw - 6, 1, GREY, 1.5);
    if (i < briefs.length - 1) c.fill(bx + bw - 1, y, 1, 84, [200, 192, 172]);
  });

  // ---- Footer ----------------------------------------------------------------
  c.fill(20, H - 34, W - 40, 1, INK);
  c.centre(H - 26, 'COMPILED FROM WIRE REPORTS  •  SUNDAY 6 DECEMBER 2026', 2, GREY);
  return c;
}

// ---------------------------------------------------------------------------
// Entry point.
// ---------------------------------------------------------------------------

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const png = buildPage().toPng();
writeFileSync(join(outDir, 'entry.png'), png);
console.log(`wrote ${join(outDir, 'entry.png')} (${png.length} bytes, 1024x1024)`);
if (png.length > 1048576) console.error('picture cap: entry.png is over 1 MiB');
