# ZANN NextGen

**Dikembangkan oleh Zannwin.**

ZANN adalah bot WhatsApp berbasis Baileys 7.0.0-rc13. Base bot: [X-Asena 4.3.0](https://github.com/Neeraj-x0/X-Asena) oleh Neeraj-x0 (AGPL-3.0, lisensi dan kredit asli dipertahankan).

## Included
- Modular command/plugin registry.
- SQLite-backed authentication and bot key-value storage.
- AI agent, memory, knowledge retrieval, scheduled tasks and tool dispatch.
- Operations dashboard and audit / permission modules.
- WhatsApp rich HTML responses (`.html`) and interactive rich command menu (`.richmenu` / `.allmenu`).
- Menu tombol list (`.menu`), versi teks (`.menu teks`) dan bantuan (`.help`).
- Stiker: `.s`, `.saudio`, `.brat`, `.bratvid` (animasi), `.smeme` (meme), `.qc` (kutipan chat).
- Privasi foto: `.cekmeta` (lihat EXIF/GPS) dan `.hapusmeta` (buang metadata). Kirim foto sebagai Dokumen, karena WhatsApp membuang metadata dari foto biasa.
- Rich (kartu HTML interaktif): 26 game dan tools seperti `.calcx`, `.wordle`, `.tetris`, `.chess`, `.pomox`. Lihat semuanya di `.menu rich`. Butuh WhatsApp versi terbaru.
- Tools: `.qrcode` (buat QR) dan `.readqr` (baca QR), memakai API gratis api.qrserver.com.
- `.removebg` butuh API key gratis dari https://www.remove.bg/api, isi `REMOVEBG_API_KEY` di `.env`.

## Requirements
- Node.js 20 or newer (Node 20 recommended for the supplied dependency lock).
- FFmpeg on `PATH` for audio/video/sticker conversions.
- A WhatsApp account for linking.

## Local / Pterodactyl start
1. Upload and extract the project into the server directory.
2. Copy `.env.example` to `.env`.
3. Set `OWNER_NUMBER`, and optionally `PAIRING_NUMBER` (digits only, country code).
4. Set a strong `ADMIN_HTTP_TOKEN`. If enabling the dashboard, allocate the same port configured in `ADMIN_HTTP_PORT`.
5. Install dependencies with `npm ci`.
6. Start with `npm start`.

Pterodactyl startup command: `npm start`

Recommended server settings: Node.js 20, at least 2 GB RAM to start, persistent server storage for `database.db` and authentication state. This package is intended for the user's existing 7 GB allocation; actual resource use depends on enabled AI/media workloads.

## Commands
- `.menu` — text command list.
- `.richmenu` / `.allmenu` — interactive HTML rich menu with category filters and search.
- `.help <command>` — command usage.
- `.html` — send an HTML rich response (owner-only).

`.richmenu` / `.allmenu` is a WhatsApp `richResponseMessage` HTML card, not a native WhatsApp Flow / native button-list message. Its category filters run inside the rendered card. Native Flow support is not claimed by this build.

## Notes
- Baileys is an unofficial WhatsApp Web integration. WhatsApp protocol changes can break compatibility and use may carry account restrictions.
- Do not expose the dashboard without a strong token and a private allocated port.
- Keep `database.db` and session/auth state persistent. Back them up before upgrades.
- AI features require an API provider and may incur separate charges.
- Verify FFmpeg with `ffmpeg -version` inside the Pterodactyl container. Media conversion features may fail if it is absent.

## License and attribution
This project is modified from [Neeraj-x0/X-Asena](https://github.com/Neeraj-x0/X-Asena), release 4.3.0. Original notices and the AGPL-3.0 license are retained. ZANN modifications include rebranding, deployment documentation/configuration, and the rich menu plugin. See `LICENSE` and `NOTICE`.

## Credits
- Developer: Zannwin
- Base: X-Asena by Neeraj-x0 (AGPL-3.0). See `LICENSE` and `NOTICE`.
