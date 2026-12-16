/** A study run (cards and session), handed from the tap that starts it to the Player. */
import { ALL, SEP } from './define';
import { Session } from './session';
import type { AppDef, CardDef } from './types';

export { ALL };

export interface Run {
  app: string;
  chapter: string;
  cards: CardDef[];
  session: Session;
}

export const selectionKey = (ids: readonly string[]) => ids.join(SEP);

/** The chapters a route segment names: `all`, one id, or ids joined with `+`. Null when any id is unknown or repeated. */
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

/** Page title for a route segment. */
export function runTitle(app: AppDef, chapter: string): string {
  const ids = chapterIds(app, chapter) ?? [];
  const name =
    chapter === ALL ? '전체' : ids.length > 1 ? `챕터 ${ids.length}개` : (app.chapters.find((c) => c.id === ids[0])?.title ?? '');
  return `${name} - ${app.title}`;
}

export function buildRun(app: AppDef, chapter: string, cards = chapterCards(app, chapter)): Run {
  const ids = chapterIds(app, chapter) ?? [];
  // One chapter keeps its own setting; a mix of chapters is always shuffled.
  const shuffleOn = chapter === ALL || ids.length > 1 || (app.chapters.find((c) => c.id === ids[0])?.shuffle ?? true);
  return { app: app.slug, chapter, cards, session: new Session(cards.length, { shuffle: shuffleOn }) };
}

/** First-try accuracy for a finished run: `all` under its own key, a selection per chapter. */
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
