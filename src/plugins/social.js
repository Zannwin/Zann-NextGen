/**
 * Social downloaders — best-effort IG / TikTok / FB via HTTP
 * Scrapers break often; fail friendly.
 */

import { command } from "../plugins.js";
import {
  reply,
  replyFail,
  withTyping,
  getCommandArgs,
} from "../utils/message.js";
import { BOT_INFO } from "../config/constants.js";
import { assertVideoSize, assertAudioSize } from "../utils/media.js";

function pickUrl(message, patterns) {
  for (const p of patterns) {
    const args = getCommandArgs(message.body, p);
    if (args) return args.trim().split(/\s+/)[0];
  }
  const text = message.quoted?.text || "";
  const m = String(text).match(/https?:\/\/\S+/);
  return m ? m[0] : "";
}

async function downloadBuffer(url, maxBytes) {
  const axios = (await import("axios")).default;
  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 90_000,
    maxContentLength: maxBytes,
    maxBodyLength: maxBytes,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    },
  });
  return Buffer.from(res.data);
}

async function sendMediaUrl(conn, message, mediaUrl, caption = "", kind = null) {
  const axios = (await import("axios")).default;
  const head = await axios
    .head(mediaUrl, {
      timeout: 15_000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      validateStatus: () => true,
      maxRedirects: 5,
    })
    .catch(() => null);

  const ctype = (head?.headers?.["content-type"] || "").toLowerCase();
  const buf = await downloadBuffer(mediaUrl, 60 * 1024 * 1024);

  if (kind === "image" || (kind !== "video" && (ctype.includes("image") || /\.(jpe?g|png|webp)(\?|$)/i.test(mediaUrl)))) {
    await conn.sendMessage(
      message.from,
      { image: buf, caption },
      { quoted: { key: message.key, message: message.message } }
    );
    return;
  }

  if (ctype.includes("audio")) {
    assertAudioSize(buf.length);
    await conn.sendMessage(
      message.from,
      { audio: buf, mimetype: ctype || "audio/mpeg" },
      { quoted: { key: message.key, message: message.message } }
    );
    return;
  }

  assertVideoSize(buf.length);
  await conn.sendMessage(
    message.from,
    { video: buf, caption, mimetype: "video/mp4" },
    { quoted: { key: message.key, message: message.message } }
  );
}

/**
 * Try tikwm API for TikTok
 */
async function fetchTikTok(url) {
  const axios = (await import("axios")).default;
  const res = await axios.get("https://www.tikwm.com/api/", {
    params: { url, hd: 1 },
    timeout: 30_000,
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  const data = res.data?.data;
  if (!data) throw new Error("TikTok tidak mengembalikan data.");
  const media =
    data.hdplay || data.play || data.wmplay || data.images?.[0];
  if (!media) throw new Error("Media yang bisa diunduh tidak ditemukan.");
  return {
    mediaUrl: media,
    title: data.title || "",
    images: data.images || null,
  };
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const doneText = (icon, name, extra = "") =>
  `✅ *Berhasil diunduh!*\n${icon} ${name}${extra ? `\n${extra}` : ""}`;

/**
 * Instagram lewat igexport.com. Mengembalikan semua item (carousel = banyak foto/video).
 */
async function fetchInstagram(rawUrl) {
  const axios = (await import("axios")).default;
  const m = String(rawUrl).match(/instagram\.com\/(p|reel|reels|tv)\/([A-Za-z0-9_.-]+)/i);
  if (!m) throw new Error("Link Instagram tidak dikenali. Pakai link post atau reel.");
  const clean = `https://www.instagram.com/${m[1].toLowerCase() === "reels" ? "reel" : m[1].toLowerCase()}/${m[2]}/`;
  const isReel = /^(reel|reels|tv)$/i.test(m[1]);
  const base = "https://igexport.com";
  const call = async (path) => {
    const { data } = await axios.get(`${base}/api/${path}/`, {
      params: { url: clean },
      timeout: 30_000,
      headers: { "User-Agent": UA, Accept: "application/json", Referer: `${base}/id/video-download/` },
    });
    return data;
  };

  const order = isReel ? ["ig-reels", "ig-photo"] : ["ig-photo", "ig-reels"];
  let lastErr = null;
  for (const ep of order) {
    try {
      const data = await call(ep);
      if (!data?.ok) continue;
      const items = [];
      if (data.media?.videoUrl) items.push({ type: "video", url: data.media.videoUrl });
      for (const it of data.media?.items || []) {
        if (it?.url) items.push({ type: it.type === "video" ? "video" : "image", url: it.url });
      }
      if (items.length) return { items, kind: isReel ? "Reel" : "Post" };
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    lastErr
      ? `Gagal menghubungi layanan Instagram (${lastErr.message}). Coba lagi nanti.`
      : "Media Instagram tidak ditemukan. Pastikan akun tidak privat dan link benar."
  );
}

/**
 * Facebook lewat api.azbry.com (hanya video). Cadangan: scrape og:video.
 */
async function fetchFacebook(url) {
  const axios = (await import("axios")).default;
  try {
    const { data } = await axios.get("https://api.azbry.com/api/download/facebook", {
      params: { url },
      timeout: 30_000,
      headers: { "User-Agent": UA },
    });
    const medias = data?.result?.medias || [];
    const pick = medias.find((x) => x.quality === "hd") || medias.find((x) => x.quality === "sd") || medias[0];
    if (data?.status && pick?.url) {
      return {
        mediaUrl: pick.url,
        title: data.result.title || "Video Facebook",
        quality: pick.quality ? String(pick.quality).toUpperCase() : "",
        size: pick.formattedSize || "",
      };
    }
  } catch {
    /* coba cadangan */
  }

  try {
    const page = await axios.get(url, { timeout: 25_000, headers: { "User-Agent": UA, Accept: "text/html" }, maxRedirects: 5, validateStatus: (s) => s < 500 });
    const html = String(page.data || "");
    const video =
      html.match(/"playable_url(?:_quality_hd)?"\s*:\s*"([^"]+)"/)?.[1] ||
      html.match(/<meta property="og:video(?::url)?" content="([^"]+)"/i)?.[1];
    if (video) {
      return {
        mediaUrl: video.replace(/\\u0025/g, "%").replace(/\\/g, ""),
        title: html.match(/<meta property="og:title" content="([^"]+)"/i)?.[1] || "Video Facebook",
        quality: "",
        size: "",
      };
    }
  } catch {
    /* lanjut ke error */
  }

  throw new Error("Gagal mengambil video Facebook. Pastikan postingan publik dan berupa video (foto belum didukung).");
}

async function igHandler(message, conn) {
  const url = pickUrl(message, ["ig", "insta"]);
  if (!url || !/instagram\.com/i.test(url)) {
    await replyFail(
      conn,
      message,
      `Cara pakai: \`${BOT_INFO.PREFIX}ig <url instagram>\``
    );
    return;
  }
  await withTyping(conn, message.from, async () => {
    try {
      const { items, kind } = await fetchInstagram(url);
      const total = items.length;
      for (let i = 0; i < total; i++) {
        const it = items[i];
        const cap = i === total - 1
          ? doneText("📸", `Instagram ${kind}`, total > 1 ? `🖼 ${total} media (${i + 1}/${total})` : "")
          : `📸 Instagram ${kind} (${i + 1}/${total})`;
        await sendMediaUrl(conn, message, it.url, cap, it.type);
        if (i < total - 1) await delay(1200);
      }
    } catch (err) {
      await replyFail(conn, message, err?.message || "Unduhan Instagram gagal.");
    }
  }, { timeoutMs: 90_000 });
}

command(
  {
    pattern: "ig",
    fromMe: false,
    desc: "Unduh media Instagram (sebisanya)",
    usage: ".ig <url_post_atau_reel_instagram>",
    params: { argsRequired: true, requiresQuoted: false, format: "<instagram_url>", description: "Link Reel, Post, atau Carousel Instagram yang publik." },
    type: "downloader",
  },
  igHandler
);

command(
  {
    pattern: "insta",
    fromMe: false,
    desc: "Alias dari ig",
    type: "downloader",
    dontAddCommandList: true,
  },
  igHandler
);

async function ttHandler(message, conn) {
  const url = pickUrl(message, ["tiktok", "tt"]);
  if (!url || !/tiktok\.com|vm\.tiktok\.com/i.test(url)) {
    await replyFail(
      conn,
      message,
      `Cara pakai: \`${BOT_INFO.PREFIX}tiktok <url>\``
    );
    return;
  }
  await withTyping(conn, message.from, async () => {
    try {
      const result = await fetchTikTok(url);
      if (result.images?.length) {
        const imgs = result.images.slice(0, 10);
        for (let i = 0; i < imgs.length; i++) {
          const cap = i === imgs.length - 1 ? doneText("🎵", `TikTok Slide (${imgs.length} foto)`, result.title ? `📝 ${result.title}` : "") : `🎵 TikTok Slide (${i + 1}/${imgs.length})`;
          await sendMediaUrl(conn, message, imgs[i], cap, "image");
          if (i < imgs.length - 1) await delay(800);
        }
        return;
      }
      await sendMediaUrl(conn, message, result.mediaUrl, doneText("🎵", "TikTok", result.title ? `📝 ${result.title}` : ""), "video");
    } catch (err) {
      await replyFail(
        conn,
        message,
        err?.message ||
          "Unduhan TikTok gagal. API gratisan mungkin sedang down — coba lagi nanti."
      );
    }
  }, { timeoutMs: 90_000 });
}

command(
  {
    pattern: "tiktok",
    fromMe: false,
    desc: "Unduh video TikTok (sebisanya)",
    usage: ".tiktok <url_video_tiktok>",
    params: { argsRequired: true, requiresQuoted: false, format: "<tiktok_url>", description: "Link video TikTok yang mau diunduh tanpa watermark." },
    type: "downloader",
  },
  ttHandler
);

command(
  {
    pattern: "tt",
    fromMe: false,
    desc: "Alias dari tiktok",
    type: "downloader",
    dontAddCommandList: true,
  },
  ttHandler
);

command(
  {
    pattern: "fb",
    fromMe: false,
    desc: "Unduh media Facebook (sebisanya)",
    usage: ".fb <url_video_facebook>",
    params: { argsRequired: true, requiresQuoted: false, format: "<facebook_url>", description: "Link video atau reel Facebook yang publik." },
    type: "downloader",
  },
  async (message, conn) => {
    const url = pickUrl(message, ["fb"]);
    if (!url || !/facebook\.com|fb\.watch/i.test(url)) {
      await replyFail(
        conn,
        message,
        `Cara pakai: \`${BOT_INFO.PREFIX}fb <url facebook>\``
      );
      return;
    }
    await withTyping(conn, message.from, async () => {
      try {
        const result = await fetchFacebook(url);
        const extra = [`📝 ${result.title}`, result.quality && `🎞 Kualitas: ${result.quality}`, result.size && `📦 Ukuran: ${result.size}`].filter(Boolean).join("\n");
        await sendMediaUrl(conn, message, result.mediaUrl, doneText("📘", "Facebook", extra), "video");
      } catch (err) {
        await replyFail(
          conn,
          message,
          err?.message ||
            "Unduhan Facebook gagal. Postingan publik paling stabil; scraper sering rusak."
        );
      }
    }, { timeoutMs: 90_000 });
  }
);

