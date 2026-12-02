import type { PrayerTimesResponse } from './types';
import { prayerApiUrl } from './prayerTimes';
import { localPrayerTimes } from '../domain/localTimes';

/** One day's iqamah row for the month schedule. */
export interface MonthDay {
  date: string; // "YYYY-MM-DD"
  day: number; // 1..31
  dow: string; // "Fri"
  isFriday: boolean;
  /** Iqamah, 12h, in order: Fajr, Dhuhr, Asr, Maghrib, Isha. */
  iqamah: string[];
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDER = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const pad = (n: number) => String(n).padStart(2, '0');

/** The next `days` "YYYY-MM-DD" starting from `ref`'s day (a rolling window). */
export function scheduleDates(ref: Date, days: number): string[] {
  const base = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
}

export function monthDayFromResponse(date: string, pt: PrayerTimesResponse): MonthDay {
  const [y, m, d] = date.split('-').map(Number);
  const iqamah = ORDER.map((key) => pt.prayers.find((p) => p.name.toLowerCase() === key)?.iqamah12 ?? '—');
  return { date, day: d, dow: DOW[new Date(y, m - 1, d).getDay()], isFriday: !!pt.isFriday, iqamah };
}

/** One fetched day — its date and the raw response; iqāmah rules are applied at render. */
export interface ScheduleDay {
  date: string; // "YYYY-MM-DD"
  pt: PrayerTimesResponse;
}

/**
 * Prayer times for the next `days` days from today — one request per day to the
 * real /api/prayer-times?date=… (proxied same-origin). Returned raw so the caller can run
 * the same iqāmah rules as the board (DatoCMS / manual / Maghrib offset). Resilient: a day
 * that fails is computed on the TV instead, so the window is always complete.
 */
export async function fetchSchedule(ref: Date, days: number, signal?: AbortSignal): Promise<ScheduleDay[]> {
  const base = prayerApiUrl();
  const settled = await Promise.allSettled(
    scheduleDates(ref, days).map(async (date) => {
      const res = await fetch(`${base}?date=${date}`, { signal, headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`prayer-times ${date} -> ${res.status}`);
      return { date, pt: (await res.json()) as PrayerTimesResponse };
    }),
  );
  // a day the website can't give (down, or a bad response) is computed on the TV instead
  return scheduleDates(ref, days).map((date, i) => {
    const s = settled[i];
    return s.status === 'fulfilled' && Array.isArray(s.value.pt?.prayers) && s.value.pt.prayers.length
      ? s.value
      : { date, pt: localPrayerTimes(date) };
  });
}

/** The next `days` days computed on the TV — shown until (or instead of) the website answering. */
export function localSchedule(ref: Date, days: number): ScheduleDay[] {
  return scheduleDates(ref, days).map((date) => ({ date, pt: localPrayerTimes(date) }));
}
