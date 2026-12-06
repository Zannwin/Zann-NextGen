/**
 * Accessory tools — tomp3, url, quote, fancy, tts, ttp, attp, removebg
 */

import { command } from "../plugins.js";
import {
  reply,
  replyFail,
  withTyping,
  getCommandArgs,
} from "../utils/message.js";
import {
  downloadQuotedOrSelf,
  createTempPath,
  safeUnlink,
  writeTempFile,
  ffmpegConvert,
  toMp3,
  assertAudioSize,
} from "../utils/media.js";
import { MEDIA, BOT_INFO } from "../config/constants.js";
import { readFile, stat, writeFile } from "fs/promises";
import { renderBrat, fetchBratApi, parseBratArgs, MAX_TEXT } from "../utils/brat.js";

const FANCY_MAPS = [
  // Mathematical Bold
  {
    name: "bold",
    map: (c) => {
      const code = c.codePointAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + (code - 97));
      return c;
    },
  },
  // Mathematical Italic
  {
    name: "italic",
    map: (c) => {
      const code = c.codePointAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d44e + (code - 97));
      return c;
    },
  },
  // Bubbled
  {
    name: "bubble",
    map: (c) => {
      const code = c.codePointAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + (code - 97));
      return c;
    },
  },
  // Fullwidth
  {
    name: "fullwidth",
    map: (c) => {
      const code = c.codePointAt(0);
      if (code >= 33 && code <= 126) return String.fromCodePoint(0xff01 + (code - 33));
      return c;
    },
  },
];

function fancyText(text) {
  return FANCY_MAPS.map((f) => ({
    name: f.name,
    text: [...text].map((c) => f.map(c)).join(""),
  }));
}

command(
  {
    pattern: "tomp3",
    fromMe: false,
    desc: "Ubah video/audio jadi mp3",
    usage: ".tomp3 (reply video atau audio)",
    params: { argsRequired: false, requiresQuoted: true, format: "", description: "Ambil atau ubah video/voice note yang di-reply jadi audio MP3." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      let input;
      let output;
      try {
        const media = await downloadQuotedOrSelf(conn, message);
        if (!media || !["video", "audio"].includes(media.type)) {
          await replyFail(conn, message, "Reply ke video atau audio.");
          return;
        }
        const ext = media.type === "audio" ? ".audio" : ".mp4";
        input = await writeTempFile(media.buffer, ext);
        output = await toMp3(input);
        const st = await stat(output);
        assertAudioSize(st.size);
        const buf = await readFile(output);
        await conn.sendMessage(
          message.from,
          { audio: buf, mimetype: "audio/mpeg", ptt: false },
          { quoted: { key: message.key, message: message.message } }
        );
      } catch (err) {
        await replyFail(
          conn,
          message,
          err?.message || "tomp3 gagal (butuh FFmpeg di PATH)."
        );
      } finally {
        await safeUnlink(input);
        await safeUnlink(output);
      }
    }, { timeoutMs: 120_000 });
  }
);

const UPLOADERS = [
  {
    name: "catbox",
    async send(buffer, filename, mime) {
      const form = new FormData();
      form.append("reqtype", "fileupload");
      form.append("fileToUpload", new Blob([buffer], { type: mime }), filename);
      const res = await fetch("https://catbox.moe/user/api.php", { method: "POST", body: form, headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.text()).trim();
    },
  },
  {
    name: "uguu",
    async send(buffer, filename, mime) {
      const form = new FormData();
      form.append("files[]", new Blob([buffer], { type: mime }), filename);
      const res = await fetch("https://uguu.se/upload", { method: "POST", body: form, headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const json = await res.json();
      return json?.files?.[0]?.url || "";
    },
  },
  {
    name: "0x0",
    async send(buffer, filename, mime) {
      const form = new FormData();
      form.append("file", new Blob([buffer], { type: mime }), filename);
      const res = await fetch("https://0x0.st", { method: "POST", body: form, headers: { "User-Agent": "Mozilla/5.0 (ZANN-Bot)" }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.text()).trim();
    },
  },
];

/** Coba beberapa layanan berurutan sampai ada yang berhasil. */
async function uploadFile(buffer, filename, mime = "application/octet-stream") {
  const errors = [];
  for (const up of UPLOADERS) {
    try {
      const url = await up.send(buffer, filename, mime);
      if (/^https?:\/\//.test(url)) return { url, host: up.name };
      throw new Error("balasan tidak valid");
    } catch (err) {
      errors.push(`${up.name}: ${err?.name === "TimeoutError" ? "timeout" : err?.message || err}`);
    }
  }
  throw new Error(`Semua layanan upload gagal.\n${errors.join("\n")}`);
}

async function urlHandler(message, conn) {
  await withTyping(conn, message.from, async () => {
    try {
      const media = await downloadQuotedOrSelf(conn, message);
      if (!media) {
        await replyFail(conn, message, "Reply ke gambar/video/audio/dokumen.");
        return;
      }
      let ext = "bin";
      try {
        const { fileTypeFromBuffer } = await import("file-type");
        const ft = await fileTypeFromBuffer(media.buffer);
        if (ft?.ext) ext = ft.ext;
      } catch {
        /* ignore */
      }
      const { url, host } = await uploadFile(media.buffer, `upload.${ext}`, media.mimetype || "application/octet-stream");
      await reply(conn, message, `🔗 ${url}${host === "catbox" ? "" : `\n_(sementara, host: ${host})_`}`);
    } catch (err) {
      await replyFail(conn, message, err?.message || "Upload gagal.");
    }
  }, { timeoutMs: 90_000 });
}

command(
  {
    pattern: "toururl",
    fromMe: false,
    desc: "Unggah media dan ambil URL-nya",
    usage: ".toururl (reply gambar/video/audio)",
    params: { argsRequired: false, requiresQuoted: true, format: "", description: "Unggah media yang di-reply dan berikan link publiknya." },
    type: "media",
  },
  urlHandler
);

command(
  {
    pattern: "url",
    fromMe: false,
    desc: "Alias dari tourl",
    type: "media",
    dontAddCommandList: true,
  },
  urlHandler
);

command(
  {
    pattern: "quote",
    fromMe: false,
    desc: "Stiker kutipan dari teks / reply",
    usage: ".quote <teks> (atau reply pesan)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "[text]", description: "Buat stiker kutipan chat dari pesan atau teks." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        let text =
          getCommandArgs(message.body, "quote") ||
          message.quoted?.text ||
          "";
        text = String(text).trim().slice(0, 200);
        if (!text) {
          await replyFail(
            conn,
            message,
            `Cara pakai: \`${BOT_INFO.PREFIX}quote <teks>\` atau reply ke pesan`
          );
          return;
        }
        const name = message.quoted
          ? message.message?.contextInfo?.participant?.split("@")[0] ||
            message.pushName ||
            "User"
          : message.pushName || "User";

        const sharp = (await import("sharp")).default;
        const escaped = text
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
        const svg = `
<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" rx="32" fill="#1f2c34"/>
  <text x="40" y="80" font-size="28" fill="#53bdeb" font-family="Arial,sans-serif">${String(name).slice(0, 24)}</text>
  <foreignObject x="40" y="110" width="432" height="340">
    <div xmlns="http://www.w3.org/1999/xhtml" style="color:#e9edef;font-size:26px;font-family:Arial,sans-serif;line-height:1.35;word-wrap:break-word;">
      ${escaped}
    </div>
  </foreignObject>
</svg>`;
        const webp = await sharp(Buffer.from(svg))
          .webp({ quality: 85 })
          .toBuffer();
        await conn.sendMessage(
          message.from,
          { sticker: webp },
          { quoted: { key: message.key, message: message.message } }
        );
      } catch (err) {
        await replyFail(conn, message, err?.message || "quote gagal.");
      }
    });
  }
);

command(
  {
    pattern: "fancy",
    fromMe: false,
    desc: "Gaya teks unicode keren",
    usage: ".fancy <teks>",
    params: { argsRequired: true, requiresQuoted: false, format: "<text>", description: "Ubah teks jadi berbagai gaya huruf Unicode yang dekoratif." },
    type: "media",
  },
  async (message, conn) => {
    const text =
      getCommandArgs(message.body, "fancy") ||
      message.quoted?.text ||
      "";
    if (!String(text).trim()) {
      await replyFail(conn, message, `Cara pakai: \`${BOT_INFO.PREFIX}fancy <teks>\``);
      return;
    }
    const styles = fancyText(String(text).trim().slice(0, 80));
    await reply(
      conn,
      message,
      styles.map((s) => `*${s.name}*\n${s.text}`).join("\n\n")
    );
  }
);

command(
  {
    pattern: "tts",
    fromMe: false,
    desc: "Teks jadi suara (Google TTS)",
    usage: ".tts [kode_bahasa] <teks>",
    params: { argsRequired: true, requiresQuoted: "optional", format: "[lang] <text>", description: "Ubah teks jadi suara Google TTS (contoh: 'id Halo semua' atau 'en Hello world')." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        let text =
          getCommandArgs(message.body, "tts") ||
          message.quoted?.text ||
          "";
        text = String(text).trim();
        if (!text) {
          await replyFail(conn, message, `Cara pakai: \`${BOT_INFO.PREFIX}tts <teks>\``);
          return;
        }
        // lang:text atau teks saja (bawaan: Indonesia)
        let lang = "id";
        const m = text.match(/^([a-z]{2})[:|]\s*(.+)$/i);
        if (m) {
          lang = m[1].toLowerCase();
          text = m[2];
        }
        text = text.slice(0, 200);
        const { getAudioUrl } = await import("google-tts-api");
        const url = getAudioUrl(text, {
          lang,
          slow: false,
          host: "https://translate.google.com",
        });
        const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30_000) });
        if (!res.ok) throw new Error(`Layanan suara gagal (${res.status}).`);
        const mp3 = Buffer.from(await res.arrayBuffer());
        if (mp3.length < 1000) throw new Error("Layanan suara mengembalikan data kosong.");

        // Voice note WhatsApp harus ogg/opus; kalau ffmpeg gagal kirim mp3 biasa
        const input = createTempPath(".mp3");
        const output = createTempPath(".ogg");
        let payload = { audio: mp3, mimetype: "audio/mpeg", ptt: false };
        try {
          await writeFile(input, mp3);
          await ffmpegConvert(input, output, (cmd) =>
            cmd.noVideo().audioCodec("libopus").audioBitrate("32k").audioChannels(1).audioFrequency(48000).format("ogg")
          );
          payload = { audio: await readFile(output), mimetype: "audio/ogg; codecs=opus", ptt: true };
        } catch {
          /* pakai mp3 */
        } finally {
          await safeUnlink(input);
          await safeUnlink(output);
        }
        await conn.sendMessage(message.from, payload, { quoted: { key: message.key, message: message.message } });
      } catch (err) {
        await replyFail(conn, message, err?.message || "tts gagal.");
      }
    });
  }
);

async function textToSticker(message, conn, { animated = false } = {}) {
  const pattern = animated ? "attp" : "ttp";
  let text =
    getCommandArgs(message.body, pattern) ||
    message.quoted?.text ||
    "";
  text = String(text).trim().slice(0, 40);
  if (!text) {
    await replyFail(conn, message, `Cara pakai: \`${BOT_INFO.PREFIX}${pattern} <teks>\``);
    return;
  }

  const sharp = (await import("sharp")).default;
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  if (!animated) {
    const svg = `
<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="transparent"/>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
    font-size="64" font-weight="700" fill="#ffffff" stroke="#000000" stroke-width="6"
    paint-order="stroke" font-family="Arial Black,Arial,sans-serif">${escaped}</text>
</svg>`;
    const webp = await sharp(Buffer.from(svg)).webp({ quality: 90 }).toBuffer();
    await conn.sendMessage(
      message.from,
      { sticker: webp },
      { quoted: { key: message.key, message: message.message } }
    );
    return;
  }

  // Simple “animated” attp: cycle fill colors across frames via sharp → ffmpeg webp
  const colors = ["#ff0000", "#ff9900", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff"];
  const frames = [];
  try {
    for (let i = 0; i < colors.length; i++) {
      const svg = `
<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="transparent"/>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
    font-size="64" font-weight="700" fill="${colors[i]}" stroke="#000000" stroke-width="6"
    paint-order="stroke" font-family="Arial Black,Arial,sans-serif">${escaped}</text>
</svg>`;
      const png = await sharp(Buffer.from(svg)).png().toBuffer();
      const fp = await writeTempFile(png, `.f${i}.png`);
      frames.push(fp);
    }
    const listFile = createTempPath(".txt");
    const { writeFile } = await import("fs/promises");
    await writeFile(
      listFile,
      frames.map((f) => `file '${f.replace(/\\/g, "/")}'\nduration 0.12`).join("\n") +
        `\nfile '${frames[frames.length - 1].replace(/\\/g, "/")}'`
    );
    const out = createTempPath(".webp");
    const { ffmpegConvert } = await import("../utils/media.js");
    try {
      await ffmpegConvert(listFile, out, (cmd) =>
        cmd
          .inputOptions(["-f", "concat", "-safe", "0"])
          .outputOptions(["-vcodec", "libwebp", "-loop", "0", "-an"])
          .format("webp")
      );
      const buf = await readFile(out);
      await conn.sendMessage(
        message.from,
        { sticker: buf },
        { quoted: { key: message.key, message: message.message } }
      );
    } finally {
      await safeUnlink(listFile);
      await safeUnlink(out);
    }
  } catch {
    // Fallback static if ffmpeg anim fails
    const svg = `
<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
    font-size="64" font-weight="700" fill="#ff0055" stroke="#000" stroke-width="6"
    paint-order="stroke" font-family="Arial Black,Arial,sans-serif">${escaped}</text>
</svg>`;
    const webp = await sharp(Buffer.from(svg)).webp().toBuffer();
    await conn.sendMessage(
      message.from,
      { sticker: webp },
      { quoted: { key: message.key, message: message.message } }
    );
  } finally {
    await Promise.all(frames.map(safeUnlink));
  }
}

command(
  {
    pattern: "ttp",
    fromMe: false,
    desc: "Teks jadi stiker",
    usage: ".ttp <teks>",
    params: { argsRequired: true, requiresQuoted: false, format: "<text>", description: "Tulis teks ke stiker WhatsApp transparan bergaya." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        await textToSticker(message, conn, { animated: false });
      } catch (err) {
        await replyFail(conn, message, err?.message || "ttp gagal.");
      }
    });
  }
);

async function bratSticker(message, conn) {
  const opt = parseBratArgs(getCommandArgs(message.body, "brat"));
  const text = (opt.text || message.quoted?.text || "").trim();
  if (!text) {
    throw new Error(`Tulis teksnya (atau reply pesan).\nContoh: ${BOT_INFO.PREFIX}brat halo semua\n${BOT_INFO.PREFIX}brat hijau blur1 yang ini anak baik`);
  }
  if (text.length > MAX_TEXT) throw new Error(`Teks terlalu panjang (maks ${MAX_TEXT} karakter).`);

  const sharp = (await import("sharp")).default;
  // Bawaan: gambar dari API (sama seperti .bratimg ZannXw). Kalau ada opsi tema/blur atau API gagal: render lokal.
  let img = null;
  if (!opt.theme && opt.blur == null) {
    try {
      img = await fetchBratApi(text);
    } catch {
      img = null;
    }
  }
  img ??= await renderBrat({ text, theme: opt.theme, blur: opt.blur });
  const webp = await sharp(img).resize(512, 512).webp({ quality: 90 }).toBuffer();
  await conn.sendMessage(
    message.from,
    { sticker: webp },
    { quoted: { key: message.key, message: message.message } }
  );
}

command(
  {
    pattern: "brat",
    fromMe: false,
    desc: "Stiker teks gaya brat. Opsi tema (putih|hitam|hijau) dan blur0-3 memakai render lokal",
    usage: ".brat [putih|hitam|hijau] [blur0-3] <teks>",
    params: { argsRequired: false, requiresQuoted: "optional", format: "[putih|hitam|hijau] [blur0-3] <teks>", examples: ["brat halo dunia", "brat hijau blur1 yang ini anak baik"], description: "Buat teks jadi stiker putih gaya brat." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        await bratSticker(message, conn);
      } catch (err) {
        await replyFail(conn, message, err?.message || "brat gagal.");
      }
    });
  }
);

command(
  {
    pattern: "attp",
    fromMe: false,
    desc: "Stiker teks animasi",
    usage: ".attp <teks>",
    params: { argsRequired: true, requiresQuoted: false, format: "<text>", description: "Buat stiker teks animasi dengan warna yang berganti-ganti." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        await textToSticker(message, conn, { animated: true });
      } catch (err) {
        await replyFail(conn, message, err?.message || "attp gagal.");
      }
    }, { timeoutMs: 60_000 });
  }
);

command(
  {
    pattern: "removebg",
    fromMe: false,
    desc: "Hapus background gambar (butuh API key)",
    usage: ".removebg (reply gambar)",
    params: { argsRequired: false, requiresQuoted: true, format: "", description: "Hapus background gambar yang di-reply (butuh REMOVEBG_API_KEY)." },
    type: "media",
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      try {
        const key = MEDIA.REMOVEBG_API_KEY;
        if (!key) {
          await replyFail(
            conn,
            message,
            "API key remove.bg belum diatur.\nDaftar gratis di https://www.remove.bg/api, salin API Key, lalu isi `REMOVEBG_API_KEY=...` di file `.env` dan restart bot."
          );
          return;
        }
        const media = await downloadQuotedOrSelf(conn, message);
        if (!media || media.type !== "image") {
          await replyFail(conn, message, "Reply ke gambar.");
          return;
        }
        const axios = (await import("axios")).default;
        const form = new globalThis.FormData();
        form.append("size", "auto");
        form.append(
          "image_file",
          new Blob([media.buffer]),
          "image.png"
        );
        const res = await axios.post(
          MEDIA.REMOVEBG_API_URL,
          form,
          {
            headers: { "X-Api-Key": key },
            responseType: "arraybuffer",
            timeout: 60_000,
            validateStatus: () => true,
          }
        );
        if (res.status !== 200) {
          const msg = Buffer.from(res.data || "").toString("utf8").slice(0, 200);
          throw new Error(msg || `remove.bg error ${res.status}`);
        }
        await conn.sendMessage(
          message.from,
          { image: Buffer.from(res.data), caption: "🎨 Background dihapus" },
          { quoted: { key: message.key, message: message.message } }
        );
      } catch (err) {
        await replyFail(conn, message, err?.message || "removebg gagal.");
      }
    }, { timeoutMs: 90_000 });
  }
);

