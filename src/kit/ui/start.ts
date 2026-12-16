/** Starting a run from a tap, so the phone keyboard can open before the first card shows. */
import { typingPlan } from '../cards';
import { type Run, buildRun } from '../run';
import type { AppDef, CardDef, StudySettings } from '../types';
import { blurAnswerInput, focusAnswerInput } from './keyboard';

let prepared: Run | null = null;

/** Call from the tap that starts a session, before navigating. */
export function prepareRun(app: AppDef, chapter: string, settings: StudySettings, cards?: CardDef[]): Run {
  const run = buildRun(app, chapter, cards);
  prepared = run;
  syncKeyboard(run, settings);
  return run;
}

/** The run prepared for this route, if any. */
export function takeRun(app: string, chapter: string): Run | null {
  const r = prepared;
  prepared = null;
  return r && r.app === app && r.chapter === chapter ? r : null;
}

/** Opens or closes the keyboard for the run's current (or next) card. Opening only works inside a tap on phones. */
export function syncKeyboard(run: Run, settings: StudySettings, which: 'current' | 'next' = 'current') {
  const idx = which === 'current' ? run.session.current : run.session.next;
  const card = idx === null ? null : run.cards[idx];
  if (card && typingPlan(card, settings)) focusAnswerInput();
  else if (card) blurAnswerInput();
}
