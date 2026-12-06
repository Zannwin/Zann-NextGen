/**
 * Owner / sudo / mode commands
 */

import { command } from "../plugins.js";
import { reply, replyOk, replyFail, getCommandArgs, withTyping, ackCommand } from "../utils/message.js";
import {
  getMode,
  setMode,
  listSudo,
  addSudo,
  removeSudo,
  isOwnerMessage,
  normalizeNumber,
  isPrivileged,
  addOwner,
  removeOwner,
  listExtraOwners,
  getMainOwnerNumbers,
  addPrem,
  removePrem,
  listPrem,
} from "../utils/access.js";
import { resolveTargetUser, displayId } from "../utils/group.js";
import { downloadQuotedOrSelf } from "../utils/media.js";
import { BOT_INFO } from "../config/constants.js";
import { WA_DEFAULT_EPHEMERAL } from "baileys";

command(
  {
    pattern: "mode",
    fromMe: true,
    desc: "Lihat/atur mode bot (public|private)",
    usage: ".mode [public|private]",
    params: { argsRequired: false, requiresQuoted: false, format: "[public|private]", description: "Lihat mode bot saat ini atau ganti antara 'public' dan 'private'." },
    type: "owner",
  },
  async (message, conn) => {
    const args = (getCommandArgs(message.body, "mode") || "").trim().toLowerCase();

    if (!args) {
      const mode = await getMode();
      await reply(
        conn,
        message,
        `*Mode bot:* ${mode}\n\n` +
          `• \`${BOT_INFO.PREFIX}mode public\` — semua orang bisa pakai perintah\n` +
          `• \`${BOT_INFO.PREFIX}mode private\` — hanya owner + sudo`
      );
      return;
    }

    if (args !== "public" && args !== "private") {
      await replyFail(
        conn,
        message,
        `Pakai \`${BOT_INFO.PREFIX}mode public\` atau \`${BOT_INFO.PREFIX}mode private\``
      );
      return;
    }

    const next = await setMode(args);
    await replyOk(conn, message, `Mode diubah ke *${next}*`);
  }
);

command(
  {
    pattern: "sudo",
    fromMe: true,
    desc: "Kelola pengguna sudo (add|del|list)",
    usage: ".sudo [add|del|list] [@user|number]",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<add <@user|number>|del <@user|number>|list>", description: "Tambah, hapus, atau lihat daftar pengguna sudo." },
    type: "owner",
  },
  async (message, conn) => {
    const raw = (getCommandArgs(message.body, "sudo") || "").trim();
    const [action, ...rest] = raw.split(/\s+/);
    const act = (action || "list").toLowerCase();

    if (act === "list" || !action) {
      const list = await listSudo();
      if (!list.length) {
        await reply(conn, message, "*Daftar sudo:* _(kosong)_");
        return;
      }
      await reply(
        conn,
        message,
        `*Daftar sudo:*\n${list.map((n, i) => `${i + 1}. ${n}`).join("\n")}`
      );
      return;
    }

    if (!isOwnerMessage(message, conn)) {
      await replyFail(conn, message, "Hanya owner bot yang bisa menambah/menghapus sudo.");
      return;
    }

    let target = rest.join(" ").trim() || resolveTargetUser(message) || "";
    const mentions = message.message?.contextInfo?.mentionedJid || [];
    if (!target && mentions.length) target = mentions[0];

    const number = normalizeNumber(target);
    if (!number && (act === "add" || act === "del" || act === "remove" || act === "rm")) {
      await replyFail(
        conn,
        message,
        `Cara pakai: \`${BOT_INFO.PREFIX}sudo add <number|@user>\` / \`${BOT_INFO.PREFIX}sudo del <number|@user>\``
      );
      return;
    }

    if (act === "add") {
      await addSudo(number);
      await replyOk(conn, message, `Sudo ditambahkan: *${number}*`);
      return;
    }

    if (act === "del" || act === "remove" || act === "rm") {
      await removeSudo(number);
      await replyOk(conn, message, `Sudo dihapus: *${number}*`);
      return;
    }

    await replyFail(conn, message, "Aksi tidak dikenal. Pakai `list`, `add`, atau `del`.");
  }
);

// ==================== SET BOT PROFILE PICTURE ====================
command(
  {
    pattern: "setpp",
    fromMe: true,
    desc: "Ganti foto profil bot dari gambar yang di-reply",
    usage: ".setpp (balas ke gambar)",
    params: { argsRequired: false, requiresQuoted: true, format: "", description: "Balas gambar untuk dijadikan foto profil bot." },
    type: "owner",
  },
  async (message, conn) => {
    if (!message.quoted) {
      return await replyFail(conn, message, `Balas gambar dengan \`${BOT_INFO.PREFIX}setpp\``);
    }
    await withTyping(conn, message.from, async () => {
      try {
        await ackCommand(conn, message, "⏳");
        const media = await downloadQuotedOrSelf(conn, message, { preferQuoted: true });
        if (!media || media.type !== "image" || !media.buffer) {
          await ackCommand(conn, message, "❌");
          return await replyFail(conn, message, "Balas ke gambar yang valid.");
        }
        const botJid = conn.user?.id ? conn.user.id.replace(/:\d+@/, "@") : conn.user?.id;
        await conn.updateProfilePicture(botJid, media.buffer);
        await ackCommand(conn, message, "✅");
        await replyOk(conn, message, "Foto profil bot berhasil diperbarui!");
      } catch (err) {
        await ackCommand(conn, message, "❌");
        await replyFail(conn, message, `Gagal memperbarui foto profil: ${err?.message || err}`);
      }
    });
  }
);

// ==================== REMOVE BOT PROFILE PICTURE ====================
command(
  {
    pattern: "delpp",
    fromMe: true,
    desc: "Hapus foto profil bot",
    usage: ".delpp",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Hapus foto profil WhatsApp bot." },
    type: "owner",
  },
  async (message, conn) => {
    try {
      const botJid = conn.user?.id ? conn.user.id.replace(/:\d+@/, "@") : conn.user?.id;
      await conn.removeProfilePicture(botJid);
      await replyOk(conn, message, "Foto profil bot dihapus!");
    } catch (err) {
      await replyFail(conn, message, `Gagal menghapus foto profil: ${err?.message || err}`);
    }
  }
);

// ==================== SET BOT BIO / ABOUT ====================
command(
  {
    pattern: "setbio",
    fromMe: true,
    desc: "Ubah info/bio WhatsApp bot",
    usage: ".setbio <teks_bio_baru>",
    params: { argsRequired: true, requiresQuoted: false, format: "<text>", description: "Teks info/bio baru untuk akun bot." },
    type: "owner",
  },
  async (message, conn) => {
    const newBio = (getCommandArgs(message.body, "setbio") || "").trim();
    if (!newBio) {
      return await replyFail(conn, message, `Masukkan teks bio: \`${BOT_INFO.PREFIX}setbio Bio barumu\``);
    }
    try {
      await conn.updateProfileStatus(newBio);
      await replyOk(conn, message, `Status About bot diubah menjadi:\n_"${newBio}"_`);
    } catch (err) {
      await replyFail(conn, message, `Gagal memperbarui About: ${err?.message || err}`);
    }
  }
);

// ==================== BLOCK USER ====================
command(
  {
    pattern: "block",
    fromMe: true,
    desc: "Blokir pengguna dari bot",
    usage: ".block <@user|nomor_hp> (atau balas ke pengguna)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Blokir pengguna yang disebut, atau pengirim pesan yang di-reply." },
    type: "security",
  },
  async (message, conn) => {
    let target = resolveTargetUser(message);
    if (!target && !message.isGroup) target = message.from;
    if (!target) {
      return await replyFail(conn, message, `Balas atau tag pengguna yang mau diblokir: \`${BOT_INFO.PREFIX}block @user\``);
    }
    try {
      await conn.updateBlockStatus(target, "block");
      await replyOk(conn, message, `@${displayId(target)} diblokir`, { mentions: [target] });
    } catch (err) {
      await replyFail(conn, message, `Gagal memblokir pengguna: ${err?.message || err}`);
    }
  }
);

// ==================== UNBLOCK USER ====================
command(
  {
    pattern: "unblock",
    fromMe: true,
    desc: "Buka blokir pengguna",
    usage: ".unblock <@user|nomor_hp>",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Buka blokir pengguna WhatsApp yang sebelumnya diblokir." },
    type: "security",
  },
  async (message, conn) => {
    let target = resolveTargetUser(message);
    if (!target && !message.isGroup) target = message.from;
    if (!target) {
      return await replyFail(conn, message, `Balas atau tag pengguna yang mau dibuka blokirnya: \`${BOT_INFO.PREFIX}unblock @user\``);
    }
    try {
      await conn.updateBlockStatus(target, "unblock");
      await replyOk(conn, message, `Blokir @${displayId(target)} dibuka`, { mentions: [target] });
    } catch (err) {
      await replyFail(conn, message, `Gagal membuka blokir pengguna: ${err?.message || err}`);
    }
  }
);

// ==================== BLOCKLIST ====================
command(
  {
    pattern: "blocklist",
    fromMe: true,
    desc: "Lihat daftar pengguna yang diblokir",
    usage: ".blocklist",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Tampilkan semua nomor yang sedang diblokir bot." },
    type: "security",
  },
  async (message, conn) => {
    try {
      const list = await conn.fetchBlocklist();
      if (!list || !list.length) {
        return await reply(conn, message, "📋 Daftar blokir kosong.");
      }
      let text = `🚫 *PENGGUNA DIBLOKIR (${list.length})*\n\n`;
      list.forEach((jid, i) => {
        text += `${i + 1}. @${displayId(jid)}\n`;
      });
      await reply(conn, message, text, { mentions: list });
    } catch (err) {
      await replyFail(conn, message, `Gagal mengambil daftar blokir: ${err?.message || err}`);
    }
  }
);

// ==================== DISAPPEARING MESSAGES ====================
command(
  {
    pattern: "disappearing",
    fromMe: false,
    desc: "Atur pesan sementara di chat (24h|7d|90d|off)",
    usage: ".disappearing <24h|7d|90d|off>",
    params: { argsRequired: true, requiresQuoted: false, format: "<24h|7d|90d|off>", description: "Atur durasi pesan sementara, atau isi 'off' untuk menonaktifkan." },
    type: "admin",
  },
  async (message, conn) => {
    const raw = (getCommandArgs(message.body, "disappearing") || "").trim().toLowerCase();
    const timers = {
      "24h": 24 * 60 * 60,
      "1d": 24 * 60 * 60,
      "7d": 7 * 24 * 60 * 60,
      "90d": 90 * 24 * 60 * 60,
      off: 0,
    };

    if (!raw || !(raw in timers)) {
      return await reply(
        conn,
        message,
        `⏳ *PESAN SEMENTARA*\n\n` +
          `*Pilihan:*\n` +
          `• \`${BOT_INFO.PREFIX}disappearing 24h\` — Pesan hilang setelah 24 jam\n` +
          `• \`${BOT_INFO.PREFIX}disappearing 7d\` — Pesan hilang setelah 7 hari\n` +
          `• \`${BOT_INFO.PREFIX}disappearing 90d\` — Pesan hilang setelah 90 hari\n` +
          `• \`${BOT_INFO.PREFIX}disappearing off\` — Matikan pesan sementara`
      );
    }

    try {
      const seconds = timers[raw];
      await conn.sendMessage(message.from, { disappearingMessagesInChat: seconds });
      return await replyOk(
        conn,
        message,
        seconds === 0
          ? "Pesan sementara *DIMATIKAN*."
          : `Timer pesan sementara diatur ke *${raw.toUpperCase()}*.`
      );
    } catch (err) {
      return await replyFail(conn, message, `Gagal mengatur timer pesan sementara: ${err?.message || err}`);
    }
  }
);


// ==================== OWNER & PREMIUM ====================
function targetNumberOf(message, cmd) {
  const raw = (getCommandArgs(message.body, cmd) || "").trim();
  const mentions = message.message?.contextInfo?.mentionedJid || [];
  const target = raw || resolveTargetUser(message) || mentions[0] || "";
  return normalizeNumber(target);
}

const mdList = (arr) => (arr.length ? arr.map((n, i) => `${i + 1}. ${n}`).join("\n") : "_(kosong)_");

function defineListCommand({ pattern, desc, title, note, add, del, list, mainList }) {
  const params = (verb) => ({
    argsRequired: false,
    requiresQuoted: "optional",
    format: "<nomor|@user>",
    description: `${verb} lewat nomor, mention, atau reply. Tanpa target: tampilkan daftar.`,
  });

  command(
    { pattern: `add${pattern}`, fromMe: true, desc: `Tambah ${desc}`, usage: `.add${pattern} <nomor|@user>`, params: params(`Tambah ${desc}`), type: "owner" },
    async (message, conn) => {
      const n = targetNumberOf(message, `add${pattern}`);
      if (!n) {
        const all = [...(mainList ? mainList() : []), ...(await list())];
        return await reply(conn, message, `*${title}:*\n${mdList([...new Set(all)])}\n\nTambah: \`${BOT_INFO.PREFIX}add${pattern} 628xxx\`\nHapus: \`${BOT_INFO.PREFIX}del${pattern} 628xxx\``);
      }
      if (mainList && mainList().includes(n)) return await replyOk(conn, message, `*${n}* sudah ${desc} utama.`);
      await add(n);
      await replyOk(conn, message, `✅ ${desc} ditambahkan: *${n}*${note ? `\n${note}` : ""}`);
    }
  );

  command(
    { pattern: `del${pattern}`, fromMe: true, desc: `Hapus ${desc}`, usage: `.del${pattern} <nomor|@user>`, params: params(`Hapus ${desc}`), type: "owner" },
    async (message, conn) => {
      const n = targetNumberOf(message, `del${pattern}`);
      if (!n) return await replyFail(conn, message, `Tulis nomornya: \`${BOT_INFO.PREFIX}del${pattern} 628xxx\``);
      if (mainList && mainList().includes(n)) return await replyFail(conn, message, "Itu owner utama (dari pengaturan OWNER_NUMBER), tidak bisa dihapus lewat command.");
      const before = await list();
      if (!before.includes(n)) return await replyFail(conn, message, `*${n}* tidak ada di daftar.`);
      await del(n);
      await replyOk(conn, message, `${desc} dihapus: *${n}*`);
    }
  );
}

defineListCommand({
  pattern: "own",
  desc: "owner",
  title: "Daftar owner",
  note: "Owner baru punya akses penuh ke command owner.",
  add: addOwner,
  del: removeOwner,
  list: listExtraOwners,
  mainList: getMainOwnerNumbers,
});

defineListCommand({
  pattern: "prem",
  desc: "pengguna premium",
  title: "Daftar premium",
  note: "Premium bebas dari cooldown dan batas rate per pengguna.",
  add: addPrem,
  del: removePrem,
  list: listPrem,
});
