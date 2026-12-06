/**
 * Group moderation: welcome, goodbye, antilink, antispam, warn, mute, kick
 */

import { command } from "../plugins.js";
import {
  reply,
  replyOk,
  replyFail,
  getCommandArgs,
  withTyping,
} from "../utils/message.js";
import {
  getGroupSettings,
  setGroupSettings,
  toggleGroupFlag,
  addWarn,
  getWarns,
  resetWarns,
} from "../utils/groupSettings.js";
import { resolveTargetUser, displayId } from "../utils/group.js";
import { normalizeNumber } from "../utils/access.js";
import { t } from "../utils/i18n.js";
import { BOT_INFO } from "../config/constants.js";
import { groupCache } from "../utils/cache.js";

function onOff(v) {
  return v ? "ON" : "OFF";
}

command(
  {
    pattern: "welcome",
    fromMe: false,
    desc: "Aktif/atur pesan selamat datang",
    usage: ".welcome [on|off|<template_kustom>]",
    params: { argsRequired: false, requiresQuoted: false, format: "[on|off|<template with @user, @group, @count>]", description: "Nyalakan/matikan pesan selamat datang atau atur teks sendiri." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
  },
  async (message, conn) => {
    const args = (getCommandArgs(message.body, "welcome") || "").trim();
    if (!args) {
      const s = await toggleGroupFlag(message.from, "welcome");
      await replyOk(
        conn,
        message,
        s.welcome ? await t("WELCOME_ON") : await t("WELCOME_OFF")
      );
      return;
    }
    if (args === "on" || args === "off") {
      await setGroupSettings(message.from, { welcome: args === "on" });
      await replyOk(
        conn,
        message,
        args === "on" ? await t("WELCOME_ON") : await t("WELCOME_OFF")
      );
      return;
    }
    await setGroupSettings(message.from, {
      welcome: true,
      welcomeText: args,
    });
    await replyOk(conn, message, "Teks welcome diperbarui & diaktifkan.");
  }
);

command(
  {
    pattern: "goodbye",
    fromMe: false,
    desc: "Aktif/atur pesan perpisahan",
    usage: ".goodbye [on|off|<template_kustom>]",
    params: { argsRequired: false, requiresQuoted: false, format: "[on|off|<template with @user, @group, @count>]", description: "Nyalakan/matikan pesan perpisahan atau atur teks sendiri." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
  },
  async (message, conn) => {
    const args = (getCommandArgs(message.body, "goodbye") || "").trim();
    if (!args) {
      const s = await toggleGroupFlag(message.from, "goodbye");
      await replyOk(
        conn,
        message,
        s.goodbye ? await t("GOODBYE_ON") : await t("GOODBYE_OFF")
      );
      return;
    }
    if (args === "on" || args === "off") {
      await setGroupSettings(message.from, { goodbye: args === "on" });
      await replyOk(
        conn,
        message,
        args === "on" ? await t("GOODBYE_ON") : await t("GOODBYE_OFF")
      );
      return;
    }
    await setGroupSettings(message.from, {
      goodbye: true,
      goodbyeText: args,
    });
    await replyOk(conn, message, "Teks goodbye diperbarui & diaktifkan.");
  }
);

command(
  {
    pattern: "antilink",
    fromMe: false,
    desc: "Aktif/nonaktif anti-link",
    usage: ".antilink [on|off|kick|delete|warn]",
    params: { argsRequired: false, requiresQuoted: false, format: "[on|off|kick|delete|warn]", description: "Nyalakan/matikan anti-link atau tentukan tindakan saat ada link." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    const args = (getCommandArgs(message.body, "antilink") || "").trim().toLowerCase();
    let s;
    if (args === "on" || args === "off") {
      s = await setGroupSettings(message.from, { antilink: args === "on" });
    } else {
      s = await toggleGroupFlag(message.from, "antilink");
    }
    await replyOk(conn, message, `Anti-link: *${onOff(s.antilink)}*`);
  }
);

command(
  {
    pattern: "antispam",
    fromMe: false,
    desc: "Aktif/nonaktif anti-spam",
    usage: ".antispam [on|off]",
    params: { argsRequired: false, requiresQuoted: false, format: "[on|off]", description: "Nyalakan atau matikan perlindungan anti-spam di grup ini." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
  },
  async (message, conn) => {
    const args = (getCommandArgs(message.body, "antispam") || "").trim().toLowerCase();
    let s;
    if (args === "on" || args === "off") {
      s = await setGroupSettings(message.from, { antispam: args === "on" });
    } else {
      s = await toggleGroupFlag(message.from, "antispam");
    }
    await replyOk(
      conn,
      message,
      `Anti-spam: *${onOff(s.antispam)}* (${s.antispamLimit}/${s.antispamWindowMs}ms)`
    );
  }
);

command(
  {
    pattern: "groupsettings",
    fromMe: false,
    desc: "Tampilkan pengaturan moderasi grup",
    usage: ".groupsettings",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Tampilkan semua pengaturan moderasi dan timer yang aktif di grup." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
  },
  async (message, conn) => {
    const s = await getGroupSettings(message.from);
    await reply(
      conn,
      message,
      `*Pengaturan grup*\n` +
        `• Welcome: ${onOff(s.welcome)}\n` +
        `• Goodbye: ${onOff(s.goodbye)}\n` +
        `• Antilink: ${onOff(s.antilink)}\n` +
        `• Antispam: ${onOff(s.antispam)}\n` +
        `• Batas warn: ${s.warnLimit}\n` +
        `• Dibisukan: ${s.muted.length}\n` +
        `• Cmd nonaktif: ${s.disabledPlugins.join(", ") || "tidak ada"}`
    );
  }
);

command(
  {
    pattern: "warn",
    fromMe: false,
    desc: "Beri peringatan (dikeluarkan saat batas)",
    usage: ".warn <@user|phone_number> (atau reply ke user)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number> [reason]", description: "Beri peringatan ke anggota grup; otomatis dikeluarkan jika mencapai batas." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    await withTyping(conn, message.from, async () => {
      const target = resolveTargetUser(message);
      if (!target) {
        await replyFail(
          conn,
          message,
          `Reply/mention seorang user.\nPenggunaan: ${BOT_INFO.PREFIX}warn @user`
        );
        return;
      }
      const settings = await getGroupSettings(message.from);
      const norm = normalizeNumber(target) || target;
      const count = await addWarn(message.from, norm);
      const limit = settings.warnLimit || 3;

      const text = (await t("WARNED", { count, limit })).replace(
        "@user",
        `@${displayId(target)}`
      );
      await conn.sendMessage(message.from, {
        text,
        mentions: [target],
      });

      if (count >= limit) {
        try {
          await conn.groupParticipantsUpdate(message.from, [target], "remove");
          await resetWarns(message.from, norm);
          const kicked = (await t("KICKED_WARNS")).replace(
            "@user",
            `@${displayId(target)}`
          );
          await conn.sendMessage(message.from, {
            text: kicked,
            mentions: [target],
          });
        } catch {
          await replyFail(conn, message, "Tidak bisa mengeluarkan user (butuh admin).");
        }
      }
    });
  }
);

command(
  {
    pattern: "unwarn",
    fromMe: false,
    desc: "Reset peringatan pengguna",
    usage: ".unwarn <@user|phone_number> (atau reply)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Hapus semua peringatan yang menumpuk pada anggota grup." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
  },
  async (message, conn) => {
    const target = resolveTargetUser(message);
    if (!target) {
      await replyFail(conn, message, "Reply/mention seorang user.");
      return;
    }
    const norm = normalizeNumber(target) || target;
    await resetWarns(message.from, norm);
    await replyOk(conn, message, `Warn direset untuk @${displayId(target)}`);
  }
);

command(
  {
    pattern: "warns",
    fromMe: false,
    desc: "Lihat jumlah peringatan",
    usage: ".warns [@user|phone_number]",
    params: { argsRequired: false, requiresQuoted: "optional", format: "[@user|number]", description: "Cek jumlah peringatan pengguna yang di-mention/di-reply, atau dirimu sendiri." },
    type: "admin",
    groupOnly: true,
  },
  async (message, conn) => {
    const target = resolveTargetUser(message) || message.sender;
    const norm = normalizeNumber(target) || target;
    const count = await getWarns(message.from, norm);
    const settings = await getGroupSettings(message.from);
    await reply(
      conn,
      message,
      `Warn untuk @${displayId(target)}: *${count}/${settings.warnLimit}*`
    );
  }
);

command(
  {
    pattern: "mute",
    fromMe: false,
    desc: "Bisukan pengguna di grup ini",
    usage: ".mute <@user|phone_number> (atau reply)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Hapus otomatis pesan dari pengguna yang dibisukan di grup ini." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
  },
  async (message, conn) => {
    const target = resolveTargetUser(message);
    if (!target) {
      await replyFail(conn, message, "Reply/mention seorang user.");
      return;
    }
    const s = await getGroupSettings(message.from);
    const n = normalizeNumber(target) || target;
    if (!s.muted.includes(n)) s.muted.push(n);
    await setGroupSettings(message.from, { muted: s.muted });
    await replyOk(conn, message, `Dibisukan: @${displayId(target)}`);
  }
);

command(
  {
    pattern: "unmute",
    fromMe: false,
    desc: "Buka bisu pengguna",
    usage: ".unmute <@user|phone_number> (atau reply)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Buka bisu anggota yang sebelumnya dibisukan di grup ini." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
  },
  async (message, conn) => {
    const target = resolveTargetUser(message);
    if (!target) {
      await replyFail(conn, message, "Reply/mention seorang user.");
      return;
    }
    const s = await getGroupSettings(message.from);
    const n = normalizeNumber(target) || target;
    await setGroupSettings(message.from, {
      muted: (s.muted || []).filter((x) => x !== n),
    });
    await replyOk(conn, message, `Bisu dibuka: @${displayId(target)}`);
  }
);

command(
  {
    pattern: "kick",
    fromMe: false,
    desc: "Keluarkan anggota",
    usage: ".kick <@user|phone_number> (atau reply)",
    params: { argsRequired: false, requiresQuoted: "optional", format: "<@user|number>", description: "Keluarkan anggota dari grup." },
    type: "admin",
    groupOnly: true,
    adminOnly: true,
    botAdminRequired: true,
  },
  async (message, conn) => {
    const target = resolveTargetUser(message);
    if (!target) {
      await replyFail(conn, message, "Reply/mention seorang user.");
      return;
    }
    try {
      await conn.groupParticipantsUpdate(message.from, [target], "remove");
      groupCache.delete(message.from);
      await replyOk(conn, message, `Dikeluarkan: @${displayId(target)}`);
    } catch {
      await replyFail(conn, message, "Gagal mengeluarkan (bot harus admin).");
    }
  }
);

command(
  {
    pattern: "antidelete",
    fromMe: false,
    desc: "Aktif/atur anti-hapus pesan (on/off/pm)",
    usage: ".antidelete [on|off|pm|chat]",
    params: { argsRequired: false, requiresQuoted: false, format: "[on|off|pm|chat]", description: "Pulihkan pesan yang dihapus langsung di chat atau teruskan ke PM pemilik." },
    type: "security",
  },
  async (message, conn) => {
    const rawArgs = (getCommandArgs(message.body, "antidelete") || "").trim().toLowerCase();
    const isGroup = message.from.endsWith("@g.us");

    // Global toggle (owner only)
    if (rawArgs.startsWith("global")) {
      const parts = rawArgs.split(/\s+/);
      const val = parts[1];
      const { kvSet } = await import("../database/botKv.js");
      if (val === "on" || val === "chat") {
        await kvSet("global_antidelete", "chat");
        return await replyOk(conn, message, "Anti-Delete global diaktifkan (mode Chat).");
      } else if (val === "pm") {
        await kvSet("global_antidelete", "pm");
        return await replyOk(conn, message, "Anti-Delete global diaktifkan (mode PM).");
      } else if (val === "off") {
        await kvSet("global_antidelete", "off");
        return await replyOk(conn, message, "Anti-Delete global dinonaktifkan.");
      }
      return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}antidelete global on|pm|off\``);
    }

    if (!isGroup) {
      return await replyFail(conn, message, `Di chat pribadi, gunakan \`${BOT_INFO.PREFIX}antidelete global on|pm|off\``);
    }

    const cur = await getGroupSettings(message.from);

    if (!rawArgs) {
      const nextState = cur.antidelete ? false : "chat";
      await setGroupSettings(message.from, { antidelete: nextState });
      return await replyOk(
        conn,
        message,
        `Anti-Delete sekarang *${nextState ? (nextState === "pm" ? "ON (mode PM)" : "ON (mode Chat)") : "OFF"}*`
      );
    }

    if (rawArgs === "on" || rawArgs === "chat") {
      await setGroupSettings(message.from, { antidelete: "chat" });
      return await replyOk(conn, message, "Anti-Delete diaktifkan untuk grup ini (dipulihkan di chat).");
    }

    if (rawArgs === "pm") {
      await setGroupSettings(message.from, { antidelete: "pm" });
      return await replyOk(conn, message, "Anti-Delete diaktifkan untuk grup ini (pemulihan dikirim ke PM).");
    }

    if (rawArgs === "off") {
      await setGroupSettings(message.from, { antidelete: false });
      return await replyOk(conn, message, "Anti-Delete dinonaktifkan untuk grup ini.");
    }

    return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}antidelete [on|pm|off]\``);
  }
);
