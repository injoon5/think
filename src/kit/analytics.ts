/**
 * Custom events (onedollarstats). Pageviews, including route changes, are
 * collected by the library itself; localhost is ignored unless devmode is set.
 */
import { configure, event } from 'onedollarstats';

export function startAnalytics() {
  configure();
}

type Events = {
  'Start run': { app: string; chapter: string; mode: 'all' | 'chapter' | 'picked'; cards: number };
  'Finish run': { app: string; chapter: string; score: number; cards: number; seconds: number };
  'Leave run': { app: string; chapter: string; at: number; of: number };
  'Reveal answer': { app: string; card: string };
  'Retry missed': { app: string; chapter: string; cards: number };
  'Restart run': { app: string; chapter: string };
  'Set rank order': { order: string };
};

/** Props are sent as strings. Never throws: analytics must not break studying. */
export function track<K extends keyof Events>(name: K, props: Events[K]) {
  try {
    event(name, Object.fromEntries(Object.entries(props).map(([k, v]) => [k, String(v)])));
  } catch {
    /* blocked or offline */
  }
}
