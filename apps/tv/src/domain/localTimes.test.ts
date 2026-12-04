import { describe, it, expect } from 'vitest';
import { hijriFor, localPrayerTimes } from './localTimes';
import { SAMPLE_RESPONSE } from '../fixtures';

const byName = (pt: ReturnType<typeof localPrayerTimes>, name: string) => pt.prayers.find((p) => p.name === name)!;
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

describe('localPrayerTimes (computed on the TV, no server)', () => {
  const pt = localPrayerTimes('2026-06-22'); // the date of the website sample

  it('matches the website for Fajr, sunrise and Asr, and Isha within a minute', () => {
    const site = (n: string) => SAMPLE_RESPONSE.prayers.find((p) => p.name === n)!.adhan;
    expect(byName(pt, 'Fajr').adhan).toBe(site('Fajr'));
    expect(pt.sunrise).toBe(SAMPLE_RESPONSE.sunrise);
    expect(byName(pt, 'Asr').adhan).toBe(site('Asr'));
    expect(Math.abs(minutes(byName(pt, 'Isha').adhan) - minutes(site('Isha')))).toBeLessThanOrEqual(1);
    // Dhuhr/Maghrib land within a few minutes of the website (solar noon / sunset)
    expect(Math.abs(minutes(byName(pt, 'Dhuhr').adhan) - minutes(site('Dhuhr')))).toBeLessThanOrEqual(10);
    expect(Math.abs(minutes(byName(pt, 'Maghrib').adhan) - minutes(site('Maghrib')))).toBeLessThanOrEqual(3);
  });

  it('has the website shape: five prayers in order, 12h labels, iqāmah after adhān', () => {
    expect(pt.prayers.map((p) => p.name)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(pt.weekday).toBe('Monday');
    expect(pt.isFriday).toBe(false);
    expect(byName(pt, 'Fajr').adhan12).toBe('5:05 AM');
    for (const p of pt.prayers) expect(minutes(p.iqamah)).toBeGreaterThan(minutes(p.adhan));
  });

  it('flags Fridays (the board shows Jummah)', () => {
    const fri = localPrayerTimes('2026-12-04');
    expect(fri.weekday).toBe('Friday');
    expect(fri.isFriday).toBe(true);
    expect(fri.jummah.iqamah).toBe('13:30');
  });

  it('follows the seasons (winter Maghrib well before summer)', () => {
    const winter = localPrayerTimes('2026-12-21');
    expect(minutes(byName(winter, 'Maghrib').adhan)).toBeLessThan(minutes(byName(pt, 'Maghrib').adhan) - 120);
  });

  it('gives the Hijri date the website shows', () => {
    expect(hijriFor('2026-06-22')?.label).toBe(SAMPLE_RESPONSE.hijriLabel);
    expect(pt.hijriLabel).toBe('8 Muharram 1448 AH');
  });
});
