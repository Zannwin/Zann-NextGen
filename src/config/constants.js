/**
 * Application Constants
 * Centralized configuration for the bot
 */

export const BOT_INFO = {
  NAME: "ZANN",
  VERSION: "1.0.0",
  DEVELOPER: "Zannwin",
  PREFIX: ".",
  OWNER: process.env.OWNER_NUMBER || "",
};

/** Kode pairing tetap (8 karakter A-Z/0-9). Kosongkan PAIRING_CODE di env untuk kode acak. */
export const PAIRING_CODE = (process.env.PAIRING_CODE ?? "ZANNXW88").trim().toUpperCase();

export const MEDIA = {
  STICKER_PACKNAME: process.env.STICKER_PACKNAME || "ZANN",
  STICKER_AUTHOR: process.env.STICKER_AUTHOR || "ZANN",
  REMOVEBG_API_KEY: process.env.REMOVEBG_API_KEY || "",
  REMOVEBG_API_URL: process.env.REMOVEBG_API_URL || "https://api.remove.bg/v1.0/removebg",
  /** Soft caps before send (bytes) */
  MAX_AUDIO_BYTES: 15 * 1024 * 1024,
  MAX_VIDEO_BYTES: 60 * 1024 * 1024,
  MAX_STICKER_BYTES: 1 * 1024 * 1024,
  /** Duration caps (seconds) */
  MAX_AUDIO_DURATION: 15 * 60,
  MAX_VIDEO_DURATION: 10 * 60,
  MAX_STICKER_VIDEO_DURATION: 10,
};

export const MESSAGE_TYPES = {
  TEXT: "text",
  IMAGE: "image",
  VIDEO: "video",
  AUDIO: "audio",
  STICKER: "sticker",
  DOCUMENT: "document",
};

export const JID_TYPES = {
  USER: "@s.whatsapp.net",
  LID: "@lid",
  GROUP: "@g.us",
  BROADCAST: "@broadcast",
  STATUS: "status@broadcast",
};

export const COMMAND_TYPES = {
  MISC: "misc",
  GROUP: "group",
  ADMIN: "admin",
  MEDIA: "media",
  INFO: "info",
  OWNER: "owner",
};

export const ERROR_MESSAGES = {
  GROUP_ONLY: "⚠️ Perintah ini hanya bisa dipakai di grup!",
  OWNER_ONLY: "⚠️ Perintah ini hanya untuk owner bot!",
  ADMIN_ONLY: "⚠️ Perintah ini hanya untuk admin grup!",
  BOT_ADMIN: "⚠️ Bot harus jadi admin untuk melakukan ini!",
  FAILED: "❌ Terjadi kesalahan saat memproses permintaanmu.",
  INVALID_FORMAT: "⚠️ Format salah! Cek cara pakai perintahnya.",
  UNKNOWN_COMMAND: "⚠️ Perintah tidak dikenal. Coba .menu untuk daftar perintah.",
};

export const SUCCESS_MESSAGES = {
  DONE: "✅ Selesai!",
  PROCESSING: "⏳ Memproses...",
  COMPLETED: "✅ Operasi berhasil diselesaikan!",
};

export const USAGE_HINTS = {
  promote: `⚠️ Tag pengguna atau balas pesannya.\n*Cara pakai:* ${BOT_INFO.PREFIX}promote @user`,
  demote: `⚠️ Tag pengguna atau balas pesannya.\n*Cara pakai:* ${BOT_INFO.PREFIX}demote @user`,
  mention: `*Cara pakai:* ${BOT_INFO.PREFIX}mention [teks]`,
};

export const UX = {
  ACK_REACT: "⚡",
  OK_PREFIX: "✅ ",
  FAIL_PREFIX: "❌ ",
};

export const RETRY_CONFIG = {
  MAX_RETRIES: 5,
  RETRY_DELAY: 50,
  BACKOFF_MULTIPLIER: 1.5,
};

export const LOG_LEVELS = {
  SILENT: "silent",
  ERROR: "error",
  WARN: "warn",
  INFO: "info",
  DEBUG: "debug",
};

