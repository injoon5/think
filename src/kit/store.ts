/**
 * Settings and progress, saved in localStorage. No accounts, no server.
 * Created once by App and shared through StudyContext.
 */
import { createContext, createStore, snapshot } from 'solid-js';
import type { StudySettings } from './types';

export interface ChapterProgress {
  /** Best first-try accuracy, 0–1. */
  best: number;
  /** Last first-try accuracy, 0–1. */
  last: number;
  plays: number;
  at: number;
}

export interface StudyState {
  settings: StudySettings;
  progress: Record<string, Record<string, ChapterProgress>>;
}

const KEY = 'think:v1';
const DEFAULTS: StudyState = { settings: { rankOrder: 'exact' }, progress: {} };

function load(): StudyState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return structuredClone(DEFAULTS);
    const data = JSON.parse(raw) as Partial<StudyState>;
    return {
      settings: { ...DEFAULTS.settings, ...data.settings },
      progress: data.progress ?? {},
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

function save(state: StudyState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode or quota: progress just won't persist */
  }
}

export function createStudy() {
  const [state, setState] = createStore<StudyState>(load());
  const persist = (next: StudyState) => save(next);

  return {
    state,
    setRankOrder(order: StudySettings['rankOrder']) {
      setState((s) => {
        s.settings.rankOrder = order;
      });
      persist({ ...snapshot(state), settings: { ...snapshot(state).settings, rankOrder: order } });
    },
    /** Record a finished session (first-try accuracy 0–1) for one chapter or "all". */
    record(app: string, chapter: string, accuracy: number) {
      const prev = snapshot(state).progress[app]?.[chapter];
      const entry: ChapterProgress = {
        best: Math.max(prev?.best ?? 0, accuracy),
        last: accuracy,
        plays: (prev?.plays ?? 0) + 1,
        at: Date.now(),
      };
      setState((s) => {
        s.progress[app] ??= {};
        s.progress[app][chapter] = entry;
      });
      const snap = snapshot(state);
      persist({ ...snap, progress: { ...snap.progress, [app]: { ...snap.progress[app], [chapter]: entry } } });
    },
  };
}

export type Study = ReturnType<typeof createStudy>;
export const StudyContext = createContext<Study>();
