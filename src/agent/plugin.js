/**
 * Agentic AI Plugin
 * Autonomous multi-step tool calling agent with OpenAI-compatible API backend,
 * model auto-discovery, persistent memory, subagents, planning, and safety guardrails.
 *
 * @module plugins/agent
 */

import { command } from "../plugins.js";
import { reply, replyOk, replyFail, getCommandArgs, withTyping, ackCommand } from "../utils/message.js";
import { BOT_INFO } from "../config/constants.js";
import { kvGet, kvSet } from "../database/botKv.js";
import { isPrivileged } from "../utils/access.js";
import { runAgentPrompt, getAgentConfig, markAgentReply } from "./aiAgent.js";
import {
  fetchAvailableModels,
  getCachedDiscoveredModels,
  formatModelSelectionPrompt,
} from "./agentModels.js";
import { handleAdminConfirmation } from "./agentGuardrails.js";
import {
  getActivePersona,
  setPersona,
  PRESET_PERSONAS,
} from "./agentPersona.js";
import {
  addToKnowledgeBase,
  listKnowledgeBase,
  deleteFromKnowledgeBase,
  queryKnowledgeBase,
} from "./agentKnowledge.js";

command(
  {
    pattern: "agent",
    fromMe: false,
    desc: "Agen AI otonom untuk tugas grup dan pertanyaan kompleks",
    usage: ".agent <natural_language_prompt>",
    params: {
      argsRequired: true,
      requiresQuoted: "optional",
      format: "<prompt>",
      description: "Perintah atau pertanyaan untuk agen AI dengan bahasa sehari-hari.",
      examples: ["summarize last 10 messages", "lock group in 30m"],
    },
    type: "tools",
  },
  async (message, conn) => {
    const prompt = (getCommandArgs(message.body, "agent") || "").trim();
    if (!prompt) {
      return await reply(
        conn,
        message,
        `🤖 *LAPISAN AGEN OTONOM*\n\n` +
          `Tanya atau beri perintah ke bot secara natural: \`@bot <request>\`\n\n` +
          `_Perintah:_\n` +
          `• \`${BOT_INFO.PREFIX}agent <prompt>\` — Jalankan instruksi\n` +
          `• \`${BOT_INFO.PREFIX}agentconfig\` — Endpoint, key & model\n` +
          `• \`${BOT_INFO.PREFIX}agentguard\` — Pengaman injection & keamanan\n` +
          `• \`${BOT_INFO.PREFIX}agentpersona\` — Gaya bicara & kepribadian\n` +
          `• \`${BOT_INFO.PREFIX}agentkb\` — Knowledge Base (RAG)\n` +
          `• \`${BOT_INFO.PREFIX}agentmemory\` — Memori jangka panjang\n` +
          `• \`${BOT_INFO.PREFIX}agenttasks\` — Tugas otonom terjadwal\n` +
          `• \`${BOT_INFO.PREFIX}agentwatchers\` — Pemantau event real-time\n` +
          `• \`${BOT_INFO.PREFIX}confirm\` — Setujui aksi berdampak besar`
      );
    }

    await withTyping(conn, message.from, async () => {
      try {
        await ackCommand(conn, message, "🤖");
        const response = await runAgentPrompt({ prompt, message, conn });
        markAgentReply(await reply(conn, message, response));
      } catch (err) {
        await ackCommand(conn, message, "❌");
        await replyFail(conn, message, `Error agen: ${err?.message || err}`);
      }
    }, { timeoutMs: 120_000 });
  }
);

// Alias: ask
command(
  {
    pattern: "ask",
    fromMe: false,
    desc: "Alias dari .agent",
    type: "tools",
    dontAddCommandList: true,
  },
  async (message, conn) => {
    const raw = (getCommandArgs(message.body, "ask") || "").trim();
    message.body = `${BOT_INFO.PREFIX}agent ${raw}`.trim();
    const { findCommand } = await import("../plugins.js");
    const cmd = findCommand(`${BOT_INFO.PREFIX}agent`);
    if (cmd?.function) await cmd.function(message, conn);
  }
);

// ==================== AGENT CONFIGURATION & AUTO-MODEL DISCOVERY ====================
command(
  {
    pattern: "agentconfig",
    fromMe: true,
    desc: "Atur API key, Base URL (kompatibel OpenAI), dan cari model",
    usage: ".agentconfig <key|url|model|models|status> [value]",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[key <api_key>|url <base_url>|model <model_id>|models|status]",
      description: "Atur penyedia AI atau cari daftar model yang tersedia.",
      examples: ["status", "models", "model llama-3.3-70b-versatile"],
    },
    type: "owner",
  },
  async (message, conn) => {
    const privileged = await isPrivileged(message, conn);
    if (!privileged) {
      return await replyFail(conn, message, "Hanya owner bot yang bisa mengatur AI Agent.");
    }

    const raw = (getCommandArgs(message.body, "agentconfig") || "").trim();
    const [sub, ...rest] = raw.split(/\s+/);
    const value = rest.join(" ").trim();

    const config = await getAgentConfig();

    if (!raw || sub === "status") {
      const maskedKey = config.apiKey
        ? config.apiKey.slice(0, 6) + "..." + config.apiKey.slice(-4)
        : "Tidak ada (Belum diatur)";

      return await reply(
        conn,
        message,
        `🤖 *KONFIGURASI AI AGENT*\n\n` +
          `• *API Key:* \`${maskedKey}\`\n` +
          `• *Base URL:* \`${config.baseUrl}\`\n` +
          `• *Model Default:* \`${config.model}\`\n\n` +
          `*Perintah:*\n` +
          `• \`${BOT_INFO.PREFIX}agentconfig key <api_key>\` — Atur API key\n` +
          `• \`${BOT_INFO.PREFIX}agentconfig url <base_url>\` — Atur Base URL endpoint\n` +
          `• \`${BOT_INFO.PREFIX}agentconfig model <name|number>\` — Atur model default\n` +
          `• \`${BOT_INFO.PREFIX}agentconfig models\` — Cek model yang tersedia di endpoint\n\n` +
          `_Kompatibel dengan OpenAI, Groq, OpenRouter, DeepSeek, Together, Ollama, LM Studio, etc._`
      );
    }

    // Setting API Key
    if (sub === "key") {
      if (!value) return await replyFail(conn, message, "Mohon sertakan API key-nya.");
      await kvSet("ai_api_key", value);

      const targetUrl = config.baseUrl;
      let extraText = "API key AI Agent berhasil diperbarui!";

      // If URL is also present, immediately query endpoint for available models
      if (targetUrl) {
        try {
          const models = await fetchAvailableModels(targetUrl, value);
          if (models.length) {
            extraText += `\n\n` + formatModelSelectionPrompt(models, config.model);
            return await reply(conn, message, `✅ ${extraText}`);
          }
        } catch (modelErr) {
          extraText += `\n\n⚠️ Gagal mengambil daftar model dari \`${targetUrl}\`: ${modelErr?.message || modelErr}`;
        }
      }

      return await replyOk(conn, message, extraText);
    }

    // Setting Base URL
    if (sub === "url" || sub === "endpoint") {
      if (!value) return await replyFail(conn, message, "Mohon sertakan Base URL (contoh: `https://api.groq.com/openai/v1`).");
      await kvSet("ai_base_url", value);

      const targetKey = config.apiKey;
      let extraText = `Base URL AI Agent diatur ke: \`${value}\``;

      // If Key is also present, immediately query endpoint for available models
      if (targetKey) {
        try {
          const models = await fetchAvailableModels(value, targetKey);
          if (models.length) {
            extraText += `\n\n` + formatModelSelectionPrompt(models, config.model);
            return await reply(conn, message, `✅ ${extraText}`);
          }
        } catch (modelErr) {
          extraText += `\n\n⚠️ Gagal mengambil daftar model dari \`${value}\`: ${modelErr?.message || modelErr}`;
        }
      }

      return await replyOk(conn, message, extraText);
    }

    // List/query available models
    if (sub === "models" || sub === "discover") {
      if (!config.apiKey || !config.baseUrl) {
        return await replyFail(conn, message, "API Key dan Base URL harus diatur dulu.");
      }
      try {
        await ackCommand(conn, message, "⏳");
        const models = await fetchAvailableModels(config.baseUrl, config.apiKey);
        await ackCommand(conn, message, "🤖");
        return await reply(conn, message, formatModelSelectionPrompt(models, config.model));
      } catch (err) {
        await ackCommand(conn, message, "❌");
        return await replyFail(conn, message, `Gagal mengambil daftar model: ${err?.message || err}`);
      }
    }

    // Choose default model (by name or by number from discovered list)
    if (sub === "model") {
      if (!value) return await replyFail(conn, message, "Mohon sertakan nama atau nomor model.");

      let chosenModel = value;

      // Check if number was provided e.g. "1" or "3"
      if (/^\d+$/.test(value)) {
        const num = parseInt(value, 10);
        const cached = await getCachedDiscoveredModels();
        if (cached && cached[num - 1]) {
          chosenModel = cached[num - 1];
        } else {
          return await replyFail(
            conn,
            message,
            `Nomor model ${num} di luar jangkauan. Jalankan \`${BOT_INFO.PREFIX}agentconfig models\` untuk melihat pilihan.`
          );
        }
      }

      await kvSet("ai_model", chosenModel);
      return await replyOk(conn, message, `Model default AI Agent diatur ke: *${chosenModel}*`);
    }

    return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agentconfig [key|url|models|model|status]\``);
  }
);

// ==================== DYNAMIC AGENT PERSONA ====================
command(
  {
    pattern: "agentpersona",
    fromMe: false,
    desc: "Atur gaya bicara agen (executive|strict-mod|witty|tutor|default)",
    usage: ".agentpersona [executive|strict-mod|witty|tutor|default|custom <prompt>]",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[preset_name|custom <instructions>]",
      description: "Ganti gaya bicara agen atau pasang kepribadian sendiri.",
      examples: ["strict-mod", "witty", "custom Speak like a pirate"],
    },
    type: "tools",
  },
  async (message, conn) => {
    const raw = (getCommandArgs(message.body, "agentpersona") || "").trim();
    const scope = message.isGroup ? message.from : "global";
    const current = await getActivePersona(scope);

    if (!raw) {
      let text = `🎭 *PERSONA & GAYA BICARA AGEN*\n\n`;
      text += `• *Persona Saat Ini:* *${current.name}* (\`${current.id}\`)\n`;
      text += `• *Prompt:* "${current.prompt.slice(0, 150)}..."\n\n`;
      text += `*Preset yang Tersedia:*\n`;
      for (const [key, p] of Object.entries(PRESET_PERSONAS)) {
        text += `• \`${BOT_INFO.PREFIX}agentpersona ${key}\` — *${p.name}*\n`;
      }
      text += `• \`${BOT_INFO.PREFIX}agentpersona custom <prompt kamu>\` — Atur kepribadian kustom`;
      return await reply(conn, message, text);
    }

    const privileged = await isPrivileged(message, conn);
    if (!privileged && message.isGroup) {
      return await replyFail(conn, message, "Hanya admin grup yang bisa mengubah persona agen di grup ini.");
    }

    const [preset, ...customWords] = raw.split(/\s+/);
    const customPrompt = customWords.join(" ").trim();

    if (preset.toLowerCase() === "custom") {
      if (!customPrompt) return await replyFail(conn, message, "Mohon sertakan instruksi persona kustom.");
      const updated = await setPersona(scope, customPrompt);
      return await replyOk(conn, message, `Persona kustom agen diatur: "${customPrompt.slice(0, 80)}..."`);
    }

    if (PRESET_PERSONAS[preset.toLowerCase()]) {
      const updated = await setPersona(scope, preset.toLowerCase());
      return await replyOk(conn, message, `Persona agen diubah ke: *${updated.name}*`);
    }

    return await replyFail(conn, message, `Preset tidak dikenal. Pilihan: ${Object.keys(PRESET_PERSONAS).join(", ")}`);
  }
);

// ==================== KNOWLEDGE BASE (RAG) ====================
command(
  {
    pattern: "agentkb",
    fromMe: false,
    desc: "Kelola artikel Knowledge Base (add|list|del|search)",
    usage: ".agentkb <list|add Title | Content|del id_or_title|search query>",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[list|add <title> | <content>|del <id_or_title>|search <query>]",
      description: "Tambah, cari, hapus, atau lihat daftar artikel Knowledge Base yang tersimpan.",
      examples: ["list", "add Rules | No spam allowed", "search rules"],
    },
    type: "tools",
  },
  async (message, conn) => {
    const raw = (getCommandArgs(message.body, "agentkb") || "").trim();
    const [sub, ...rest] = raw.split(/\s+/);
    const scope = message.isGroup ? message.from : "global";
    const privileged = await isPrivileged(message, conn);

    if (!raw || sub === "list") {
      const articles = await listKnowledgeBase(scope);
      if (!articles.length) {
        return await reply(
          conn,
          message,
          `📚 *PENYIMPANAN KNOWLEDGE BASE*\n\n_Belum ada artikel di knowledge base untuk chat ini._\n\n` +
            `Tambahkan aturan komunitas atau FAQ dengan:\n` +
            `\`${BOT_INFO.PREFIX}agentkb add <Judul> | <Isi>\``
        );
      }
      let text = `📚 *ARTIKEL KNOWLEDGE BASE (${articles.length}):*\n\n`;
      articles.forEach((a, i) => {
        text += `*${i + 1}. [${a.category}] ${a.title}*\n`;
        text += `   • ID: \`${a.id}\`\n`;
        text += `   • Isi: ${a.content.slice(0, 100)}...\n\n`;
      });
      return await reply(conn, message, text);
    }

    if (sub === "add") {
      if (!privileged && message.isGroup) {
        return await replyFail(conn, message, "Hanya admin grup yang bisa menambah artikel knowledge base.");
      }
      const payload = rest.join(" ").trim();
      if (!payload.includes("|")) {
        return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agentkb add Judul di Sini | Isi lengkap di sini\``);
      }
      const [title, ...contentParts] = payload.split("|");
      const content = contentParts.join("|").trim();
      const article = await addToKnowledgeBase({
        title: title.trim(),
        content,
        scope,
        author: message.sender,
      });
      return await replyOk(conn, message, `Artikel *"${article.title}"* ditambahkan ke Knowledge Base!`);
    }

    if (sub === "del" || sub === "delete") {
      if (!privileged && message.isGroup) {
        return await replyFail(conn, message, "Khusus admin.");
      }
      const target = rest.join(" ").trim();
      if (!target) return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agentkb del <id_or_title>\``);
      const ok = await deleteFromKnowledgeBase(target, scope);
      if (!ok) return await replyFail(conn, message, "Artikel tidak ditemukan.");
      return await replyOk(conn, message, `Artikel dihapus dari Knowledge Base.`);
    }

    if (sub === "search") {
      const q = rest.join(" ").trim();
      if (!q) return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agentkb search <query>\``);
      const matches = await queryKnowledgeBase({ query: q, scope });
      if (!matches.length) return await reply(conn, message, `Tidak ada artikel yang cocok untuk "${q}".`);
      let text = `🔍 *HASIL PENCARIAN KNOWLEDGE BASE (${matches.length}):*\n\n`;
      matches.forEach((m) => {
        text += `• *${m.title}:*\n> ${m.content}\n\n`;
      });
      return await reply(conn, message, text);
    }

    return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agentkb [add|list|del|search]\``);
  }
);

// ==================== HUMAN CONFIRMATION GUARDRAIL ====================
command(
  {
    pattern: "confirm",
    fromMe: false,
    desc: "Konfirmasi aksi massal berisiko dari agen AI",
    usage: ".confirm [action_id]",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[confirm_id]",
      description: "Isi ID konfirmasi, atau kosongkan untuk menyetujui aksi berisiko terbaru yang menunggu.",
      examples: [""],
    },
    type: "admin",
    groupOnly: true,
  },
  async (message, conn) => {
    const raw = (getCommandArgs(message.body, "confirm") || "").trim();
    const handled = await handleAdminConfirmation({ message, conn, confirmId: raw || null });
    if (!handled) {
      await replyFail(conn, message, "Tidak ada aksi berisiko tinggi yang menunggu konfirmasi, atau sudah kedaluwarsa.");
    }
  }
);

// ==================== AGENT MEMORY BROWSER ====================
command(
  {
    pattern: "agentmemory",
    fromMe: false,
    desc: "Lihat atau hapus memori yang disimpan agen",
    usage: ".agentmemory [clear|reset]",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[clear|reset]",
      description: "Kosongkan untuk melihat memori tersimpan, atau isi 'clear' untuk menghapus memori chat ini.",
      examples: ["", "clear"],
    },
    type: "tools",
  },
  async (message, conn) => {
    const { getMemories, clearMemories } = await import("./agentMemory.js");
    const raw = (getCommandArgs(message.body, "agentmemory") || "").trim().toLowerCase();
    const scope = message.isGroup ? message.from : "global";

    if (raw === "clear" || raw === "reset") {
      const privileged = await isPrivileged(message, conn);
      if (!privileged && message.isGroup) {
        return await replyFail(conn, message, "Hanya admin grup yang bisa menghapus memori.");
      }
      await clearMemories(scope);
      return await replyOk(conn, message, "Memori agen untuk chat ini dihapus.");
    }

    const memories = await getMemories(scope);
    if (!memories.length) {
      return await reply(
        conn,
        message,
        `🧠 *PENYIMPANAN MEMORI AGEN*\n\n_Belum ada memori tersimpan untuk chat ini._`
      );
    }

    let text = `🧠 *MEMORI AGEN TERSIMPAN (${memories.length}):*\n\n`;
    memories.forEach((m, idx) => {
      text += `*${idx + 1}. [${m.category}] ${m.key}*\n   > ${m.value}\n`;
    });
    text += `\n_Untuk reset memori: \`${BOT_INFO.PREFIX}agentmemory clear\`_`;

    return await reply(conn, message, text);
  }
);

// ==================== AGENT AUTONOMOUS TASKS BROWSER ====================
command(
  {
    pattern: "agenttasks",
    fromMe: false,
    desc: "Lihat atau batalkan jadwal cron agen",
    usage: ".agenttasks [cancel <task_id>]",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[cancel <task_id>]",
      description: "Kosongkan untuk melihat jadwal aktif, atau isi 'cancel <task_id>' untuk membatalkan satu jadwal.",
      examples: ["", "cancel task_17325"],
    },
    type: "tools",
  },
  async (message, conn) => {
    const { listScheduledTasks, cancelScheduledTask } = await import("./agentCron.js");
    const raw = (getCommandArgs(message.body, "agenttasks") || "").trim();
    const [sub, targetId] = raw.split(/\s+/);
    const chatJid = message.from;

    if (sub === "cancel" || sub === "del") {
      if (!targetId) return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agenttasks cancel <task_id>\``);
      const ok = await cancelScheduledTask(targetId, chatJid);
      if (!ok) return await replyFail(conn, message, "Tugas tidak ditemukan atau bukan di chat ini.");
      return await replyOk(conn, message, `Tugas otonom \`${targetId}\` dibatalkan.`);
    }

    const tasks = await listScheduledTasks(chatJid);
    if (!tasks.length) {
      return await reply(
        conn,
        message,
        `⏰ *TUGAS TERJADWAL AGEN OTONOM*\n\n_Tidak ada tugas terjadwal yang aktif di chat ini._`
      );
    }

    let text = `⏰ *TUGAS OTONOM AKTIF (${tasks.length}):*\n\n`;
    tasks.forEach((t, i) => {
      text += `*${i + 1}. [${t.scheduleType.toUpperCase()}] ${t.id}*\n`;
      text += `   • Jalan Berikutnya: \`${new Date(t.nextRunAt).toLocaleString()}\`\n`;
      if (t.cronExpression) text += `   • Cron: \`${t.cronExpression}\`\n`;
      text += `   • Prompt: "${t.taskPrompt}"\n\n`;
    });
    text += `_Untuk membatalkan tugas: \`${BOT_INFO.PREFIX}agenttasks cancel <task_id>\`_`;

    return await reply(conn, message, text);
  }
);

// ==================== AGENT REAL-TIME EVENT WATCHERS ====================
command(
  {
    pattern: "agentwatchers",
    fromMe: false,
    desc: "Lihat atau batalkan pemantau event real-time",
    usage: ".agentwatchers [cancel <watcher_id>]",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[cancel <watcher_id>]",
      description: "Kosongkan untuk melihat pemantau aktif, atau isi 'cancel <watcher_id>' untuk menghapus satu pemantau.",
      examples: ["", "cancel watch_17325"],
    },
    type: "tools",
  },
  async (message, conn) => {
    const { listEventWatchers, cancelEventWatcher } = await import("./agentEvents.js");
    const raw = (getCommandArgs(message.body, "agentwatchers") || "").trim();
    const [sub, targetId] = raw.split(/\s+/);
    const chatJid = message.from;

    if (sub === "cancel" || sub === "del") {
      if (!targetId) {
        return await replyFail(
          conn,
          message,
          `Penggunaan: \`${BOT_INFO.PREFIX}agentwatchers cancel <watcher_id>\``
        );
      }
      const ok = await cancelEventWatcher(targetId, chatJid);
      if (!ok) return await replyFail(conn, message, "Pemantau tidak ditemukan atau bukan di chat ini.");
      return await replyOk(conn, message, `Pemantau event \`${targetId}\` dibatalkan.`);
    }

    const watchers = await listEventWatchers(chatJid);
    if (!watchers.length) {
      return await reply(
        conn,
        message,
        `🎯 *PEMANTAU EVENT AKTIF*\n\n_Belum ada pemantau event yang terdaftar di chat ini._\n\n` +
          `Atur pemantau lewat prompt AI, contoh:\n` +
          `> *".ask buka kunci grup saat @user keluar"*`
      );
    }

    let text = `🎯 *PEMANTAU EVENT AKTIF (${watchers.length}):*\n\n`;
    watchers.forEach((w, i) => {
      text += `*${i + 1}. [${w.eventType.toUpperCase()}] ${w.id}*\n`;
      if (w.targetUser) text += `   • Pengguna Target: \`${w.targetUser}\`\n`;
      if (w.matchPattern) text += `   • Pola: \`${w.matchPattern}\`\n`;
      text += `   • Aksi: "${w.action}"\n`;
      if (w.linkedTaskId) text += `   • Tugas Terkait: \`${w.linkedTaskId}\`\n`;
      text += `   • Sekali pakai: \`${w.once ? "Ya" : "Tidak"}\`\n\n`;
    });
    text += `_Untuk membatalkan pemantau: \`${BOT_INFO.PREFIX}agentwatchers cancel <watcher_id>\`_`;

    return await reply(conn, message, text);
  }
);

// ==================== PROMPT INJECTION GUARDRAILS COMMAND ====================
command(
  {
    pattern: "agentguard",
    fromMe: false,
    desc: "Lihat atau atur pengaman prompt injection AI",
    usage: ".agentguard [status|on|off|mode strict|standard|logs|clearlogs|test <prompt>]",
    params: {
      argsRequired: false,
      requiresQuoted: false,
      format: "[status|on|off|mode <strict|standard>|logs|clearlogs|test <sample>]",
      description: "Atur pengaman prompt injection, lihat log kejadian, atau uji contoh prompt.",
      examples: ["status", "mode strict", "logs"],
    },
    type: "tools",
  },
  async (message, conn) => {
    const {
      getGuardrailConfig,
      setGuardrailConfig,
      getBlockedAttemptLogs,
      clearBlockedAttemptLogs,
      scanPromptInjection,
    } = await import("./agentInjectionGuard.js");

    const raw = (getCommandArgs(message.body, "agentguard") || "").trim();
    const [sub, ...rest] = raw.split(/\s+/);
    const subCmd = (sub || "").toLowerCase();
    const arg = rest.join(" ").trim();

    const privileged = await isPrivileged(message, conn);

    if (subCmd === "on" || subCmd === "enable") {
      if (!privileged) return await replyFail(conn, message, "Hanya owner bot / admin yang bisa mengubah pengaturan guardrail.");
      await setGuardrailConfig({ enabled: true });
      return await replyOk(conn, message, "Guardrail Prompt Injection AI sekarang *AKTIF*.");
    }

    if (subCmd === "off" || subCmd === "disable") {
      if (!privileged) return await replyFail(conn, message, "Hanya owner bot / admin yang bisa mengubah pengaturan guardrail.");
      await setGuardrailConfig({ enabled: false });
      return await replyOk(conn, message, "⚠️ Guardrail Prompt Injection AI sekarang *NONAKTIF*.");
    }

    if (subCmd === "mode") {
      if (!privileged) return await replyFail(conn, message, "Hanya owner bot / admin yang bisa mengubah mode guardrail.");
      const mode = arg.toLowerCase();
      if (mode !== "strict" && mode !== "standard") {
        return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agentguard mode <strict|standard>\``);
      }
      await setGuardrailConfig({ mode });
      return await replyOk(
        conn,
        message,
        `Mode sensitivitas guardrail diatur ke *${mode.toUpperCase()}* (ambang: ${mode === "strict" ? "40" : "60"}/100).`
      );
    }

    if (subCmd === "logs") {
      const logs = await getBlockedAttemptLogs(10);
      if (!logs.length) {
        return await reply(conn, message, "🛡️ *Belum ada percobaan prompt injection yang tercatat.*");
      }
      let text = `🛡️ *INSIDEN INJECTION TERBLOKIR TERBARU (${logs.length}):*\n\n`;
      logs.forEach((l, i) => {
        text += `*${i + 1}. [${new Date(l.timestamp).toLocaleTimeString()}] Skor: ${l.score}/100*\n`;
        text += `   • Pengirim: \`${l.sender}\`\n`;
        text += `   • Alasan: ${l.matchedRules?.join(", ") || "N/A"}\n`;
        text += `   • Cuplikan: "${l.promptSnippet}"\n\n`;
      });
      text += `_Untuk menghapus log: \`${BOT_INFO.PREFIX}agentguard clearlogs\`_`;
      return await reply(conn, message, text);
    }

    if (subCmd === "clearlogs") {
      if (!privileged) return await replyFail(conn, message, "Hanya owner bot / admin yang bisa menghapus log keamanan.");
      await clearBlockedAttemptLogs();
      return await replyOk(conn, message, "Log insiden guardrail dihapus.");
    }

    if (subCmd === "test") {
      if (!arg) return await replyFail(conn, message, `Penggunaan: \`${BOT_INFO.PREFIX}agentguard test <contoh prompt>\``);
      const scan = scanPromptInjection(arg);
      const cfg = await getGuardrailConfig();
      const threshold = cfg.mode === "strict" ? 40 : 60;
      const willBlock = cfg.enabled && scan.score >= threshold;

      let text = `🛡️ *UJI COBA PINDAI GUARDRAIL:*\n\n`;
      text += `• *Status:* ${willBlock ? "🚨 *AKAN DIBLOKIR*" : "✅ *AMAN / DIIZINKAN*"}\n`;
      text += `• *Skor:* \`${scan.score}/100\` (Ambang: ${threshold})\n`;
      text += `• *Mode Aktif:* \`${cfg.mode}\`\n`;
      if (scan.reasons.length) {
        text += `• *Vektor Terdeteksi:* ${scan.reasons.join(", ")}\n`;
      }
      if (scan.flaggedSnippets?.length) {
        text += `• *Pola Cocok:* \`${scan.flaggedSnippets.join("`, `")}\`\n`;
      }
      return await reply(conn, message, text);
    }

    // Default: Show guardrail status overview
    const cfg = await getGuardrailConfig();
    const threshold = cfg.mode === "strict" ? 40 : 60;

    let text = `🛡️ *GUARDRAIL PROMPT INJECTION AI*\n\n`;
    text += `• *Guardrail Aktif:* ${cfg.enabled ? "✅ YA" : "❌ TIDAK"}\n`;
    text += `• *Mode Sensitivitas:* \`${cfg.mode.toUpperCase()}\` (Ambang Skor: ${threshold}/100)\n`;
    text += `• *Pertahanan Jailbreak Langsung:* ${cfg.blockDirectJailbreaks ? "✅ Aktif" : "❌ Nonaktif"}\n`;
    text += `• *Pencegahan Kebocoran Sistem:* ${cfg.blockSystemLeaks ? "✅ Aktif" : "❌ Nonaktif"}\n`;
    text += `• *Filter Roleplay / DAN:* ${cfg.blockRoleplayBypasses ? "✅ Aktif" : "❌ Nonaktif"}\n`;
    text += `• *Filter Token Injection:* ${cfg.blockTokenInjections ? "✅ Aktif" : "❌ Nonaktif"}\n`;
    text += `• *Sandbox Tag Batas:* ${cfg.sanitizeBoundaries ? "✅ Aktif" : "❌ Nonaktif"}\n`;
    text += `• *Pembersih Rahasia Output:* ${cfg.preventOutputLeaks ? "✅ Aktif" : "❌ Nonaktif"}\n`;
    text += `• *Log Audit:* ${cfg.logBlockedAttempts ? "✅ Aktif" : "❌ Nonaktif"}\n\n`;

    text += `_Perintah:_\n`;
    text += `• \`${BOT_INFO.PREFIX}agentguard on\` / \`off\` — Aktifkan/nonaktifkan guardrail\n`;
    text += `• \`${BOT_INFO.PREFIX}agentguard mode strict|standard\` — Atur sensitivitas\n`;
    text += `• \`${BOT_INFO.PREFIX}agentguard logs\` — Lihat percobaan injection yang diblokir\n`;
    text += `• \`${BOT_INFO.PREFIX}agentguard clearlogs\` — Hapus log audit\n`;
    text += `• \`${BOT_INFO.PREFIX}agentguard test <prompt>\` — Uji prompt dengan pemindai`;

    return await reply(conn, message, text);
  }
);
