// news-image-20261128 - "The World Today": a front page summing up
// Saturday 28 November 2026 in one image.
//
// Pure TypeScript, Node stdlib only, no network, no files read at run time.
// Everything (rasterizer, 5x7 bitmap font, PNG encoder) is written here.
// Deterministic: the same input always produces byte-identical output.

import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------- font ----
// 5x7 bitmap font. Each glyph is 7 rows of 5 characters ('#' = ink).
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#...."],
  "&": [".###.", "#...#", "#...#", ".#...", "#.#.#", "#..#.", ".##.#"],
  "%": ["#...#", "#..#.", "...#.", "..#..", ".#...", "#..#.", "#...#"],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
};

// ------------------------------------------------------------- canvas ----
type RGB = [number, number, number];
const PAPER: RGB = [248, 244, 233];
const INK: RGB = [17, 17, 17];
const RED: RGB = [163, 18, 18];
const BLUE: RGB = [28, 77, 143];
const GREY: RGB = [85, 85, 85];
const ORANGE: RGB = [214, 110, 20];
const GOLD: RGB = [196, 154, 32];
const GREEN: RGB = [34, 110, 60];
const WHITE: RGB = [255, 255, 255];

class Canvas {
  readonly w: number;
  readonly h: number;
  private px: Uint8Array;
  constructor(w: number, h: number, bg: RGB) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.fill(bg);
  }
  fill(c: RGB): void {
    for (let i = 0; i < this.px.length; i += 3) {
      this.px[i] = c[0];
      this.px[i + 1] = c[1];
      this.px[i + 2] = c[2];
    }
  }
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    this.px[i] = c[0];
    this.px[i + 1] = c[1];
    this.px[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  hline(x0: number, x1: number, y: number, c: RGB, t = 1): void {
    for (let t0 = 0; t0 < t; t0++)
      for (let x = x0; x <= x1; x++) this.set(x, y + t0, c);
  }
  vline(x: number, y0: number, y1: number, c: RGB, t = 1): void {
    for (let t0 = 0; t0 < t; t0++)
      for (let y = y0; y <= y1; y++) this.set(x + t0, y, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (;;) {
      this.set(x, y, c);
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
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
  }
  ring(cx: number, cy: number, r: number, c: RGB, t = 2): void {
    for (let a = 0; a < 360; a += 1) {
      const rad = (a * Math.PI) / 180;
      for (let k = 0; k < t; k++) {
        this.set(Math.round(cx + (r - k) * Math.cos(rad)), Math.round(cy + (r - k) * Math.sin(rad)), c);
      }
    }
  }
  // Filled triangle via scanline interpolation.
  triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
    const minY = Math.min(y0, y1, y2);
    const maxY = Math.max(y0, y1, y2);
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      const edges: [number, number, number, number][] = [
        [x0, y0, x1, y1],
        [x1, y1, x2, y2],
        [x2, y2, x0, y0],
      ];
      for (const [ax, ay, bx, by] of edges) {
        if ((ay <= y && by > y) || (by <= y && ay > y)) {
          xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
        }
      }
      if (xs.length >= 2) {
        const lo = Math.round(Math.min(...xs));
        const hi = Math.round(Math.max(...xs));
        for (let x = lo; x <= hi; x++) this.set(x, y, c);
      }
    }
  }
  // Spiky starburst (explosion / sun) centred at (cx, cy).
  burst(cx: number, cy: number, rOuter: number, rInner: number, spikes: number, c: RGB): void {
    for (let i = 0; i < spikes; i++) {
      const a0 = (i / spikes) * Math.PI * 2;
      const a1 = ((i + 0.5) / spikes) * Math.PI * 2;
      const a2 = ((i + 1) / spikes) * Math.PI * 2;
      const x0 = Math.round(cx + rOuter * Math.cos(a0));
      const y0 = Math.round(cy + rOuter * Math.sin(a0));
      const x1 = Math.round(cx + rInner * Math.cos(a1));
      const y1 = Math.round(cy + rInner * Math.sin(a1));
      const x2 = Math.round(cx + rOuter * Math.cos(a2));
      const y2 = Math.round(cy + rOuter * Math.sin(a2));
      this.triangle(cx, cy, x0, y0, x1, y1, c);
      this.triangle(cx, cy, x1, y1, x2, y2, c);
    }
    this.circle(cx, cy, rInner, c);
  }
  // ---- text ----
  textWidth(s: string, scale: number): number {
    return s.length * 6 * scale - scale;
  }
  drawText(x: number, y: number, s: string, scale: number, c: RGB, bold = false): void {
    const up = s.toUpperCase();
    let cx = x;
    for (const ch of up) {
      const g = FONT[ch] ?? FONT["?"];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (g[row][col] === "#") {
            this.rect(cx + col * scale, y + row * scale, scale, scale, c);
            if (bold) this.rect(cx + col * scale + 1, y + row * scale, scale, scale, c);
          }
        }
      }
      cx += 6 * scale;
    }
  }
  drawTextCentered(cx: number, y: number, s: string, scale: number, c: RGB, bold = false): void {
    this.drawText(cx - Math.floor(this.textWidth(s, scale) / 2), y, s, scale, c, bold);
  }
  // Word-wrap into lines of at most maxW pixels; returns lines.
  wrap(s: string, scale: number, maxW: number): string[] {
    const words = s.split(" ");
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const trial = cur ? cur + " " + w : w;
      if (this.textWidth(trial, scale) <= maxW || !cur) cur = trial;
      else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  drawPara(x: number, y: number, s: string, scale: number, maxW: number, c: RGB, lineH?: number): number {
    const lines = this.wrap(s, scale, maxW);
    const lh = lineH ?? 9 * scale;
    lines.forEach((ln, i) => this.drawText(x, y + i * lh, ln, scale, c));
    return y + lines.length * lh;
  }
  bytes(): Uint8Array {
    return this.px;
  }
}

// -------------------------------------------------------------- PNG ------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcIn = new Uint8Array(4 + data.length);
  crcIn.set(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc32(crcIn));
  return out;
}

function encodePNG(cv: Canvas): Uint8Array {
  const w = cv.w;
  const h = cv.h;
  const raw = new Uint8Array(h * (1 + w * 3));
  const px = cv.bytes();
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    raw.set(px.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// ------------------------------------------------------- illustrations ---
// Small geometric scenes, one per story. All coordinates are local to the
// illustration box (x, y, w, h) passed in.

function drawSchoolBlast(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [232, 222, 198]); // sky panel
  cv.burst(x + w - 52, y + 42, 40, 16, 10, ORANGE);
  cv.burst(x + w - 52, y + 42, 26, 10, 8, RED);
  cv.circle(x + w - 52, y + 42, 9, [255, 214, 90]);
  // school building
  const bx = x + 18;
  const by = y + h - 78;
  cv.rect(bx, by, 150, 78, [176, 148, 110]);
  cv.triangle(bx - 8, by, bx + 75, by - 34, bx + 158, by, RED);
  cv.rect(bx + 62, by + 42, 26, 36, INK); // door
  for (const wx of [bx + 14, bx + 108]) {
    cv.rect(wx, by + 16, 26, 22, WHITE);
    cv.vline(wx + 13, by + 16, by + 38, INK);
    cv.hline(wx, wx + 26, by + 27, INK);
  }
  cv.rect(bx + 150, by + 20, 60, 58, [150, 124, 92]); // side wing
  cv.rect(bx + 164, by + 32, 18, 16, WHITE);
  cv.rect(bx + 188, by + 32, 18, 16, WHITE);
  // ground line + debris dots
  cv.hline(x + 8, x + w - 8, y + h - 2, INK, 2);
  cv.circle(x + 40, y + h - 14, 3, INK);
  cv.circle(x + 230, y + h - 10, 2, INK);
}

function drawDrone(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [210, 224, 238]); // sky
  for (const [dx, dy] of [[18, 16], [w - 40, 26], [w / 2, 10]] as const) {
    cv.circle(x + dx, y + dy, 7, WHITE);
    cv.circle(x + dx + 10, y + dy + 3, 5, WHITE);
  }
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2) + 6;
  // rotor arms
  cv.line(cx - 58, cy - 26, cx + 58, cy + 26, INK);
  cv.line(cx - 58, cy + 26, cx + 58, cy - 26, INK);
  // rotors
  for (const [rx, ry] of [[cx - 58, cy - 26], [cx + 58, cy + 26], [cx - 58, cy + 26], [cx + 58, cy - 26]] as const) {
    cv.line(rx - 18, ry, rx + 18, ry, INK);
    cv.circle(rx, ry, 4, INK);
  }
  // body + camera eye
  cv.rect(cx - 26, cy - 12, 52, 24, INK);
  cv.circle(cx, cy, 8, RED);
  cv.circle(cx, cy, 3, WHITE);
  // ground + tiny houses
  cv.rect(x, y + h - 16, w, 16, GREEN);
  cv.rect(x + 20, y + h - 30, 22, 14, [176, 148, 110]);
  cv.rect(x + w - 48, y + h - 28, 20, 12, [176, 148, 110]);
}

function drawBallot(cv: Canvas, x: number, y: number, w: number, h: number, flag: "tw" | "es"): void {
  cv.rect(x, y, w, h, [232, 222, 198]);
  // ballot box
  const bx = x + Math.floor(w / 2) - 52;
  const by = y + h - 48;
  cv.rect(bx, by, 104, 48, BLUE);
  cv.rect(bx - 6, by - 6, 116, 8, INK);
  cv.rect(bx + 34, by - 4, 36, 4, PAPER); // slot
  // ballot paper going in, with a tick
  cv.rect(bx + 30, y + 6, 44, 32, WHITE);
  cv.line(bx + 36, y + 24, bx + 44, y + 34, RED);
  cv.line(bx + 44, y + 34, bx + 64, y + 12, RED);
  // flag strip on the box
  if (flag === "tw") {
    cv.rect(bx, by + 34, 104, 14, RED);
    cv.circle(bx + 16, by + 41, 5, WHITE);
  } else {
    cv.rect(bx, by, 104, 9, RED);
    cv.rect(bx, by + 9, 104, 9, GOLD);
    cv.rect(bx, by + 18, 104, 9, RED);
  }
  // queue dots = voters
  for (let i = 0; i < 4; i++) {
    cv.circle(x + 16 + i * 16, y + h - 8, 5, INK);
  }
}

function drawColumns(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [222, 232, 222]); // sky
  // parliament front
  const bx = x + 24;
  const by = y + h - 48;
  cv.triangle(bx - 6, by, bx + Math.floor((w - 48) / 2), by - 12, bx + w - 48 + 6, by, RED);
  cv.rect(bx, by, w - 48, 48, [226, 214, 184]);
  for (let i = 0; i < 5; i++) {
    const cx0 = bx + 14 + i * Math.floor((w - 76) / 4);
    cv.rect(cx0, by + 8, 10, 32, WHITE);
    cv.rect(cx0 - 2, by + 5, 14, 5, INK);
  }
  cv.rect(bx + Math.floor((w - 48) / 2) - 14, by + 22, 28, 26, INK);
  cv.hline(x + 8, x + w - 8, y + h - 2, INK, 2);
  // rising sun / change arrow
  cv.line(x + w - 34, y + 22, x + w - 34, y + 44, GREEN);
  cv.line(x + w - 34, y + 22, x + w - 42, y + 30, GREEN);
  cv.line(x + w - 34, y + 22, x + w - 26, y + 30, GREEN);
}

function drawGavel(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [232, 222, 198]);
  // sound block
  cv.rect(x + Math.floor(w / 2) - 46, y + h - 26, 92, 14, INK);
  cv.rect(x + Math.floor(w / 2) - 40, y + h - 32, 80, 6, [120, 90, 60]);
  // gavel head + handle (diagonal)
  cv.line(x + 30, y + h - 40, x + w - 40, y + 22, [120, 90, 60]);
  for (let t = -3; t <= 3; t++) {
    cv.line(x + 30 + t, y + h - 40, x + w - 40 + t, y + 22, [120, 90, 60]);
  }
  cv.rect(x + w - 66, y + 12, 44, 22, INK);
  cv.rect(x + w - 72, y + 10, 56, 26, [60, 44, 28]);
  // verdict star
  cv.burst(x + 34, y + 26, 18, 8, 8, GOLD);
}

function drawAidCross(cv: Canvas, x: number, y: number, w: number, h: number): void {
  cv.rect(x, y, w, h, [222, 232, 238]);
  // ruined wall
  cv.rect(x + 16, y + h - 52, 60, 42, [150, 140, 128]);
  cv.rect(x + 76, y + h - 34, 44, 24, [120, 112, 102]);
  cv.rect(x + 16, y + h - 52, 60, 8, [110, 100, 90]);
  // white circle + red cross (medical aid)
  const cx = x + Math.floor(w / 2) + 26;
  const cy = y + Math.floor(h / 2) - 6;
  cv.circle(cx, cy, 34, WHITE);
  cv.ring(cx, cy, 34, RED, 3);
  cv.rect(cx - 8, cy - 22, 16, 44, RED);
  cv.rect(cx - 22, cy - 8, 44, 16, RED);
  // dove-ish line
  cv.line(x + 14, y + 18, x + 34, y + 26, INK);
  cv.line(x + 34, y + 26, x + 54, y + 18, INK);
}

// ------------------------------------------------------------ layout -----
interface Story {
  kicker: string;
  headline: string;
  body: string;
  art: (cv: Canvas, x: number, y: number, w: number, h: number) => void;
}

const LEAD: Story = {
  kicker: "LEAD STORY - AFGHANISTAN",
  headline: "BLAST BESIDE SCHOOL KILLS 7 PUPILS",
  body: "An explosion at a mining explosives depot beside a middle school in Asadabad, Kunar province, killed seven students and injured nearly 100 people on Saturday morning. Officials blamed negligence at the depot; the toll may rise.",
  art: drawSchoolBlast,
};

const STORIES: Story[] = [
  {
    kicker: "UKRAINE - WAR",
    headline: "RECORD DRONE NIGHT",
    body: "Moscow says it downed 1,246 Ukrainian drones overnight. Kyiv offered a Black Sea ceasefire for grain exports.",
    art: drawDrone,
  },
  {
    kicker: "TAIWAN - ELECTION",
    headline: "TAIWAN VOTES AS CHINA SENDS JETS",
    body: "Taiwan voted in local elections and on nuclear power as China sent 33 jets and 8 warships around the island.",
    art: (cv, x, y, w, h) => drawBallot(cv, x, y, w, h, "tw"),
  },
  {
    kicker: "AUSTRALIA - POLITICS",
    headline: "VICTORIA TURNS AFTER 12 YEARS",
    body: "Labor lost Victoria after 12 years. Premier Ben Carroll conceded to Liberal Jess Wilson, set to become premier.",
    art: drawColumns,
  },
  {
    kicker: "KENYA - JUSTICE",
    headline: "CULT LEADER GUILTY",
    body: "A Mombasa court found preacher Paul Mackenzie guilty of the manslaughter of 123 followers in Shakahola forest.",
    art: drawGavel,
  },
  {
    kicker: "GAZA - CONFLICT",
    headline: "STRIKE KILLS TWO MSF STAFF",
    body: "An Israeli strike killed two MSF staff in Gaza City; the army confirmed it carried out the strike.",
    art: drawAidCross,
  },
  {
    kicker: "SPAIN - ELECTION EVE",
    headline: "SPAIN VOTES ON SUNDAY",
    body: "Spain votes Sunday in a snap election. Polls put the People's Party ahead of PM Sanchez's Socialists, with Vox third.",
    art: (cv, x, y, w, h) => drawBallot(cv, x, y, w, h, "es"),
  },
];

function drawStoryPanel(cv: Canvas, x: number, y: number, w: number, h: number, s: Story): void {
  cv.rect(x, y, w, h, WHITE);
  cv.rect(x, y, w, 3, RED);
  let cy = y + 12;
  cv.drawText(x + 12, cy, s.kicker, 2, RED, true);
  cy += 20;
  const artH = 60;
  s.art(cv, x + 12, cy, w - 24, artH);
  cy += artH + 10;
  const headLines = cv.wrap(s.headline, 3, w - 24);
  headLines.forEach((ln, i) => cv.drawText(x + 12, cy + i * 28, ln, 3, INK, true));
  cy += headLines.length * 28 + 4;
  cv.drawPara(x + 12, cy, s.body, 2, w - 24, INK, 17);
}

function buildPage(): Canvas {
  const cv = new Canvas(1024, 1024, PAPER);
  const M = 24; // margin
  const W = 1024 - 2 * M;

  // ---- masthead ----
  cv.drawTextCentered(512, 26, "THE WORLD TODAY", 7, INK, true);
  cv.hline(M, 1024 - M, 96, INK, 2);
  cv.drawTextCentered(512, 108, "SATURDAY, 28 NOVEMBER 2026", 4, RED, true);
  cv.drawTextCentered(512, 140, "THE DAY'S NEWS, IN ONE PAGE", 2, GREY);
  cv.hline(M, 1024 - M, 168, INK, 4);
  cv.hline(M, 1024 - M, 174, INK, 1);

  // ---- lead story ----
  const leadY = 188;
  const leadH = 228;
  cv.rect(M, leadY, W, leadH, WHITE);
  cv.rect(M, leadY, W, 4, INK);
  cv.drawText(M + 16, leadY + 14, LEAD.kicker, 2, RED, true);
  const artX = M + W - 330;
  LEAD.art(cv, artX, leadY + 40, 314, leadH - 56);
  const headLines = cv.wrap(LEAD.headline, 4, artX - M - 32);
  headLines.forEach((ln, i) => cv.drawText(M + 16, leadY + 44 + i * 38, ln, 4, INK, true));
  cv.drawPara(M + 16, leadY + 44 + headLines.length * 38 + 8, LEAD.body, 2, artX - M - 32, INK, 17);

  // ---- story grid: 2 rows x 3 ----
  const gridY = leadY + leadH + 14;
  const gap = 12;
  const pw = Math.floor((W - 2 * gap) / 3);
  const ph = 250;
  STORIES.forEach((s, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    drawStoryPanel(cv, M + col * (pw + gap), gridY + row * (ph + gap), pw, ph, s);
  });

  // ---- footer strip ----
  const fy = gridY + 2 * ph + gap + 12;
  cv.hline(M, 1024 - M, fy, INK, 3);
  cv.drawText(M, fy + 10, "ALSO TODAY: GERMANY PASSES RECORD 556 BILLION EURO BUDGET FOR 2027", 2, INK, true);
  cv.drawText(M, fy + 32, "ALL EVENTS HAPPENED OR WERE FIRST REPORTED ON 28 NOVEMBER 2026.", 2, GREY);
  cv.drawText(M, fy + 50, "SOURCES: AP, REUTERS, BBC, ABC NEWS AUSTRALIA, THE NEW YORK TIMES.", 2, GREY);

  return cv;
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const png = encodePNG(buildPage());
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
