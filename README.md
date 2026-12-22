# 💊 DoriTop — dorixona qidiruv sayti + Telegram bot

## Ishga tushirish
```
cd dorixona
npm install      # birinchi marta
npm start
```
- Sayt: http://localhost:3000
- Admin panel: http://localhost:3000/admin.html
- Admin login: **+998900000000** / **admin123** (kirgandan keyin parolni o'zgartiring!)

## Telegram botni ulash
1. Telegramda @BotFather ga `/newbot` yozing va token oling.
2. `.env` faylida `BOT_TOKEN=` ga tokenni qo'ying.
3. Serverni qayta ishga tushiring (`npm start`).
4. Saytda: Kabinet → Telegram → "Ulash kodini olish".

## Fayllar
| Fayl | Vazifasi |
|---|---|
| server.js | Server va barcha API |
| db.js | Ma'lumotlar bazasi (SQLite) + demo dorilar/dorixonalar |
| search.js | Aqlli qidiruv (lotin/kirill, xato yozilgan nom, simptom) |
| bot.js | Telegram bot |
| public/ | Sayt (index.html — foydalanuvchi, admin.html — admin) |

Bazani noldan boshlash: serverni to'xtatib, `dorixona.db` faylini o'chiring.
