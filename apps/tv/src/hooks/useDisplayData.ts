import { useEffect, useRef, useState } from 'react';
import type { DisplayFeed } from '../api/displayFeed';
import { fetchDisplayFeed } from '../api/displayFeed';
import { readCache, writeCache } from '../api/cache';
import { localPrayerTimes } from '../domain/localTimes';

const POLL_MS = 30_000; // the feed refreshes ~every 30s

export type DataSource = 'live' | 'cache' | 'sample';

export interface DisplayDataState {
  /** Always non-null after mount — hydrated from cache or the bundled sample first. */
  feed: DisplayFeed;
  source: DataSource;
  /** True while showing cache/sample because the last fetch hasn't succeeded. */
  stale: boolean;
  lastUpdated: number | null;
  error: string | null;
}

function todayStamp(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Today's times computed on the TV — the starting point before the website ever answers. */
function localFeed(): DisplayFeed {
  return { updatedAt: '', theme: {}, announcements: [], upcomingEvents: [], prayerTimes: localPrayerTimes(todayStamp()) };
}

function initialState(): DisplayDataState {
  const cached = readCache();
  if (cached) {
    return { feed: cached.data, source: 'cache', stale: true, lastUpdated: cached.fetchedAt, error: null };
  }
  return { feed: localFeed(), source: 'sample', stale: true, lastUpdated: null, error: null };
}

/** Same feed content, ignoring `updatedAt` (the API may stamp it on every request). */
function sameContent(a: DisplayFeed, b: DisplayFeed): boolean {
  return JSON.stringify({ ...a, updatedAt: '' }) === JSON.stringify({ ...b, updatedAt: '' });
}

/**
 * Resilient feed state: hydrate from cache / times computed on the TV (no blank paint) → fetch on mount →
 * poll every 30s → on any failure keep last-known-good and mark `stale`. Never blanks.
 */
export function useDisplayData(pollMs = POLL_MS): DisplayDataState {
  const [state, setState] = useState<DisplayDataState>(initialState);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const ac = new AbortController();

    async function load() {
      try {
        const feed = await fetchDisplayFeed(ac.signal);
        const entry = writeCache(feed);
        if (!mounted.current) return;
        // keep the same feed object when nothing changed, so the board and the slide
        // rotation don't re-render or restart on every poll
        setState((prev) => ({
          feed: sameContent(prev.feed, feed) ? prev.feed : feed,
          source: 'live',
          stale: false,
          lastUpdated: entry.fetchedAt,
          error: null,
        }));
      } catch (err) {
        if (!mounted.current || ac.signal.aborted) return;
        setState((prev) => ({ ...prev, stale: true, error: err instanceof Error ? err.message : String(err) }));
      }
    }

    void load();
    const id = setInterval(load, pollMs);
    return () => {
      mounted.current = false;
      ac.abort();
      clearInterval(id);
    };
  }, [pollMs]);

  return state;
}
