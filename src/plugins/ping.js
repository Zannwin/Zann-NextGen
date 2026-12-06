/**
 * Ping Command — single-message response
 */

import { command } from "../plugins.js";
import { reply } from "../utils/message.js";

command(
  {
    pattern: "ping",
    fromMe: false,
    desc: "Cek kecepatan respons bot",
    usage: ".ping",
    params: { argsRequired: false, requiresQuoted: false, format: "", description: "Ukur kecepatan respons bot dalam milidetik." },
    type: "info",
  },
  async (message, conn) => {
    const start = Date.now();
    await reply(conn, message, `Pong · ${Date.now() - start}ms`);
  }
);
