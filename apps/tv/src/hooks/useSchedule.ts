import { useEffect, useState } from 'react';
import { fetchSchedule, localSchedule, type ScheduleDay } from '../api/monthSchedule';

// v2 caches raw per-day responses (v1 held pre-baked rows) — bumped so old data is ignored.
const KEY = 'masjidtv.schedule.v2';

function dayStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function readCache(key: string): ScheduleDay[] | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key: string; days: ScheduleDay[] };
    return parsed.key === key && Array.isArray(parsed.days) && parsed.days.every((d) => d && d.pt) ? parsed.days : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, days: ScheduleDay[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ key, days }));
  } catch {
    /* ignore quota/availability */
  }
}

/**
 * The next `days` days of prayer times (a rolling window starting today), raw — the caller
 * applies the iqāmah rules so the schedule always matches the board. Hydrates from cache (or
 * times computed on the TV) instantly, fetches in the background, and refetches when the day
 * rolls over. Never empty.
 */
export function useSchedule(now: Date, days = 14): ScheduleDay[] {
  const key = `${dayStamp(now)}:${days}`;
  const [rows, setRows] = useState<ScheduleDay[]>(() => readCache(key) ?? localSchedule(now, days));

  useEffect(() => {
    let active = true;
    const ac = new AbortController();
    // a new day: the cached window (or, failing that, times computed here) until the fetch lands
    setRows(readCache(key) ?? localSchedule(now, days));

    fetchSchedule(now, days, ac.signal)
      .then((result) => {
        if (!active || result.length === 0) return;
        setRows(result);
        writeCache(key, result);
      })
      .catch(() => {
        /* keep cache/empty on failure */
      });

    return () => {
      active = false;
      ac.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return rows;
}
