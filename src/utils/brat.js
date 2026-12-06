/**
 * Brat renderer (diport dari ZannXw): dirender lokal pakai @napi-rs/canvas, font Impact dibundel.
 * Opsi: [putih|hitam|hijau] [blur0-3] <teks>
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const FONT_FILE = fileURLToPath(new URL("../../assets/brat/impact.ttf", import.meta.url));
const EMOJI_SRC = "https://cdn.jsdelivr.net/npm/emoji-datasource-apple@16.0.0/img/apple/64/{code}.png";
const EMOJI_DIR = join(tmpdir(), "zann-brat-emoji");

const THEMES = { black: "black", hitam: "black", white: "white", putih: "white", green: "green", hijau: "green" };
const PALETTE = { black: ["#000000", "#ffffff"], white: ["#ffffff", "#000000"], green: ["#8ace00", "#000000"] };
const S = 1000, M = 70, P = 40, BOX = S - 2 * M, GAP = 15;

export const MAX_TEXT = 200;

let canvasLib = null;
export async function canvas() {
  if (!canvasLib) {
    try {
      canvasLib = await import("@napi-rs/canvas");
    } catch {
      throw new Error("Modul @napi-rs/canvas belum terpasang. Jalankan npm install lalu restart bot.");
    }
    canvasLib.GlobalFonts.registerFromPath(FONT_FILE, "Impact");
  }
  return canvasLib;
}

/** "[tema] [blurN] teks" -> { theme, blur, text } */
export function parseBratArgs(raw) {
  const words = String(raw || "").trim().split(/\s+/).filter(Boolean);
  let theme, blur;
  while (words.length) {
    const w = words[0].toLowerCase();
    if (THEMES[w]) theme = THEMES[w];
    else if (/^blur[0-3]$/.test(w)) blur = Number(w.slice(4));
    else break;
    words.shift();
  }
  return { theme, blur, text: words.join(" ") };
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const isEmoji = (s) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(s);

function toRuns(word) {
  const out = [];
  for (const { segment: s } of segmenter.segment(word)) {
    const em = isEmoji(s), tail = out.at(-1);
    if (!em && tail && !tail.em) tail.s += s;
    else out.push({ s, em });
  }
  return out;
}

async function loadEmoji(loadImage, e) {
  mkdirSync(EMOJI_DIR, { recursive: true });
  const base = Array.from(e, (ch) => ch.codePointAt(0).toString(16).padStart(4, "0")).join("-");
  for (const code of new Set([base, base.replaceAll("-fe0f", "")])) {
    const file = join(EMOJI_DIR, `${code}.png`);
    try {
      if (!existsSync(file)) {
        const r = await fetch(EMOJI_SRC.replace("{code}", code));
        if (!r.ok) continue;
        writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      }
      return await loadImage(file);
    } catch { /* coba varian lain */ }
  }
  return null; // emoji dirender sebagai teks biasa
}

function largest(lo, hi, ok) {
  let best = lo;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ok(mid)) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return best;
}

/** Ukuran font terbesar yang muat, rata atas-kiri, baris dirata kiri-kanan kecuali yang terakhir. */
function arrange(g, text) {
  const raw = text.split(" ").map(toRuns);
  const maxW = BOX - 2 * P;
  const runWidth = (runs, fs) => {
    g.font = `${fs}px Impact`;
    return runs.reduce((sum, r) => sum + (r.em ? fs : g.measureText(r.s).width), 0);
  };
  const measure = (fs) => raw.map((r) => runWidth(r, fs));
  const spaceW = (fs) => { g.font = `${fs}px Impact`; return g.measureText(" ").width; };

  const breakRows = (ws, fs) => {
    const sp = spaceW(fs), rows = [[]];
    let used = 0;
    ws.forEach((w, i) => {
      const row = rows.at(-1);
      if (row.length && used + sp + w > maxW) { rows.push([i]); used = w; }
      else { used = row.length ? used + sp + w : w; row.push(i); }
    });
    return rows;
  };

  const fs = largest(10, 300, (size) => {
    const ws = measure(size);
    return Math.max(...ws) <= maxW && breakRows(ws, size).length * (size + GAP) - GAP <= maxW;
  });

  const ws = measure(fs), rows = breakRows(ws, fs), sp = spaceW(fs);
  let y = M + P;
  const words = [];
  rows.forEach((row, ri) => {
    const stretch = ri < rows.length - 1 && row.length > 1;
    const gap = stretch ? (maxW - row.reduce((a, i) => a + ws[i], 0)) / (row.length - 1) : sp;
    let x = M + P;
    for (const i of row) {
      words.push({ runs: raw[i], x, y });
      x += ws[i] + gap;
    }
    y += fs + GAP;
  });
  return { fs, words };
}

/** Render ke PNG 1000x1000. */
export async function renderBrat({ text, theme = "white", blur = 0 }) {
  const clean = String(text).trim().split(/\s+/).filter(Boolean).join(" ");
  if (!clean) throw new Error("Teks kosong");
  const { createCanvas, loadImage } = await canvas();

  const { fs, words } = arrange(createCanvas(S, S).getContext("2d"), clean);
  const emojis = new Set(words.flatMap((w) => w.runs.filter((r) => r.em).map((r) => r.s)));
  const pics = new Map(await Promise.all([...emojis].map(async (e) => [e, await loadEmoji(loadImage, e)])));

  const [bg, fg] = PALETTE[theme] ?? PALETTE.white;
  const cv = createCanvas(S, S);
  const g = cv.getContext("2d");
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);
  g.beginPath();
  g.rect(M, M, BOX, BOX);
  g.clip();
  g.fillStyle = fg;
  g.font = `${fs}px Impact`;
  g.textAlign = "left";
  g.textBaseline = "top";
  if ([1, 2, 3].includes(blur)) g.filter = `blur(${blur}px)`;

  for (const w of words) {
    let x = w.x;
    for (const r of w.runs) {
      const img = r.em && pics.get(r.s);
      if (img) g.drawImage(img, x, w.y, fs, fs);
      else g.fillText(r.s, x, w.y);
      x += r.em ? fs : g.measureText(r.s).width;
    }
  }
  return cv.toBuffer("image/png");
}

/** Gambar brat dari API (tampilan sama dengan .bratimg di ZannXw). Melempar error kalau gagal. */
export async function fetchBratApi(text) {
  const res = await fetch(`https://api.nexray.eu.cc/maker/brat?text=${encodeURIComponent(text)}`, {
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`API brat ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 500) throw new Error("API brat mengembalikan data kosong");
  return buf;
}
