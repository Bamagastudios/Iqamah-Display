import { type CSSProperties } from 'react';
import { color, font } from '../theme/tokens';
import type { PrayerTimesResponse } from '../api/types';
import { buildPrayerInstants, countdown, currentState, nextIqamah } from '../domain/schedule';
import { glowShift, nightDimLevel } from '../domain/ambient';
import { formatClock, padCountdown } from '../domain/format';
import { arabicFor, buildDisplayRows, formatGregorian } from '../domain/display';
import type { Slide } from '../domain/content';
import { AmbientBackground } from './AmbientBackground';
import { DateBar } from './DateBar';
import { Girih } from './Girih';
import { NextHero } from './NextHero';
import { PrayerTable } from './PrayerTable';
import { PrayingOverlay } from './PrayingOverlay';
import { SecondaryTimes } from './SecondaryTimes';
import { SidePanel, type SidePanelMode } from './SidePanel';
import { APP_VERSION } from '../version';

interface DisplayProps {
  data: PrayerTimesResponse;
  now: Date;
  masjidName?: string;
  logoUrl?: string;
  /** 'off' hides the side region entirely (toggleable). */
  sidePanel?: SidePanelMode | 'off';
  slides?: Slide[];
  announcementIndex?: number;
  /** Donate link → rendered as a scannable QR in the side panel. */
  donateUrl?: string;
  /** Background glows step to a new spot once an hour; off → they stay put. Never animated. */
  ambientMotion?: boolean;
  /** High-visibility banner (e.g. "Janāzah after Dhuhr today"). */
  alertEnabled?: boolean;
  alertText?: string;
  /** Marker shown when data is cached/sample rather than freshly fetched. */
  stale?: boolean;
  /** Today's date "YYYY-MM-DD" — highlights today's row in the month schedule. */
  todayDate?: string;
  /** Auto-dim the board overnight (Isha → Fajr). */
  nightDim?: boolean;
  /** Take over the screen with an adhān/iqāmah "now praying" moment. */
  prayerMoments?: boolean;
}

const page: CSSProperties = {
  position: 'relative',
  width: 1920,
  height: 1080,
  overflow: 'hidden',
  background: color.nightLapis,
  color: color.plaster,
};

const content: CSSProperties = {
  position: 'relative',
  zIndex: 1,
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  padding: '40px 64px',
};

/** The full 1920×1080 TV board: date bar, next-prayer hero + countdown, the prayer table, and the side panel. */
export function Display({
  data,
  now,
  masjidName = 'Masjid',
  logoUrl,
  sidePanel = 'both',
  slides = [],
  announcementIndex = 0,
  donateUrl,
  ambientMotion = true,
  alertEnabled = false,
  alertText,
  stale = false,
  todayDate,
  nightDim = true,
  prayerMoments = true,
}: DisplayProps) {
  const instants = buildPrayerInstants(data);
  const next = nextIqamah(instants, now);
  const cd = next ? countdown(next.at, now) : null;
  const rows = buildDisplayRows(data);
  const nextPrayer = next ? data.prayers.find((p) => p.name === next.prayer) : undefined;
  const showAlert = alertEnabled && !!alertText;
  const clock = formatClock(now);

  // Always-on polish: overnight dim + the adhān/iqāmah "now praying" moment.
  const dim = nightDim ? nightDimLevel(now, instants) : 0;
  const state = prayerMoments ? currentState(instants, now) : ({ kind: 'idle' } as const);
  const activeInst = state.kind !== 'idle' ? instants.find((p) => p.displayName === state.prayer) : undefined;
  const activeArabic = activeInst ? (activeInst.isJummah ? 'الجُمُعَة' : arabicFor(activeInst.name)) : undefined;

  return (
    <div style={page}>
      <AmbientBackground shift={ambientMotion ? glowShift(now) : undefined} />

      <div style={content}>
        {showAlert && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
              background: color.brass,
              color: color.nightLapis,
              padding: '12px 24px',
              borderRadius: 14,
              marginBottom: 16,
              font: `600 30px ${font.body}`,
            }}
          >
            <Girih size={20} color={color.nightLapis} />
            <span>{alertText}</span>
          </div>
        )}

        <DateBar masjidName={masjidName} gregorian={formatGregorian(data)} hijri={data.hijriLabel} clock={clock} logoUrl={logoUrl} />

        <div style={{ flex: 1, display: 'flex', gap: 48, marginTop: 22, minHeight: 0 }}>
          <div style={{ flex: '1 1 64%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 20, minWidth: 0 }}>
            {next && cd && (
              <NextHero
                name={next.displayName}
                arabic={arabicFor(next.prayer)}
                iqamah12={nextPrayer?.iqamah12 ?? ''}
                countdown={padCountdown(cd)}
              />
            )}
            <PrayerTable rows={rows} activeKey={next?.prayer} />
            <SecondaryTimes sunriseTime={data.sunrise12} jummahTime={data.jummah.iqamah12} />
          </div>

          {sidePanel !== 'off' && (
            <div style={{ flex: '1 1 36%', minWidth: 0 }}>
              <SidePanel mode={sidePanel} slides={slides} activeIndex={announcementIndex} donateUrl={donateUrl} todayDate={todayDate} />
            </div>
          )}
        </div>

        <footer style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', font: `400 20px ${font.body}`, color: color.plasterDim, minHeight: 22 }}>
          <span style={{ opacity: 0.45 }}>v{APP_VERSION}</span>
          {stale && <span>offline · showing last update</span>}
        </footer>
      </div>

      {dim > 0 && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 25, background: '#000', opacity: dim, pointerEvents: 'none', transition: 'opacity 4s linear' }} />
      )}
      <PrayingOverlay state={state} arabic={activeArabic} />
    </div>
  );
}
