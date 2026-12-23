// Umumiy yordamchi funksiyalar (Toshkent vaqti, masofa)
const TZ = 'Asia/Tashkent';

function nowHM() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
}
function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()); // YYYY-MM-DD
}
function isOpenNow(p) {
  if (p.is24) return true;
  if (!p.open_time || !p.close_time) return null; // ish vaqti noma'lum
  const t = nowHM(), o = p.open_time, c = p.close_time;
  return o <= c ? t >= o && t < c : t >= o || t < c; // tungi ish vaqti (masalan 20:00–02:00)
}
function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371, r = x => x * Math.PI / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

module.exports = { nowHM, todayStr, isOpenNow, distanceKm };
