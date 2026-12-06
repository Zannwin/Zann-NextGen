# Pterodactyl deployment

1. Create a Node.js 20 server (or a compatible Node.js 20 egg).
2. Upload `ZANN-NextGen.zip`, extract it in the server root.
3. Ensure the startup command is `npm start`.
4. In the File Manager, copy `.env.example` to `.env` and edit:
   - `OWNER_NUMBER`: country code + number, digits only.
   - `PAIRING_NUMBER`: same format; leave blank to use QR.
   - `DATABASE_URL=./database.db`.
   - `ADMIN_HTTP_PORT`: choose an allocated port, e.g. `3000`.
   - `ADMIN_HTTP_HOST=0.0.0.0`.
   - `ADMIN_HTTP_TOKEN`: replace with a long random secret.
5. Add the same port under Pterodactyl Network allocations if the dashboard is needed.
6. Run `npm ci` in the server console / install command, then start the server.

Startup command: `npm start`

Before using media commands, check `ffmpeg -version`. If missing, use a Node egg/container image that includes FFmpeg; the standard Pterodactyl Node image may not include it.

Persistent data: keep `database.db` and all generated auth/session data in the server directory. Do not delete them when updating the bot.

Dashboard: open `http://SERVER_ADDRESS:ALLOCATED_PORT/` and authenticate using the configured token. Never publish the token or leave the dashboard exposed without it.
