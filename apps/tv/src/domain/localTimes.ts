/**
 * Prayer times computed on the TV itself — no server needed. Used whenever the website's
 * prayer-times feed can't be reached (or only has an old day cached), so the board always
 * shows today's adhān, sunrise and Hijri date. Iqāmah still comes from DatoCMS / the admin
 * backup on top of this (see resolveIqamah); the defaults below are only a last resort.
 *
 * Calibrated against the website's own times for the masjid: the North American (ISNA,
 * 15°/15°) method with standard (Shafiʿi) Asr matches its Fajr, sunrise and Asr exactly
 * and Isha within a minute.
 */
import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import type { Prayer, PrayerTimesResponse } from '../api/types';

/** Tajweed Institute — the same coordinates the website's API reports. */
export const MASJID = { latitude: 29.7189, longitude: -95.6724, timeZone: 'America/Chicago' };

/** The website's Hijri date runs one day ahead of Umm al-Qura. */
const HIJRI_OFFSET_DAYS = 1;

/** Last-resort iqāmah: minutes after adhān, used only if DatoCMS and the admin backup both fail. */
const FALLBACK_IQAMAH_MIN: Record<string, number> = { Fajr: 20, Dhuhr: 15, Asr: 15, Maghrib: 10, Isha: 15 };
const FALLBACK_JUMMAH = '13:30';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "HH:mm" wall-clock time at the masjid. */
function hhmm(t: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: MASJID.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('hour')}:${get('minute')}`;
}

function to12(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
}

function plusMinutes(time: string, min: number): string {
  const [h, m] = time.split(':').map(Number);
  const t = (((h * 60 + m + min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

/** e.g. "8 Muharram 1448 AH" for a "YYYY-MM-DD" day. */
export function hijriFor(date: string): { label: string; year: number; month: number; monthName: string; day: number } | null {
  try {
    const [y, m, d] = date.split('-').map(Number);
    const noon = new Date(Date.UTC(y, m - 1, d + HIJRI_OFFSET_DAYS, 12));
    const fmt = (opts: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { timeZone: 'UTC', ...opts }).formatToParts(noon);
    const named = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
    const num = fmt({ month: 'numeric' });
    const get = (parts: Intl.DateTimeFormatPart[], type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const day = Number(get(named, 'day'));
    const year = Number(get(named, 'year').replace(/\D/g, ''));
    const month = Number(get(num, 'month'));
    const monthName = get(named, 'month');
    if (!day || !year || !monthName) return null;
    return { label: `${day} ${monthName} ${year} AH`, year, month, monthName, day };
  } catch {
    return null; // a WebView without the Islamic calendar — the date bar just shows no Hijri date
  }
}

/** Today's (or any day's) prayer times for the masjid, in the same shape as the website's API. */
export function localPrayerTimes(date: string): PrayerTimesResponse {
  const [y, m, d] = date.split('-').map(Number);
  const params = CalculationMethod.NorthAmerica();
  params.madhab = Madhab.Shafi;
  const t = new PrayerTimes(new Coordinates(MASJID.latitude, MASJID.longitude), new Date(y, m - 1, d), params);

  const adhan: Record<string, string> = {
    Fajr: hhmm(t.fajr),
    Dhuhr: hhmm(t.dhuhr),
    Asr: hhmm(t.asr),
    Maghrib: hhmm(t.maghrib),
    Isha: hhmm(t.isha),
  };
  const prayers: Prayer[] = Object.entries(adhan).map(([name, a]) => {
    const iqamah = plusMinutes(a, FALLBACK_IQAMAH_MIN[name]);
    return { name, displayName: name, adhan: a, iqamah, adhan12: to12(a), iqamah12: to12(iqamah), isJummah: false };
  });

  const dow = new Date(y, m - 1, d).getDay();
  const sunrise = hhmm(t.sunrise);
  const hijri = hijriFor(date);
  return {
    location: { latitude: MASJID.latitude, longitude: MASJID.longitude },
    date,
    weekday: WEEKDAYS[dow],
    isFriday: dow === 5,
    sunrise,
    sunrise12: to12(sunrise),
    ...(hijri ? { hijri: { year: hijri.year, month: hijri.month, monthName: hijri.monthName, day: hijri.day } } : {}),
    hijriLabel: hijri?.label ?? '',
    prayers,
    jummah: { iqamah: FALLBACK_JUMMAH, iqamah12: to12(FALLBACK_JUMMAH) },
    alerts: [],
  };
}
