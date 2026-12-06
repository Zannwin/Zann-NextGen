/**
 * Group participant welcome / goodbye + bot-added hello
 */

import { getGroupSettings, DEFAULT_WELCOME, DEFAULT_GOODBYE, LEGACY_TEXTS } from "../utils/groupSettings.js";
import { renderWelcomeCard, prettyNumber } from "../utils/welcomeCard.js";
import { groupCache, createTtlCache } from "../utils/cache.js";
import logger from "../utils/logger.js";
import { isLogGroupAsync } from "../utils/logGroup.js";
import { BOT_INFO } from "../config/constants.js";
import { normalizeNumber } from "../utils/access.js";
import { tryTriggerGroupWatchers } from "../utils/agentBridge.js";

function formatTemplate(tpl, { user, group, count }) {
  return String(tpl || "")
    .replaceAll("@user", user)
    .replaceAll("@group", group)
    .replaceAll("@count", String(count ?? ""));
}

function isBotParticipant(conn, participantJid) {
  if (!conn?.user?.id || !participantJid) return false;
  const bot = normalizeNumber(conn.user.id.replace(/:\d+@/, "@"));
  const p = normalizeNumber(participantJid);
  const botLid = normalizeNumber(conn.user.lid);
  return p === bot || (botLid && p === botLid);
}

// ── Nomor telepon asli untuk anggota ber-LID ──
// Peserta bisa tercatat sebagai ID internal (@lid); digitnya BUKAN nomor telepon.
const digitsOf = (jid) => String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
const lidToPhone = new Map();

function rememberMeta(meta) {
  for (const p of meta?.participants || []) {
    const lid = [p.lid, p.id].find((x) => String(x || "").endsWith("@lid"));
    const pn = [p.phoneNumber, p.jid, p.id].find((x) => String(x || "").endsWith("@s.whatsapp.net"));
    if (lid && pn) lidToPhone.set(digitsOf(lid), digitsOf(pn));
  }
  while (lidToPhone.size > 5000) lidToPhone.delete(lidToPhone.keys().next().value);
}

// Setiap metadata grup yang masuk cache ikut dicatat, tanpa panggilan jaringan tambahan.
const origCacheSet = groupCache.set.bind(groupCache);
groupCache.set = (key, value, ...rest) => {
  try {
    rememberMeta(value);
  } catch {
    /* abaikan */
  }
  return origCacheSet(key, value, ...rest);
};

/** Nomor telepon (digit) atau null kalau tidak bisa dipastikan. */
async function phoneOf(conn, jid, participant) {
  if (!String(jid).endsWith("@lid")) return digitsOf(jid) || null;
  if (participant?.phoneNumber) return digitsOf(participant.phoneNumber);
  const known = lidToPhone.get(digitsOf(jid));
  if (known) return known;
  try {
    const pn = await conn.signalRepository?.lidMapping?.getPNForLID?.(jid);
    if (pn) return digitsOf(pn);
  } catch {
    /* tidak tersedia */
  }
  return null;
}

// Event yang sama kadang datang dua kali; kirim satu kartu saja.
const recentEvents = createTtlCache({ ttlMs: 20_000, max: 500 });

// Foto profil tidak boleh menahan kartu: batasi 2 detik, lalu pakai siluet.
async function fetchAvatar(conn, jid) {
  const job = (async () => {
    const url = await conn.profilePictureUrl(jid, "image");
    if (!url) return null;
    const axios = (await import("axios")).default;
    const { data } = await axios.get(url, { responseType: "arraybuffer", timeout: 2000 });
    return Buffer.from(data);
  })();
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 2000));
  try {
    return await Promise.race([job, timeout]);
  } catch {
    return null; // foto disembunyikan atau tidak ada
  }
}

// Kirim kartu gambar + caption; kalau kartu gagal dibuat, kirim teks saja.
async function sendCard(conn, groupJid, type, { mention, phone, text, groupName, count, avatarJob = null }) {
  const t0 = Date.now();
  try {
    const image = await renderWelcomeCard({
      type,
      name: phone ? prettyNumber(`${phone}@s.whatsapp.net`) : "Anggota",
      group: groupName,
      count,
      avatar: avatarJob ? await avatarJob : null,
    });
    const tRender = Date.now() - t0;
    await conn.sendMessage(groupJid, { image, caption: text, mentions: [mention] });
    logger.info(`${type} card: render ${tRender}ms, kirim ${Date.now() - t0 - tRender}ms`);
  } catch (err) {
    logger.warn("welcome card:", err?.message || err);
    await conn.sendMessage(groupJid, { text, mentions: [mention] });
  }
}

/**
 * Wire group-participants.update on a socket
 */
export function attachGroupParticipantEvents(conn) {
  // Muat canvas di muka supaya kartu pertama tidak menunggu pemuatan modul.
  import("../utils/brat.js").then((m) => m.canvas()).catch(() => {});

  conn.ev.on("group-participants.update", async (update) => {
    try {
      const { id: groupJid, participants, action } = update;
      if (!groupJid || !participants?.length) return;

      rememberMeta(groupCache.get(groupJid)); // data sebelum perubahan, masih memuat yang keluar
      groupCache.delete(groupJid);

      // Optional AI Agent Event Watchers Trigger
      tryTriggerGroupWatchers({ groupJid, action, participants, conn }).catch((e) =>
        logger.warn("triggerGroupEventWatchers:", e?.message || e)
      );

      const settings = await getGroupSettings(groupJid);

      // Foto profil diunduh paralel dengan pengambilan metadata grup. Orang yang sudah keluar
      // biasanya tidak punya foto yang bisa diambil, jadi goodbye langsung pakai siluet.
      const avatarJobs = new Map();
      if (action === "add" && settings.welcome) {
        for (const p of participants) {
          const jid = typeof p === "string" ? p : p?.id;
          if (jid) avatarJobs.set(jid, fetchAvatar(conn, jid));
        }
      }

      let meta = groupCache.get(groupJid);
      try {
        if (!meta) {
          meta = await conn.groupMetadata(groupJid);
          groupCache.set(groupJid, meta);
        }
      } catch {
        meta = { subject: "Group", participants: [] };
      }

      const groupName = meta.subject || "Group";
      const count = meta.participants?.length || 0;
      const logGroup = await isLogGroupAsync(groupJid);

      for (const p of participants) {
        const mention = typeof p === "string" ? p : p?.id || p;
        if (!mention) continue;

        const phone = await phoneOf(conn, mention, typeof p === "object" ? p : null);
        const dedupeKey = `${groupJid}:${action}:${phone || digitsOf(mention)}`;
        if (recentEvents.get(dedupeKey)) continue;
        recentEvents.set(dedupeKey, true);

        // Bot was added to a normal group → short onboarding tip (not in log group)
        if (action === "add" && isBotParticipant(conn, mention) && !logGroup) {
          await conn.sendMessage(groupJid, {
            text:
              `👋 *${BOT_INFO.NAME}* sudah di sini.\n\n` +
              `Admin: ketik \`${BOT_INFO.PREFIX}groupsetup recommended\` untuk welcome + antilink + antispam.\n` +
              `Atau \`${BOT_INFO.PREFIX}menu\` untuk lihat semua command.`,
          });
          continue;
        }

        if (logGroup) continue; // no welcome spam inside system group

        // Anti-Foreign participant auto-kick
        if (action === "add" && settings.antiforeign && settings.foreignCodes?.length) {
          const userNum = String(mention).replace(/\D/g, "");
          const isBlocked = settings.foreignCodes.some((c) => userNum.startsWith(String(c).replace(/\D/g, "")));
          if (isBlocked) {
            try {
              await conn.groupParticipantsUpdate(groupJid, [mention], "remove");
              await conn.sendMessage(groupJid, {
                text: `🚫 *@${userNum}* otomatis dikeluarkan (kode negara diblokir).`,
                mentions: [mention],
              });
              continue;
            } catch {
              /* ignore kick error */
            }
          }
        }

        const tag = `@${String(mention).split("@")[0]}`;

        const pick = (custom, fallback) => (!custom || LEGACY_TEXTS.has(custom) ? fallback : custom);

        if (action === "add" && settings.welcome) {
          const text = formatTemplate(pick(settings.welcomeText, DEFAULT_WELCOME), { user: tag, group: groupName, count });
          await sendCard(conn, groupJid, "welcome", { mention, phone, text, groupName, count, avatarJob: avatarJobs.get(mention) });
        }

        if ((action === "remove" || action === "leave") && settings.goodbye) {
          const text = formatTemplate(pick(settings.goodbyeText, DEFAULT_GOODBYE), { user: tag, group: groupName, count });
          await sendCard(conn, groupJid, "goodbye", { mention, phone, text, groupName, count });
        }
      }
    } catch (err) {
      logger.warn("group-participants.update:", err?.message || err);
    }
  });
}
