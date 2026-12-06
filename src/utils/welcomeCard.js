/**
 * Kartu gambar untuk welcome / goodbye (canvas): foto profil bulat bercahaya,
 * judul, nama, grup, dan jumlah anggota. Warna mengikuti tema biru-cyan bot.
 */

import { canvas } from "./brat.js";
import { BOT_INFO } from "../config/constants.js";

const W = 900;
const H = 380;
const TZ = process.env.BOT_TIMEZONE || "Asia/Jakarta";
const FONT = '"DejaVu Sans", Arial, sans-serif';

const THEME = {
  welcome: { title: "SELAMAT DATANG", sub: "Senang kamu bergabung", glow: "#22d3ee", edge: "#67e8f9", bg1: "#05222f", bg2: "#0b4a63" },
  goodbye: { title: "SAMPAI JUMPA", sub: "Terima kasih sudah bersama kami", glow: "#60a5fa", edge: "#93c5fd", bg1: "#0a1830", bg2: "#1e3a6e" },
};

export function prettyNumber(jid) {
  const d = String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
  if (d.length < 8) return "Anggota";
  return `+${d.slice(0, 2)} ${d.slice(2, 5)}-${d.slice(5, 9)}-${d.slice(9)}`.replace(/-$/, "");
}

function fit(ctx, text, maxW, size, weight = "bold") {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (ctx.measureText(text).width > maxW && s > 16) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

function cut(text, n) {
  const t = String(text || "");
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

export async function renderWelcomeCard({ type = "welcome", name, group, count, avatar }) {
  const { createCanvas, loadImage } = await canvas();
  const th = THEME[type] || THEME.welcome;
  const cv = createCanvas(W, H);
  const ctx = cv.getContext("2d");

  // latar
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, th.bg1);
  bg.addColorStop(1, th.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // lampu (bola cahaya)
  for (const [x, y, r, a] of [[W - 80, 40, 220, 0.22], [60, H - 20, 190, 0.16], [W / 2, H / 2, 140, 0.08]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `${th.glow}${Math.round(a * 255).toString(16).padStart(2, "0")}`);
    g.addColorStop(1, `${th.glow}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // garis cahaya halus
  ctx.strokeStyle = `${th.edge}22`;
  ctx.lineWidth = 1;
  for (let x = -H; x < W; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.lineTo(x + H, 0);
    ctx.stroke();
  }

  // bingkai + garis atas bercahaya
  ctx.strokeStyle = `${th.edge}88`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(10, 10, W - 20, H - 20, 26);
  ctx.stroke();
  const top = ctx.createLinearGradient(0, 0, W, 0);
  top.addColorStop(0, `${th.glow}00`);
  top.addColorStop(0.5, "#ffffff");
  top.addColorStop(1, `${th.glow}00`);
  ctx.fillStyle = top;
  ctx.fillRect(60, 10, W - 120, 3);

  // foto profil bulat bercahaya
  const cx = 190, cy = H / 2, R = 96;
  ctx.save();
  ctx.shadowColor = th.glow;
  ctx.shadowBlur = 40;
  ctx.fillStyle = th.glow;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = th.bg1;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  let drawn = false;
  if (avatar) {
    try {
      const img = await loadImage(avatar);
      ctx.drawImage(img, cx - R, cy - R, R * 2, R * 2);
      drawn = true;
    } catch {
      /* pakai inisial */
    }
  }
  if (!drawn) {
    const g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    g.addColorStop(0, th.bg2);
    g.addColorStop(1, th.glow);
    ctx.fillStyle = g;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    // siluet orang
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.beginPath();
    ctx.arc(cx, cy - 22, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 70, 62, 52, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();

  // teks
  const tx = 330;
  const maxW = W - tx - 50;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = th.edge;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText("✦  " + th.title.split("").join(" "), tx, 98);

  ctx.save();
  ctx.shadowColor = th.glow;
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#ffffff";
  fit(ctx, cut(name, 26), maxW, 50);
  ctx.fillText(cut(name, 26), tx, 164);
  ctx.restore();

  ctx.fillStyle = "#b9dcec";
  ctx.font = `20px ${FONT}`;
  ctx.fillText(th.sub, tx, 200);

  // garis pemisah
  const sep = ctx.createLinearGradient(tx, 0, W - 50, 0);
  sep.addColorStop(0, th.glow);
  sep.addColorStop(1, `${th.glow}00`);
  ctx.fillStyle = sep;
  ctx.fillRect(tx, 218, maxW, 2);

  // info grup
  ctx.fillStyle = "#ffffff";
  fit(ctx, cut(group, 32), maxW, 28);
  ctx.fillText(cut(group, 32), tx, 262);
  ctx.fillStyle = th.edge;
  ctx.font = `20px ${FONT}`;
  const when = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date());
  ctx.fillText(`${count} anggota   |   ${when}`, tx, 298);

  // tanda tangan
  ctx.fillStyle = "#6f9fb6";
  ctx.font = `15px ${FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(`${BOT_INFO.NAME} · Dikembangkan oleh ${BOT_INFO.DEVELOPER}`, W - 34, H - 30);

  return cv.encode("jpeg", 88);
}
