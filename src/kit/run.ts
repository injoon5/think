/** Building a study run (cards + session) and handing it from the tap that starts it to the Player. */
import { typingPlan } from './cards';
import { Session } from './session';
import type { AppDef, CardDef, StudySettings } from './types';
import { blurAnswerInput, focusAnswerInput } from './ui/keyboard';

export const ALL = 'all';

export interface Run {
  id: number;
  app: string;
  chapter: string;
  cards: CardDef[];
  session: Session;
}

let seq = 0;

/** Joins chapter ids into one route segment: several chapters play as one run (`/energy/coal+oil`). */
export const SEP = '+';
export const selectionKey = (ids: readonly string[]) => ids.join(SEP);

/**
 * The chapters a route segment names: `all`, one id, or ids joined with `+`.
 * Null when any id is unknown or repeated.
 */
export function chapterIds(app: AppDef, chapter: string): string[] | null {
  if (chapter === ALL) return app.chapters.map((c) => c.id);
  const ids = chapter.split(SEP);
  const known = new Set(app.chapters.map((c) => c.id));
  if (!ids.length || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) return null;
  return ids;
}

export function chapterCards(app: AppDef, chapter: string): CardDef[] {
  const ids = new Set(chapterIds(app, chapter) ?? []);
  return app.chapters.filter((c) => ids.has(c.id)).flatMap((c) => c.cards);
}

export function buildRun(app: AppDef, chapter: string, cards = chapterCards(app, chapter)): Run {
  const ids = chapterIds(app, chapter) ?? [];
  // One chapter keeps its own setting; a mix of chapters is always shuffled.
  const shuffleOn = chapter === ALL || ids.length > 1 || (app.chapters.find((c) => c.id === ids[0])?.shuffle ?? true);
  return { id: ++seq, app: app.slug, chapter, cards, session: new Session(cards.length, { shuffle: shuffleOn }) };
}

/**
 * First-try accuracy per chapter for a finished run: `all` is stored under its
 * own key; a selection of chapters scores each chapter on its own cards.
 */
export function runScores(app: AppDef, run: Run): [chapter: string, accuracy: number][] {
  const res = run.session.result();
  if (run.chapter === ALL) return [[ALL, res.total ? res.perfect / res.total : 0]];
  const missed = new Set(res.missed.map((i) => run.cards[i]));
  const played = new Set(run.cards);
  const out: [string, number][] = [];
  for (const id of chapterIds(app, run.chapter) ?? []) {
    const cards = app.chapters.find((c) => c.id === id)!.cards.filter((c) => played.has(c));
    if (cards.length) out.push([id, cards.filter((c) => !missed.has(c)).length / cards.length]);
  }
  return out;
}

let prepared: Run | null = null;

/**
 * Call from the tap that starts a session, before navigating. When the first
 * card needs typing it focuses the answer input inside the gesture, so the phone
 * keyboard is already up when the card appears.
 */
export function prepareRun(app: AppDef, chapter: string, settings: StudySettings, cards?: CardDef[]): Run {
  const run = buildRun(app, chapter, cards);
  prepared = run;
  syncKeyboard(run, settings);
  return run;
}

export function takeRun(app: string, chapter: string): Run | null {
  const r = prepared;
  prepared = null;
  return r && r.app === app && r.chapter === chapter ? r : null;
}

/** Open or close the keyboard for the run's current card. Must run inside a gesture to open it on phones. */
export function syncKeyboard(run: Run, settings: StudySettings, which: 'current' | 'next' = 'current') {
  const idx = which === 'current' ? run.session.current : run.session.next;
  const card = idx === null ? null : run.cards[idx];
  if (card && typingPlan(card, settings)) focusAnswerInput();
  else if (card) blurAnswerInput();
}
