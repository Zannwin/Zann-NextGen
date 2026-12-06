/**
 * Kategori Rich — kartu HTML interaktif (game dan tools) di dalam chat WhatsApp.
 * Kartu aslinya ada di src/rich/cards; mesin pengantarnya di src/rich/engine.js.
 */

import { command } from "../plugins.js";
import { reply, replyFail } from "../utils/message.js";
import { BOT_INFO } from "../config/constants.js";
import { isOwnerMessage } from "../utils/access.js";
import { dioRun } from "../rich/engine.js";

const CARDS = [
  // ── Tools ──
  ["calcx", "calclive", "Kalkulator dasar dan sains dengan memori dan riwayat"],
  ["pomox", "pomolive", "Pomodoro: timer fokus dan istirahat"],
  ["catatan", "catatanlive", "To-do list dan catatan cepat"],
  ["konverter", "konverterlive", "Konverter satuan: panjang, berat, suhu, dll"],
  ["generator", "generatorlive", "Generator password, palet warna, dadu dan koin"],
  ["tools", "toolslive", "Timer, stopwatch, harga jual, diskon"],
  ["typingtest", "typinglive", "Tes kecepatan mengetik (WPM dan akurasi)"],
  ["roda", "rodalive", "Roda putar pilihan sendiri: undian, truth or dare"],
  ["paint", "paintlive", "Papan gambar: pensil, hapus, isi warna, undo"],
  ["piano", "pianolive", "Piano 2 oktaf dengan rekam dan putar"],
  // ── Game ──
  ["games", "games", "Arcade mini: Dino, Tic Tac Toe, Doom, Flappy, Slot"],
  ["game", "gamelive", "2048, Snake, XO lawan bot, Tebak Angka"],
  ["wordle", "wordlelive", "Tebak kata 5 huruf bahasa Indonesia"],
  ["memory", "memorylive", "Game cocokkan kartu 3 level"],
  ["mines", "mineslive", "Minesweeper 3 level dengan mode bendera"],
  ["tetris", "tetrislive", "Tetris dengan tombol kontrol layar"],
  ["flappy", "flappylive", "Flappy Bird: tap untuk lompat"],
  ["dinorun", "dinorun", "Dino Run: lompati kaktus dan burung"],
  ["breakout", "breakoutlive", "Breakout: pecahkan bata, 3 nyawa"],
  ["geodash", "geodashlive", "Geo Dash: portal pesawat, bola, UFO, wave"],
  ["isekai", "isekailive", "RPG isekai: kota, guild, toko, hutan, gua, bos naga"],
  ["destroy", "destroylive", "Hancurkan situs pixel dengan pistol, shotgun, granat"],
  ["chess", "chess", "Catur mini langsung di chat"],
  ["ttc", "ttchtml", "Tic-tac-toe interaktif"],
  ["mbim", "mbim", "Kebut-kebutan hindari mobil di jalan tol"],
  ["plane", "plane", "Terbangkan pesawat hindari rintangan luar angkasa"],
];

const cache = new Map();
const load = (file) => {
  if (!cache.has(file)) cache.set(file, import(`../rich/cards/${file}.js`));
  return cache.get(file);
};

for (const [pattern, file, desc] of CARDS) {
  command(
    {
      pattern,
      fromMe: false,
      desc,
      usage: `.${pattern}`,
      params: { argsRequired: false, requiresQuoted: false, format: "", description: `${desc}. Kartu interaktif dikirim ke chat ini; butuh WhatsApp versi terbaru.` },
      type: "rich",
    },
    async (message, conn) => {
      try {
        await load(file);
        const prefix = BOT_INFO.PREFIX;
        const text = String(message.body || "").replace(/^\s*\S+\s*/, "").trim();
        const m = { ...message, chat: message.from, message: message.rawMessage ?? message.message };
        await dioRun(`rich/${file}`, m, {
          sock: conn,
          pushname: message.pushName,
          reply: (t) => reply(conn, message, t),
          text,
          args: text ? text.split(/\s+/) : [],
          prefix,
          isOwner: isOwnerMessage(message, conn),
        });
      } catch (err) {
        await replyFail(conn, message, `Kartu gagal dibuka: ${err?.message || err}`);
      }
    }
  );
}
