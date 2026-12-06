/**
 * Advanced Group Management Plugin
 * Deduplicated, LID-aware, consistent utils API usage
 */

import { command } from "../plugins.js";
import {
  sendMessage,
  sendError,
  replyOk,
  replyFail,
  getMentions,
  withTyping,
  getCommandArgs,
  ackCommand,
} from "../utils/message.js";
import {
  getAdmins,
  getParticipantIds,
  formatGroupInfo,
  displayId,
  resolveTargetUser,
} from "../utils/group.js";
import { downloadQuotedOrSelf } from "../utils/media.js";
import { groupCache } from "../utils/cache.js";
import { updateParticipants } from "../utils/group.js";
import { isPnUser, isLidUser } from "../functions.js";
import { USAGE_HINTS, BOT_INFO } from "../config/constants.js";

async function getGroupMeta(conn, jid) {
  const cached = groupCache.get(jid);
  if (cached) return cached;
  const meta = await conn.groupMetadata(jid);
  groupCache.set(jid, meta);
  return meta;
}

// ==================== TAG ALL ====================
command(
  {
    pattern: "tagall",
    fromMe: true,
    desc: "Tag semua anggota grup",
    usage: ".tagall [pesan_kustom]",
    params: { argsRequired: false, requiresQuoted: false, format: "[message_text]", description: "Teks pengumuman (opsional) yang dikirim bersama tag semua anggota." },
    type: "group",
    groupOnly: true,
  },
  async (message, conn) => {
    try {
      await withTyping(conn, message.from, async () => {
        const groupMetadata = await getGroupMeta(conn, message.from);
        const participants = groupMetadata.participants;
        const mentionIds = getParticipantIds(groupMetadata);

        let tagMessage = `*${groupMetadata.subject}*\n\n`;
        tagMessage += `👥 *Total Anggota:* ${participants.length}\n\n`;

        participants.forEach((participant, index) => {
          tagMessage += `${index + 1}. @${displayId(participant)}\n`;
        });

        await sendMessage(conn, message.from, tagMessage, {
          mentions: mentionIds,
          quoted: message,
        });
      });
    } catch (error) {
      console.error("Error in tagall command:", error);
      await replyFail(conn, message, "Gagal men-tag semua anggota.");
    }
  }
);

// ==================== NOTIFY ====================
command(
  {
    pattern: "notify",
    fromMe: true,
    desc: "Panggil semua orang dengan notifikasi singkat",
    usage: ".notify [teks_notifikasi]",
    params: { argsRequired: false, requiresQuoted: "optional", format: "[message_text]", description: "Kirim notifikasi hidden-tag ke semua anggota grup (pakai teks atau teks yang di-reply)." },
    type: "group",
    groupOnly: true,
  },
  async (message, conn) => {
    try {
      await withTyping(conn, message.from, async () => {
        const groupMetadata = await getGroupMeta(conn, message.from);
        await sendMessage(conn, message.from, "🔔 Perhatian semuanya! 🔔", {
          mentions: getParticipantIds(groupMetadata),
          quoted: message,
        });
      });
    } catch (error) {
      console.error("Error in notify command:", error);
      await replyFail(conn, message, "Gagal memberi notifikasi ke anggota.");
    }
  }
);

// ==================== GROUP INFO ====================
command(
  {
    pattern: "groupinfo",
    fromMe: false,
    desc: "Lihat info lengkap grup",
    usage: ".groupinfo",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Tidak perlu parameter." },
    type: "group",
    groupOnly: true,
  },
  async (message, conn) => {
    try {
      const groupMetadata = await getGroupMeta(conn, message.from);
      const lidUsers = groupMetadata.participants.filter((p) => isLidUser(p.id));
      const pnUsers = groupMetadata.participants.filter((p) => isPnUser(p.id));

      let info = formatGroupInfo(groupMetadata);
      info += `\n*🆔 Tipe Identifier:*\n`;
      info += `• User LID: ${lidUsers.length}\n`;
      info += `• User PN: ${pnUsers.length}\n`;

      await sendMessage(conn, message.from, info);
    } catch (error) {
      console.error("Error in groupinfo command:", error);
      await replyFail(conn, message, "Gagal mengambil informasi grup.");
    }
  }
);

// ==================== PROMOTE ====================
command(
  {
    pattern: "promote",
    fromMe: false,
    desc: "Jadikan anggota admin (mention atau reply)",
    usage: ".promote <@user|phone_number> (atau reply ke user)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Mention, reply, atau isi nomor anggota yang mau dijadikan admin." },
    type: "group",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    try {
      const targetUser = resolveTargetUser(message) || getMentions(message)[0];
      if (!targetUser) {
        return await sendError(conn, message.from, USAGE_HINTS.promote);
      }

      await withTyping(conn, message.from, async () => {
        await updateParticipants(conn, message.from, [targetUser], "promote");
        groupCache.delete(message.from);
        await replyOk(
          conn,
          message,
          `@${displayId(targetUser)} dijadikan admin!`,
          { mentions: [targetUser] }
        );
      });
    } catch (error) {
      console.error("Error in promote command:", error);
      await replyFail(conn, message, "Gagal menjadikan admin.");
    }
  }
);

// ==================== DEMOTE ====================
command(
  {
    pattern: "demote",
    fromMe: false,
    desc: "Turunkan admin jadi anggota (mention atau reply)",
    usage: ".demote <@user|phone_number> (atau reply ke user)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Mention, reply, atau isi nomor admin yang mau diturunkan." },
    type: "group",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    try {
      const targetUser = resolveTargetUser(message) || getMentions(message)[0];
      if (!targetUser) {
        return await sendError(conn, message.from, USAGE_HINTS.demote);
      }

      await withTyping(conn, message.from, async () => {
        await updateParticipants(conn, message.from, [targetUser], "demote");
        groupCache.delete(message.from);
        await replyOk(
          conn,
          message,
          `@${displayId(targetUser)} diturunkan jadi anggota!`,
          { mentions: [targetUser] }
        );
      });
    } catch (error) {
      console.error("Error in demote command:", error);
      await replyFail(conn, message, "Gagal menurunkan admin.");
    }
  }
);

// ==================== ADMINS ====================
command(
  {
    pattern: "admins",
    fromMe: false,
    desc: "Daftar semua admin grup",
    usage: ".admins",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Tidak perlu parameter." },
    type: "group",
    groupOnly: true,
  },
  async (message, conn) => {
    try {
      const groupMetadata = await getGroupMeta(conn, message.from);
      const adminsList = getAdmins(groupMetadata);

      if (adminsList.length === 0) {
        return await sendError(conn, message.from, "Tidak ada admin di grup ini.");
      }

      let adminList = `*👑 ADMIN GRUP*\n\n`;
      adminList += `*Grup:* ${groupMetadata.subject}\n`;
      adminList += `*Total Admin:* ${adminsList.length}\n\n`;

      const mentionIds = [];
      adminsList.forEach((admin, index) => {
        mentionIds.push(admin.id);
        const role = admin.admin === "superadmin" ? "👑 Super Admin" : "🛡️ Admin";
        adminList += `${index + 1}. @${displayId(admin)} - ${role}\n`;
      });

      await sendMessage(conn, message.from, adminList, { mentions: mentionIds });
    } catch (error) {
      console.error("Error in admins command:", error);
      await replyFail(conn, message, "Gagal mengambil daftar admin.");
    }
  }
);

// ==================== SET GROUP NAME ====================
command(
  {
    pattern: "setname",
    fromMe: false,
    desc: "Ganti nama grup",
    usage: ".setname <nama_grup_baru>",
    params: { argsRequired: true, requiresQuoted: false, format: "<subject>", description: "Nama baru untuk grup WhatsApp." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    const newName = (getCommandArgs(message.body, "setname") || "").trim();
    if (!newName) {
      return await replyFail(conn, message, `Berikan nama baru: \`${BOT_INFO.PREFIX}setname Nama Grup Baru\``);
    }
    try {
      await conn.groupUpdateSubject(message.from, newName);
      groupCache.delete(message.from);
      await replyOk(conn, message, `Nama grup diubah menjadi: *${newName}*`);
    } catch (err) {
      await replyFail(conn, message, `Gagal mengganti nama grup: ${err?.message || err}`);
    }
  }
);

// ==================== SET GROUP DESCRIPTION ====================
command(
  {
    pattern: "setdesc",
    fromMe: false,
    desc: "Ganti deskripsi grup",
    usage: ".setdesc <deskripsi_baru>",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<description>", description: "Deskripsi baru grup (atau reply pesan yang berisi teksnya)." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    let newDesc = (getCommandArgs(message.body, "setdesc") || "").trim();
    if (!newDesc && message.quoted) {
      newDesc = message.quoted.text || message.quoted.caption || "";
    }
    if (!newDesc) {
      return await replyFail(conn, message, `Berikan teks atau reply sebuah pesan: \`${BOT_INFO.PREFIX}setdesc Deskripsi Baru\``);
    }
    try {
      await conn.groupUpdateDescription(message.from, newDesc);
      groupCache.delete(message.from);
      await replyOk(conn, message, "Deskripsi grup berhasil diperbarui!");
    } catch (err) {
      await replyFail(conn, message, `Gagal memperbarui deskripsi: ${err?.message || err}`);
    }
  }
);

// ==================== SET GROUP PICTURE ====================
command(
  {
    pattern: "setppgc",
    fromMe: false,
    desc: "Ganti foto grup dari gambar yang di-reply",
    usage: ".setppgc (reply ke gambar)",
    params: { argsRequired: false, requiresQuoted: true, format: "", description: "Balas gambar untuk dijadikan foto grup." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    if (!message.quoted) {
      return await replyFail(conn, message, `Reply sebuah gambar dengan \`${BOT_INFO.PREFIX}setppgc\``);
    }
    await withTyping(conn, message.from, async () => {
      try {
        await ackCommand(conn, message, "⏳");
        const media = await downloadQuotedOrSelf(conn, message, { preferQuoted: true });
        if (!media || media.type !== "image" || !media.buffer) {
          await ackCommand(conn, message, "❌");
          return await replyFail(conn, message, "Reply ke gambar yang valid.");
        }
        await conn.updateProfilePicture(message.from, media.buffer);
        groupCache.delete(message.from);
        await ackCommand(conn, message, "✅");
        await replyOk(conn, message, "Foto profil grup diperbarui!");
      } catch (err) {
        await ackCommand(conn, message, "❌");
        await replyFail(conn, message, `Gagal memperbarui foto grup: ${err?.message || err}`);
      }
    });
  }
);

// ==================== DELETE GROUP PICTURE ====================
command(
  {
    pattern: "delppgc",
    fromMe: false,
    desc: "Hapus foto grup",
    usage: ".delppgc",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Hapus foto grup saat ini." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    try {
      await conn.removeProfilePicture(message.from);
      groupCache.delete(message.from);
      await replyOk(conn, message, "Foto profil grup dihapus!");
    } catch (err) {
      await replyFail(conn, message, `Gagal menghapus foto grup: ${err?.message || err}`);
    }
  }
);

// ==================== GROUP SETTINGS TOGGLE (OPEN / CLOSE / LOCKED / UNLOCKED) ====================
command(
  {
    pattern: "group",
    fromMe: false,
    desc: "Atur grup (open/close/locked/unlocked)",
    usage: ".group <open|close|locked|unlocked>",
    params: { argsRequired: true, requiresQuoted: false, format: "<open|close|locked|unlocked>", description: "'open'/'close' mengatur siapa yang boleh kirim pesan; 'locked'/'unlocked' mengatur siapa yang boleh ubah info grup." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    const raw = (getCommandArgs(message.body, "group") || "").trim().toLowerCase();
    if (!raw) {
      return await reply(
        conn,
        message,
        `⚙️ *OPSI PENGATURAN GRUP*\n\n` +
          `• \`${BOT_INFO.PREFIX}group open\` — Semua anggota boleh kirim pesan\n` +
          `• \`${BOT_INFO.PREFIX}group close\` — Hanya admin yang boleh kirim pesan\n` +
          `• \`${BOT_INFO.PREFIX}group locked\` — Hanya admin yang boleh edit info grup\n` +
          `• \`${BOT_INFO.PREFIX}group unlocked\` — Semua anggota boleh edit info grup`
      );
    }

    try {
      if (raw === "open" || raw === "unmute") {
        await conn.groupSettingUpdate(message.from, "not_announcement");
        return await replyOk(conn, message, "Grup sekarang *DIBUKA* (semua anggota bisa kirim pesan).");
      }
      if (raw === "close" || raw === "mute") {
        await conn.groupSettingUpdate(message.from, "announcement");
        return await replyOk(conn, message, "Grup sekarang *DITUTUP* (hanya admin yang bisa kirim pesan).");
      }
      if (raw === "locked") {
        await conn.groupSettingUpdate(message.from, "locked");
        return await replyOk(conn, message, "Info grup sekarang *DIKUNCI* (hanya admin yang bisa edit info).");
      }
      if (raw === "unlocked") {
        await conn.groupSettingUpdate(message.from, "unlocked");
        return await replyOk(conn, message, "Info grup sekarang *DIBUKA KUNCINYA* (semua anggota bisa edit info).");
      }
      return await replyFail(conn, message, `Opsi tidak valid. Ketik \`${BOT_INFO.PREFIX}group\` untuk melihat opsi.`);
    } catch (err) {
      return await replyFail(conn, message, `Gagal memperbarui pengaturan grup: ${err?.message || err}`);
    }
  }
);

// ==================== GROUP INVITE LINK & REVOKE ====================
command(
  {
    pattern: "invite",
    fromMe: false,
    desc: "Ambil link undangan grup",
    usage: ".invite",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Ambil link undangan grup yang sedang aktif." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    try {
      const code = await conn.groupInviteCode(message.from);
      await reply(conn, message, `🔗 *Link Undangan Grup:*\nhttps://chat.whatsapp.com/${code}`);
    } catch (err) {
      await replyFail(conn, message, `Gagal mengambil link undangan: ${err?.message || err}`);
    }
  }
);

command(
  {
    pattern: "revoke",
    fromMe: false,
    desc: "Reset link undangan grup",
    usage: ".revoke",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Matikan link undangan lama dan buat link baru." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    try {
      const newCode = await conn.groupRevokeInvite(message.from);
      await replyOk(conn, message, `Link undangan direset!\n*Link Baru:* https://chat.whatsapp.com/${newCode}`);
    } catch (err) {
      await replyFail(conn, message, `Gagal mereset link undangan: ${err?.message || err}`);
    }
  }
);

// ==================== GROUP JOIN REQUESTS (LIST, APPROVE, REJECT) ====================
command(
  {
    pattern: "requests",
    fromMe: false,
    desc: "Daftar permintaan gabung grup",
    usage: ".requests",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Tampilkan pengguna yang menunggu persetujuan admin untuk bergabung." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    try {
      const list = await conn.groupRequestParticipantsList(message.from);
      if (!list || !list.length) {
        return await reply(conn, message, "📋 Tidak ada permintaan gabung yang menunggu di grup ini.");
      }

      let text = `📋 *PERMINTAAN GABUNG MENUNGGU (${list.length})*\n\n`;
      const mentions = [];
      list.forEach((req, idx) => {
        mentions.push(req.jid);
        text += `${idx + 1}. @${displayId(req.jid)}\n`;
      });
      text += `\n*Setujui:* \`${BOT_INFO.PREFIX}approve @user\` atau \`${BOT_INFO.PREFIX}approve all\`\n`;
      text += `*Tolak:* \`${BOT_INFO.PREFIX}reject @user\` atau \`${BOT_INFO.PREFIX}reject all\``;

      await reply(conn, message, text, { mentions });
    } catch (err) {
      await replyFail(conn, message, `Gagal mengambil permintaan gabung: ${err?.message || err}`);
    }
  }
);

command(
  {
    pattern: "approve",
    fromMe: false,
    desc: "Setujui permintaan gabung (@user atau all)",
    usage: ".approve <@user|phone_number|all>",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number|all>", description: "Isi 'all' untuk menyetujui semua permintaan, atau sebut satu pengguna." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    const rawArgs = (getCommandArgs(message.body, "approve") || "").trim().toLowerCase();
    try {
      if (rawArgs === "all") {
        const list = await conn.groupRequestParticipantsList(message.from);
        if (!list || !list.length) return await reply(conn, message, "Tidak ada permintaan yang perlu disetujui.");
        const jids = list.map((r) => r.jid);
        await conn.groupRequestParticipantsUpdate(message.from, jids, "approve");
        return await replyOk(conn, message, `Semua ${jids.length} permintaan gabung disetujui!`);
      }

      const target = resolveTargetUser(message);
      if (!target) return await replyFail(conn, message, `Mention user atau ketik \`${BOT_INFO.PREFIX}approve all\``);

      await conn.groupRequestParticipantsUpdate(message.from, [target], "approve");
      await replyOk(conn, message, `Permintaan gabung disetujui untuk @${displayId(target)}`, { mentions: [target] });
    } catch (err) {
      await replyFail(conn, message, `Gagal menyetujui permintaan: ${err?.message || err}`);
    }
  }
);

command(
  {
    pattern: "reject",
    fromMe: false,
    desc: "Tolak permintaan gabung (@user atau all)",
    usage: ".reject <@user|phone_number|all>",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number|all>", description: "Isi 'all' untuk menolak semua permintaan, atau sebut satu pengguna." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    const rawArgs = (getCommandArgs(message.body, "reject") || "").trim().toLowerCase();
    try {
      if (rawArgs === "all") {
        const list = await conn.groupRequestParticipantsList(message.from);
        if (!list || !list.length) return await reply(conn, message, "Tidak ada permintaan yang perlu ditolak.");
        const jids = list.map((r) => r.jid);
        await conn.groupRequestParticipantsUpdate(message.from, jids, "reject");
        return await replyOk(conn, message, `Semua ${jids.length} permintaan gabung ditolak!`);
      }

      const target = resolveTargetUser(message);
      if (!target) return await replyFail(conn, message, `Mention user atau ketik \`${BOT_INFO.PREFIX}reject all\``);

      await conn.groupRequestParticipantsUpdate(message.from, [target], "reject");
      await replyOk(conn, message, `Permintaan gabung ditolak untuk @${displayId(target)}`, { mentions: [target] });
    } catch (err) {
      await replyFail(conn, message, `Gagal menolak permintaan: ${err?.message || err}`);
    }
  }
);
