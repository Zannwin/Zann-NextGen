/**
 * Metadata foto — cekmeta (lihat EXIF) dan hapusmeta (buang semua metadata)
 * Catatan: WhatsApp membuang EXIF dari foto biasa, jadi foto harus dikirim sebagai Dokumen.
 */

import { command } from "../plugins.js";
import { replyFail, withTyping } from "../utils/message.js";
import { downloadQuotedOrSelf } from "../utils/media.js";

const MAX_BYTES = 20 * 1024 * 1024;
const quoteOf = (m) => ({ key: m.key, message: m.message });

// ─── Parser EXIF sederhana (TIFF) ──────────────────────────────────────
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

export function parseExif(input) {
  let buf = input;
  const at = buf.indexOf("Exif\0\0");
  if (at >= 0 && at < 8) buf = buf.subarray(at + 6);
  if (buf.length < 8) return null;
  const le = buf.toString("latin1", 0, 2) === "II";
  if (!le && buf.toString("latin1", 0, 2) !== "MM") return null;
  const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const s32 = (o) => (le ? buf.readInt32LE(o) : buf.readInt32BE(o));

  function readIfd(offset) {
    const out = {};
    if (!offset || offset + 2 > buf.length) return out;
    const n = u16(offset);
    for (let i = 0; i < n; i++) {
      const e = offset + 2 + i * 12;
      if (e + 12 > buf.length) break;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      const size = (TYPE_SIZE[type] || 1) * count;
      const vo = size <= 4 ? e + 8 : u32(e + 8);
      if (vo + size > buf.length || count > 1000) continue;
      let v;
      if (type === 2) v = buf.toString("utf8", vo, vo + count).replace(/\0+$/, "").trim();
      else if (type === 3) v = Array.from({ length: count }, (_, k) => u16(vo + k * 2));
      else if (type === 4) v = Array.from({ length: count }, (_, k) => u32(vo + k * 4));
      else if (type === 5) v = Array.from({ length: count }, (_, k) => { const d = u32(vo + k * 8 + 4); return d ? u32(vo + k * 8) / d : 0; });
      else if (type === 10) v = Array.from({ length: count }, (_, k) => { const d = s32(vo + k * 8 + 4); return d ? s32(vo + k * 8) / d : 0; });
      else if (type === 1 || type === 7) v = Array.from(buf.subarray(vo, vo + count));
      else v = [s32(vo)];
      out[tag] = Array.isArray(v) && v.length === 1 && type !== 2 ? v[0] : v;
    }
    return out;
  }

  const ifd0 = readIfd(u32(4));
  const exif = ifd0[0x8769] ? readIfd(ifd0[0x8769]) : {};
  const gps = ifd0[0x8825] ? readIfd(ifd0[0x8825]) : {};
  return { ifd0, exif, gps };
}

function gpsCoord(dms, ref) {
  if (!Array.isArray(dms) || dms.length < 3) return null;
  const v = dms[0] + dms[1] / 60 + dms[2] / 3600;
  return ref === "S" || ref === "W" ? -v : v;
}

function describe(meta, info) {
  const { ifd0, exif, gps } = meta;
  const rows = [];
  const add = (label, v) => v != null && v !== "" && rows.push(`• ${label}: ${v}`);

  const device = [ifd0[0x010f], ifd0[0x0110]].filter(Boolean).join(" ");
  add("Perangkat", device);
  add("Lensa", exif[0xa434]);
  add("Software", ifd0[0x0131]);
  add("Waktu foto", String(exif[0x9003] || ifd0[0x0132] || "").replace(/^(\d{4}):(\d\d):(\d\d)/, "$1-$2-$3"));
  add("Ukuran", info.width && info.height ? `${info.width}×${info.height}` : null);
  if (exif[0x829d]) add("Aperture", `f/${Number(exif[0x829d]).toFixed(1)}`);
  if (exif[0x829a]) add("Shutter", exif[0x829a] < 1 ? `1/${Math.round(1 / exif[0x829a])} dtk` : `${exif[0x829a]} dtk`);
  if (exif[0x8827]) add("ISO", Array.isArray(exif[0x8827]) ? exif[0x8827][0] : exif[0x8827]);
  if (exif[0x920a]) add("Focal length", `${Number(exif[0x920a]).toFixed(0)} mm`);

  const lat = gpsCoord(gps[2], gps[1]);
  const lon = gpsCoord(gps[4], gps[3]);
  let warn = "";
  if (lat != null && lon != null) {
    add("📍 Lokasi", `${lat.toFixed(6)}, ${lon.toFixed(6)}`);
    add("Peta", `https://maps.google.com/?q=${lat.toFixed(6)},${lon.toFixed(6)}`);
    warn = "\n\n⚠️ Foto ini menyimpan lokasi GPS. Pakai `.hapusmeta` sebelum dibagikan.";
  }
  return { rows, warn };
}

async function loadImage(conn, message) {
  const media = await downloadQuotedOrSelf(conn, message, { preferQuoted: true });
  const isImage = media && (media.type === "image" || (media.type === "document" && /^image\//.test(media.mimetype || "")));
  if (!isImage) throw new Error("Balas atau kirim foto sebagai *Dokumen*.\nWhatsApp membuang metadata dari foto biasa.");
  if (media.buffer.length > MAX_BYTES) throw new Error("Berkas terlalu besar (maks 20 MB).");
  return media;
}

command(
  {
    pattern: "cekmeta",
    fromMe: false,
    desc: "Lihat metadata tersembunyi foto (kamera, waktu, lokasi)",
    usage: ".cekmeta (reply foto yang dikirim sebagai Dokumen)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "", description: "Menampilkan EXIF foto: perangkat, waktu, dan lokasi GPS bila ada. Foto harus dikirim sebagai Dokumen karena WhatsApp membuang metadata dari foto biasa." },
    type: "tools",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        const media = await loadImage(conn, message);
        const sharp = (await import("sharp")).default;
        const info = await sharp(media.buffer).metadata();
        const meta = info.exif ? parseExif(info.exif) : null;
        const text = [`🔎 *Metadata foto* (${info.format?.toUpperCase() || "?"})`, ""];
        const { rows, warn } = meta ? describe(meta, info) : { rows: [], warn: "" };
        if (!rows.length) {
          text.push("Tidak ada metadata EXIF. Foto ini sudah bersih, atau sudah dikirim sebagai foto biasa lewat WhatsApp.");
          if (info.width) text.push(`\n• Ukuran: ${info.width}×${info.height}`);
        } else text.push(...rows);
        if (info.icc) text.push("• Profil warna ICC: ada");
        if (info.xmp) text.push("• Data XMP: ada");
        await conn.sendMessage(message.from, { text: text.join("\n") + warn }, { quoted: quoteOf(message) });
      } catch (err) {
        await replyFail(conn, message, err?.message || "cekmeta gagal.");
      }
    });
  }
);

command(
  {
    pattern: "hapusmeta",
    fromMe: false,
    desc: "Buang semua metadata foto (lokasi, kamera, dll.)",
    usage: ".hapusmeta (reply foto yang dikirim sebagai Dokumen)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "", description: "Mengirim ulang foto tanpa metadata (EXIF, GPS, XMP). Hasil dikirim sebagai Dokumen supaya kualitas terjaga." },
    type: "tools",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        const media = await loadImage(conn, message);
        const sharp = (await import("sharp")).default;
        const info = await sharp(media.buffer).metadata();
        const fmt = ["jpeg", "png", "webp"].includes(info.format) ? info.format : "png";
        // rotate() menerapkan orientasi lebih dulu; sharp tidak menyalin metadata kecuali diminta
        const clean = await sharp(media.buffer).rotate().toFormat(fmt, fmt === "jpeg" ? { quality: 95 } : {}).toBuffer();
        const ext = fmt === "jpeg" ? "jpg" : fmt;
        await conn.sendMessage(
          message.from,
          { document: clean, mimetype: `image/${fmt}`, fileName: `bersih-${Date.now()}.${ext}`, caption: "✅ Metadata dibuang." },
          { quoted: quoteOf(message) }
        );
      } catch (err) {
        await replyFail(conn, message, err?.message || "hapusmeta gagal.");
      }
    });
  }
);
