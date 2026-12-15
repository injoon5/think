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

export function chapterCards(app: AppDef, chapter: string): CardDef[] {
  if (chapter === ALL) return app.chapters.flatMap((c) => c.cards);
  return [...(app.chapters.find((c) => c.id === chapter)?.cards ?? [])];
}

export function buildRun(app: AppDef, chapter: string, cards = chapterCards(app, chapter)): Run {
  const shuffleOn = chapter === ALL || (app.chapters.find((c) => c.id === chapter)?.shuffle ?? true);
  return { id: ++seq, app: app.slug, chapter, cards, session: new Session(cards.length, { shuffle: shuffleOn }) };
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
