/** Settings and progress, kept in localStorage. Created once by App and shared through StudyContext. */
import { createContext, createStore } from 'solid-js';
import { track } from './analytics';
import type { StudySettings } from './types';

export interface ChapterProgress {
  /** Best first-try accuracy, 0-1. */
  best: number;
  /** Last first-try accuracy, 0-1. */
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
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const data = JSON.parse(raw) as Partial<StudyState>;
    return { settings: { ...DEFAULTS.settings, ...data.settings }, progress: data.progress ?? {} };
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
  // The saved copy is the source of truth: store reads lag writes until the next
  // microtask, so several changes in one tick would each save a stale state.
  const saved = load();
  const [state, setState] = createStore<StudyState>(structuredClone(saved));

  const commit = (change: (s: StudyState) => void) => {
    change(saved);
    save(saved);
    setState(change);
  };

  return {
    state,
    setRankOrder(order: StudySettings['rankOrder']) {
      commit((s) => {
        s.settings.rankOrder = order;
      });
      track('Set rank order', { order });
    },
    /** Records a finished session's first-try accuracy (0-1) for a chapter or `all`. */
    record(app: string, chapter: string, accuracy: number) {
      const prev = saved.progress[app]?.[chapter];
      const entry: ChapterProgress = {
        best: Math.max(prev?.best ?? 0, accuracy),
        last: accuracy,
        plays: (prev?.plays ?? 0) + 1,
        at: Date.now(),
      };
      commit((s) => {
        s.progress[app] ??= {};
        s.progress[app][chapter] = entry;
      });
    },
  };
}

export type Study = ReturnType<typeof createStudy>;
export const StudyContext = createContext<Study>();
