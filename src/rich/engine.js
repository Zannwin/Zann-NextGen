/**
 * Mesin kecil untuk menjalankan kartu rich (HTML interaktif).
 * Tiap file di ./cards membawa modul internalnya sendiri; mesin ini hanya
 * mendaftarkannya dan menjalankan `run()` miliknya.
 */

import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { BOT_INFO } from "../config/constants.js";

const nodeRequire = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

global.kRichDir = path.join(here, "html");
global.namebot = BOT_INFO.NAME || "ZANN NextGen";

const registry = new Map();

export function dioRegister(name, feature, libs = {}) {
  registry.set(name, { feature, libs, mod: null, cache: new Map() });
}

export const oneCommand = (handler) => handler;

function load(entry) {
  if (entry.mod) return entry.mod;
  const resolve = (p) => {
    const key = String(p).replace(/^(\.\.?\/)+/, "");
    const hit = entry.libs[key] || entry.libs[key.replace(/^lib\//, "")] || entry.libs[path.basename(key)];
    if (hit) {
      if (!entry.cache.has(hit)) {
        const m = { exports: {} };
        entry.cache.set(hit, m);
        hit(m, m.exports, resolve);
      }
      return entry.cache.get(hit).exports;
    }
    return nodeRequire(p);
  };
  const mod = { exports: {} };
  entry.feature(mod, mod.exports, resolve);
  entry.mod = mod.exports;
  return entry.mod;
}

export async function dioRun(name, m, ctx) {
  const entry = registry.get(name);
  if (!entry) throw new Error(`Kartu rich tidak ditemukan: ${name}`);
  return load(entry).run({ ...ctx, m });
}
