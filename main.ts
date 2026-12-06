// THE MONDAY GLOBE — Monday 7 December 2026, one-page newspaper image.
// 100% procedural: software RGBA canvas, hand-written 5x7 bitmap font,
// own minimal PNG encoder (zlib via Node stdlib only). No embedded image
// data, no base64, no network, deterministic output.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- canvas
const px = new Uint8Array(W * H * 4);

type RGB = [number, number, number];

const PAPER: RGB = [245, 239, 224];
const INK: RGB = [28, 28, 28];
const RED: RGB = [158, 27, 27];
const BLUE: RGB = [34, 64, 92];
const SKY: RGB = [201, 218, 232];
const GOLD: RGB = [232, 163, 61];
const GREEN: RGB = [46, 125, 50];
const CARD_BG: RGB = [253, 251, 243];
const DARK: RGB = [35, 35, 35];
const SLATE: RGB = [58, 58, 58];
const GREY: RGB = [138, 138, 138];
const WHITE: RGB = [255, 255, 255];
const CREAM: RGB = [232, 200, 106];

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
  px[i + 3] = 255;
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPixel(xx, yy, c);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy));
    fillRect(cx - dx, cy + dy, dx * 2 + 1, 1, c);
  }
}

function fillTriangle(
  x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB
): void {
  const minY = Math.max(0, Math.min(y0, y1, y2));
  const maxY = Math.min(H - 1, Math.max(y0, y1, y2));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [
      [x0, y0, x1, y1],
      [x1, y1, x2, y2],
      [x2, y2, x0, y0],
    ];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    if (xs.length >= 2) {
      const a = Math.min(...xs);
      const b = Math.max(...xs);
      fillRect(Math.floor(a), y, Math.ceil(b) - Math.floor(a) + 1, 1, c);
    }
  }
}

// Thick straight line between two points (axis-aligned or diagonal).
function drawLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const half = Math.floor(t / 2);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (dx * i) / steps);
    const y = Math.round(y0 + (dy * i) / steps);
    fillRect(x - half, y - half, t, t, c);
  }
}

// ---------------------------------------------------------------- font
// Hand-written 5x7 bitmap glyphs. '#' = ink, '.' = empty. Uppercase only.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
};

function charWidth(scale: number): number {
  return 6 * scale;
}

function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * charWidth(scale) - scale;
}

function drawChar(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const glyph = FONT[ch];
  if (!glyph) throw new Error("unsupported character in font: " + JSON.stringify(ch));
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (glyph[r][col] === "1") {
        fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(text: string, x: number, y: number, scale: number, c: RGB): void {
  for (let i = 0; i < text.length; i++) {
    drawChar(text[i], x + i * charWidth(scale), y, scale, c);
  }
}

function drawTextCentered(text: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(text, cx - Math.floor(textWidth(text, scale) / 2), y, scale, c);
}

function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function drawWrapped(
  lines: string[], x: number, y: number, scale: number, lineHeight: number, c: RGB
): void {
  for (let i = 0; i < lines.length; i++) {
    drawText(lines[i], x, y + i * lineHeight, scale, c);
  }
}

// ---------------------------------------------------------------- scenes
function drawLeadArt(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  fillCircle(x + w - 90, y + 30, 22, GOLD); // low sun
  // distant skyline
  const b: Array<[number, number, number]> = [
    [0, 62, 70], [80, 44, 56], [146, 72, 64], [220, 38, 60], [290, 66, 72],
    [372, 46, 58], [440, 70, 66], [516, 40, 62], [588, 64, 70], [668, 48, 58],
    [736, 68, 64], [810, 42, 60], [880, 60, 80],
  ];
  for (const [bx, bh, bw] of b) {
    fillRect(x + bx, y + h - 18 - bh, bw, bh + 18, SLATE);
  }
  // lit windows on two towers
  for (let r = 0; r < 4; r++) {
    for (let cI = 0; cI < 3; cI++) {
      fillRect(x + 228 + cI * 16, y + h - 18 - 30 + r * 9, 6, 4, CREAM);
      fillRect(x + 524 + cI * 16, y + h - 18 - 32 + r * 9, 6, 4, CREAM);
    }
  }
  // smoke columns rising from the city
  fillRect(x + 300, y + 8, 10, 34, GREY);
  fillRect(x + 312, y + 2, 8, 22, GREY);
  fillRect(x + 620, y + 12, 10, 30, GREY);
  fillRect(x + 632, y + 6, 8, 20, GREY);
  // flag on the tallest tower
  fillRect(x + 243, y + h - 18 - 38 - 22, 3, 22, INK);
  fillTriangle(x + 246, y + h - 18 - 38 - 22, x + 246, y + h - 18 - 38 - 12, x + 268, y + h - 18 - 38 - 17, RED);
  // ground band
  fillRect(x, y + h - 18, w, 18, DARK);
}

function drawCourthouse(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [220, 230, 238]);
  const cx = x + Math.floor(w / 2);
  fillTriangle(cx - 62, y + 16, cx + 62, y + 16, cx, y + 2, INK); // pediment
  for (let i = 0; i < 4; i++) {
    const colX = x + 22 + i * Math.floor((w - 44) / 3);
    fillRect(colX, y + 18, 10, h - 26, WHITE);
    fillRect(colX, y + 18, 10, 2, INK);
  }
  fillRect(x + 8, y + h - 8, w - 16, 6, INK); // steps
  fillRect(cx + 78, y + 2, 2, 16, INK); // flag pole
  fillTriangle(cx + 80, y + 2, cx + 80, y + 10, cx + 96, y + 6, RED);
}

function drawCapitol(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [220, 230, 238]);
  const cx = x + Math.floor(w / 2);
  fillCircle(cx, y + 20, 20, WHITE); // dome
  fillRect(cx - 20, y + 20, 40, 4, WHITE);
  fillRect(cx - 1, y + 2, 2, 6, INK); // spire
  fillRect(cx - 26, y + 24, 52, h - 32, WHITE);
  for (let i = 0; i < 4; i++) {
    fillRect(cx - 22 + i * 13, y + 26, 4, h - 36, INK);
  }
  fillRect(x + 8, y + h - 8, w - 16, 6, INK);
}

function drawSummit(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [220, 230, 238]);
  // two flag poles: Italy left, France right
  const poleL = x + 52;
  const poleR = x + w - 52;
  fillRect(poleL, y + 8, 3, h - 20, INK);
  fillRect(poleR, y + 8, 3, h - 20, INK);
  const fy = y + 8;
  // Italian tricolour: green, white, red
  fillRect(poleL + 3, fy, 12, 20, [0, 146, 70]);
  fillRect(poleL + 15, fy, 12, 20, WHITE);
  fillRect(poleL + 27, fy, 12, 20, [206, 43, 55]);
  // French tricolour: blue, white, red
  fillRect(poleR - 39, fy, 12, 20, [0, 85, 164]);
  fillRect(poleR - 27, fy, 12, 20, WHITE);
  fillRect(poleR - 15, fy, 12, 20, [239, 65, 53]);
  // meeting table between the flags
  const cx = x + Math.floor(w / 2);
  fillRect(cx - 34, y + h - 26, 68, 4, INK);
  fillRect(cx - 30, y + h - 22, 4, 10, INK);
  fillRect(cx + 26, y + h - 22, 4, 10, INK);
  // two figures facing each other across the table
  fillCircle(cx - 20, y + h - 38, 6, BLUE);
  fillRect(cx - 25, y + h - 32, 10, 8, BLUE);
  fillCircle(cx + 20, y + h - 38, 6, RED);
  fillRect(cx + 15, y + h - 32, 10, 8, RED);
  // ground band
  fillRect(x, y + h - 12, w, 12, INK);
}

function drawChart(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [243, 239, 226]);
  for (let i = 1; i < 4; i++) {
    fillRect(x, y + Math.floor((h * i) / 4), w, 1, [200, 194, 178]);
  }
  const candles: Array<[number, number, number, RGB]> = [
    [0, 10, 16, GREEN], [1, 14, 18, GREEN], [2, 20, 16, RED], [3, 26, 18, RED], [4, 32, 16, RED],
  ];
  const cw = Math.floor((w - 24) / 5);
  for (const [i, top, ch, col] of candles) {
    const bx = x + 12 + i * cw;
    fillRect(bx + Math.floor(cw / 2) - 1, y + top - 6, 2, ch + 12, col); // wick
    fillRect(bx + 3, y + top, cw - 8, ch, col); // body
  }
  drawLine(x + 12, y + 8, x + w - 12, y + h - 10, 3, RED); // falling trend arrow
  fillTriangle(x + w - 12, y + h - 10, x + w - 26, y + h - 12, x + w - 16, y + h - 22, RED);
}

function drawBank(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [228, 235, 217]);
  const cx = x + Math.floor(w / 2);
  fillRect(cx - 70, y + 10, 140, h - 18, WHITE);
  fillRect(cx - 70, y + 10, 140, 3, INK);
  fillRect(cx - 70, y + h - 11, 140, 3, INK);
  for (let i = 0; i < 4; i++) {
    fillRect(cx - 56 + i * 34, y + 16, 8, h - 30, GOLD);
  }
  drawLine(x + w - 66, y + h - 12, x + w - 18, y + 8, 3, GREEN); // rising arrow
  fillTriangle(x + w - 18, y + 8, x + w - 32, y + 10, x + w - 22, y + 20, GREEN);
}

function drawSoccer(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [62, 142, 77]);
  fillRect(x, y + Math.floor(h / 2) - 1, w, 2, WHITE); // halfway line
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor(h / 2);
  for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    setPixel(Math.round(cx + 14 * Math.cos(ang)), Math.round(cy + 14 * Math.sin(ang)), WHITE);
  }
  // goal posts
  fillRect(x + 14, y + 6, 3, 16, WHITE);
  fillRect(x + 14, y + 6, 26, 3, WHITE);
  fillRect(x + w - 40, y + h - 22, 26, 3, WHITE);
  fillRect(x + w - 17, y + h - 22, 3, 16, WHITE);
  // ball
  fillCircle(cx + 52, cy - 8, 9, WHITE);
  fillCircle(cx + 52, cy - 8, 3, INK);
}

// ---------------------------------------------------------------- PNG encoder
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- page
interface Card {
  art: (x: number, y: number, w: number, h: number) => void;
  headline: string;
  body: string;
  source: string;
}

const LEAD_HEADLINE = "ISRAEL SAYS STRIKE IN GAZA KILLED HAMAS MILITARY CHIEF";
const LEAD_BODY =
  "THE ISRAELI MILITARY SAID AN OVERNIGHT STRIKE ON GAZA KILLED THE HEAD OF HAMAS ARMED WING.";

const ROW1: Card[] = [
  {
    art: drawCourthouse,
    headline: "FORT HOOD SHOOTER EXECUTED",
    body: "HASAN, WHO KILLED 13 AT FORT HOOD IN 2009, WAS EXECUTED BY FIRING SQUAD IN TEXAS, THE FIRST SINCE 1961.",
    source: "AP",
  },
  {
    art: drawSummit,
    headline: "LE PEN MEETS MELONI IN ROME",
    body: "MELONI HOSTED LE PEN IN ROME AS EUROPES RIGHT EYES GAINS. LE PEN WANTS THE EU BUDGET DEAL DELAYED.",
    source: "REUTERS",
  },
  {
    art: drawChart,
    headline: "BITCOIN TUMBLES 25 PERCENT",
    body: "STOCKS FELL AS BITCOIN TUMBLED TO $44,340, DOWN 25 PERCENT IN FIVE DAYS. THE NASDAQ LOST 2.37 PERCENT.",
    source: "REUTERS",
  },
];

const ROW2: Card[] = [
  {
    art: drawBank,
    headline: "BANK OF JAPAN SET FOR THIRD RATE HIKE",
    body: "JAPANS CENTRAL BANK PLANS A THIRD RATE RISE THIS YEAR, ITS FIRST SUCH RUN IN 37 YEARS, AS THE FED WEIGHS A HIKE ON 9 DECEMBER.",
    source: "REUTERS",
  },
  {
    art: drawSoccer,
    headline: "GHANA AND SOUTH AFRICA NEAR WORLD CUP",
    body: "GHANA BEAT PAPUA NEW GUINEA 7-0 AND SOUTH AFRICA BEAT UZBEKISTAN 3-0 IN MOROCCO TO EDGE CLOSER TO THE 2027 WOMEN'S WORLD CUP.",
    source: "REUTERS",
  },
];

function drawCard(card: Card, cx: number, cy: number, cw: number, ch: number, artH: number, maxBodyLines: number): void {
  fillRect(cx, cy, cw, ch, CARD_BG);
  // border
  fillRect(cx, cy, cw, 2, INK);
  fillRect(cx, cy + ch - 2, cw, 2, INK);
  fillRect(cx, cy, 2, ch, INK);
  fillRect(cx + cw - 2, cy, 2, ch, INK);
  const ix = cx + 12;
  const iw = cw - 24;
  card.art(ix, cy + 10, iw, artH);
  const headLines = wrapText(card.headline, iw, 3);
  if (headLines.length > 2) throw new Error("headline overflow: " + card.headline);
  const hy = cy + 10 + artH + 8;
  drawWrapped(headLines, ix, hy, 3, 25, INK);
  const bodyLines = wrapText(card.body, iw, 2);
  if (bodyLines.length > maxBodyLines) {
    throw new Error("body overflow (" + bodyLines.length + " lines): " + card.body);
  }
  drawWrapped(bodyLines, ix, hy + 2 * 25 + 6, 2, 17, INK);
  drawText("SOURCE: " + card.source + " - 7 DECEMBER 2026", ix, cy + ch - 26, 2, RED);
  console.log("card lines: headline=" + headLines.length + " body=" + bodyLines.length + " :: " + card.headline);
}

function buildPage(): void {
  fillRect(0, 0, W, H, PAPER);

  // Masthead
  drawTextCentered("THE MONDAY GLOBE", 512, 24, 7, INK);
  drawTextCentered("MONDAY, 7 DECEMBER 2026", 512, 86, 2, INK);
  fillRect(32, 112, 960, 3, INK);
  fillRect(32, 118, 960, 1, INK);

  // Lead story
  drawText("TOP STORY - MIDDLE EAST", 32, 132, 2, RED);
  const leadHead = wrapText(LEAD_HEADLINE, 960, 5);
  if (leadHead.length > 2) throw new Error("lead headline overflow");
  drawWrapped(leadHead, 32, 154, 5, 42, INK);
  console.log("lead headline lines: " + leadHead.length);
  drawLeadArt(32, 246, 960, 118);
  const leadBody = wrapText(LEAD_BODY, 960, 2);
  if (leadBody.length > 3) throw new Error("lead body overflow: " + leadBody.length);
  drawWrapped(leadBody, 32, 376, 2, 17, INK);
  console.log("lead body lines: " + leadBody.length);
  drawText("SOURCE: REUTERS - 7 DECEMBER 2026", 32, 436, 2, RED);
  fillRect(32, 462, 960, 2, INK);

  // Cards row 1 (3 cards)
  const row1X = [32, 357, 682];
  for (let i = 0; i < ROW1.length; i++) {
    drawCard(ROW1[i], row1X[i], 474, 309, 240, 48, 5);
  }
  // Cards row 2 (2 cards)
  const row2X = [32, 520];
  for (let i = 0; i < ROW2.length; i++) {
    drawCard(ROW2[i], row2X[i], 722, 464, 240, 56, 4);
  }

  // Footer
  fillRect(32, 972, 960, 2, INK);
  drawTextCentered(
    "SOURCES: REUTERS - AP - ALL STORIES DATED 7 DECEMBER 2026",
    512, 984, 2, INK
  );
}

function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  buildPage();
  const png = encodePNG();
  const outPath = path.join(outDir, "entry.png");
  fs.writeFileSync(outPath, png);
  console.log("wrote " + outPath + " bytes=" + png.length);
  if (png.length > 1048576) throw new Error("PNG exceeds 1 MiB: " + png.length);
}

main();
